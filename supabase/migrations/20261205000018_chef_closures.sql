-- HomeBite · 018 · "I'm not cooking that day" for chefs (sick today, festival, family function)
-- Closing a kitchen for a date already refunded lunches that were CHOSEN (meal value → Kutti Wallet). Package days that
-- weren't chosen yet were left hanging (customer not told, day not protected). Now:
--  • unchosen package days for that date are removed and every affected subscriber is told at once
--    ("closed on Friday: your meal is saved"); on the day, the package runs one weekday longer (missed day, no 2nd message)
--  • a future closure can be undone (subscribers told it's open after all)
--  • chef_closure_preview / chef_closures for the app

create or replace function internal.close_kitchen(p_chef uuid, p_date date, p_reason text, p_confirm_emergency boolean) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare v_emergency boolean; v_orders integer := 0; v_amount integer := 0; v_r integer; r record; v_name text; v_told integer := 0; s record;
begin
  if p_date < internal.ist_today() then raise exception 'date_in_past'; end if;
  if extract(isodow from p_date) > 5 then raise exception 'not_a_weekday'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'reason_required'; end if;
  if exists (select 1 from public.kitchen_closures where date = p_date and chef_id is not distinct from p_chef) then raise exception 'already_closed'; end if;
  v_emergency := (p_date - internal.ist_today()) < (select closure_notice_days from public.settings where id);
  if v_emergency and not p_confirm_emergency then raise exception 'emergency_confirmation_required'; end if;
  insert into public.kitchen_closures (chef_id, date, reason, is_emergency) values (p_chef, p_date, left(trim(p_reason), 120), v_emergency);
  update public.menu_days set published = false where date = p_date and (p_chef is null or chef_id = p_chef);

  -- chosen lunches (and paid one-off orders): cancelled + refunded, as before
  for r in select o.id, o.customer_id, o.chef_id from public.orders o where o.date = p_date and o.status in ('awaiting_payment', 'confirmed') and (p_chef is null or o.chef_id = p_chef) loop
    v_r := internal.cancel_and_refund(r.id, 'kitchen_closed', 'kitchen_closed');
    v_amount := v_amount + v_r; v_orders := v_orders + 1;
    select kitchen_name into v_name from public.chefs where id = r.chef_id;
    perform internal.notify(r.customer_id, 'kitchen_closed', '🪔 ' || v_name || ' is closed on ' || to_char(p_date, 'FMDay DD Mon'),
      'Sorry! ' || trim(p_reason) || '. Your lunch is cancelled' || case when v_r > 0 then ' and ' || internal.rupees(v_r) || ' is back in your Kutti Wallet.' else '.' end,
      jsonb_build_object('order_id', r.id));
  end loop;

  -- package days not chosen yet: removed; the meal stays in the package
  for r in select o.id, o.subscription_id from public.orders o
           where o.date = p_date and o.order_type = 'package' and o.status in ('awaiting_selection', 'pending_chef', 'skipped') and (p_chef is null or o.chef_id = p_chef) loop
    delete from public.order_addons where order_id = r.id;
    delete from public.order_items where order_id = r.id;
    delete from public.orders where id = r.id;
    perform internal.recalc_sub(r.subscription_id);
  end loop;

  -- tell every other subscriber now (on the day, the missed-day job extends their package quietly)
  for s in select x.id, x.customer_id, x.chef_id from public.subscriptions x
           where x.status = 'active' and (p_chef is null or x.chef_id = p_chef) and x.start_date <= p_date and x.credits_expire_on >= p_date
             and not exists (select 1 from public.orders o where o.subscription_id = x.id and o.date = p_date) loop
    select kitchen_name into v_name from public.chefs where id = s.chef_id;
    perform internal.notify(s.customer_id, 'kitchen_closed', '🪔 ' || v_name || ' is closed on ' || to_char(p_date, 'FMDay DD Mon'),
      'Sorry! ' || trim(p_reason) || '. Your meal is saved: your package runs one weekday longer 💛', jsonb_build_object('subscription_id', s.id, 'date', p_date));
    v_told := v_told + 1;
  end loop;
  return jsonb_build_object('date', p_date, 'emergency', v_emergency, 'orders_cancelled', v_orders, 'refund_amount', v_amount, 'subscribers_told', v_told);
end $$;

-- On a closed day the subscriber was already told when the chef closed: extend quietly.
create or replace function internal.protect_missed_days() returns integer
language plpgsql security definer set search_path = public, internal as $$
declare v_today date := internal.ist_today(); c record; s record; v integer := 0; v_closed boolean; v_end date;
begin
  if extract(isodow from v_today) > 5 then return 0; end if;
  for c in select ch.id, ch.kitchen_name from public.chefs ch
           where internal.app_now() >= internal.package_cutoff_at(ch.id, v_today)
             and exists (select 1 from public.subscriptions x where x.chef_id = ch.id and x.status = 'active' and x.start_date <= v_today) loop
    if not internal.claim_job('missed_day', v_today, c.id::text) then continue; end if;   -- once per chef per day
    v_closed := internal.is_closed(c.id, v_today);
    for s in select * from public.subscriptions x where x.chef_id = c.id and x.status = 'active' and x.start_date <= v_today and x.credits_expire_on >= v_today
               and not exists (select 1 from public.orders o where o.subscription_id = x.id and o.date = v_today) for update loop
      if (internal.sub_usage(s.id) ->> 'remaining')::int <= 0 then continue; end if;
      update public.subscriptions set missed_days = missed_days + 1 where id = s.id;
      perform internal.recalc_sub(s.id);
      if not v_closed then
        select end_date into v_end from public.subscriptions where id = s.id;
        perform internal.notify(s.customer_id, 'missed_day', 'No lunch from ' || c.kitchen_name || ' today',
          'Your meal is saved 💛 Your package now runs until ' || to_char(v_end, 'FMDay DD Mon') || '.', jsonb_build_object('subscription_id', s.id));
      end if;
      v := v + 1;
    end loop;
  end loop;
  return v;
end $$;

-- What closing that day would affect (for the confirm screen).
create or replace function public.chef_closure_preview(p_date date) returns jsonb
language plpgsql stable security definer set search_path = public, internal as $$
declare v_chef uuid := internal.assert_chef();
begin
  return jsonb_build_object(
    'date', p_date,
    'emergency', (p_date - internal.ist_today()) < (select closure_notice_days from public.settings where id),
    'chosen', (select count(*) from public.orders where chef_id = v_chef and date = p_date and status = 'confirmed'),
    'subscribers', (select count(*) from public.subscriptions where chef_id = v_chef and status = 'active' and start_date <= p_date and credits_expire_on >= p_date),
    'already_closed', exists (select 1 from public.kitchen_closures where chef_id = v_chef and date = p_date));
end $$;

create or replace function public.chef_closures() returns jsonb
language sql stable security definer set search_path = public, internal as $$
  select coalesce(jsonb_agg(jsonb_build_object('date', k.date, 'reason', k.reason, 'is_emergency', k.is_emergency) order by k.date), '[]')
  from public.kitchen_closures k where k.chef_id = internal.my_chef_id() and k.date >= internal.ist_today()
$$;

-- Undo a closure for a coming day (not today: today's lunches were already cancelled / refunded).
create or replace function public.chef_remove_closure(p_date date) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare v_chef uuid := internal.assert_chef(); s record; v integer := 0; v_name text;
begin
  if p_date <= internal.ist_today() then raise exception 'closure_started'; end if;
  delete from public.kitchen_closures where chef_id = v_chef and date = p_date;
  if not found then raise exception 'not_closed'; end if;
  select kitchen_name into v_name from public.chefs where id = v_chef;
  for s in select x.id, x.customer_id from public.subscriptions x
           where x.chef_id = v_chef and x.status = 'active' and x.start_date <= p_date and x.credits_expire_on >= p_date loop
    perform internal.notify(s.customer_id, 'kitchen_open', 'Good news! ' || v_name || ' is open on ' || to_char(p_date, 'FMDay DD Mon'),
      'Lunch is on after all. I’ll send the menu that morning 🍱', jsonb_build_object('subscription_id', s.id, 'date', p_date));
    v := v + 1;
  end loop;
  return jsonb_build_object('date', p_date, 'subscribers_told', v);
end $$;

revoke all on function public.chef_closure_preview(date), public.chef_closures(), public.chef_remove_closure(date) from public, anon;
grant execute on function public.chef_closure_preview(date), public.chef_closures(), public.chef_remove_closure(date) to authenticated;

-- The customer's packages, now saying when the kitchen is closed today (Home shows it instead of "waiting for the menu").
create or replace function public.my_packages() returns jsonb
language sql stable security definer set search_path = public, internal as $$
  select coalesce(jsonb_agg(internal.sub_json(s.id) || jsonb_build_object(
      'today', (select jsonb_build_object('order_id', o.id, 'date', o.date, 'status', o.status, 'selected_by', o.selected_by, 'kitchen_stage', o.kitchen_stage,
                  'dish', (select jsonb_build_object('name', oi.dish_name, 'category', oi.category) from public.order_items oi where oi.order_id = o.id limit 1),
                  'addons', coalesce((select jsonb_agg(jsonb_build_object('name', x.name, 'quantity', x.quantity)) from public.order_addons x where x.order_id = o.id), '[]'),
                  'addons_status', o.addons_status, 'addons_upi_due', o.addons_upi_due,
                  'cutoff_at', internal.package_cutoff_at(o.chef_id, o.date))
                from public.orders o where o.subscription_id = s.id and o.date = internal.ist_today()),
      'closed_today', (select k.reason from public.kitchen_closures k where k.date = internal.ist_today() and (k.chef_id is null or k.chef_id = s.chef_id) limit 1),
      'cancel_refund', (select jsonb_build_object('amount', r.amount, 'status', r.status) from public.refunds r join public.checkouts c on c.id = r.checkout_id
                         where c.subscription_id = s.id and r.decision_note = 'package_cancelled' order by r.created_at desc limit 1))
    order by s.status = 'active' desc, s.created_at desc), '[]')
  from public.subscriptions s where s.customer_id = internal.my_customer_id() and s.status in ('active', 'completed', 'expired', 'cancelled') and s.paid_at is not null
$$;
