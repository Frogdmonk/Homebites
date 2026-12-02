-- HomeBite · 017 · owner decisions from the logic audit (2 Dec 2026)
--  A. No menu on a weekday (forgot / sick / paused / closed): 8:30 nudge to the chef; at the chef's cutoff, every
--     subscriber who got no lunch that day is told "your meal is saved" and the package runs one weekday longer.
--  B. Lunches the chef never marks: auto-delivered at 4 PM (settings.auto_deliver_time). The customer can still say
--     "not received" for an auto-delivered lunch until 9 PM that day.
--  C. Change a package's delivery address (from the next lunch not yet chosen), if the chef delivers there.
--  D. Delete my account (App Store / Play Store requirement): cancels an active package with the normal UPI refund,
--     erases name / phone / photo / addresses / messages, keeps orders and payments anonymised, removes the login.

alter table public.subscriptions add column if not exists missed_days integer not null default 0;   -- weekdays with no lunch offered (A)
alter table public.orders add column if not exists delivered_auto boolean not null default false;    -- (B)
alter table public.settings add column if not exists auto_deliver_time time not null default '16:00';
alter table public.customers add column if not exists deleted_at timestamptz;                        -- (D)

-- A ------------------------------------------------------------------------------------------------------------------
-- End date and use-by date now also move for days the chef offered no lunch.
create or replace function internal.recalc_sub(p_sub uuid) returns void
language plpgsql security definer set search_path = public, internal as $$
declare v_skips integer;
begin
  select count(*) into v_skips from public.orders where subscription_id = p_sub and status = 'skipped';
  update public.subscriptions set skips_used = v_skips,
    end_date = internal.add_weekdays(start_date, meals + v_skips + missed_days),
    credits_expire_on = internal.add_weekdays(start_date, meals + v_skips + missed_days) + (select credit_expiry_days from public.settings where id)
  where id = p_sub and start_date is not null;
end $$;

create or replace function internal.nudge_unposted_menus() returns integer
language plpgsql security definer set search_path = public, internal as $$
declare st public.settings; v_today date := internal.ist_today(); c record; v integer := 0; n integer;
begin
  select * into st from public.settings where id;
  if extract(isodow from v_today) > 5 or internal.ist_now()::time < st.menu_push_time + interval '30 minutes' then return 0; end if;
  for c in select ch.id, ch.kitchen_name from public.chefs ch where ch.status <> 'suspended'
           and not internal.is_published(ch.id, v_today) and not internal.is_closed(ch.id, v_today)
           and internal.app_now() < internal.package_cutoff_at(ch.id, v_today) loop
    select count(*) into n from public.subscriptions s where s.chef_id = c.id and s.status = 'active' and s.start_date <= v_today and s.credits_expire_on >= v_today;
    if n = 0 or not internal.claim_job('menu_nudge', v_today, c.id::text) then continue; end if;
    perform internal.notify(c.id, 'menu_nudge', 'Post today’s menu 🍳',
      n || ' ' || case when n = 1 then 'subscriber is' else 'subscribers are' end || ' waiting for today’s lunch. Post your menu before '
        || to_char(internal.package_cutoff_at(c.id, v_today) at time zone st.timezone, 'FMHH12:MI AM') || ', or close the kitchen for today.', '{}'::jsonb);
    v := v + 1;
  end loop;
  return v;
end $$;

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
      select end_date into v_end from public.subscriptions where id = s.id;
      perform internal.notify(s.customer_id, 'missed_day',
        case when v_closed then c.kitchen_name || ' is closed today' else 'No lunch from ' || c.kitchen_name || ' today' end,
        'Your meal is saved 💛 Your package now runs until ' || to_char(v_end, 'FMDay DD Mon') || '.', jsonb_build_object('subscription_id', s.id));
      v := v + 1;
    end loop;
  end loop;
  return v;
end $$;

