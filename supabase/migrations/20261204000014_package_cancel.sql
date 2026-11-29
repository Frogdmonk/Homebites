-- HomeBite · 014 · cancel a weekly package (customer).
-- Takes effect at once: today's lunch is cancelled too if the chef hasn't started it (before the chef's cutoff and no
-- kitchen stage yet); otherwise today's lunch still comes and the package stops after it.
-- Unused meals (price ÷ meals each; all of them = the full price) are refunded to the UPI the package was paid with,
-- through the normal refund queue (process-refunds → Razorpay). Add-ons on a cancelled day go back as usual.
-- A free test package (no payment) is simply stopped.

alter table public.subscriptions
  add column if not exists cancelled_at  timestamptz,
  add column if not exists cancel_reason text check (cancel_reason is null or length(cancel_reason) <= 200);

-- What cancelling would do right now (no changes): open days to cancel / keep, meals left, refund.
create or replace function internal.cancel_quote(p_sub uuid) returns jsonb
language plpgsql stable security definer set search_path = public, internal as $$
declare s public.subscriptions; u jsonb; o record; v_cancel uuid[] := '{}'; v_kept uuid[] := '{}'; v_freed integer := 0;
  v_left integer; v_amt integer := 0; v_co uuid; v_pay uuid; v_paid integer; v_done integer; v_today date := internal.ist_today();
begin
  select * into s from public.subscriptions where id = p_sub;
  for o in select id, status, kitchen_stage, chef_id, date from public.orders
           where subscription_id = s.id and date >= v_today and status in ('awaiting_selection', 'pending_chef', 'skipped', 'confirmed') loop
    if o.status = 'confirmed' and (o.kitchen_stage is not null or internal.app_now() >= internal.package_cutoff_at(o.chef_id, o.date)) then
      v_kept := v_kept || o.id;                    -- already being cooked: it still comes
    else
      v_cancel := v_cancel || o.id;
      if o.status = 'confirmed' then v_freed := v_freed + 1; end if;   -- its reserved meal comes back
    end if;
  end loop;
  u := internal.sub_usage(s.id);
  v_left := greatest(0, (u ->> 'remaining')::int + v_freed);
  select c.id, p.id, p.amount into v_co, v_pay, v_paid
    from public.checkouts c join public.payments p on p.checkout_id = c.id
   where c.subscription_id = s.id and c.kind = 'subscription' and p.status = 'paid' order by p.paid_at desc nulls last limit 1;
  if v_pay is not null and v_left > 0 then
    select coalesce(sum(amount), 0) into v_done from public.refunds where payment_id = v_pay and status <> 'declined';
    v_amt := greatest(0, least(case when v_left >= s.meals then s.price else v_left * internal.meal_value(s.id) end, v_paid - v_done));
  end if;
  return jsonb_build_object('meals_left', v_left, 'refund', v_amt, 'paid', v_pay is not null, 'checkout_id', v_co, 'payment_id', v_pay,
    'cancel_orders', to_jsonb(v_cancel), 'kept_orders', to_jsonb(v_kept),
    'today', case when exists (select 1 from public.orders where id = any (v_kept) and date = v_today) then 'kept'
                  when exists (select 1 from public.orders where id = any (v_cancel) and date = v_today) then 'cancelled' else 'none' end);
end $$;

-- For the "Cancel package" sheet: exactly what will happen, before the customer decides.
create or replace function public.cancel_package_quote(p_sub uuid) returns jsonb
language plpgsql stable security definer set search_path = public, internal as $$
declare s public.subscriptions; q jsonb;
begin
  select * into s from public.subscriptions where id = p_sub;
  if s.id is null or s.customer_id is distinct from internal.my_customer_id() then raise exception 'package_not_found'; end if;
  if s.status <> 'active' then raise exception 'cannot_cancel'; end if;
  q := internal.cancel_quote(s.id);
  return jsonb_build_object('meals_left', q -> 'meals_left', 'refund', q -> 'refund', 'paid', q -> 'paid', 'today', q -> 'today',
    'meal_value', internal.meal_value(s.id),
    'today_dish', (select oi.dish_name from public.order_items oi join public.orders o on o.id = oi.order_id
                    where o.subscription_id = s.id and o.date = internal.ist_today() limit 1));
end $$;

