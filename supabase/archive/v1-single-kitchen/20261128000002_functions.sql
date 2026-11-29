-- HomeBite · 002 · business rules (spec.md §4–§11)
-- Every write with a rule goes through these functions. The phone never sets prices, status or payment state.
-- Errors are raised as short snake_case codes (e.g. 'ordering_closed'); the app maps them to friendly text.

-- =====================================================================
-- Time & basic helpers (internal schema = not callable through the API)
-- =====================================================================
create or replace function internal.app_now() returns timestamptz
language sql stable security definer set search_path = internal, public as $$
  select coalesce((select fake_now from internal.app_clock where id), now())
$$;

create or replace function internal.tz() returns text
language sql stable security definer set search_path = public as $$
  select timezone from public.settings where id
$$;

create or replace function internal.ist_now() returns timestamp
language sql stable as $$ select internal.app_now() at time zone internal.tz() $$;

create or replace function internal.ist_today() returns date
language sql stable as $$ select (internal.ist_now())::date $$;

-- Next weekday after d (Fri/Sat/Sun → Monday)
create or replace function internal.next_weekday(d date) returns date
language sql immutable as $$
  select d + case extract(isodow from d)::int when 5 then 3 when 6 then 2 else 1 end
$$;

-- The service date customers are ordering for right now
create or replace function internal.order_target_date() returns date
language sql stable as $$ select internal.next_weekday(internal.ist_today()) $$;

-- Orders for service date d close at cutoff_time on the evening before (IST)
create or replace function internal.cutoff_at(d date) returns timestamptz
language sql stable security definer set search_path = public as $$
  select ((d - 1) + s.cutoff_time) at time zone s.timezone from public.settings s where s.id
$$;

create or replace function internal.is_closed(d date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.kitchen_closures where date = d)
$$;

create or replace function internal.is_published(d date) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select published from public.menu_days where date = d), false)
$$;

create or replace function internal.my_customer_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.customers where user_id = auth.uid()
$$;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.customers where user_id = auth.uid() and role = 'owner')
$$;

create or replace function internal.assert_owner() returns void
language plpgsql stable security definer set search_path = public, internal as $$
begin
  if not public.is_owner() then raise exception 'owner_only'; end if;
end $$;

create or replace function internal.jwt_phone() returns text
language sql stable as $$
  select nullif(regexp_replace(coalesce(auth.jwt() ->> 'phone', ''), '[^0-9]', '', 'g'), '')
$$;

-- Straight-line distance in metres (haversine)
create or replace function internal.distance_m(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns integer language sql immutable as $$
  select round(2 * 6371000 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2))))::int
$$;

-- Delivery charge for a distance (null = no band covers it)
create or replace function internal.fee_for(dist integer) returns integer
language sql stable security definer set search_path = public as $$
  select fee from public.delivery_fee_slabs where dist >= from_m and dist <= to_m order by from_m limit 1
$$;

create or replace function internal.in_range(dist integer) returns boolean
language sql stable security definer set search_path = public, internal as $$
  select dist is not null
     and dist <= (select max_delivery_m from public.settings where id)
     and internal.fee_for(dist) is not null
$$;

-- Recompute distance + range for one address (or all, when p_id is null)
create or replace function internal.recheck_addresses(p_id uuid default null) returns void
language plpgsql security definer set search_path = public, internal as $$
declare s public.settings;
begin
  select * into s from public.settings where id;
  update public.addresses a set
    distance_m = case when s.kitchen_lat is null then null else internal.distance_m(s.kitchen_lat, s.kitchen_lng, a.lat, a.lng) end,
    in_range   = case when s.kitchen_lat is null then false else internal.in_range(internal.distance_m(s.kitchen_lat, s.kitchen_lng, a.lat, a.lng)) end,
    checked_at = internal.app_now()
  where (p_id is null or a.id = p_id) and not a.is_deleted;
end $$;

create or replace function internal.notify(p_customer uuid, p_type text, p_title text, p_body text, p_data jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (customer_id, type, title, body, data) values (p_customer, p_type, p_title, p_body, coalesce(p_data, '{}'))
$$;

create or replace function internal.notify_owners(p_type text, p_title text, p_body text, p_data jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (customer_id, type, title, body, data)
  select id, p_type, p_title, p_body, coalesce(p_data, '{}') from public.customers where role = 'owner'
$$;

create or replace function internal.rupees(p integer) returns text
language sql immutable as $$
  select '₹' || case when p % 100 = 0 then (p / 100)::text else to_char(p / 100.0, 'FM999999990.00') end
$$;

create or replace function internal.paid_total(p_order uuid) returns integer
language sql stable security definer set search_path = public as $$
  select coalesce(sum(amount), 0)::int from public.payments where order_id = p_order and status = 'paid'
$$;

-- Money already promised back for an order (requested, processed or waiting for the chef's review)
create or replace function internal.refunded_total(p_order uuid) returns integer
language sql stable security definer set search_path = public as $$
  select coalesce(sum(amount), 0)::int from public.refunds where order_id = p_order and status in ('pending_review', 'requested', 'processed')
$$;

create or replace function internal.last_paid_payment(p_order uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.payments where order_id = p_order and status = 'paid' order by paid_at desc nulls last limit 1
$$;

-- Cancel a paid/free order and refund it in full (used by cancel, closures, menu changes)
create or replace function internal.cancel_and_refund(p_order uuid, p_reason public.refund_reason, p_note text) returns integer
language plpgsql security definer set search_path = public, internal as $$
declare o public.orders; v_amt integer;
begin
  select * into o from public.orders where id = p_order for update;
  if o.status = 'awaiting_payment' then
    update public.orders set status = 'expired', cancelled_at = internal.app_now(), cancel_reason = p_note where id = p_order;
    return 0;
  end if;
  update public.orders set status = 'cancelled', cancelled_at = internal.app_now(), cancel_reason = p_note where id = p_order;
  if o.order_type = 'free_meal' then
    delete from public.free_meals where order_id = p_order;   -- they can claim it again
    return 0;
  end if;
  v_amt := internal.paid_total(p_order) - internal.refunded_total(p_order);
  if v_amt > 0 then
    insert into public.refunds (order_id, payment_id, amount, reason, status)
    values (p_order, internal.last_paid_payment(p_order), v_amt, p_reason, 'requested');
  end if;
  return greatest(v_amt, 0);
end $$;

-- =====================================================================
-- Public settings for customers (no exact kitchen coordinates)
-- =====================================================================
create or replace function public.get_public_settings() returns jsonb
language sql stable security definer set search_path = public, internal as $$
  select jsonb_build_object(
    'kitchen_name', s.kitchen_name, 'setup_completed', s.setup_completed_at is not null,
    'veg_price', s.veg_price, 'nonveg_price', s.nonveg_price,
    'max_delivery_m', s.max_delivery_m, 'free_delivery_above', s.free_delivery_above,
    'max_meals_per_order', s.max_meals_per_order, 'payment_window_minutes', s.payment_window_minutes,
    'menu_publish_time', s.menu_publish_time, 'reminder_time', s.reminder_time, 'cutoff_time', s.cutoff_time,
    'chef_name', s.chef_name, 'chef_photo_url', s.chef_photo_url, 'chef_bio', s.chef_bio, 'whatsapp_number', s.whatsapp_number,
    'order_date', internal.order_target_date(), 'cutoff_at', internal.cutoff_at(internal.order_target_date()),
    'server_now', internal.app_now(), 'order_date_closed', internal.is_closed(internal.order_target_date()),
    'slots', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'label', label) order by sort, start_time) from public.delivery_slots where is_active), '[]'),
    'fee_slabs', coalesce((select jsonb_agg(jsonb_build_object('from_m', from_m, 'to_m', to_m, 'fee', fee) order by from_m) from public.delivery_fee_slabs), '[]')
  ) from public.settings s where s.id
