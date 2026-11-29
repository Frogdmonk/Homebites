-- HomeBite · 010 · same-day menu flow, chef-set veg rule, kitchen progress, kitchen cap (spec §22, 3 Dec 2026)
--   • The chef publishes TODAY's menu; subscribers are told at once and choose until the chef's cutoff (default 10:30).
--     Reminders: 8:00 (only to people told before 8) and 9:30; after the 9:45 chef follow-up the customer is also
--     asked to call / WhatsApp the chef. Nobody is ever auto-confirmed or auto-skipped.
--   • Veg rule per plan (the chef decides): flexible = non-veg is a maximum, veg any day (default);
--     strict = up to (meals − non-veg) veg and up to (non-veg) non-veg.
--   • Kitchen progress (Preparing → Prepared → Out for delivery) is a separate column; the order stays 'confirmed'
--     until delivered, so every existing rule (credits, limits, earnings) is untouched.
--   • Kitchen cap: a chef can limit how many people they cook for; full kitchens stop selling plans.

-- ---------------------------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------------------------
alter table public.package_plans add column if not exists veg_flexible boolean not null default true;
alter table public.subscriptions add column if not exists veg_flexible boolean not null default true;   -- snapshot at purchase
alter table public.chefs add column if not exists max_subscribers integer check (max_subscribers is null or max_subscribers between 1 and 1000);
alter table public.chefs alter column selection_cutoff set default '10:30';
update public.chefs set selection_cutoff = '10:30' where selection_cutoff = '10:00';   -- move chefs still on the old default
alter table public.orders
  add column if not exists kitchen_stage text check (kitchen_stage in ('preparing', 'prepared', 'out_for_delivery')),
  add column if not exists stage_at timestamptz,
  add column if not exists nudged_at timestamptz,                -- the 8:00 reminder (menus published before 8)
  add column if not exists customer_pending_told_at timestamptz; -- "please call your chef" sent to the customer

