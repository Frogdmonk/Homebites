-- HomeBite · DEVELOPMENT ONLY · test tools. NEVER run this in production.
-- Lets you try the daily flow without paying and on any day:
--   • dev_subscribe_free(plan, weeks)  activate a package with no payment, starting today if it's a weekday
--   • dev_set_clock(time)        make the SERVER think it's that time on a weekday (null = real time again)
--   • dev_clock()                what the server thinks the time is
--   • dev_run_jobs()             run the scheduled jobs now (menu reminders, chef follow-up, cutoff)
--   • dev_reset_today(time)      start today over: remove today’s lunches + un-post today’s menus (optionally set the clock)
-- The test clock is global: everyone using this database sees the same fake time.
-- Remove later with:  drop function public.dev_subscribe_free(uuid, integer), public.dev_set_clock(time), public.dev_clock(), public.dev_run_jobs(), public.dev_reset_today(time);

drop function if exists public.dev_subscribe_free(uuid);
create or replace function public.dev_subscribe_free(p_plan_id uuid, p_weeks integer default 1) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare v_cid uuid := internal.my_customer_id(); r jsonb; s public.subscriptions; v_today date := internal.ist_today(); v_start date; v_end date; p public.package_plans;
begin
  if v_cid is null then raise exception 'not_registered'; end if;
  select * into p from public.package_plans where id = p_plan_id;
  if p.id is null then raise exception 'plan_not_found'; end if;
  -- the normal purchase (all the usual checks: chef live, address in range, one package per chef, kitchen cap)
  r := public.buy_package(p_plan_id, (select default_address_id from public.customers where id = v_cid), null, coalesce(p_weeks, 1));
  -- start today if it's a weekday and choices are still open, else the next weekday
  v_start := case when extract(isodow from v_today) <= 5 and internal.app_now() < internal.package_cutoff_at(p.chef_id, v_today)
                  then v_today else internal.next_weekday(v_today) end;
  v_end := internal.add_weekdays(v_start, p.meals * coalesce(p_weeks, 1));   -- 5 lunches a week × weeks
  update public.subscriptions set status = 'active', paid_at = internal.app_now(), start_date = v_start, end_date = v_end,
    credits_expire_on = v_end + (select credit_expiry_days from public.settings where id)
  where id = (r ->> 'subscription_id')::uuid returning * into s;
  update public.checkouts set status = 'cancelled' where id = (r ->> 'checkout_id')::uuid;   -- nothing to pay
  perform internal.notify(v_cid, 'package_active', 'Test package is active 🧪', 'Free test package from ' || (select kitchen_name from public.chefs where id = s.chef_id) || ', starting ' || to_char(v_start, 'FMDay DD Mon') || '.', jsonb_build_object('subscription_id', s.id));
  perform internal.notify(s.chef_id, 'new_subscriber', 'New test subscriber 🧪', (select name from public.customers where id = v_cid) || ' (free test package)', jsonb_build_object('subscription_id', s.id));
  -- today's menu already posted? open the day for this subscriber right away
  if v_start = v_today then perform internal.open_package_day(s.chef_id, v_today); end if;
  return jsonb_build_object('subscription_id', s.id, 'start_date', v_start, 'end_date', v_end);
end $$;

-- Weekday at the given IST time: today if today is a weekday, else the next weekday. null → real time.
create or replace function public.dev_set_clock(p_time time) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare v_real date := (now() at time zone internal.tz())::date; v_day date;
begin
  delete from internal.app_clock where id;   -- (single-row table; Supabase refuses a DELETE without WHERE from the app)
  if p_time is not null then
    v_day := case when extract(isodow from v_real) <= 5 then v_real else internal.next_weekday(v_real) end;
    insert into internal.app_clock (fake_now) values ((v_day + p_time) at time zone internal.tz());
  end if;
  return public.dev_clock();
end $$;

create or replace function public.dev_clock() returns jsonb
language sql stable security definer set search_path = public, internal as $$
  select jsonb_build_object('fake', exists (select 1 from internal.app_clock), 'now', internal.app_now(),
    'ist', to_char(internal.ist_now(), 'FMDay DD Mon, FMHH12:MI AM'))
$$;

create or replace function public.dev_run_jobs() returns jsonb
language sql security definer set search_path = public, internal as $$ select public.run_due_jobs() $$;

grant execute on function public.dev_subscribe_free(uuid, integer), public.dev_set_clock(time), public.dev_clock(), public.dev_run_jobs() to authenticated;

-- Reset TODAY for everyone on this database, so the chef can post again and customers choose again.
-- Removes today's package-lunch orders with their dish, add-ons, refunds, add-on payments and wallet entries
-- (the wallet goes back to how it was), recounts skips, un-posts today's menus and clears today's lunch messages.
-- Optional: set the test clock to a time (e.g. '07:30') in the same step.
create or replace function public.dev_reset_today(p_clock time default null) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare v_today date := internal.ist_today(); v_orders uuid[]; v_cos uuid[]; v_subs uuid[]; v_menus integer; v_msgs integer; s uuid;
begin
  if p_clock is not null then perform public.dev_set_clock(p_clock); v_today := internal.ist_today(); end if;
  select coalesce(array_agg(id), '{}'), coalesce(array_agg(distinct subscription_id) filter (where subscription_id is not null), '{}')
    into v_orders, v_subs from public.orders where order_type = 'package' and date = v_today;
  select coalesce(array_agg(id), '{}') into v_cos from public.checkouts where order_id = any (v_orders);
  delete from public.reviews where order_id = any (v_orders);
  delete from public.refunds where order_id = any (v_orders) or checkout_id = any (v_cos)
    or payment_id in (select id from public.payments where checkout_id = any (v_cos));
  delete from public.payments where checkout_id = any (v_cos);
  delete from public.wallet_entries where order_id = any (v_orders);
  delete from public.notifications where data ->> 'order_id' = any (select x::text from unnest(v_orders) x);
  delete from public.checkouts where id = any (v_cos);
  delete from public.orders where id = any (v_orders);                       -- dish lines + add-ons go with them
  foreach s in array v_subs loop perform internal.recalc_sub(s); end loop;   -- a skip made today no longer extends the package
  -- un-post today's menus (dishes stay in each chef's library); the next post is a fresh "first post"
  update public.menu_days set published = false, published_at = null where date = v_today and published;
  get diagnostics v_menus = row_count;
  delete from public.menu_items mi where mi.menu_date = v_today
    and not exists (select 1 from public.order_items oi where oi.menu_item_id = mi.id);
  delete from public.notifications where created_at::date >= v_today - 1
    and type in ('menu_ready', 'selection_reminder', 'pending_confirmation', 'out_for_delivery', 'meal_confirmed', 'meal_skipped', 'menu_update', 'delivered');
  get diagnostics v_msgs = row_count;
  return jsonb_build_object('date', v_today, 'orders_removed', coalesce(array_length(v_orders, 1), 0), 'menus_unposted', v_menus,
    'messages_cleared', v_msgs, 'clock', public.dev_clock());
end $$;

grant execute on function public.dev_reset_today(time) to authenticated;
