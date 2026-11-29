-- HomeBite · 011 · choose your package: non-veg days a week + number of weeks (spec §22.4, 3 Dec 2026)
-- Owner decisions: each chef prices each option as a plan (Pure veg, 2, 3, 4, 5 non-veg days a week);
-- 1–4 weeks at weekly price × weeks; non-veg is a shared pool across the weeks (2/week × 2 weeks = 4 to use any
-- day); skips scale with weeks (2 per week). Stored on the subscription so the chef sees the same numbers.

alter table public.subscriptions
  add column if not exists weeks integer not null default 1 check (weeks between 1 and 4),
  add column if not exists max_skips integer check (max_skips is null or max_skips between 0 and 40);   -- null = platform default

-- The skip limit for one package (2 per week by default; older packages fall back to the platform setting).
create or replace function internal.sub_max_skips(p_sub uuid) returns integer
language sql stable security definer set search_path = public, internal as $$
  select coalesce(s.max_skips, (select max_skips_per_package from public.settings where id)) from public.subscriptions s where s.id = p_sub
$$;

create or replace function internal.choose(o public.orders, p_menu_item uuid, p_skip boolean, p_addons jsonb, p_by text) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare s public.subscriptions; mi public.menu_items; d public.dishes; u jsonb; v_cap_used integer; v_total integer := 0; v_wallet integer; v_from_wallet integer;
        v_due integer := 0; v_co uuid; v_nv_now boolean; v_meal integer; v_max_skips integer; v_skipped integer;