$$;

-- =====================================================================
-- Profile & registration
-- =====================================================================
create or replace function internal.profile_json(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', c.id, 'code', c.code, 'name', c.name, 'nickname', c.nickname, 'phone', c.phone, 'role', c.role,
    'usual_meal', c.usual_meal, 'preferred_slot_id', c.preferred_slot_id, 'default_address_id', c.default_address_id, 'created_at', c.created_at)
  from public.customers c where c.id = p_id
$$;

-- Called after every sign-in: links a pre-created profile (seed / owner) by verified phone.
-- Returns the profile, or null when the person still needs to register.
create or replace function public.claim_profile() returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare v_id uuid; v_phone text := internal.jwt_phone();
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  select id into v_id from public.customers where user_id = auth.uid();
  if v_id is null and v_phone is not null then
    update public.customers set user_id = auth.uid(), updated_at = now()
     where phone = v_phone and user_id is null returning id into v_id;
  end if;
  return case when v_id is null then null else internal.profile_json(v_id) end;
end $$;

create or replace function public.register_customer(p_name text, p_usual_meal public.meal_category default 'veg', p_slot_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, internal as $$
declare v_id uuid; v_phone text := internal.jwt_phone(); v_new boolean := false;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if v_phone is null then raise exception 'no_phone'; end if;
  if p_name is null or length(trim(p_name)) = 0 then raise exception 'name_required'; end if;
  if p_slot_id is not null and not exists (select 1 from public.delivery_slots where id = p_slot_id and is_active) then raise exception 'bad_slot'; end if;
  perform public.claim_profile();
  select id into v_id from public.customers where user_id = auth.uid();
  if v_id is null then
    insert into public.customers (user_id, name, phone, usual_meal, preferred_slot_id)
    values (auth.uid(), trim(p_name), v_phone, p_usual_meal, p_slot_id) returning id into v_id;
    v_new := true;
  else
    update public.customers set name = trim(p_name), usual_meal = p_usual_meal,
      preferred_slot_id = coalesce(p_slot_id, preferred_slot_id), updated_at = now() where id = v_id;
  end if;
  if v_new then
    perform internal.notify(v_id, 'welcome', 'Welcome to HomeBite! 🍱',
      'Hi ' || trim(p_name) || '! Your ID is ' || (select code from public.customers where id = v_id) || '. Your first meal is on us ❤️');
  end if;
  return internal.profile_json(v_id);
end $$;

create or replace function public.update_my_profile(p_name text default null, p_nickname text default null, p_slot_id uuid default null, p_usual_meal public.meal_category default null)
returns jsonb language plpgsql security definer set search_path = public, internal as $$
declare v_id uuid := internal.my_customer_id();
begin
  if v_id is null then raise exception 'not_registered'; end if;
  if p_slot_id is not null and not exists (select 1 from public.delivery_slots where id = p_slot_id and is_active) then raise exception 'bad_slot'; end if;
  update public.customers set
    name = coalesce(nullif(trim(p_name), ''), name),
    nickname = case when p_nickname is null then nickname else nullif(trim(p_nickname), '') end,
    preferred_slot_id = coalesce(p_slot_id, preferred_slot_id),
    usual_meal = coalesce(p_usual_meal, usual_meal), updated_at = now()
  where id = v_id;
  return internal.profile_json(v_id);
end $$;

-- =====================================================================
-- Addresses (pinned on the map; distance worked out here, never on the phone)
-- =====================================================================
create or replace function public.save_address(
  p_lat double precision, p_lng double precision, p_formatted text,
  p_label public.address_label default 'work', p_flat_floor text default null, p_building text default null,
  p_landmark text default null, p_instructions text default null, p_make_default boolean default true, p_address_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, internal as $$
declare v_cid uuid := internal.my_customer_id(); v_id uuid; a public.addresses;
begin
  if v_cid is null then raise exception 'not_registered'; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then raise exception 'bad_location'; end if;
  if p_address_id is null then
    insert into public.addresses (customer_id, label, lat, lng, formatted_address, flat_floor, building, landmark, instructions)
    values (v_cid, p_label, p_lat, p_lng, coalesce(p_formatted, ''), p_flat_floor, p_building, p_landmark, p_instructions) returning id into v_id;
  else
    update public.addresses set label = p_label, lat = p_lat, lng = p_lng, formatted_address = coalesce(p_formatted, ''),
      flat_floor = p_flat_floor, building = p_building, landmark = p_landmark, instructions = p_instructions
    where id = p_address_id and customer_id = v_cid and not is_deleted returning id into v_id;
    if v_id is null then raise exception 'address_not_found'; end if;
  end if;
  perform internal.recheck_addresses(v_id);
  if p_make_default then update public.customers set default_address_id = v_id, updated_at = now() where id = v_cid; end if;
  select * into a from public.addresses where id = v_id;
  if not a.in_range then
    perform internal.notify(v_cid, 'out_of_range', 'We don''t deliver there yet',
      'This address is ' || round(coalesce(a.distance_m, 0) / 1000.0, 1) || ' km from our kitchen. I''ll tell you when we reach you!');
  end if;
  return to_jsonb(a) || jsonb_build_object('delivery_fee', internal.fee_for(a.distance_m));
end $$;

create or replace function public.delete_address(p_address_id uuid) returns void
language plpgsql security definer set search_path = public, internal as $$
declare v_cid uuid := internal.my_customer_id();
begin
  update public.addresses set is_deleted = true where id = p_address_id and customer_id = v_cid;
  if not found then raise exception 'address_not_found'; end if;
  update public.customers set default_address_id = null where id = v_cid and default_address_id = p_address_id;
end $$;

-- =====================================================================
-- Pricing (shared by quote_order and place_order)
-- p_items: [{"menu_item_id": "...", "quantity": 2}, ...]
-- =====================================================================
create or replace function internal.price_order(p_customer uuid, p_items jsonb, p_address_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, internal as $$
declare
  s public.settings; d date := internal.order_target_date(); a public.addresses;
  v_items jsonb; v_total integer := 0; v_qty integer := 0; v_fee integer; v_bad integer;
begin
  select * into s from public.settings where id;
  if internal.is_closed(d) then raise exception 'kitchen_closed'; end if;
  if not internal.is_published(d) then raise exception 'menu_not_published'; end if;
  if internal.app_now() >= internal.cutoff_at(d) then raise exception 'ordering_closed'; end if;

  select * into a from public.addresses where id = p_address_id and customer_id = p_customer and not is_deleted;
  if a.id is null then raise exception 'address_not_found'; end if;
  if not a.in_range then raise exception 'address_out_of_range'; end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'cart_empty'; end if;
  select count(*) into v_bad from jsonb_array_elements(p_items) e
   where (e ->> 'quantity') is null or (e ->> 'quantity') !~ '^[0-9]+$' or (e ->> 'quantity')::int < 1 or (e ->> 'menu_item_id') is null;
  if v_bad > 0 then raise exception 'bad_quantity'; end if;

  with req as (
    select (e ->> 'menu_item_id')::uuid as menu_item_id, sum((e ->> 'quantity')::int) as quantity
    from jsonb_array_elements(p_items) e group by 1
  ), priced as (
    select r.menu_item_id, mi.dish_id, dsh.name as dish_name, dsh.dish_type, dsh.category, r.quantity,
           coalesce(dsh.price_override, case when dsh.category = 'veg' then s.veg_price else s.nonveg_price end) + mi.extra_price as unit_price,
           (mi.id is not null and mi.menu_date = d and mi.removed_at is null and dsh.is_active) as ok
    from req r
    left join public.menu_items mi on mi.id = r.menu_item_id
    left join public.dishes dsh on dsh.id = mi.dish_id
  )
  select jsonb_agg(jsonb_build_object('menu_item_id', menu_item_id, 'dish_id', dish_id, 'dish_name', dish_name, 'dish_type', dish_type,
           'category', category, 'quantity', quantity, 'unit_price', unit_price, 'line_total', quantity * unit_price) order by dish_name),
         sum(quantity * unit_price), sum(quantity), count(*) filter (where not coalesce(ok, false))
    into v_items, v_total, v_qty, v_bad from priced;
  if v_bad > 0 then raise exception 'item_not_on_menu'; end if;
  if v_qty > s.max_meals_per_order then raise exception 'too_many_meals'; end if;

  v_fee := internal.fee_for(a.distance_m);
  if v_fee is null then raise exception 'address_out_of_range'; end if;
  if s.free_delivery_above is not null and v_total >= s.free_delivery_above then v_fee := 0; end if;

  return jsonb_build_object('date', d, 'items', v_items, 'meals', v_qty, 'items_total', v_total, 'delivery_fee', v_fee,
    'amount', v_total + v_fee, 'distance_m', a.distance_m, 'address_id', a.id, 'cutoff_at', internal.cutoff_at(d));
end $$;

create or replace function public.quote_order(p_items jsonb, p_address_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, internal as $$
declare v_cid uuid := internal.my_customer_id();
begin
  if v_cid is null then raise exception 'not_registered'; end if;
  return internal.price_order(v_cid, p_items, p_address_id);
end $$;

-- =====================================================================
-- Orders
-- =====================================================================
create or replace function public.place_order(p_items jsonb, p_address_id uuid, p_slot_id uuid default null) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare
  v_cid uuid := internal.my_customer_id(); q jsonb; s public.settings; a public.addresses;
  v_slot uuid; v_order public.orders; v_open integer;
begin
  if v_cid is null then raise exception 'not_registered'; end if;
  q := internal.price_order(v_cid, p_items, p_address_id);
  select * into s from public.settings where id;
  select * into a from public.addresses where id = p_address_id;

  select count(*) into v_open from public.orders where customer_id = v_cid and date = (q ->> 'date')::date and status = 'awaiting_payment';
  if v_open >= 3 then raise exception 'too_many_unpaid_orders'; end if;

  v_slot := coalesce(
    (select id from public.delivery_slots where id = p_slot_id and is_active),
    (select preferred_slot_id from public.customers c join public.delivery_slots ds on ds.id = c.preferred_slot_id and ds.is_active where c.id = v_cid),
    (select id from public.delivery_slots where is_active order by sort, start_time limit 1));
  if v_slot is null then raise exception 'no_delivery_slot'; end if;

  insert into public.orders (customer_id, date, order_type, address_id, address_snapshot, distance_m, slot_id,
                             items_total, delivery_fee, amount, status, expires_at)
  values (v_cid, (q ->> 'date')::date, 'paid', a.id,
          jsonb_build_object('label', a.label, 'formatted_address', a.formatted_address, 'flat_floor', a.flat_floor, 'building', a.building,
                             'landmark', a.landmark, 'instructions', a.instructions, 'lat', a.lat, 'lng', a.lng),
          a.distance_m, v_slot, (q ->> 'items_total')::int, (q ->> 'delivery_fee')::int, (q ->> 'amount')::int, 'awaiting_payment',
          least(internal.app_now() + make_interval(mins => s.payment_window_minutes), internal.cutoff_at((q ->> 'date')::date)))
  returning * into v_order;

  insert into public.order_items (order_id, menu_item_id, dish_id, dish_name, dish_type, category, quantity, unit_price)
  select v_order.id, (i ->> 'menu_item_id')::uuid, (i ->> 'dish_id')::uuid, i ->> 'dish_name', (i ->> 'dish_type')::public.dish_type,
         (i ->> 'category')::public.meal_category, (i ->> 'quantity')::int, (i ->> 'unit_price')::int
  from jsonb_array_elements(q -> 'items') i;

  return q || jsonb_build_object('order_id', v_order.id, 'number', v_order.number, 'expires_at', v_order.expires_at, 'slot_id', v_slot);
end $$;

create or replace function public.cancel_order(p_order_id uuid) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare v_cid uuid := internal.my_customer_id(); o public.orders; v_refund integer := 0;
begin
  select * into o from public.orders where id = p_order_id and customer_id = v_cid for update;
  if o.id is null then raise exception 'order_not_found'; end if;
  if o.status not in ('awaiting_payment', 'confirmed') then raise exception 'cannot_cancel'; end if;
  if o.status = 'confirmed' and internal.app_now() >= internal.cutoff_at(o.date) then raise exception 'cancel_window_closed'; end if;
  if o.status = 'awaiting_payment' then
    update public.orders set status = 'cancelled', cancelled_at = internal.app_now(), cancel_reason = 'customer' where id = o.id;
  else
    v_refund := internal.cancel_and_refund(o.id, 'customer_cancel', 'customer');
    perform internal.notify(v_cid, 'order_cancelled', 'Order cancelled',
      case when v_refund > 0 then 'Order ' || o.number || ' is cancelled. Your ' || internal.rupees(v_refund) || ' refund is on the way 💸'
           else 'Order ' || o.number || ' is cancelled.' end, jsonb_build_object('order_id', o.id));
  end if;
  return jsonb_build_object('order_id', o.id, 'refund_amount', v_refund);
end $$;

create or replace function public.claim_free_meal(p_menu_item_id uuid, p_address_id uuid, p_slot_id uuid default null) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare
  v_cid uuid := internal.my_customer_id(); q jsonb; d date; s public.settings; a public.addresses; v_slot uuid; v_order public.orders; v_ok boolean;
begin
  if v_cid is null then raise exception 'not_registered'; end if;
  if exists (select 1 from public.free_meals where customer_id = v_cid) then raise exception 'free_meal_used'; end if;
  q := internal.price_order(v_cid, jsonb_build_array(jsonb_build_object('menu_item_id', p_menu_item_id, 'quantity', 1)), p_address_id);
  d := (q ->> 'date')::date;
  select (dsh.category = 'veg' or mi.is_standard_nonveg) into v_ok
    from public.menu_items mi join public.dishes dsh on dsh.id = mi.dish_id where mi.id = p_menu_item_id;
  if not coalesce(v_ok, false) then raise exception 'not_standard_meal'; end if;
  perform pg_advisory_xact_lock(hashtext('free_meal:' || d::text));
  select * into s from public.settings where id;
  if (select count(*) from public.free_meals where date = d) >= s.free_meal_daily_cap then raise exception 'free_meals_full'; end if;
  select * into a from public.addresses where id = p_address_id;
  v_slot := coalesce((select id from public.delivery_slots where id = p_slot_id and is_active),
                     (select id from public.delivery_slots where is_active order by sort, start_time limit 1));
  insert into public.orders (customer_id, date, order_type, address_id, address_snapshot, distance_m, slot_id, items_total, delivery_fee, amount, status, confirmed_at)
  values (v_cid, d, 'free_meal', a.id,
          jsonb_build_object('label', a.label, 'formatted_address', a.formatted_address, 'flat_floor', a.flat_floor, 'building', a.building,
                             'landmark', a.landmark, 'instructions', a.instructions, 'lat', a.lat, 'lng', a.lng),
          a.distance_m, v_slot, 0, 0, 0, 'confirmed', internal.app_now())
  returning * into v_order;
  insert into public.order_items (order_id, menu_item_id, dish_id, dish_name, dish_type, category, quantity, unit_price)
  select v_order.id, (i ->> 'menu_item_id')::uuid, (i ->> 'dish_id')::uuid, i ->> 'dish_name', (i ->> 'dish_type')::public.dish_type,
         (i ->> 'category')::public.meal_category, 1, 0 from jsonb_array_elements(q -> 'items') i;
  insert into public.free_meals (customer_id, order_id, date) values (v_cid, v_order.id, d);
  perform internal.notify(v_cid, 'free_meal', 'Your free lunch is booked! 🎁',
    'Your free homemade meal is booked for ' || to_char(d, 'FMDay DD Mon') || '.', jsonb_build_object('order_id', v_order.id));
  return jsonb_build_object('order_id', v_order.id, 'number', v_order.number, 'date', d);
end $$;

create or replace function public.report_not_received(p_order_id uuid, p_note text default null) returns void
language plpgsql security definer set search_path = public, internal as $$
declare v_cid uuid := internal.my_customer_id(); o public.orders;
begin
  select * into o from public.orders where id = p_order_id and customer_id = v_cid for update;
  if o.id is null then raise exception 'order_not_found'; end if;
  if o.status <> 'delivered' then raise exception 'cannot_report'; end if;
  if o.date <> internal.ist_today() or internal.ist_now()::time >= (select feedback_time from public.settings where id) then
    raise exception 'report_window_closed';
  end if;
  update public.orders set status = 'delivery_issue', issue_reported_by = 'customer', issue_reported_at = internal.app_now(), issue_note = p_note where id = o.id;
  if o.amount > 0 then
    insert into public.refunds (order_id, payment_id, amount, reason, status)
    values (o.id, internal.last_paid_payment(o.id), internal.paid_total(o.id) - internal.refunded_total(o.id), 'delivery_issue', 'pending_review');
  end if;
  perform internal.notify(v_cid, 'delivery_issue', 'We''re checking what happened',
    'So sorry about today''s lunch 😔 We''re checking and will sort it out today.', jsonb_build_object('order_id', o.id));
  perform internal.notify_owners('delivery_issue', 'Not received: ' || o.number,
    (select name from public.customers where id = v_cid) || ' says the lunch didn''t arrive. Please check and decide the refund.', jsonb_build_object('order_id', o.id));
end $$;

create or replace function public.submit_feedback(p_order_id uuid, p_rating integer, p_tags text[] default '{}', p_comment text default null) returns void
language plpgsql security definer set search_path = public, internal as $$
declare v_cid uuid := internal.my_customer_id(); o public.orders;
begin
  select * into o from public.orders where id = p_order_id and customer_id = v_cid;
  if o.id is null then raise exception 'order_not_found'; end if;
  if o.status not in ('delivered', 'resolved') then raise exception 'not_delivered_yet'; end if;
  if p_rating not between 1 and 5 then raise exception 'bad_rating'; end if;
  insert into public.feedback (order_id, customer_id, rating, tags, comment) values (o.id, v_cid, p_rating, coalesce(p_tags, '{}'), nullif(trim(p_comment), ''))
  on conflict (order_id) do nothing;
  if not found then raise exception 'already_rated'; end if;
end $$;

create or replace function public.mark_notifications_read(p_ids uuid[] default null) returns void
language sql security definer set search_path = public, internal as $$
  update public.notifications set read_at = internal.app_now()
  where customer_id = internal.my_customer_id() and read_at is null and (p_ids is null or id = any (p_ids))
$$;

-- Personal touches, from the customer's own orders only
create or replace function public.my_insights() returns jsonb
language plpgsql stable security definer set search_path = public, internal as $$
declare v_cid uuid := internal.my_customer_id(); v_lunches integer; v_fav text; v_streak integer := 0; d date; r record;
begin
  if v_cid is null then raise exception 'not_registered'; end if;
  select coalesce(sum(oi.quantity), 0) into v_lunches from public.orders o join public.order_items oi on oi.order_id = o.id
   where o.customer_id = v_cid and o.status in ('delivered', 'resolved');
  select oi.dish_name into v_fav from public.orders o join public.order_items oi on oi.order_id = o.id
   where o.customer_id = v_cid and o.status in ('delivered', 'resolved') group by oi.dish_name order by sum(oi.quantity) desc, max(o.date) desc limit 1;
  -- weekday streak: consecutive service days (skipping weekends and closed days) with a delivered order
  d := internal.ist_today();
  if not exists (select 1 from public.orders where customer_id = v_cid and date = d and status in ('delivered', 'resolved')) then
    d := d - 1;
  end if;
  loop
    exit when v_streak > 365;
    if extract(isodow from d) > 5 or internal.is_closed(d) then d := d - 1; continue; end if;
    exit when not exists (select 1 from public.orders where customer_id = v_cid and date = d and status in ('delivered', 'resolved'));
    v_streak := v_streak + 1; d := d - 1;
  end loop;
  return jsonb_build_object('lunches', v_lunches, 'streak_days', v_streak, 'favourite_dish', v_fav,
    'member_since', (select created_at from public.customers where id = v_cid));
end $$;

-- =====================================================================
-- Owner actions
-- =====================================================================
-- p_items: [{"dish_id": "...", "is_standard_nonveg": true}, ...]
create or replace function public.owner_publish_menu(p_date date, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare v_veg integer; v_nv integer; v_std integer; v_first boolean; v_removed integer := 0; r record;
begin
  perform internal.assert_owner();
  if p_date <= internal.ist_today() then raise exception 'date_in_past'; end if;
  if extract(isodow from p_date) > 5 then raise exception 'not_a_service_day'; end if;
  if internal.is_closed(p_date) then raise exception 'kitchen_closed'; end if;
  if internal.app_now() >= internal.cutoff_at(p_date) then raise exception 'ordering_closed'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'menu_empty'; end if;

  select count(*) filter (where d.category = 'veg'), count(*) filter (where d.category = 'non_veg'),
         count(*) filter (where d.category = 'non_veg' and coalesce((e ->> 'is_standard_nonveg')::boolean, false))
    into v_veg, v_nv, v_std
  from jsonb_array_elements(p_items) e join public.dishes d on d.id = (e ->> 'dish_id')::uuid and d.is_active;
  if v_veg + v_nv <> jsonb_array_length(p_items) then raise exception 'dish_not_found'; end if;
  if v_veg <> 1 then raise exception 'menu_needs_one_veg'; end if;
  if v_nv < 1 then raise exception 'menu_needs_nonveg'; end if;
  if v_std <> 1 then raise exception 'menu_needs_one_standard'; end if;

  select not coalesce((select published from public.menu_days where date = p_date), false) into v_first;
  insert into public.menu_days (date, published, published_at) values (p_date, true, internal.app_now())
  on conflict (date) do update set published = true, published_at = coalesce(public.menu_days.published_at, excluded.published_at);

  -- dishes taken off a published menu: refund paid orders that include them
  for r in
    select distinct o.id from public.orders o join public.order_items oi on oi.order_id = o.id
    join public.menu_items mi on mi.id = oi.menu_item_id
    where mi.menu_date = p_date and mi.removed_at is null and o.status in ('awaiting_payment', 'confirmed')
      and mi.dish_id not in (select (e ->> 'dish_id')::uuid from jsonb_array_elements(p_items) e)
  loop
    perform internal.cancel_and_refund(r.id, 'menu_changed', 'menu_changed');
    perform internal.notify((select customer_id from public.orders where id = r.id), 'order_cancelled', 'Menu changed',
      'A dish in your order was taken off tomorrow''s menu, so we''ve cancelled it and refunded you in full. Please order again 🙏', jsonb_build_object('order_id', r.id));
    v_removed := v_removed + 1;
  end loop;

  update public.menu_items set removed_at = internal.app_now(), is_standard_nonveg = false
   where menu_date = p_date and removed_at is null and dish_id not in (select (e ->> 'dish_id')::uuid from jsonb_array_elements(p_items) e);
  update public.menu_items set is_standard_nonveg = false where menu_date = p_date;
  insert into public.menu_items (menu_date, dish_id, is_standard_nonveg)
  select p_date, (e ->> 'dish_id')::uuid, coalesce((e ->> 'is_standard_nonveg')::boolean, false) from jsonb_array_elements(p_items) e
  on conflict (menu_date, dish_id) do update set removed_at = null, is_standard_nonveg = excluded.is_standard_nonveg;

  if v_first then
    insert into public.notifications (customer_id, type, title, body, data)
    select c.id, 'menu_published', '🍱 Tomorrow''s menu is ready!',
      (select string_agg(case when d.category = 'veg' then '🌱 ' else '🍗 ' end || d.name, ' · ' order by d.category, d.name)
         from jsonb_array_elements(p_items) e join public.dishes d on d.id = (e ->> 'dish_id')::uuid)
        || '. Order before ' || to_char((select cutoff_time from public.settings where id), 'FMHH12:MI AM') || '.',
      jsonb_build_object('date', p_date)
    from public.customers c where c.role = 'customer';
  end if;
  return jsonb_build_object('date', p_date, 'first_publish', v_first, 'orders_refunded', v_removed);
end $$;

create or replace function public.owner_mark_delivered(p_order_id uuid) returns void
language plpgsql security definer set search_path = public, internal as $$
begin
  perform internal.assert_owner();
  update public.orders set status = 'delivered', delivered_at = internal.app_now() where id = p_order_id and status = 'confirmed';
  if not found then raise exception 'cannot_mark_delivered'; end if;
end $$;

create or replace function public.owner_report_issue(p_order_id uuid, p_note text default null) returns void
language plpgsql security definer set search_path = public, internal as $$
declare o public.orders;
begin
  perform internal.assert_owner();
  select * into o from public.orders where id = p_order_id for update;
  if o.id is null or o.status not in ('confirmed', 'delivered') then raise exception 'cannot_report'; end if;
  update public.orders set status = 'delivery_issue', issue_reported_by = 'owner', issue_reported_at = internal.app_now(), issue_note = p_note where id = o.id;
  if o.amount > 0 and internal.paid_total(o.id) - internal.refunded_total(o.id) > 0 then
    insert into public.refunds (order_id, payment_id, amount, reason, status)
    values (o.id, internal.last_paid_payment(o.id), internal.paid_total(o.id) - internal.refunded_total(o.id), 'delivery_issue', 'pending_review');
  end if;
  perform internal.notify(o.customer_id, 'delivery_issue', 'About today''s lunch',
    'So sorry, there was a problem delivering today 😔 We''ll contact you and sort it out.', jsonb_build_object('order_id', o.id));
end $$;

-- The chef verifies a delivery issue: refund p_amount (0 = no refund)
create or replace function public.owner_decide_refund(p_order_id uuid, p_amount integer, p_note text default null, p_allow_free_meal_again boolean default false)
returns void language plpgsql security definer set search_path = public, internal as $$
declare o public.orders; rf public.refunds; v_max integer;
begin
  perform internal.assert_owner();
  select * into o from public.orders where id = p_order_id for update;
  if o.id is null or o.status <> 'delivery_issue' then raise exception 'no_issue_to_decide'; end if;
  select * into rf from public.refunds where order_id = o.id and status = 'pending_review' order by created_at desc limit 1 for update;
  v_max := internal.paid_total(o.id) - (internal.refunded_total(o.id) - coalesce(rf.amount, 0));
  if p_amount < 0 or p_amount > v_max then raise exception 'bad_refund_amount'; end if;
  if rf.id is not null then
    if p_amount > 0 then
      update public.refunds set amount = p_amount, status = 'requested', decision_note = p_note, decided_by = internal.my_customer_id() where id = rf.id;
    else
      update public.refunds set status = 'declined', decision_note = p_note, decided_by = internal.my_customer_id() where id = rf.id;
    end if;
  elsif p_amount > 0 then
    raise exception 'bad_refund_amount';
  end if;
  if o.order_type = 'free_meal' and p_allow_free_meal_again then delete from public.free_meals where order_id = o.id; end if;
  update public.orders set status = 'resolved', resolved_at = internal.app_now() where id = o.id;
  perform internal.notify(o.customer_id, 'delivery_issue_resolved', 'About your lunch',
    case when p_amount > 0 then 'We''ve refunded ' || internal.rupees(p_amount) || ' for order ' || o.number || '. Sorry again!'
         when o.order_type = 'free_meal' and p_allow_free_meal_again then 'Sorry about that! You can claim your free meal again.'
         else 'We checked order ' || o.number || ': ' || coalesce(p_note, 'it was delivered') || '. Message us if anything''s wrong.' end,
    jsonb_build_object('order_id', o.id));
end $$;

create or replace function public.owner_goodwill_refund(p_order_id uuid, p_amount integer, p_note text default null) returns void
language plpgsql security definer set search_path = public, internal as $$
declare o public.orders;
begin
  perform internal.assert_owner();
  select * into o from public.orders where id = p_order_id for update;
  if o.id is null or o.order_type <> 'paid' then raise exception 'order_not_found'; end if;
  if p_amount <= 0 or p_amount > internal.paid_total(o.id) - internal.refunded_total(o.id) then raise exception 'bad_refund_amount'; end if;
  insert into public.refunds (order_id, payment_id, amount, reason, status, decision_note, decided_by)
  values (o.id, internal.last_paid_payment(o.id), p_amount, 'owner_goodwill', 'requested', p_note, internal.my_customer_id());
end $$;

create or replace function public.owner_move_slot(p_order_id uuid, p_slot_id uuid) returns void
language plpgsql security definer set search_path = public, internal as $$
begin
  perform internal.assert_owner();
  if not exists (select 1 from public.delivery_slots where id = p_slot_id and is_active) then raise exception 'bad_slot'; end if;
  update public.orders set slot_id = p_slot_id where id = p_order_id and status in ('awaiting_payment', 'confirmed');
  if not found then raise exception 'order_not_found'; end if;
end $$;

create or replace function public.owner_create_closure(p_date date, p_reason text, p_confirm_emergency boolean default false) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare v_emergency boolean; v_orders integer := 0; v_amount integer := 0; v_r integer; r record;
begin
  perform internal.assert_owner();
  if p_date < internal.ist_today() then raise exception 'date_in_past'; end if;
  if internal.is_closed(p_date) then raise exception 'already_closed'; end if;
  v_emergency := (p_date - internal.ist_today()) < (select closure_notice_days from public.settings where id);
  if v_emergency and not p_confirm_emergency then raise exception 'emergency_confirmation_required'; end if;
  insert into public.kitchen_closures (date, reason, is_emergency) values (p_date, trim(p_reason), v_emergency);
  update public.menu_days set published = false where date = p_date;
  for r in select id, customer_id, order_type from public.orders where date = p_date and status in ('awaiting_payment', 'confirmed') loop
    v_r := internal.cancel_and_refund(r.id, 'kitchen_closed', 'kitchen_closed');
    v_amount := v_amount + v_r; v_orders := v_orders + 1;
    perform internal.notify(r.customer_id, 'kitchen_closed', '🪔 Kitchen closed on ' || to_char(p_date, 'FMDay DD Mon'),
      'Sorry! ' || trim(p_reason) || '. Your order is cancelled' || case when v_r > 0 then ' and ' || internal.rupees(v_r) || ' is being refunded.' else '.' end,
      jsonb_build_object('order_id', r.id));
  end loop;
  insert into public.notifications (customer_id, type, title, body, data)
  select c.id, 'kitchen_closed', '🪔 Kitchen closed on ' || to_char(p_date, 'FMDay DD Mon'), trim(p_reason) || '. No lunch that day.', jsonb_build_object('date', p_date)
  from public.customers c where c.role = 'customer'
    and not exists (select 1 from public.orders o where o.customer_id = c.id and o.date = p_date and o.cancel_reason = 'kitchen_closed');
  return jsonb_build_object('date', p_date, 'emergency', v_emergency, 'orders_cancelled', v_orders, 'refund_amount', v_amount);
end $$;

create or replace function public.owner_complete_setup() returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare s public.settings;
begin
  perform internal.assert_owner();
  select * into s from public.settings where id;
  if coalesce(trim(s.chef_name), '') = '' then raise exception 'setup_incomplete:chef_name'; end if;
  if s.kitchen_lat is null or s.kitchen_lng is null then raise exception 'setup_incomplete:kitchen_location'; end if;
  if not exists (select 1 from public.delivery_fee_slabs) then raise exception 'setup_incomplete:delivery_charges'; end if;
  if not exists (select 1 from public.delivery_slots where is_active) then raise exception 'setup_incomplete:slots'; end if;
  update public.settings set setup_completed_at = coalesce(setup_completed_at, internal.app_now()), updated_at = now() where id;
  return jsonb_build_object('ok', true);
end $$;

-- =====================================================================
-- Owner reports
-- =====================================================================
create or replace function public.kitchen_summary(p_date date)
returns table (slot_id uuid, slot_label text, veg integer, chicken integer, fish integer, egg integer, meals integer, orders integer)
language plpgsql stable security definer set search_path = public, internal as $$
begin
  perform internal.assert_owner();
  return query
  select ds.id, ds.label,
    coalesce(sum(oi.quantity) filter (where oi.dish_type = 'veg'), 0)::int,
    coalesce(sum(oi.quantity) filter (where oi.dish_type = 'chicken'), 0)::int,
    coalesce(sum(oi.quantity) filter (where oi.dish_type = 'fish'), 0)::int,
    coalesce(sum(oi.quantity) filter (where oi.dish_type = 'egg'), 0)::int,
    coalesce(sum(oi.quantity), 0)::int,
    count(distinct o.id)::int
  from public.orders o join public.order_items oi on oi.order_id = o.id
  left join public.delivery_slots ds on ds.id = o.slot_id
  where o.date = p_date and o.status in ('confirmed', 'delivered', 'delivery_issue', 'resolved')
  group by ds.id, ds.label, ds.sort, ds.start_time
  order by ds.sort, ds.start_time;
end $$;

create or replace function public.delivery_run(p_date date)
returns table (order_id uuid, number text, status public.order_status, customer_code text, customer_name text, phone text,
               slot_id uuid, slot_label text, distance_m integer, lat double precision, lng double precision, address jsonb, items text, meals integer)
language plpgsql stable security definer set search_path = public, internal as $$
begin
  perform internal.assert_owner();
  return query
  select o.id, o.number, o.status, c.code, c.name, c.phone, ds.id, ds.label, o.distance_m,
    (o.address_snapshot ->> 'lat')::double precision, (o.address_snapshot ->> 'lng')::double precision, o.address_snapshot,
    (select string_agg(oi.quantity || ' × ' || oi.dish_name, ', ' order by oi.dish_name) from public.order_items oi where oi.order_id = o.id),
    (select sum(oi.quantity)::int from public.order_items oi where oi.order_id = o.id)
  from public.orders o join public.customers c on c.id = o.customer_id left join public.delivery_slots ds on ds.id = o.slot_id
  where o.date = p_date and o.status in ('confirmed', 'delivered', 'delivery_issue', 'resolved')
  order by ds.sort, ds.start_time, o.distance_m nulls last;
end $$;

create or replace function public.owner_money(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public, internal as $$
declare v_paid integer; v_ref integer; v_orders integer;
begin
  perform internal.assert_owner();
  select coalesce(sum(p.amount), 0), count(distinct p.order_id) into v_paid, v_orders
    from public.payments p where p.status = 'paid' and (p.paid_at at time zone internal.tz())::date between p_from and p_to;
  select coalesce(sum(r.amount), 0) into v_ref from public.refunds r
   where r.status in ('requested', 'processed') and (r.created_at at time zone internal.tz())::date between p_from and p_to;
  return jsonb_build_object('paid', v_paid, 'refunds', v_ref, 'net', v_paid - v_ref, 'paid_orders', v_orders,
    'to_verify', (select count(*) from public.refunds where status = 'pending_review'),
    'failed_refunds', (select count(*) from public.refunds where status = 'failed'));
end $$;

create or replace function internal.customer_label(p_id uuid) returns jsonb
language sql stable security definer set search_path = public, internal as $$
  with o as (select * from public.orders where customer_id = p_id),
  f as (
    select
      exists (select 1 from o where order_type = 'paid' and status in ('confirmed', 'delivered', 'delivery_issue', 'resolved')) as any_paid,
      exists (select 1 from o where order_type = 'paid' and status in ('confirmed', 'delivered', 'delivery_issue', 'resolved') and date >= internal.ist_today() - 14) as recent_paid,
      exists (select 1 from public.free_meals where customer_id = p_id) as had_free
  )
  select jsonb_build_object(
    'label', case when f.recent_paid then 'Active' when f.any_paid then 'Inactive' when f.had_free then 'Free Meal' else 'New Enquiry' end,
    'tag', case
      when exists (select 1 from o where status = 'delivery_issue') then 'Delivery issue to verify'
      when exists (select 1 from o where status = 'awaiting_payment') then 'Payment not finished'
      when exists (select 1 from public.refunds r join o on o.id = r.order_id where r.status in ('requested', 'pending_review', 'failed')) then 'Refund pending'
      when exists (select 1 from o where date = internal.order_target_date() and status = 'confirmed' and order_type = 'paid') then 'Ordered for tomorrow ✓'
      when exists (select 1 from o where date = internal.order_target_date() and status = 'confirmed' and order_type = 'free_meal') then 'Free meal tomorrow'
      when exists (select 1 from public.customers c join public.addresses a on a.id = c.default_address_id where c.id = p_id and not a.in_range) then 'Outside delivery range'
      else null end)
  from f
$$;

create or replace function public.owner_customers()
returns table (id uuid, code text, name text, phone text, label text, tag text, owner_note text, created_at timestamptz, last_order_date date)
language plpgsql stable security definer set search_path = public, internal as $$
begin
  perform internal.assert_owner();
  return query
  select c.id, c.code, c.name, c.phone, internal.customer_label(c.id) ->> 'label', internal.customer_label(c.id) ->> 'tag', c.owner_note, c.created_at,
         (select max(date) from public.orders o where o.customer_id = c.id and o.status in ('confirmed', 'delivered', 'resolved'))
  from public.customers c where c.role = 'customer' order by c.code;
end $$;

-- =====================================================================
-- Payments (called only by Edge Functions with the service role)
-- =====================================================================
create or replace function public.svc_create_payment(p_order_id uuid, p_rzp_order_id text) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare o public.orders; v_id uuid;
begin
  select * into o from public.orders where id = p_order_id for update;
  if o.id is null then raise exception 'order_not_found'; end if;
  if o.status <> 'awaiting_payment' or o.expires_at <= internal.app_now() then raise exception 'order_not_payable'; end if;
  insert into public.payments (order_id, customer_id, rzp_order_id, amount, expires_at)
  values (o.id, o.customer_id, p_rzp_order_id, o.amount, o.expires_at) returning id into v_id;
  return jsonb_build_object('payment_id', v_id, 'amount', o.amount, 'expires_at', o.expires_at);
end $$;

-- Returns 'confirmed' | 'refund_late' | 'duplicate' | 'unknown_payment'
create or replace function public.svc_confirm_payment(p_rzp_order_id text, p_rzp_payment_id text, p_amount integer, p_method text default 'upi', p_upi_app text default null, p_raw jsonb default null)
returns text language plpgsql security definer set search_path = public, internal as $$
declare pay public.payments; o public.orders;
begin
  select * into pay from public.payments where rzp_order_id = p_rzp_order_id for update;
  if pay.id is null then return 'unknown_payment'; end if;
  if pay.status = 'paid' then return 'duplicate'; end if;
  update public.payments set status = 'paid', rzp_payment_id = p_rzp_payment_id, amount = p_amount, method = p_method, upi_app = p_upi_app,
    paid_at = internal.app_now(), raw = p_raw where id = pay.id;
  select * into o from public.orders where id = pay.order_id for update;
  if o.status = 'awaiting_payment' and internal.app_now() < internal.cutoff_at(o.date) and not internal.is_closed(o.date) and p_amount = o.amount then
    update public.orders set status = 'confirmed', confirmed_at = internal.app_now() where id = o.id;
    perform internal.notify(o.customer_id, 'order_confirmed', '✅ Order confirmed!',
      to_char(o.date, 'FMDay DD Mon') || ' · ' ||
      (select string_agg(quantity || ' × ' || dish_name, ', ' order by dish_name) from public.order_items where order_id = o.id) ||
      ' · ' || internal.rupees(o.amount) || ' paid. Eat well. Stay happy ❤️', jsonb_build_object('order_id', o.id));
    return 'confirmed';
  end if;
  insert into public.refunds (order_id, payment_id, amount, reason, status) values (o.id, pay.id, p_amount, 'late_payment', 'requested');
  if o.status = 'awaiting_payment' then
    update public.orders set status = 'expired', cancel_reason = 'paid_late' where id = o.id;
  end if;
  perform internal.notify(o.customer_id, 'late_payment_refunded', 'Payment came in too late',
    'Your payment for ' || o.number || ' arrived after the order closed, so we''ve refunded ' || internal.rupees(p_amount) || '.', jsonb_build_object('order_id', o.id));
  return 'refund_late';
end $$;

create or replace function public.svc_payment_failed(p_rzp_order_id text, p_raw jsonb default null) returns void
language sql security definer set search_path = public as $$
  update public.payments set status = 'failed', raw = p_raw where rzp_order_id = p_rzp_order_id and status = 'created'
$$;

create or replace function public.svc_record_webhook(p_event_id text, p_type text, p_payload jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  insert into public.webhook_events (event_id, type, payload) values (p_event_id, p_type, p_payload);
  return true;
exception when unique_violation then return false;
end $$;

create or replace function public.svc_refunds_to_process(p_limit integer default 20)
returns table (refund_id uuid, order_id uuid, rzp_payment_id text, amount integer, attempts integer)
language sql security definer set search_path = public as $$
  select r.id, r.order_id, p.rzp_payment_id, r.amount, r.attempts
  from public.refunds r join public.payments p on p.id = r.payment_id
  where (r.status = 'requested' or (r.status = 'failed' and r.attempts < 5)) and r.rzp_refund_id is null and r.amount > 0 and p.rzp_payment_id is not null
  order by r.created_at limit p_limit
$$;

create or replace function public.svc_refund_result(p_refund_id uuid, p_rzp_refund_id text, p_ok boolean, p_error text default null) returns void
language plpgsql security definer set search_path = public, internal as $$
declare rf public.refunds; v_cust uuid;
begin
  update public.refunds set attempts = attempts + 1, rzp_refund_id = coalesce(p_rzp_refund_id, rzp_refund_id),
    status = (case when p_ok then 'processed' else 'failed' end)::public.refund_status, error = p_error,
    processed_at = case when p_ok then internal.app_now() else processed_at end
  where id = p_refund_id returning * into rf;
  select customer_id into v_cust from public.orders where id = rf.order_id;
  if p_ok then
    perform internal.notify(v_cust, 'refund_processed', 'Refund sent ✓', internal.rupees(rf.amount) || ' has been refunded to your UPI.', jsonb_build_object('order_id', rf.order_id));
  elsif rf.attempts >= 3 then
    perform internal.notify_owners('refund_failed', 'Refund failed', 'A refund of ' || internal.rupees(rf.amount) || ' keeps failing at Razorpay. Open Money to retry.', jsonb_build_object('refund_id', rf.id));
  end if;
end $$;

-- =====================================================================
-- Scheduled jobs (run_due_jobs is called every 5 minutes by pg_cron)
-- =====================================================================
create or replace function internal.claim_job(p_job text, p_for date) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  insert into public.job_runs (job, run_for) values (p_job, p_for);
  return true;
exception when unique_violation then return false;
end $$;

create or replace function public.expire_stale_orders() returns integer
language plpgsql security definer set search_path = public, internal as $$
declare v integer;
begin
  update public.orders set status = 'expired', cancel_reason = 'not_paid'
   where status = 'awaiting_payment' and expires_at <= internal.app_now();
  get diagnostics v = row_count;
  update public.payments set status = 'expired' where status = 'created' and expires_at <= internal.app_now();
  return v;
end $$;

create or replace function public.send_payment_reminders() returns integer
language plpgsql security definer set search_path = public, internal as $$
declare v integer := 0; r record;
begin
  for r in select * from public.orders where status = 'awaiting_payment' and payment_reminded_at is null
             and created_at <= internal.app_now() - interval '10 minutes' and expires_at > internal.app_now() for update skip locked loop
    perform internal.notify(r.customer_id, 'payment_unfinished', 'Your lunch isn''t booked yet',
      'Tap to finish paying ' || internal.rupees(r.amount) || ' before ' || to_char(r.expires_at at time zone internal.tz(), 'FMHH12:MI AM') || '.', jsonb_build_object('order_id', r.id));
    update public.orders set payment_reminded_at = internal.app_now() where id = r.id;
    v := v + 1;
  end loop;
  return v;
end $$;

create or replace function public.run_cutoff(p_date date) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare v_expired integer; v_orders integer; v_meals integer;
begin
  if not internal.claim_job('cutoff', p_date) then return jsonb_build_object('skipped', true); end if;
  update public.orders set status = 'expired', cancel_reason = 'not_paid_by_cutoff' where date = p_date and status = 'awaiting_payment';
  get diagnostics v_expired = row_count;
  select count(distinct o.id), coalesce(sum(oi.quantity), 0) into v_orders, v_meals
    from public.orders o join public.order_items oi on oi.order_id = o.id where o.date = p_date and o.status = 'confirmed';
  if not internal.is_closed(p_date) and internal.is_published(p_date) then
    perform internal.notify_owners('cutoff_done', 'Orders locked for ' || to_char(p_date, 'FMDay'),
      v_meals || ' meals in ' || v_orders || ' paid orders. ' || v_expired || ' unpaid orders expired (no charge).', jsonb_build_object('date', p_date));
  end if;
  update public.job_runs set result = jsonb_build_object('orders', v_orders, 'meals', v_meals, 'expired', v_expired) where job = 'cutoff' and run_for = p_date;
  return jsonb_build_object('orders', v_orders, 'meals', v_meals, 'expired', v_expired);
end $$;

create or replace function public.send_order_reminders(p_date date) returns integer
language plpgsql security definer set search_path = public, internal as $$
declare v integer;
begin
  if not internal.claim_job('reminder', p_date) then return 0; end if;
  insert into public.notifications (customer_id, type, title, body, data)
  select c.id, 'order_reminder', '⏰ Last call for tomorrow''s lunch',
    'Orders close at ' || to_char((select cutoff_time from public.settings where id), 'FMHH12:MI AM') || '. Pick your meal now!', jsonb_build_object('date', p_date)
  from public.customers c
  where c.role = 'customer'
    and exists (select 1 from public.orders o where o.customer_id = c.id and o.status in ('confirmed', 'delivered', 'resolved') and o.date >= p_date - 14)
    and not exists (select 1 from public.orders o where o.customer_id = c.id and o.date = p_date and o.status in ('confirmed', 'awaiting_payment'));
  get diagnostics v = row_count;
  return v;
end $$;

create or replace function public.request_feedback(p_date date) returns integer
language plpgsql security definer set search_path = public, internal as $$
declare v integer;
begin
  if not internal.claim_job('feedback', p_date) then return 0; end if;
  insert into public.notifications (customer_id, type, title, body, data)
  select o.customer_id, 'feedback_request', 'How was today''s lunch? ⭐', 'Tap to rate it. Chef reads every one.', jsonb_build_object('order_id', o.id)
  from public.orders o where o.date = p_date and o.status = 'delivered' and not exists (select 1 from public.feedback f where f.order_id = o.id);
  get diagnostics v = row_count;
  return v;
end $$;

create or replace function public.run_due_jobs() returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare s public.settings; v_now timestamp := internal.ist_now(); v_today date := internal.ist_now()::date; v_target date; v_out jsonb := '{}';
begin
  select * into s from public.settings where id;
  v_target := internal.next_weekday(v_today);
  v_out := v_out || jsonb_build_object('expired', public.expire_stale_orders(), 'payment_reminders', public.send_payment_reminders());
  if v_now::time >= s.reminder_time and internal.app_now() < internal.cutoff_at(v_target)
     and internal.is_published(v_target) and not internal.is_closed(v_target) then
    v_out := v_out || jsonb_build_object('order_reminders', public.send_order_reminders(v_target));
  end if;
  if internal.app_now() >= internal.cutoff_at(v_target) then
    v_out := v_out || jsonb_build_object('cutoff', public.run_cutoff(v_target));
  end if;
  if extract(isodow from v_today) <= 5 and v_now::time >= s.feedback_time then
    v_out := v_out || jsonb_build_object('feedback_requests', public.request_feedback(v_today));
  end if;
  return v_out;
end $$;

-- =====================================================================
-- Triggers: keep address ranges right when the chef changes the kitchen or charges
-- =====================================================================
create or replace function internal.on_settings_change() returns trigger
language plpgsql security definer set search_path = public, internal as $$
begin
  new.updated_at := now();
  if new.kitchen_lat is distinct from old.kitchen_lat or new.kitchen_lng is distinct from old.kitchen_lng or new.max_delivery_m is distinct from old.max_delivery_m then
    perform set_config('homebite.recheck', 'on', true);
  end if;
  return new;
end $$;

create or replace function internal.after_settings_change() returns trigger
language plpgsql security definer set search_path = public, internal as $$
begin
  if current_setting('homebite.recheck', true) = 'on' then
    perform internal.recheck_addresses(null);
    perform set_config('homebite.recheck', 'off', true);
  end if;
  return null;
end $$;

create trigger settings_before_update before update on public.settings for each row execute function internal.on_settings_change();
create trigger settings_after_update after update on public.settings for each row execute function internal.after_settings_change();

create or replace function internal.after_slabs_change() returns trigger
language plpgsql security definer set search_path = public, internal as $$
begin
  perform internal.recheck_addresses(null);
  return null;
end $$;
create trigger slabs_changed after insert or update or delete on public.delivery_fee_slabs for each statement execute function internal.after_slabs_change();