-- ---------------------------------------------------------------------------------------------
-- Usage now also tracks veg (for strict plans)
-- ---------------------------------------------------------------------------------------------
create or replace function internal.sub_usage(p_sub uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with o as (
    select o.status, o.cancel_reason,
           exists (select 1 from public.order_items oi where oi.order_id = o.id and oi.category = 'non_veg') as nv,
           exists (select 1 from public.order_items oi where oi.order_id = o.id and oi.category = 'veg') as veg
    from public.orders o where o.subscription_id = p_sub
  ), c as (
    select
      count(*) filter (where status in ('delivered', 'resolved', 'delivery_issue') or (status = 'cancelled' and cancel_reason = 'kitchen_closed'))::int as used,
      count(*) filter (where status = 'confirmed')::int as reserved,
      count(*) filter (where nv and (status in ('delivered', 'resolved', 'delivery_issue') or (status = 'cancelled' and cancel_reason = 'kitchen_closed')))::int as nv_used,
      count(*) filter (where nv and status = 'confirmed')::int as nv_reserved,
      count(*) filter (where veg and status in ('delivered', 'resolved', 'delivery_issue'))::int as veg_used,
      count(*) filter (where veg and status = 'confirmed')::int as veg_reserved,
      count(*) filter (where status = 'skipped')::int as skipped
    from o)
  select jsonb_build_object('used', c.used, 'reserved', c.reserved, 'remaining', s.meals - c.used - c.reserved,
    'nv_used', c.nv_used, 'nv_reserved', c.nv_reserved, 'nv_remaining', s.nonveg_meals - c.nv_used - c.nv_reserved,
    'veg_flexible', s.veg_flexible,
    'veg_max', case when s.veg_flexible then s.meals else s.meals - s.nonveg_meals end,
    'veg_used', c.veg_used, 'veg_reserved', c.veg_reserved,
    'veg_remaining', least(s.meals - c.used - c.reserved,
                           case when s.veg_flexible then s.meals else s.meals - s.nonveg_meals end - c.veg_used - c.veg_reserved),
    'skipped', c.skipped)
  from c, public.subscriptions s where s.id = p_sub
$$;

-- Strict plans: refuse a veg choice when the veg days are used up. Runs inside internal.choose (customer or
-- chef), which already holds the subscription lock, so two quick taps can't both pass.
create or replace function internal.check_veg_quota() returns trigger
language plpgsql security definer set search_path = public, internal as $$
declare v_sub uuid; v_flex boolean;
begin
  if new.category <> 'veg' then return new; end if;
  select o.subscription_id into v_sub from public.orders o where o.id = new.order_id and o.order_type = 'package';
  if v_sub is null then return new; end if;
  select veg_flexible into v_flex from public.subscriptions where id = v_sub;
  if v_flex then return new; end if;
  if (internal.sub_usage(v_sub) ->> 'veg_remaining')::int <= 0 then raise exception 'veg_quota_exceeded'; end if;
  return new;
end $$;
drop trigger if exists order_items_veg_quota on public.order_items;
create trigger order_items_veg_quota before insert on public.order_items for each row execute function internal.check_veg_quota();

-- ---------------------------------------------------------------------------------------------
-- Purchase: copy the veg rule from the plan; respect the chef's kitchen cap
-- ---------------------------------------------------------------------------------------------
create or replace function internal.kitchen_taken(p_chef uuid) returns integer
language sql stable security definer set search_path = public, internal as $$
  select count(*)::int from public.subscriptions
  where chef_id = p_chef
    and ((status = 'active' and end_date >= internal.ist_today())
      or (status = 'awaiting_payment' and created_at > now() - interval '30 minutes'))   -- someone paying right now
$$;

create or replace function internal.subscription_before_insert() returns trigger
language plpgsql security definer set search_path = public, internal as $$
declare v_cap integer;
begin
  if new.plan_id is not null then
    select veg_flexible into new.veg_flexible from public.package_plans where id = new.plan_id;
    new.veg_flexible := coalesce(new.veg_flexible, true);
  end if;
  select max_subscribers into v_cap from public.chefs where id = new.chef_id for update;   -- serialise buyers per chef
  if v_cap is not null and internal.kitchen_taken(new.chef_id) >= v_cap then raise exception 'kitchen_full'; end if;
  return new;
end $$;
drop trigger if exists subscriptions_before_insert on public.subscriptions;
create trigger subscriptions_before_insert before insert on public.subscriptions for each row execute function internal.subscription_before_insert();

-- Weekly packages near the customer, now with the kitchen cap (full / spots left) and the plan's veg rule.
create or replace function public.package_chefs(p_address_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, internal as $$
declare v_cid uuid := internal.my_customer_id(); a public.addresses;
begin
  if v_cid is null then raise exception 'not_registered'; end if;
  select * into a from public.addresses where id = p_address_id and customer_id = v_cid and not is_deleted;
  if a.id is null then raise exception 'address_not_found'; end if;
  return coalesce((select jsonb_agg(x.j order by x.dist) from (
    select internal.distance_m(c.kitchen_lat, c.kitchen_lng, a.lat, a.lng) as dist, jsonb_build_object(
      'chef', internal.chef_card(c.id),
      'distance_m', round(internal.distance_m(c.kitchen_lat, c.kitchen_lng, a.lat, a.lng) / 100.0) * 100,
      'selection_cutoff', to_char(c.selection_cutoff, 'HH24:MI'),
      'plans', coalesce((select jsonb_agg(to_jsonb(p) - 'chef_id' order by p.price) from public.package_plans p where p.chef_id = c.id and p.is_active), '[]'),
      'dishes', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'category', d.category, 'photo_url', d.photo_url, 'sides', d.sides) order by d.created_at)
                          from public.dishes d where d.chef_id = c.id and d.is_active), '[]'),
      'addons', coalesce((select jsonb_agg(jsonb_build_object('name', ad.name, 'price', ad.price) order by ad.price) from public.addons ad where ad.chef_id = c.id and ad.is_active), '[]'),
      'my_active', exists (select 1 from public.subscriptions s where s.chef_id = c.id and s.customer_id = v_cid and s.status = 'active'),
      'full', c.max_subscribers is not null and internal.kitchen_taken(c.id) >= c.max_subscribers,
      'spots_left', case when c.max_subscribers is null then null else greatest(c.max_subscribers - internal.kitchen_taken(c.id), 0) end) as j
    from public.chefs c where c.status = 'live'
      and internal.chef_delivers(c.id, internal.distance_m(c.kitchen_lat, c.kitchen_lng, a.lat, a.lng))
      and exists (select 1 from public.package_plans p where p.chef_id = c.id and p.is_active)) x), '[]');