-- B ------------------------------------------------------------------------------------------------------------------
create or replace function internal.auto_deliver() returns integer
language plpgsql security definer set search_path = public, internal as $$
declare st public.settings; v_today date := internal.ist_today(); v integer;
begin
  select * into st from public.settings where id;
  update public.orders set status = 'delivered', delivered_at = internal.app_now(), delivered_auto = true
   where order_type = 'package' and status = 'confirmed'
     and (date < v_today or (date = v_today and internal.ist_now()::time >= st.auto_deliver_time));
  get diagnostics v = row_count;
  return v;
end $$;

create or replace function public.report_not_received(p_order_id uuid, p_note text default null) returns void
language plpgsql security definer set search_path = public, internal as $$
declare v_cid uuid := internal.my_customer_id(); o public.orders; v_until time;
begin
  select * into o from public.orders where id = p_order_id and customer_id = v_cid for update;
  if o.id is null then raise exception 'order_not_found'; end if;
  if o.status <> 'delivered' then raise exception 'cannot_report'; end if;
  v_until := case when o.delivered_auto then '21:00'::time else (select feedback_time from public.settings where id) end;
  if o.date <> internal.ist_today() or internal.ist_now()::time >= v_until then raise exception 'report_window_closed'; end if;
  update public.orders set status = 'delivery_issue', issue_reported_by = 'customer', issue_reported_at = internal.app_now(), issue_note = p_note where id = o.id;
  if o.amount > 0 and internal.paid_total(o.id) - internal.refunded_total(o.id) > 0 then
    insert into public.refunds (order_id, payment_id, amount, reason, status)
    values (o.id, internal.last_paid_payment(o.id), internal.paid_total(o.id) - internal.refunded_total(o.id), 'delivery_issue', 'pending_review');
  end if;
  perform internal.notify(v_cid, 'delivery_issue', 'We''re checking what happened', 'So sorry about today''s lunch 😔 We''re checking and will sort it out today.', jsonb_build_object('order_id', o.id));
  perform internal.notify(o.chef_id, 'delivery_issue', 'Not received: ' || o.number,
    (select name from public.customers where id = v_cid) || ' says the lunch didn''t arrive. Please check and decide the refund.', jsonb_build_object('order_id', o.id));
end $$;

-- C ------------------------------------------------------------------------------------------------------------------
create or replace function public.package_set_address(p_sub uuid, p_address_id uuid) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare v_cid uuid := internal.my_customer_id(); s public.subscriptions; a public.addresses; v_dist integer; v_snap jsonb; v_moved integer;
begin
  select * into s from public.subscriptions where id = p_sub for update;
  if s.id is null or s.customer_id is distinct from v_cid then raise exception 'package_not_found'; end if;
  if s.status <> 'active' then raise exception 'package_not_active'; end if;
  select * into a from public.addresses where id = p_address_id and customer_id = v_cid and not is_deleted;
  if a.id is null then raise exception 'address_not_found'; end if;
  v_dist := internal.chef_distance(s.chef_id, a.lat, a.lng);
  if not internal.chef_delivers(s.chef_id, v_dist) then raise exception 'address_out_of_range'; end if;
  v_snap := jsonb_build_object('label', a.label, 'formatted_address', a.formatted_address, 'flat_floor', a.flat_floor, 'building', a.building,
                               'landmark', a.landmark, 'instructions', a.instructions, 'lat', a.lat, 'lng', a.lng);
  update public.subscriptions set address_id = a.id, address_snapshot = v_snap, distance_m = v_dist where id = s.id;
  -- lunches not chosen yet move too; chosen / cooking ones keep the address the chef already planned for
  update public.orders set address_id = a.id, address_snapshot = v_snap, distance_m = v_dist
   where subscription_id = s.id and date >= internal.ist_today() and status in ('awaiting_selection', 'pending_chef', 'skipped');
  get diagnostics v_moved = row_count;
  perform internal.notify(s.chef_id, 'address_changed', 'New delivery address',
    (select name from public.customers where id = v_cid) || ' now wants lunch delivered to ' || coalesce(nullif(a.building, ''), nullif(a.formatted_address, ''), 'a new pin') || '.',
    jsonb_build_object('subscription_id', s.id));
  return jsonb_build_object('subscription_id', s.id, 'orders_moved', v_moved);