create or replace function public.cancel_package(p_sub uuid, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare s public.subscriptions; q jsonb; v_id uuid; v_amt integer; v_left integer; v_name text; v_reason text := left(nullif(trim(p_reason), ''), 200);
begin
  select * into s from public.subscriptions where id = p_sub for update;
  if s.id is null or s.customer_id is distinct from internal.my_customer_id() then raise exception 'package_not_found'; end if;
  if s.status <> 'active' then raise exception 'cannot_cancel'; end if;
  q := internal.cancel_quote(s.id);
  for v_id in select (jsonb_array_elements_text(q -> 'cancel_orders'))::uuid loop
    perform 1 from public.orders where id = v_id for update;
    if (select addons_status from public.orders where id = v_id) <> 'none' then perform internal.refund_addons(v_id, 'package_cancelled'); end if;
    update public.orders set status = 'cancelled', cancelled_at = internal.app_now(), cancel_reason = 'package_cancelled' where id = v_id;
  end loop;
  v_amt := (q ->> 'refund')::int; v_left := (q ->> 'meals_left')::int;
  if v_amt > 0 then
    insert into public.refunds (checkout_id, payment_id, amount, reason, status, decision_note)
    values ((q ->> 'checkout_id')::uuid, (q ->> 'payment_id')::uuid, v_amt, 'customer_cancel', 'requested', 'package_cancelled');
  end if;
  update public.subscriptions set status = 'cancelled', cancelled_at = internal.app_now(), cancel_reason = v_reason where id = s.id;

  select name into v_name from public.customers where id = s.customer_id;
  perform internal.notify(s.customer_id, 'package_cancelled', 'Package cancelled',
    case when v_amt > 0 then internal.rupees(v_amt) || ' for ' || v_left || ' unused ' || case when v_left = 1 then 'meal' else 'meals' end || ' is on its way to your UPI 💸'
         else 'Your package with ' || (select kitchen_name from public.chefs where id = s.chef_id) || ' is cancelled.' end
    || case when q ->> 'today' = 'kept' then ' Today’s lunch is already being made, so it still comes 🍱' else '' end,
    jsonb_build_object('subscription_id', s.id));
  perform internal.notify(s.chef_id, 'package_cancelled', 'Package cancelled',
    v_name || ' cancelled their ' || s.name || coalesce(' · “' || v_reason || '”', '')
    || case q ->> 'today' when 'cancelled' then '. Today’s lunch is off your list.' when 'kept' then '. Today’s lunch is still on.' else '.' end,
    jsonb_build_object('subscription_id', s.id));
  return jsonb_build_object('refund', v_amt, 'meals_left', v_left, 'today', q -> 'today');
end $$;

-- The customer's packages: cancelled ones too (with their refund), today's kitchen stage as before.
create or replace function public.my_packages() returns jsonb
language sql stable security definer set search_path = public, internal as $$
  select coalesce(jsonb_agg(internal.sub_json(s.id) || jsonb_build_object(
      'today', (select jsonb_build_object('order_id', o.id, 'date', o.date, 'status', o.status, 'selected_by', o.selected_by, 'kitchen_stage', o.kitchen_stage,
                  'dish', (select jsonb_build_object('name', oi.dish_name, 'category', oi.category) from public.order_items oi where oi.order_id = o.id limit 1),
                  'addons', coalesce((select jsonb_agg(jsonb_build_object('name', x.name, 'quantity', x.quantity)) from public.order_addons x where x.order_id = o.id), '[]'),
                  'addons_status', o.addons_status, 'addons_upi_due', o.addons_upi_due,
                  'cutoff_at', internal.package_cutoff_at(o.chef_id, o.date))
                from public.orders o where o.subscription_id = s.id and o.date = internal.ist_today()),
      'cancel_refund', (select jsonb_build_object('amount', r.amount, 'status', r.status) from public.refunds r join public.checkouts c on c.id = r.checkout_id
                         where c.subscription_id = s.id and r.decision_note = 'package_cancelled' order by r.created_at desc limit 1))
    order by s.status = 'active' desc, s.created_at desc), '[]')
  from public.subscriptions s where s.customer_id = internal.my_customer_id() and s.status in ('active', 'completed', 'expired', 'cancelled') and s.paid_at is not null
$$;

revoke all on function internal.cancel_quote(uuid) from public, anon, authenticated;
revoke all on function public.cancel_package_quote(uuid), public.cancel_package(uuid, text) from public, anon;
grant execute on function public.cancel_package_quote(uuid), public.cancel_package(uuid, text) to authenticated;