end $$;

-- ---------------------------------------------------------------------------------------------
-- Chef settings: plan (now with the veg rule), kitchen cap, dish available again
-- ---------------------------------------------------------------------------------------------
create or replace function public.chef_set_plan_veg_rule(p_plan_id uuid, p_veg_flexible boolean) returns void
language plpgsql security definer set search_path = public, internal as $$
declare v_chef uuid := internal.assert_chef();
begin
  update public.package_plans set veg_flexible = coalesce(p_veg_flexible, true) where id = p_plan_id and chef_id = v_chef;
  if not found then raise exception 'plan_not_found'; end if;
end $$;

create or replace function public.chef_set_capacity(p_max integer) returns void
language plpgsql security definer set search_path = public, internal as $$
declare v_chef uuid := internal.assert_chef();
begin
  if p_max is not null and (p_max < 1 or p_max > 1000) then raise exception 'bad_capacity'; end if;
  update public.chefs set max_subscribers = p_max where id = v_chef;
end $$;

create or replace function public.chef_set_dish_active(p_dish_id uuid, p_active boolean) returns void
language plpgsql security definer set search_path = public, internal as $$
declare v_chef uuid := internal.assert_chef();
begin
  update public.dishes set is_active = coalesce(p_active, true) where id = p_dish_id and chef_id = v_chef;
  if not found then raise exception 'dish_not_found'; end if;
end $$;

-- How full the chef's kitchen is (for the chef's own screens).
create or replace function public.chef_kitchen_load() returns jsonb
language sql stable security definer set search_path = public, internal as $$
  select jsonb_build_object('max_subscribers', c.max_subscribers, 'taken', internal.kitchen_taken(c.id))
  from public.chefs c where c.id = internal.my_chef_id()
$$;

-- ---------------------------------------------------------------------------------------------
-- Same-day: publishing today's menu tells subscribers at once
-- ---------------------------------------------------------------------------------------------
create or replace function internal.menu_day_published() returns trigger
language plpgsql security definer set search_path = public, internal as $$
begin
  if new.published and new.date = internal.ist_today() then
    perform internal.open_package_day(new.chef_id, new.date);   -- idempotent: one order + one message per subscriber
  end if;
  return new;
end $$;
drop trigger if exists menu_day_published on public.menu_days;
create trigger menu_day_published after insert or update of published on public.menu_days
  for each row execute function internal.menu_day_published();

-- 8:00 reminder (only to people told before 8) + "please call your chef" once the chef has been alerted.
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
        'Open Home Meals and choose your dish before ' || to_char(internal.package_cutoff_at(r.chef_id, r.date) at time zone st.timezone, 'FMHH12:MI AM') || '.',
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
  v_out := v_out || jsonb_build_object('expired', public.expire_stale_orders(), 'packages', public.run_package_jobs(), 'same_day', public.run_same_day_jobs());
  if extract(isodow from v_today) <= 5 and v_now::time >= s.feedback_time then
    v_out := v_out || jsonb_build_object('feedback_requests', public.request_feedback(v_today));
  end if;
  return v_out;
end $$;