begin
  select * into s from public.subscriptions where id = o.subscription_id for update;   -- serialises this package's choices
  if s.status <> 'active' then raise exception 'package_not_active'; end if;
  if o.status not in ('awaiting_selection', 'pending_chef', 'confirmed', 'skipped', 'unconfirmed') then raise exception 'cannot_change'; end if;
  if p_by = 'customer' and (internal.app_now() >= internal.package_cutoff_at(o.chef_id, o.date) or o.status = 'unconfirmed') then raise exception 'selection_closed'; end if;
  if internal.is_closed(o.chef_id, o.date) then raise exception 'kitchen_closed'; end if;

  -- undo the previous choice of this day (credits are derived, so only add-ons need giving back)
  if o.addons_total > 0 then perform internal.refund_addons(o.id, 'changed'); select * into o from public.orders where id = o.id; end if;
  delete from public.order_items where order_id = o.id;
  v_meal := internal.meal_value(s.id);

  if p_skip then
    v_max_skips := internal.sub_max_skips(s.id);   -- per package: 2 per week (migration 011)
    select count(*) into v_skipped from public.orders where subscription_id = s.id and status = 'skipped' and id <> o.id;
    if v_skipped >= v_max_skips then raise exception 'max_skips'; end if;
    update public.orders set status = 'skipped', items_total = 0, amount = 0, selected_by = p_by, selected_by_id = internal.my_customer_id(),
      selected_at = internal.app_now() where id = o.id;
    perform internal.recalc_sub(s.id);
    perform internal.notify(o.customer_id, 'meal_skipped', 'Skipped ' || to_char(o.date, 'FMDay'),
      'No problem! Your meal stays in your package; it now runs until ' || to_char(internal.add_weekdays(s.start_date, s.meals + v_skipped + 1), 'FMDay DD Mon') || '.', jsonb_build_object('order_id', o.id));
    return jsonb_build_object('status', 'skipped', 'usage', internal.sub_usage(s.id));
  end if;

  select * into mi from public.menu_items where id = p_menu_item and chef_id = o.chef_id and menu_date = o.date and removed_at is null;
  if mi.id is null or not internal.is_published(o.chef_id, o.date) then raise exception 'item_not_on_menu'; end if;
  if mi.sold_out then raise exception 'sold_out'; end if;
  select * into d from public.dishes where id = mi.dish_id;
  if mi.capacity is not null then
    perform pg_advisory_xact_lock(hashtext('cap:' || mi.id::text));
    select count(*) into v_cap_used from public.orders x join public.order_items xi on xi.order_id = x.id
     where xi.menu_item_id = mi.id and x.status in ('confirmed', 'delivered') and x.id <> o.id;
    if v_cap_used >= mi.capacity then raise exception 'sold_out'; end if;
  end if;
  -- credits (this day's previous choice is already undone above, so it doesn't count)
  update public.orders set status = 'awaiting_selection' where id = o.id and status = 'confirmed';
  u := internal.sub_usage(s.id);
  if (u ->> 'remaining')::int <= 0 then raise exception 'no_meals_left'; end if;
  v_nv_now := d.category = 'non_veg';
  if v_nv_now and (u ->> 'nv_remaining')::int <= 0 then raise exception 'nonveg_quota_exceeded'; end if;

  insert into public.order_items (order_id, menu_item_id, dish_id, dish_name, dish_type, category, quantity, unit_price)
  values (o.id, mi.id, d.id, d.name, d.dish_type, d.category, 1, v_meal);

  -- add-ons: wallet first, the rest by UPI (a small checkout that closes at the cutoff)
  if p_by = 'customer' and p_addons is not null and jsonb_typeof(p_addons) = 'array' and jsonb_array_length(p_addons) > 0 then
    if exists (select 1 from jsonb_array_elements(p_addons) e left join public.addons ad on ad.id = (e ->> 'addon_id')::uuid
               where ad.id is null or ad.chef_id <> o.chef_id or not ad.is_active or (e ->> 'quantity')::int < 1 or (e ->> 'quantity')::int > ad.max_qty) then
      raise exception 'bad_addon';
    end if;
    insert into public.order_addons (order_id, addon_id, name, quantity, unit_price)
    select o.id, ad.id, ad.name, (e ->> 'quantity')::int, ad.price from jsonb_array_elements(p_addons) e join public.addons ad on ad.id = (e ->> 'addon_id')::uuid;
    select coalesce(sum(line_total), 0) into v_total from public.order_addons where order_id = o.id;
    v_wallet := internal.wallet_balance(o.customer_id);
    v_from_wallet := least(v_wallet, v_total);
    v_due := v_total - v_from_wallet;
    if v_from_wallet > 0 then
      perform internal.wallet_post(o.customer_id, -v_from_wallet, 'addon_payment', 'Add-ons · ' || o.number,
        'addon_pay:' || o.id || ':' || internal.app_now()::text, o.id, s.id);
    end if;
    if v_due > 0 then
      insert into public.checkouts (customer_id, date, address_id, address_snapshot, items_total, delivery_total, amount, expires_at, kind, order_id)
      values (o.customer_id, o.date, o.address_id, o.address_snapshot, v_due, 0, v_due, internal.package_cutoff_at(o.chef_id, o.date), 'addons', o.id)
      returning id into v_co;
    end if;
  end if;

  update public.orders set status = 'confirmed', confirmed_at = internal.app_now(), selected_by = p_by, selected_by_id = internal.my_customer_id(),
    selected_at = internal.app_now(), addons_total = v_total, addons_wallet_paid = coalesce(v_from_wallet, 0), addons_upi_due = v_due,
    addons_status = case when v_total = 0 then 'none' when v_due > 0 then 'pending_payment' else 'paid' end,
    items_total = v_meal + case when v_due > 0 then 0 else v_total end, amount = v_meal + case when v_due > 0 then 0 else v_total end
  where id = o.id;
  perform internal.recalc_sub(s.id);
  perform internal.notify(o.customer_id, 'meal_confirmed', '✅ ' || to_char(o.date, 'FMDay') || ': ' || d.name,
    case when p_by = 'chef' then 'Confirmed by ' || (select kitchen_name from public.chefs where id = o.chef_id) || ' after your call. ' else '' end ||
    'Your home-cooked lunch is booked. ' || case when v_due > 0 then 'Pay ' || internal.rupees(v_due) || ' for add-ons to include them.' else 'Eat well ❤️' end,
    jsonb_build_object('order_id', o.id));
  return jsonb_build_object('status', 'confirmed', 'usage', internal.sub_usage(s.id), 'addons_total', v_total, 'from_wallet', coalesce(v_from_wallet, 0),
    'upi_due', v_due, 'checkout_id', v_co);
end $$;

create or replace function internal.sub_json(p_sub uuid) returns jsonb
language sql stable security definer set search_path = public, internal as $$
  select to_jsonb(s) - 'address_snapshot' || internal.sub_usage(s.id) || jsonb_build_object(
    'chef', internal.chef_card(s.chef_id), 'meal_value', internal.meal_value(s.id),
    'max_skips', internal.sub_max_skips(s.id))
  from public.subscriptions s where s.id = p_sub
$$;

