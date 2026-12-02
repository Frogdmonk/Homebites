-- HomeBite · 016 · fixes from the logic audit (test round 2)
--  1. A customer can't change or skip a lunch once the chef has started it (a kitchen stage is set), even before the
--     cutoff. Cancelling a package already treated a started lunch as kept; choosing / skipping now agree.
--  2. "Credits about to expire" reminder (CLAUDE.md D2: 2 days before): once per package, with the way out (choose a
--     lunch, or cancel for a UPI refund).
--  3. The 8:00 reminder said "Open Home Meals": the app is HomeBite.

-- 1 ------------------------------------------------------------------------------------------------------------------
create or replace function public.package_choose(p_order_id uuid, p_menu_item_id uuid, p_addons jsonb default '[]') returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order_id and order_type = 'package' and customer_id = internal.my_customer_id() for update;
  if o.id is null then raise exception 'order_not_found'; end if;
  if o.kitchen_stage is not null then raise exception 'already_cooking'; end if;
  return internal.choose(o, p_menu_item_id, false, p_addons, 'customer');
end $$;

create or replace function public.package_skip(p_order_id uuid) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order_id and order_type = 'package' and customer_id = internal.my_customer_id() for update;
  if o.id is null then raise exception 'order_not_found'; end if;
  if o.kitchen_stage is not null then raise exception 'already_cooking'; end if;
  return internal.choose(o, null, true, null, 'customer');
end $$;

-- 2 ------------------------------------------------------------------------------------------------------------------
create or replace function internal.remind_expiring_credits() returns integer
language plpgsql security definer set search_path = public, internal as $$
declare st public.settings; v_today date := internal.ist_today(); r record; v integer := 0; v_left integer;
begin
  select * into st from public.settings where id;
  if internal.ist_now()::time < st.menu_push_time then return 0; end if;   -- not at night
  for r in select s.id, s.customer_id, s.credits_expire_on, s.chef_id from public.subscriptions s
           where s.status = 'active' and s.credits_expire_on between v_today and v_today + 2 loop
    v_left := (internal.sub_usage(r.id) ->> 'remaining')::int;
    if v_left <= 0 then continue; end if;
    if not internal.claim_job('credit_expiry_reminder', r.credits_expire_on, r.id::text) then continue; end if;   -- once per package
    perform internal.notify(r.customer_id, 'credits_expiring',
      v_left || ' ' || case when v_left = 1 then 'meal expires' else 'meals expire' end || ' ' || case when r.credits_expire_on = v_today then 'today' else to_char(r.credits_expire_on, 'FMDay') end,
      'Your package from ' || (select kitchen_name from public.chefs where id = r.chef_id) || ' still has ' || v_left || ' unused '
        || case when v_left = 1 then 'meal' else 'meals' end || '. Choose lunch before ' || to_char(r.credits_expire_on, 'FMDay DD Mon')
        || ', or cancel the package to get them refunded to your UPI 💛',
      jsonb_build_object('subscription_id', r.id));
    v := v + 1;
  end loop;
  return v;
end $$;

-- 3 + scheduler ----------------------------------------------------------------------------------------------------------
create or replace function public.run_same_day_jobs() returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare st public.settings; v_today date := internal.ist_today(); v_time time := internal.ist_now()::time; r record;
        v_nudged integer := 0; v_told integer := 0; v_8 timestamptz;
begin
  select * into st from public.settings where id;
  if extract(isodow from v_today) > 5 then return jsonb_build_object('nudged', 0, 'told', 0); end if;
  v_8 := (v_today + st.menu_push_time) at time zone st.timezone;
  if v_time >= st.menu_push_time then
    for r in update public.orders o set nudged_at = internal.app_now()
             where o.order_type = 'package' and o.date = v_today and o.status = 'awaiting_selection'
               and o.notified_at < v_8 and o.nudged_at is null and o.reminded_at is null
               and internal.app_now() < internal.package_cutoff_at(o.chef_id, o.date)
             returning o.id, o.customer_id, o.chef_id, o.date loop
      perform internal.notify(r.customer_id, 'selection_reminder', 'Have you picked today’s lunch? 🍱',
        'Open HomeBite and choose your dish before ' || to_char(internal.package_cutoff_at(r.chef_id, r.date) at time zone st.timezone, 'FMHH12:MI AM') || '.',
        jsonb_build_object('order_id', r.id, 'date', r.date));
      v_nudged := v_nudged + 1;
    end loop;
  end if;
  for r in update public.orders o set customer_pending_told_at = internal.app_now()
           where o.order_type = 'package' and o.date = v_today and o.status = 'pending_chef' and o.customer_pending_told_at is null
           returning o.id, o.customer_id, o.chef_id loop
    perform internal.notify(r.customer_id, 'pending_confirmation', 'Your lunch isn’t confirmed yet',
      'Please call or WhatsApp ' || (select kitchen_name from public.chefs where id = r.chef_id) || ' to choose today’s meal. Nothing is used until you choose.',
      jsonb_build_object('order_id', r.id));
    v_told := v_told + 1;
  end loop;
  return jsonb_build_object('nudged', v_nudged, 'told', v_told);
end $$;

create or replace function public.run_due_jobs() returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare s public.settings; v_now timestamp := internal.ist_now(); v_today date := internal.ist_now()::date; v_out jsonb := '{}';
begin
  select * into s from public.settings where id;
  v_out := v_out || jsonb_build_object('expired', public.expire_stale_orders(), 'packages', public.run_package_jobs(), 'same_day', public.run_same_day_jobs(),
                                       'expiring', internal.remind_expiring_credits());
  if extract(isodow from v_today) <= 5 and v_now::time >= s.feedback_time then
    v_out := v_out || jsonb_build_object('feedback_requests', public.request_feedback(v_today));
  end if;
  return v_out;
end $$;

revoke all on function internal.remind_expiring_credits() from public, anon, authenticated;
revoke execute on function public.run_same_day_jobs(), public.run_due_jobs() from public, anon, authenticated;
grant execute on function public.run_same_day_jobs(), public.run_due_jobs() to service_role;