-- ---------------------------------------------------------------------------------------------
-- Kitchen progress: Preparing → Prepared → Out for delivery (then Delivered per order, as before)
-- ---------------------------------------------------------------------------------------------
create or replace function public.chef_set_stage(p_date date, p_stage text, p_order_ids uuid[] default null) returns integer
language plpgsql security definer set search_path = public, internal as $$
declare v_chef uuid := internal.assert_chef(); v_rank integer; r record; v integer := 0; v_kitchen text;
begin
  v_rank := case p_stage when 'preparing' then 1 when 'prepared' then 2 when 'out_for_delivery' then 3 else null end;
  if v_rank is null then raise exception 'bad_stage'; end if;
  select kitchen_name into v_kitchen from public.chefs where id = v_chef;
  for r in update public.orders o set kitchen_stage = p_stage, stage_at = internal.app_now()
           where o.chef_id = v_chef and o.date = p_date and o.status = 'confirmed'
             and (p_order_ids is null or o.id = any (p_order_ids))
             and coalesce(case o.kitchen_stage when 'preparing' then 1 when 'prepared' then 2 when 'out_for_delivery' then 3 end, 0) < v_rank
           returning o.id, o.customer_id loop
    if p_stage = 'out_for_delivery' then
      perform internal.notify(r.customer_id, 'out_for_delivery', 'Your lunch is on its way 🛵', v_kitchen || ' just sent your meal. See you soon!', jsonb_build_object('order_id', r.id));
    end if;
    v := v + 1;
  end loop;
  return v;
end $$;

-- The chef's board for one day, now with each order's kitchen stage and stage counts.
create or replace function public.chef_package_day(p_date date) returns jsonb
language plpgsql stable security definer set search_path = public, internal as $$
declare v_chef uuid := internal.assert_chef();
begin
  return jsonb_build_object(
    'date', p_date, 'cutoff_at', internal.package_cutoff_at(v_chef, p_date), 'server_now', internal.app_now(),
    'active_subscribers', (select count(*) from public.subscriptions where chef_id = v_chef and status = 'active' and start_date <= p_date),
    'counts', (select jsonb_build_object(
        'veg', count(*) filter (where o.status in ('confirmed', 'delivered', 'delivery_issue', 'resolved') and oi.category = 'veg'),
        'non_veg', count(*) filter (where o.status in ('confirmed', 'delivered', 'delivery_issue', 'resolved') and oi.category = 'non_veg'),
        'confirmed', count(*) filter (where o.status in ('confirmed', 'delivered', 'delivery_issue', 'resolved')),
        'skipped', count(*) filter (where o.status = 'skipped'),
        'pending', count(*) filter (where o.status in ('awaiting_selection', 'pending_chef')),
        'needs_you', count(*) filter (where o.status = 'pending_chef'),
        'unconfirmed', count(*) filter (where o.status = 'unconfirmed'),
        'addon_orders', count(*) filter (where o.addons_status = 'paid'),
        'to_start', count(*) filter (where o.status = 'confirmed' and o.kitchen_stage is null),
        'preparing', count(*) filter (where o.status = 'confirmed' and o.kitchen_stage = 'preparing'),
        'prepared', count(*) filter (where o.status = 'confirmed' and o.kitchen_stage = 'prepared'),
        'out_for_delivery', count(*) filter (where o.status = 'confirmed' and o.kitchen_stage = 'out_for_delivery'),
        'delivered', count(*) filter (where o.status in ('delivered', 'resolved')))
      from public.orders o left join public.order_items oi on oi.order_id = o.id
      where o.chef_id = v_chef and o.date = p_date and o.order_type = 'package'),
    'prep', coalesce((select jsonb_agg(x order by x.kind, x.name) from (
        select 'dish' kind, oi.dish_name as name, oi.category::text as category, sum(oi.quantity)::int as quantity
        from public.orders o join public.order_items oi on oi.order_id = o.id
        where o.chef_id = v_chef and o.date = p_date and o.order_type = 'package' and o.status in ('confirmed', 'delivered', 'delivery_issue', 'resolved') group by 2, 3
        union all
        select 'addon', oa.name, null, sum(oa.quantity)::int
        from public.orders o join public.order_addons oa on oa.order_id = o.id
        where o.chef_id = v_chef and o.date = p_date and o.addons_status = 'paid' and o.status in ('confirmed', 'delivered', 'delivery_issue', 'resolved') group by 2) x), '[]'),
    'customers', coalesce((select jsonb_agg(jsonb_build_object(
        'order_id', o.id, 'number', o.number, 'status', o.status, 'kitchen_stage', o.kitchen_stage, 'subscription_id', o.subscription_id,
        'selected_by', o.selected_by, 'selected_at', o.selected_at,
        'notified_at', o.notified_at, 'reminded_at', o.reminded_at, 'chef_alerted_at', o.chef_alerted_at,
        'customer', jsonb_build_object('name', c.name, 'phone', c.phone, 'photo_url', c.photo_url),
        'dish', (select jsonb_build_object('name', oi.dish_name, 'category', oi.category) from public.order_items oi where oi.order_id = o.id limit 1),
        'addons', coalesce((select jsonb_agg(jsonb_build_object('name', x.name, 'quantity', x.quantity)) from public.order_addons x where x.order_id = o.id), '[]'),
        'addons_status', o.addons_status, 'address', o.address_snapshot, 'slot_label', o.slot_label, 'distance_m', o.distance_m,
        'usage', internal.sub_usage(o.subscription_id), 'nonveg_meals', s.nonveg_meals, 'meals', s.meals, 'veg_flexible', s.veg_flexible)
        order by (o.status = 'pending_chef') desc, c.name)
      from public.orders o join public.customers c on c.id = o.customer_id join public.subscriptions s on s.id = o.subscription_id
      where o.chef_id = v_chef and o.date = p_date and o.order_type = 'package'), '[]'));