-- Buy a package: the chosen plan (its non-veg days a week) for 1–4 weeks.
drop function if exists public.buy_package(uuid, uuid, time);
create or replace function public.buy_package(p_plan_id uuid, p_address_id uuid, p_window_start time default null, p_weeks integer default 1) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare v_cid uuid := internal.my_customer_id(); p public.package_plans; a public.addresses; v_dist integer; v_sub uuid; v_co uuid; s public.settings; v_snap jsonb;
        w integer := coalesce(p_weeks, 1);
begin
  if v_cid is null then raise exception 'not_registered'; end if;
  if w < 1 or w > 4 then raise exception 'bad_weeks'; end if;
  select * into p from public.package_plans where id = p_plan_id and is_active;
  if p.id is null then raise exception 'plan_not_found'; end if;
  if (select status from public.chefs where id = p.chef_id) <> 'live' then raise exception 'chef_unavailable'; end if;
  select * into a from public.addresses where id = p_address_id and customer_id = v_cid and not is_deleted;
  if a.id is null then raise exception 'address_not_found'; end if;
  v_dist := internal.chef_distance(p.chef_id, a.lat, a.lng);
  if not internal.chef_delivers(p.chef_id, v_dist) then raise exception 'address_out_of_range'; end if;
  if exists (select 1 from public.subscriptions where customer_id = v_cid and chef_id = p.chef_id and status = 'active') then raise exception 'package_already_active'; end if;
  select * into s from public.settings where id;
  v_snap := jsonb_build_object('label', a.label, 'formatted_address', a.formatted_address, 'flat_floor', a.flat_floor, 'building', a.building,
                               'landmark', a.landmark, 'instructions', a.instructions, 'lat', a.lat, 'lng', a.lng);
  update public.subscriptions set status = 'expired' where customer_id = v_cid and chef_id = p.chef_id and status = 'awaiting_payment';
  -- snapshot × weeks: price, lunches, a shared non-veg pool and skips (2 per week)
  insert into public.subscriptions (customer_id, chef_id, plan_id, name, price, meals, nonveg_meals, weeks, max_skips, address_id, address_snapshot, distance_m, window_start)
  values (v_cid, p.chef_id, p.id, p.name || case when w > 1 then ' · ' || w || ' weeks' else '' end, p.price * w, p.meals * w, p.nonveg_meals * w, w,
          s.max_skips_per_package * w, a.id, v_snap, v_dist, coalesce(p_window_start, (select preferred_window_start from public.customers where id = v_cid)))
  returning id into v_sub;
  insert into public.checkouts (customer_id, date, address_id, address_snapshot, items_total, delivery_total, amount, expires_at, kind, subscription_id)
  values (v_cid, internal.next_weekday(internal.ist_today()), a.id, v_snap, p.price * w, 0, p.price * w,
          internal.app_now() + make_interval(mins => s.payment_window_minutes), 'subscription', v_sub)
  returning id into v_co;
  return jsonb_build_object('subscription_id', v_sub, 'checkout_id', v_co, 'amount', p.price * w, 'weeks', w);
end $$;

-- The chef's subscriber list, now with weeks and the package's own skip limit.
create or replace function public.chef_subscribers() returns jsonb
language sql stable security definer set search_path = public, internal as $$
  select coalesce(jsonb_agg(jsonb_build_object('subscription_id', s.id, 'name', s.name, 'status', s.status, 'start_date', s.start_date, 'end_date', s.end_date,
      'meals', s.meals, 'nonveg_meals', s.nonveg_meals, 'skips_used', s.skips_used, 'weeks', s.weeks, 'max_skips', internal.sub_max_skips(s.id),
      'customer', jsonb_build_object('name', c.name, 'phone', c.phone, 'photo_url', c.photo_url)) || internal.sub_usage(s.id)
    order by s.status = 'active' desc, c.name), '[]')
  from public.subscriptions s join public.customers c on c.id = s.customer_id
  where s.chef_id = internal.my_chef_id() and s.status in ('active', 'completed') and s.paid_at is not null
$$;

revoke all on function internal.sub_max_skips(uuid), internal.choose(public.orders, uuid, boolean, jsonb, text), internal.sub_json(uuid) from public, anon, authenticated;
revoke all on function public.buy_package(uuid, uuid, time, integer) from public, anon;
grant execute on function public.buy_package(uuid, uuid, time, integer) to authenticated;