end $$;

-- D ------------------------------------------------------------------------------------------------------------------
create or replace function public.delete_my_account(p_reason text default null) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare v_uid uuid := auth.uid(); c public.customers; s public.subscriptions; v_refund integer := 0; r jsonb;
begin
  select * into c from public.customers where user_id = v_uid for update;
  if v_uid is null or c.id is null then raise exception 'not_registered'; end if;
  if c.role <> 'customer' then raise exception 'chef_contact_support'; end if;   -- chefs / owner: HomeBite handles it (subscribers, payouts)
  -- an active package is cancelled first (unused meals → UPI, as for any cancellation)
  for s in select * from public.subscriptions where customer_id = c.id and status = 'active' loop
    r := public.cancel_package(s.id, coalesce(nullif(trim(p_reason), ''), 'Account deleted'));
    v_refund := v_refund + coalesce((r ->> 'refund')::int, 0);
  end loop;
  update public.checkouts set status = 'cancelled' where customer_id = c.id and status = 'awaiting_payment';
  update public.subscriptions set status = 'expired' where customer_id = c.id and status = 'awaiting_payment';
  -- erase personal data; keep orders / payments / refunds (accounts) without the address
  update public.addresses set formatted_address = '', flat_floor = null, building = null, landmark = null, instructions = null, lat = 0, lng = 0, is_deleted = true
   where customer_id = c.id;
  update public.orders set address_snapshot = '{}'::jsonb where customer_id = c.id;
  update public.subscriptions set address_snapshot = '{}'::jsonb where customer_id = c.id;
  update public.reviews set comment = null where customer_id = c.id;
  delete from public.notifications where customer_id = c.id;
  delete from public.push_tokens where customer_id = c.id;
  update public.customers set name = 'Deleted user', nickname = null, photo_url = null,
    phone = '000' || lpad((('x' || substr(md5(c.id::text), 1, 12))::bit(48)::bigint % 1000000000000)::text, 12, '0'),   -- never a real number; frees the real one
    user_id = null, deleted_at = internal.app_now(), updated_at = now()
   where id = c.id;
  delete from auth.users where id = v_uid;   -- the login itself
  return jsonb_build_object('deleted', true, 'refund', v_refund);
end $$;

-- scheduler: everything above runs with the other jobs ------------------------------------------------------------------
create or replace function public.run_due_jobs() returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare s public.settings; v_now timestamp := internal.ist_now(); v_today date := internal.ist_now()::date; v_out jsonb := '{}';
begin
  select * into s from public.settings where id;
  v_out := v_out || jsonb_build_object('expired', public.expire_stale_orders(), 'packages', public.run_package_jobs(), 'same_day', public.run_same_day_jobs(),
                                       'expiring', internal.remind_expiring_credits(), 'menu_nudges', internal.nudge_unposted_menus(),
                                       'missed_days', internal.protect_missed_days(), 'auto_delivered', internal.auto_deliver());
  if extract(isodow from v_today) <= 5 and v_now::time >= s.feedback_time then
    v_out := v_out || jsonb_build_object('feedback_requests', public.request_feedback(v_today));
  end if;
  return v_out;
end $$;

revoke all on function internal.nudge_unposted_menus(), internal.protect_missed_days(), internal.auto_deliver() from public, anon, authenticated;
revoke all on function public.package_set_address(uuid, uuid), public.delete_my_account(text) from public, anon;
grant execute on function public.package_set_address(uuid, uuid), public.delete_my_account(text) to authenticated;
revoke execute on function public.run_due_jobs() from public, anon, authenticated;
grant execute on function public.run_due_jobs() to service_role;