end $$;

-- The customer's packages, now with today's kitchen stage.
create or replace function public.my_packages() returns jsonb
language sql stable security definer set search_path = public, internal as $$
  select coalesce(jsonb_agg(internal.sub_json(s.id) || jsonb_build_object(
      'today', (select jsonb_build_object('order_id', o.id, 'date', o.date, 'status', o.status, 'selected_by', o.selected_by, 'kitchen_stage', o.kitchen_stage,
                  'dish', (select jsonb_build_object('name', oi.dish_name, 'category', oi.category) from public.order_items oi where oi.order_id = o.id limit 1),
                  'addons', coalesce((select jsonb_agg(jsonb_build_object('name', x.name, 'quantity', x.quantity)) from public.order_addons x where x.order_id = o.id), '[]'),
                  'addons_status', o.addons_status, 'addons_upi_due', o.addons_upi_due,
                  'cutoff_at', internal.package_cutoff_at(o.chef_id, o.date))
                from public.orders o where o.subscription_id = s.id and o.date = internal.ist_today()))
    order by s.status = 'active' desc, s.created_at desc), '[]')
  from public.subscriptions s where s.customer_id = internal.my_customer_id() and s.status in ('active', 'completed', 'expired') and s.paid_at is not null
$$;

-- ---------------------------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------------------------
revoke all on function public.chef_set_plan_veg_rule(uuid, boolean), public.chef_set_capacity(integer), public.chef_set_dish_active(uuid, boolean),
  public.chef_kitchen_load(), public.chef_set_stage(date, text, uuid[]), public.run_same_day_jobs() from public, anon;
grant execute on function public.chef_set_plan_veg_rule(uuid, boolean), public.chef_set_capacity(integer), public.chef_set_dish_active(uuid, boolean),
  public.chef_kitchen_load(), public.chef_set_stage(date, text, uuid[]) to authenticated;
revoke execute on function public.run_same_day_jobs() from authenticated;   -- only the scheduler (pg_cron) and service role
grant execute on function public.run_same_day_jobs() to service_role;
