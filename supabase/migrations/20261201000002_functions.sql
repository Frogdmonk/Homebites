-- HomeBite · 002 · marketplace business rules (spec.md §21)
-- Every write with a rule goes through these functions; the phone never sets prices, status or payment state.
-- Errors are short snake_case codes (e.g. 'ordering_closed'); the app maps them to friendly text.

-- =====================================================================
-- Time & helpers (internal schema = not callable through the API)
-- =====================================================================
create or replace function internal.app_now() returns timestamptz
language sql stable security definer set search_path = internal, public as $$
  select coalesce((select fake_now from internal.app_clock where id), now())
$$;
create or replace function internal.tz() returns text
language sql stable security definer set search_path = public as $$ select timezone from public.settings where id $$;
create or replace function internal.ist_now() returns timestamp
language sql stable as $$ select internal.app_now() at time zone internal.tz() $$;
create or replace function internal.ist_today() returns date
language sql stable as $$ select (internal.ist_now())::date $$;
create or replace function internal.next_weekday(d date) returns date
language sql immutable as $$ select d + case extract(isodow from d)::int when 5 then 3 when 6 then 2 else 1 end $$;
-- The service date customers are ordering for right now (the next weekday)
create or replace function internal.order_target_date() returns date
language sql stable as $$ select internal.next_weekday(internal.ist_today()) $$;

-- A chef's orders for service date d close at the chef's cutoff time on the evening before (IST)
create or replace function internal.chef_cutoff_at(p_chef uuid, d date) returns timestamptz
language sql stable security definer set search_path = public as $$
  select ((d - 1) + least(c.cutoff_time, s.latest_cutoff_time)) at time zone s.timezone
  from public.chefs c, public.settings s where c.id = p_chef and s.id
$$;
create or replace function internal.platform_cutoff_at(d date) returns timestamptz
language sql stable security definer set search_path = public as $$
  select ((d - 1) + s.latest_cutoff_time) at time zone s.timezone from public.settings s where s.id
$$;
create or replace function internal.is_closed(p_chef uuid, d date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.kitchen_closures where date = d and (chef_id is null or chef_id = p_chef))
$$;
create or replace function internal.is_published(p_chef uuid, d date) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select published from public.menu_days where chef_id = p_chef and date = d), false)
$$;

create or replace function internal.my_customer_id() returns uuid
language sql stable security definer set search_path = public as $$ select id from public.customers where user_id = auth.uid() $$;
create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.customers where user_id = auth.uid() and role = 'owner')
$$;
-- The signed-in chef's id (null if not a chef)
create or replace function internal.my_chef_id() returns uuid
language sql stable security definer set search_path = public as $$
  select c.id from public.customers c join public.chefs ch on ch.id = c.id where c.user_id = auth.uid() and c.role = 'chef'
$$;
create or replace function internal.assert_owner() returns void
language plpgsql stable security definer set search_path = public, internal as $$
begin if not public.is_owner() then raise exception 'owner_only'; end if; end $$;
create or replace function internal.assert_chef() returns uuid
language plpgsql stable security definer set search_path = public, internal as $$
declare v uuid := internal.my_chef_id();
begin if v is null then raise exception 'chef_only'; end if; return v; end $$;

create or replace function internal.jwt_phone() returns text
language sql stable as $$ select nullif(regexp_replace(coalesce(auth.jwt() ->> 'phone', ''), '[^0-9]', '', 'g'), '') $$;

-- Straight-line distance in metres (haversine)
create or replace function internal.distance_m(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns integer language sql immutable as $$
  select round(2 * 6371000 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2))))::int
$$;
create or replace function internal.chef_distance(p_chef uuid, p_lat double precision, p_lng double precision) returns integer
language sql stable security definer set search_path = public, internal as $$
  select internal.distance_m(kitchen_lat, kitchen_lng, p_lat, p_lng) from public.chefs where id = p_chef
$$;
-- A chef's delivery charge for a distance (null = they don't deliver that far)
create or replace function internal.chef_fee(p_chef uuid, dist integer) returns integer
language sql stable security definer set search_path = public as $$
  select f.fee from public.chef_fee_slabs f join public.chefs c on c.id = f.chef_id
  where f.chef_id = p_chef and dist >= f.from_m and dist <= f.to_m and dist <= c.max_delivery_m order by f.from_m limit 1
$$;
create or replace function internal.chef_delivers(p_chef uuid, dist integer) returns boolean
language sql stable security definer set search_path = public, internal as $$
  select dist is not null and internal.chef_fee(p_chef, dist) is not null
     and exists (select 1 from public.chefs where id = p_chef and status = 'live' and dist <= max_delivery_m)
$$;

create or replace function internal.notify(p_to uuid, p_type text, p_title text, p_body text, p_data jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (customer_id, type, title, body, data) values (p_to, p_type, p_title, p_body, coalesce(p_data, '{}'))
$$;
create or replace function internal.notify_owners(p_type text, p_title text, p_body text, p_data jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (customer_id, type, title, body, data)
  select id, p_type, p_title, p_body, coalesce(p_data, '{}') from public.customers where role = 'owner'
$$;
create or replace function internal.rupees(p integer) returns text
language sql immutable as $$ select '₹' || case when p % 100 = 0 then (p / 100)::text else to_char(p / 100.0, 'FM999999990.00') end $$;

-- Money: one payment per checkout; an order "owns" its amount once its checkout is paid.
create or replace function internal.paid_total(p_order uuid) returns integer
language sql stable security definer set search_path = public as $$
  select case when o.order_type = 'paid' and c.status = 'paid' then o.amount else 0 end
  from public.orders o left join public.checkouts c on c.id = o.checkout_id where o.id = p_order
$$;
create or replace function internal.refunded_total(p_order uuid) returns integer
language sql stable security definer set search_path = public as $$
  select coalesce(sum(amount), 0)::int from public.refunds where order_id = p_order and status in ('pending_review', 'requested', 'processed')
$$;
create or replace function internal.last_paid_payment(p_order uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select p.id from public.payments p join public.orders o on o.checkout_id = p.checkout_id
  where o.id = p_order and p.status = 'paid' order by p.paid_at desc nulls last limit 1
$$;

-- Cancel a paid/free order and refund what's left of it (cancel, closures, menu changes)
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
  if o.order_type = 'free_meal' then delete from public.free_meals where order_id = p_order; return 0; end if;
  v_amt := internal.paid_total(p_order) - internal.refunded_total(p_order);
  if v_amt > 0 then
    insert into public.refunds (order_id, payment_id, amount, reason, status) values (p_order, internal.last_paid_payment(p_order), v_amt, p_reason, 'requested');
  end if;
  return greatest(v_amt, 0);
end $$;

-- Public chef card (never includes the kitchen pin)
create or replace function internal.chef_card(p_chef uuid) returns jsonb
language sql stable security definer set search_path = public, internal as $$
  select jsonb_build_object('id', ch.id, 'kitchen_name', ch.kitchen_name, 'name', c.name, 'photo_url', ch.photo_url, 'bio', ch.bio,
    'area_name', ch.area_name, 'offers_free_meal', ch.offers_free_meal, 'status', ch.status,
    'rating', (select round(avg(r.rating)::numeric, 1) from public.reviews r where r.chef_id = ch.id),
    'reviews', (select count(*) from public.reviews r where r.chef_id = ch.id),
    'since', ch.created_at)
  from public.chefs ch join public.customers c on c.id = ch.id where ch.id = p_chef
$$;

-- Public cards for a set of chefs (order lists, receipts): name, photo, note, rating — never the kitchen pin.
create or replace function public.chef_cards(p_ids uuid[]) returns jsonb
language sql stable security definer set search_path = public, internal as $$
  select coalesce(jsonb_object_agg(x.id, internal.chef_card(x.id)), '{}') from (select distinct unnest(p_ids) as id) x
  where exists (select 1 from public.chefs c where c.id = x.id)
$$;

-- =====================================================================
-- Settings, profiles, sign-up
-- =====================================================================
create or replace function public.get_public_settings() returns jsonb
language sql stable security definer set search_path = public, internal as $$
  select jsonb_build_object(
    'platform_name', s.platform_name, 'payment_window_minutes', s.payment_window_minutes,
    'latest_cutoff_time', s.latest_cutoff_time, 'cutoff_time', s.latest_cutoff_time, 'reminder_time', s.reminder_time, 'feedback_time', s.feedback_time,
    'area_lat', s.area_lat, 'area_lng', s.area_lng, 'whatsapp_number', s.support_whatsapp,
    'order_date', internal.order_target_date(), 'cutoff_at', internal.platform_cutoff_at(internal.order_target_date()),
    'server_now', internal.app_now(), 'today', internal.ist_today(),
    'order_date_closed', exists (select 1 from public.kitchen_closures k where k.chef_id is null and k.date = internal.order_target_date()),
    'lunch_windows', coalesce((select jsonb_agg(jsonb_build_object('label', w.label, 'start', to_char(w.start_time, 'HH24:MI'), 'end', to_char(w.end_time, 'HH24:MI')) order by w.sort, w.start_time) from public.lunch_windows w), '[]'))
  from public.settings s where s.id
$$;

create or replace function internal.profile_json(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', c.id, 'code', c.code, 'name', c.name, 'nickname', c.nickname, 'phone', c.phone, 'role', c.role,
    'photo_url', c.photo_url, 'usual_meal', c.usual_meal, 'preferred_window_start', to_char(c.preferred_window_start, 'HH24:MI'),
    'default_address_id', c.default_address_id, 'created_at', c.created_at,
    'chef', (select jsonb_build_object('kitchen_name', ch.kitchen_name, 'status', ch.status, 'photo_url', ch.photo_url) from public.chefs ch where ch.id = c.id))
  from public.customers c where c.id = p_id
$$;

-- After every sign-in: link a pre-created profile by verified phone; null = still needs to sign up.
create or replace function public.claim_profile() returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare v_id uuid; v_phone text := internal.jwt_phone();
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  select id into v_id from public.customers where user_id = auth.uid();
  if v_id is null and v_phone is not null then
    update public.customers set user_id = auth.uid(), updated_at = now() where phone = v_phone and user_id is null returning id into v_id;
  end if;
  return case when v_id is null then null else internal.profile_json(v_id) end;
end $$;

create or replace function public.register_customer(p_name text, p_usual_meal public.meal_category default 'veg', p_window_start time default null)
returns jsonb language plpgsql security definer set search_path = public, internal as $$
declare v_id uuid; v_phone text := internal.jwt_phone();
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if v_phone is null then raise exception 'no_phone'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'name_required'; end if;
  if exists (select 1 from public.customers where user_id = auth.uid()) then raise exception 'already_registered'; end if;
  insert into public.customers (user_id, name, phone, usual_meal, preferred_window_start)
  values (auth.uid(), trim(p_name), v_phone, coalesce(p_usual_meal, 'veg'), p_window_start)
  on conflict (phone) do update set user_id = excluded.user_id where public.customers.user_id is null
  returning id into v_id;
  if v_id is null then raise exception 'phone_in_use'; end if;
  perform internal.notify(v_id, 'welcome', 'Welcome to HomeBite! 🍱',
    'Hi ' || split_part(trim(p_name), ' ', 1) || '! Home chefs near you cook fresh lunch every weekday. Pin your location to see them.');
  return internal.profile_json(v_id);
end $$;

-- Chef sign-up (Kutti's chef onboarding). Live immediately (owner decision 1 Dec 2026).
-- p_delivery_fee: one flat charge for the whole range to start; bands can be refined later in Settings.
create or replace function public.register_chef(
  p_name text, p_kitchen_name text, p_bio text, p_photo_url text,
  p_lat double precision, p_lng double precision, p_address text, p_area text,
  p_max_delivery_m integer, p_delivery_fee integer, p_cutoff_time time,
  p_offers_free_meal boolean, p_upi_id text, p_fssai text default null)
returns jsonb language plpgsql security definer set search_path = public, internal as $$
declare v_id uuid; v_phone text := internal.jwt_phone(); s public.settings;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if v_phone is null then raise exception 'no_phone'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'name_required'; end if;
  if coalesce(trim(p_kitchen_name), '') = '' then raise exception 'kitchen_name_required'; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then raise exception 'bad_location'; end if;
  if exists (select 1 from public.customers where user_id = auth.uid()) then raise exception 'already_registered'; end if;
  select * into s from public.settings where id;
  if p_max_delivery_m is null or p_max_delivery_m < 500 or p_max_delivery_m > s.max_chef_distance_m then raise exception 'bad_distance'; end if;
  if p_delivery_fee is null or p_delivery_fee < 0 or p_delivery_fee > 20000 then raise exception 'bad_fee'; end if;
  if p_cutoff_time is null or p_cutoff_time > s.latest_cutoff_time or p_cutoff_time < '12:00' then raise exception 'bad_cutoff'; end if;

  insert into public.customers (user_id, code, role, name, phone, photo_url)
  values (auth.uid(), 'CH' || lpad(nextval('public.chef_code_seq')::text, 3, '0'), 'chef', trim(p_name), v_phone, p_photo_url)
  returning id into v_id;
  insert into public.chefs (id, kitchen_name, bio, photo_url, area_name, kitchen_lat, kitchen_lng, kitchen_address, max_delivery_m, cutoff_time, offers_free_meal, upi_id, fssai_number)
  values (v_id, trim(p_kitchen_name), nullif(trim(p_bio), ''), p_photo_url, nullif(trim(p_area), ''), p_lat, p_lng, p_address, p_max_delivery_m, p_cutoff_time,
          coalesce(p_offers_free_meal, false), nullif(trim(p_upi_id), ''), nullif(trim(p_fssai), ''));
  insert into public.chef_fee_slabs (chef_id, from_m, to_m, fee) values (v_id, 0, p_max_delivery_m, p_delivery_fee);
  insert into public.delivery_slots (chef_id, label, start_time, end_time, sort) select v_id, label, start_time, end_time, sort from public.lunch_windows;
  perform internal.notify(v_id, 'welcome_chef', 'Welcome to HomeBite, Chef! 👩‍🍳',
    'Your kitchen is live. Add your dishes and publish tomorrow''s menu before ' || to_char(p_cutoff_time, 'FMHH12:MI AM') || '.');
  perform internal.notify_owners('new_chef', 'New chef: ' || trim(p_kitchen_name), trim(p_name) || ' joined from ' || coalesce(nullif(trim(p_area), ''), 'your area') || '.', jsonb_build_object('chef_id', v_id));
  return internal.profile_json(v_id);
end $$;

create or replace function public.update_my_profile(p_name text default null, p_nickname text default null, p_window_start time default null,
  p_usual_meal public.meal_category default null, p_photo_url text default null)
returns jsonb language plpgsql security definer set search_path = public, internal as $$
declare v_id uuid := internal.my_customer_id();
begin
  if v_id is null then raise exception 'not_registered'; end if;
  update public.customers set
    name = coalesce(nullif(trim(p_name), ''), name),
    nickname = case when p_nickname is null then nickname else nullif(trim(p_nickname), '') end,
    preferred_window_start = coalesce(p_window_start, preferred_window_start),
    usual_meal = coalesce(p_usual_meal, usual_meal),
    photo_url = case when p_photo_url is null then photo_url else nullif(p_photo_url, '') end,
    updated_at = now()
  where id = v_id;
  return internal.profile_json(v_id);
end $$;

-- =====================================================================
-- Addresses & what's nearby (customers)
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
  if p_make_default then update public.customers set default_address_id = v_id, updated_at = now() where id = v_cid; end if;
  select * into a from public.addresses where id = v_id;
  return to_jsonb(a) || jsonb_build_object('chefs_nearby', (select count(*) from public.chefs c where internal.chef_delivers(c.id, internal.distance_m(c.kitchen_lat, c.kitchen_lng, a.lat, a.lng))));
end $$;

create or replace function public.delete_address(p_address_id uuid) returns void
language plpgsql security definer set search_path = public, internal as $$
declare v_cid uuid := internal.my_customer_id();
begin
  update public.addresses set is_deleted = true where id = p_address_id and customer_id = v_cid;
  if not found then raise exception 'address_not_found'; end if;
  update public.customers set default_address_id = null where id = v_cid and default_address_id = p_address_id;
end $$;

-- Map preview for a dragged pin: how many chefs deliver here (no kitchen locations revealed).
create or replace function public.preview_location(p_lat double precision, p_lng double precision) returns jsonb
language plpgsql stable security definer set search_path = public, internal as $$
declare v_n integer; v_near integer;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then raise exception 'bad_location'; end if;
  select count(*), min(d) into v_n, v_near from (
    select internal.distance_m(c.kitchen_lat, c.kitchen_lng, p_lat, p_lng) d, c.id from public.chefs c where c.status = 'live') x
  where internal.chef_delivers(x.id, x.d);
  return jsonb_build_object('chefs_nearby', v_n, 'in_range', v_n > 0, 'nearest_m', case when v_near is null then null else round(v_near / 100.0) * 100 end);
end $$;

-- Distance of each of my addresses to the nearest delivering chef (for the address list)
create or replace function public.my_addresses() returns jsonb
language sql stable security definer set search_path = public, internal as $$
  select coalesce(jsonb_agg(to_jsonb(a) || jsonb_build_object(
    'chefs_nearby', (select count(*) from public.chefs c where internal.chef_delivers(c.id, internal.distance_m(c.kitchen_lat, c.kitchen_lng, a.lat, a.lng))),
    'in_range', exists (select 1 from public.chefs c where internal.chef_delivers(c.id, internal.distance_m(c.kitchen_lat, c.kitchen_lng, a.lat, a.lng))))
    order by a.created_at), '[]')
  from public.addresses a where a.customer_id = internal.my_customer_id() and not a.is_deleted
$$;

-- Tomorrow's food near an address: every live chef that delivers there, nearest first, with their published dishes.
create or replace function public.browse_menu(p_address_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, internal as $$
declare v_cid uuid := internal.my_customer_id(); a public.addresses; d date := internal.order_target_date(); v jsonb;
begin
  if v_cid is null then raise exception 'not_registered'; end if;
  select * into a from public.addresses where id = p_address_id and customer_id = v_cid and not is_deleted;
  if a.id is null then raise exception 'address_not_found'; end if;
  with near as (
    select c.id, internal.distance_m(c.kitchen_lat, c.kitchen_lng, a.lat, a.lng) as dist from public.chefs c where c.status = 'live'
  ), ok as (
    select n.id, n.dist, internal.chef_fee(n.id, n.dist) as fee from near n where internal.chef_delivers(n.id, n.dist)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'chef', internal.chef_card(ok.id),
      'distance_m', round(ok.dist / 100.0) * 100, 'delivery_fee', ok.fee,
      'cutoff_at', internal.chef_cutoff_at(ok.id, d), 'closed', internal.is_closed(ok.id, d),
      'open', internal.is_published(ok.id, d) and not internal.is_closed(ok.id, d) and internal.app_now() < internal.chef_cutoff_at(ok.id, d),
      'max_meals', (select max_meals_per_order from public.chefs where id = ok.id),
      'free_meal_left', (select ch.offers_free_meal and (select count(*) from public.free_meals f where f.chef_id = ch.id and f.date = d) < ch.free_meal_daily_cap from public.chefs ch where ch.id = ok.id),
      'items', coalesce((select jsonb_agg(jsonb_build_object(
          'id', mi.id, 'is_special', mi.is_special, 'free_meal_ok', mi.free_meal_ok,
          'price', ds.price + mi.extra_price,
          'dish', jsonb_build_object('id', ds.id, 'name', ds.name, 'category', ds.category, 'dish_type', ds.dish_type, 'sides', ds.sides,
                                     'description', ds.description, 'photo_url', ds.photo_url, 'kcal_approx', ds.kcal_approx, 'spice', ds.spice, 'allergens', ds.allergens),
          'rating', (select round(avg(r.rating)::numeric, 1) from public.reviews r where r.dish_id = ds.id),
          'reviews', (select count(*) from public.reviews r where r.dish_id = ds.id))
          order by mi.is_special desc, ds.category desc, ds.name)
        from public.menu_items mi join public.dishes ds on ds.id = mi.dish_id
        where mi.chef_id = ok.id and mi.menu_date = d and mi.removed_at is null and ds.is_active and internal.is_published(ok.id, d)), '[]'))
    order by ok.dist), '[]') into v
  from ok;
  return jsonb_build_object('date', d, 'server_now', internal.app_now(), 'chefs', v);
end $$;

-- One dish: details, the chef who cooks it, and its verified reviews (reviewer first name + photo only).
create or replace function public.dish_detail(p_menu_item_id uuid) returns jsonb
language sql stable security definer set search_path = public, internal as $$
  select jsonb_build_object(
    'menu_item', jsonb_build_object('id', mi.id, 'menu_date', mi.menu_date, 'is_special', mi.is_special, 'free_meal_ok', mi.free_meal_ok, 'price', ds.price + mi.extra_price),
    'dish', to_jsonb(ds) - 'chef_id',
    'chef', internal.chef_card(mi.chef_id),
    'rating', (select round(avg(r.rating)::numeric, 1) from public.reviews r where r.dish_id = ds.id),
    'review_count', (select count(*) from public.reviews r where r.dish_id = ds.id),
    'reviews', coalesce((select jsonb_agg(x order by x.created_at desc) from (
        select r.id, r.rating, r.comment, r.created_at, split_part(c.name, ' ', 1) as name, c.photo_url
        from public.reviews r join public.customers c on c.id = r.customer_id where r.dish_id = ds.id order by r.created_at desc limit 30) x), '[]'))
  from public.menu_items mi join public.dishes ds on ds.id = mi.dish_id where mi.id = p_menu_item_id
$$;

-- =====================================================================
-- Checkout: price (shared by quote + place), one order per chef
-- p_items: [{"menu_item_id": "...", "quantity": 2}, ...]
-- =====================================================================
create or replace function internal.price_checkout(p_customer uuid, p_items jsonb, p_address_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, internal as $$
declare d date := internal.order_target_date(); a public.addresses; v_bad integer; g record; ch public.chefs; v_dist integer; v_fee integer;
        v_groups jsonb := '[]'; v_items integer := 0; v_fees integer := 0; v_meals integer := 0;
begin
  select * into a from public.addresses where id = p_address_id and customer_id = p_customer and not is_deleted;
  if a.id is null then raise exception 'address_not_found'; end if;
  if exists (select 1 from public.kitchen_closures where chef_id is null and date = d) then raise exception 'kitchen_closed'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'cart_empty'; end if;
  select count(*) into v_bad from jsonb_array_elements(p_items) e
   where (e ->> 'quantity') is null or (e ->> 'quantity') !~ '^[0-9]+$' or (e ->> 'quantity')::int < 1 or (e ->> 'menu_item_id') is null;
  if v_bad > 0 then raise exception 'bad_quantity'; end if;
  select count(*) into v_bad
  from (select distinct (e ->> 'menu_item_id')::uuid id from jsonb_array_elements(p_items) e) r
  left join public.menu_items mi on mi.id = r.id left join public.dishes ds on ds.id = mi.dish_id
  where not coalesce(mi.menu_date = d and mi.removed_at is null and ds.is_active, false);
  if v_bad > 0 then raise exception 'item_not_on_menu'; end if;

  for g in
    with req as (select (e ->> 'menu_item_id')::uuid as menu_item_id, sum((e ->> 'quantity')::int)::int as quantity from jsonb_array_elements(p_items) e group by 1),
    lines as (select r.menu_item_id, mi.chef_id, ds.id dish_id, ds.name dish_name, ds.dish_type, ds.category, r.quantity, ds.price + mi.extra_price as unit_price
              from req r join public.menu_items mi on mi.id = r.menu_item_id join public.dishes ds on ds.id = mi.dish_id)
    select l.chef_id, sum(l.quantity)::int as meals, sum(l.quantity * l.unit_price)::int as items_total,
           jsonb_agg(jsonb_build_object('menu_item_id', l.menu_item_id, 'dish_id', l.dish_id, 'dish_name', l.dish_name, 'dish_type', l.dish_type,
             'category', l.category, 'quantity', l.quantity, 'unit_price', l.unit_price, 'line_total', l.quantity * l.unit_price) order by l.dish_name) as items
    from lines l group by l.chef_id
  loop
    select * into ch from public.chefs where id = g.chef_id;
    if ch.status <> 'live' then raise exception 'chef_unavailable'; end if;
    if internal.is_closed(ch.id, d) then raise exception 'kitchen_closed'; end if;
    if not internal.is_published(ch.id, d) then raise exception 'menu_not_published'; end if;
    if internal.app_now() >= internal.chef_cutoff_at(ch.id, d) then raise exception 'ordering_closed'; end if;
    if g.meals > ch.max_meals_per_order then raise exception 'too_many_meals'; end if;
    v_dist := internal.distance_m(ch.kitchen_lat, ch.kitchen_lng, a.lat, a.lng);
    if not internal.chef_delivers(ch.id, v_dist) then raise exception 'address_out_of_range'; end if;
    v_fee := internal.chef_fee(ch.id, v_dist);
    v_groups := v_groups || jsonb_build_array(jsonb_build_object('chef_id', ch.id, 'kitchen_name', ch.kitchen_name, 'meals', g.meals,
      'items', g.items, 'items_total', g.items_total, 'delivery_fee', v_fee, 'amount', g.items_total + v_fee, 'distance_m', v_dist,
      'cutoff_at', internal.chef_cutoff_at(ch.id, d)));
    v_items := v_items + g.items_total; v_fees := v_fees + v_fee; v_meals := v_meals + g.meals;
  end loop;
  return jsonb_build_object('date', d, 'groups', v_groups, 'meals', v_meals, 'items_total', v_items,
    'delivery_total', v_fees, 'amount', v_items + v_fees, 'address_id', a.id);
end $$;

create or replace function public.quote_checkout(p_items jsonb, p_address_id uuid) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare v_cid uuid := internal.my_customer_id();
begin
  if v_cid is null then raise exception 'not_registered'; end if;
  return internal.price_checkout(v_cid, p_items, p_address_id);
end $$;

-- Slot for a chef: the one starting at the customer's chosen time, else their first active slot.
create or replace function internal.pick_slot(p_chef uuid, p_start time) returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.delivery_slots where chef_id = p_chef and is_active
  order by (start_time = p_start) desc, abs(extract(epoch from (start_time - coalesce(p_start, start_time)))), sort, start_time limit 1
$$;

create or replace function public.place_checkout(p_items jsonb, p_address_id uuid, p_window_start time default null) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare v_cid uuid := internal.my_customer_id(); q jsonb; s public.settings; a public.addresses; v_co uuid; v_open integer; g jsonb;
        v_slot uuid; v_order uuid; v_orders jsonb := '[]'; v_snap jsonb; v_start time;
begin
  if v_cid is null then raise exception 'not_registered'; end if;
  q := internal.price_checkout(v_cid, p_items, p_address_id);
  select * into s from public.settings where id;
  select * into a from public.addresses where id = p_address_id;
  select count(*) into v_open from public.checkouts where customer_id = v_cid and date = (q ->> 'date')::date and status = 'awaiting_payment';
  if v_open >= 3 then raise exception 'too_many_unpaid_orders'; end if;
  v_start := coalesce(p_window_start, (select preferred_window_start from public.customers where id = v_cid));
  v_snap := jsonb_build_object('label', a.label, 'formatted_address', a.formatted_address, 'flat_floor', a.flat_floor, 'building', a.building,
                               'landmark', a.landmark, 'instructions', a.instructions, 'lat', a.lat, 'lng', a.lng);
  insert into public.checkouts (customer_id, date, address_id, address_snapshot, items_total, delivery_total, amount, expires_at)
  values (v_cid, (q ->> 'date')::date, a.id, v_snap, (q ->> 'items_total')::int, (q ->> 'delivery_total')::int, (q ->> 'amount')::int,
          least(internal.app_now() + make_interval(mins => s.payment_window_minutes),
                (select min((x ->> 'cutoff_at')::timestamptz) from jsonb_array_elements(q -> 'groups') x)))
  returning id into v_co;
  for g in select * from jsonb_array_elements(q -> 'groups') loop
    v_slot := internal.pick_slot((g ->> 'chef_id')::uuid, v_start);
    if v_slot is null then raise exception 'no_delivery_slot'; end if;
    insert into public.orders (checkout_id, chef_id, customer_id, date, order_type, address_id, address_snapshot, distance_m, slot_id, slot_label,
                               items_total, delivery_fee, amount, commission_bps, status, expires_at)
    values (v_co, (g ->> 'chef_id')::uuid, v_cid, (q ->> 'date')::date, 'paid', a.id, v_snap, (g ->> 'distance_m')::int, v_slot,
            (select label from public.delivery_slots where id = v_slot), (g ->> 'items_total')::int, (g ->> 'delivery_fee')::int, (g ->> 'amount')::int,
            s.commission_bps, 'awaiting_payment', (select expires_at from public.checkouts where id = v_co))
    returning id into v_order;
    insert into public.order_items (order_id, menu_item_id, dish_id, dish_name, dish_type, category, quantity, unit_price)
    select v_order, (i ->> 'menu_item_id')::uuid, (i ->> 'dish_id')::uuid, i ->> 'dish_name', (i ->> 'dish_type')::public.dish_type,
           (i ->> 'category')::public.meal_category, (i ->> 'quantity')::int, (i ->> 'unit_price')::int
    from jsonb_array_elements(g -> 'items') i;
    v_orders := v_orders || jsonb_build_array(jsonb_build_object('order_id', v_order, 'chef_id', g ->> 'chef_id'));
  end loop;
  return q || jsonb_build_object('checkout_id', v_co, 'orders', v_orders, 'expires_at', (select expires_at from public.checkouts where id = v_co));
end $$;

-- Cancel: unpaid → the whole checkout is dropped; paid → this chef's order only, refunded in full (before their cutoff).
create or replace function public.cancel_order(p_order_id uuid) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare v_cid uuid := internal.my_customer_id(); o public.orders; v_refund integer := 0;
begin
  select * into o from public.orders where id = p_order_id and customer_id = v_cid for update;
  if o.id is null then raise exception 'order_not_found'; end if;
  if o.status not in ('awaiting_payment', 'confirmed') then raise exception 'cannot_cancel'; end if;
  if o.status = 'awaiting_payment' then
    update public.orders set status = 'cancelled', cancelled_at = internal.app_now(), cancel_reason = 'customer'
     where checkout_id = o.checkout_id and status = 'awaiting_payment';
    update public.checkouts set status = 'cancelled' where id = o.checkout_id and status = 'awaiting_payment';
    update public.payments set status = 'expired' where checkout_id = o.checkout_id and status = 'created';
    return jsonb_build_object('order_id', o.id, 'refund_amount', 0, 'checkout_cancelled', true);
  end if;
  if internal.app_now() >= internal.chef_cutoff_at(o.chef_id, o.date) then raise exception 'cancel_window_closed'; end if;
  if o.order_type = 'free_meal' then raise exception 'cannot_cancel'; end if;
  v_refund := internal.cancel_and_refund(o.id, 'customer_cancel', 'customer');
  perform internal.notify(v_cid, 'order_cancelled', 'Order cancelled',
    case when v_refund > 0 then 'Order ' || o.number || ' is cancelled. Your ' || internal.rupees(v_refund) || ' refund is on the way 💸' else 'Order ' || o.number || ' is cancelled.' end,
    jsonb_build_object('order_id', o.id));
  perform internal.notify(o.chef_id, 'order_cancelled', 'Order ' || o.number || ' cancelled', 'The customer cancelled before your cutoff.', jsonb_build_object('order_id', o.id));
  return jsonb_build_object('order_id', o.id, 'refund_amount', v_refund);
end $$;

-- Free first meal: one ever per customer, from a chef who offers it, using a dish they marked eligible.
create or replace function public.claim_free_meal(p_menu_item_id uuid, p_address_id uuid, p_window_start time default null) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare v_cid uuid := internal.my_customer_id(); q jsonb; g jsonb; d date; mi public.menu_items; ch public.chefs; a public.addresses; v_slot uuid; v_order uuid;
begin
  if v_cid is null then raise exception 'not_registered'; end if;
  if exists (select 1 from public.free_meals where customer_id = v_cid) then raise exception 'free_meal_used'; end if;
  select * into mi from public.menu_items where id = p_menu_item_id;
  select * into ch from public.chefs where id = mi.chef_id;
  if mi.id is null or not mi.free_meal_ok or not coalesce(ch.offers_free_meal, false) then raise exception 'not_free_meal_dish'; end if;
  q := internal.price_checkout(v_cid, jsonb_build_array(jsonb_build_object('menu_item_id', p_menu_item_id, 'quantity', 1)), p_address_id);
  d := (q ->> 'date')::date; g := q -> 'groups' -> 0;
  perform pg_advisory_xact_lock(hashtext('free_meal:' || ch.id::text || d::text));
  if (select count(*) from public.free_meals where chef_id = ch.id and date = d) >= ch.free_meal_daily_cap then raise exception 'free_meals_full'; end if;
  select * into a from public.addresses where id = p_address_id;
  v_slot := internal.pick_slot(ch.id, coalesce(p_window_start, (select preferred_window_start from public.customers where id = v_cid)));
  insert into public.orders (chef_id, customer_id, date, order_type, address_id, address_snapshot, distance_m, slot_id, slot_label, items_total, delivery_fee, amount, status, confirmed_at)
  values (ch.id, v_cid, d, 'free_meal', a.id,
          jsonb_build_object('label', a.label, 'formatted_address', a.formatted_address, 'flat_floor', a.flat_floor, 'building', a.building,
                             'landmark', a.landmark, 'instructions', a.instructions, 'lat', a.lat, 'lng', a.lng),
          (g ->> 'distance_m')::int, v_slot, (select label from public.delivery_slots where id = v_slot), 0, 0, 0, 'confirmed', internal.app_now())
  returning id into v_order;
  insert into public.order_items (order_id, menu_item_id, dish_id, dish_name, dish_type, category, quantity, unit_price)
  select v_order, (i ->> 'menu_item_id')::uuid, (i ->> 'dish_id')::uuid, i ->> 'dish_name', (i ->> 'dish_type')::public.dish_type,
         (i ->> 'category')::public.meal_category, 1, 0 from jsonb_array_elements(g -> 'items') i;
  insert into public.free_meals (customer_id, order_id, chef_id, date) values (v_cid, v_order, ch.id, d);
  perform internal.notify(v_cid, 'free_meal', 'Your free lunch is booked! 🎁',
    ch.kitchen_name || ' is cooking your free homemade meal for ' || to_char(d, 'FMDay DD Mon') || '.', jsonb_build_object('order_id', v_order));
  perform internal.notify(ch.id, 'new_order', 'New free first meal 🎁', 'A new customer chose your dish for their free first meal.', jsonb_build_object('order_id', v_order));
  return jsonb_build_object('order_id', v_order, 'date', d);
end $$;

create or replace function public.report_not_received(p_order_id uuid, p_note text default null) returns void
language plpgsql security definer set search_path = public, internal as $$
declare v_cid uuid := internal.my_customer_id(); o public.orders;
begin
  select * into o from public.orders where id = p_order_id and customer_id = v_cid for update;
  if o.id is null then raise exception 'order_not_found'; end if;
  if o.status <> 'delivered' then raise exception 'cannot_report'; end if;
  if o.date <> internal.ist_today() or internal.ist_now()::time >= (select feedback_time from public.settings where id) then raise exception 'report_window_closed'; end if;
  update public.orders set status = 'delivery_issue', issue_reported_by = 'customer', issue_reported_at = internal.app_now(), issue_note = p_note where id = o.id;
  if o.amount > 0 and internal.paid_total(o.id) - internal.refunded_total(o.id) > 0 then
    insert into public.refunds (order_id, payment_id, amount, reason, status)
    values (o.id, internal.last_paid_payment(o.id), internal.paid_total(o.id) - internal.refunded_total(o.id), 'delivery_issue', 'pending_review');
  end if;
  perform internal.notify(v_cid, 'delivery_issue', 'We''re checking what happened', 'So sorry about today''s lunch 😔 We''re checking and will sort it out today.', jsonb_build_object('order_id', o.id));
  perform internal.notify(o.chef_id, 'delivery_issue', 'Not received: ' || o.number,
    (select name from public.customers where id = v_cid) || ' says the lunch didn''t arrive. Please check and decide the refund.', jsonb_build_object('order_id', o.id));
end $$;

-- Verified review: only the customer who received this dish line, once.
create or replace function public.submit_review(p_order_item_id uuid, p_rating integer, p_comment text default null) returns void
language plpgsql security definer set search_path = public, internal as $$
declare v_cid uuid := internal.my_customer_id(); oi public.order_items; o public.orders;
begin
  select * into oi from public.order_items where id = p_order_item_id;
  select * into o from public.orders where id = oi.order_id;
  if o.id is null or o.customer_id is distinct from v_cid then raise exception 'order_not_found'; end if;
  if o.status not in ('delivered', 'resolved') then raise exception 'not_delivered_yet'; end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'bad_rating'; end if;
  insert into public.reviews (order_item_id, order_id, dish_id, chef_id, customer_id, rating, comment)
  values (oi.id, o.id, oi.dish_id, o.chef_id, v_cid, p_rating, nullif(trim(p_comment), ''))
  on conflict (order_item_id) do nothing;
  if not found then raise exception 'already_rated'; end if;
  perform internal.notify(o.chef_id, 'new_review', 'New ' || p_rating || '★ review', oi.dish_name || coalesce(': “' || left(nullif(trim(p_comment), ''), 80) || '”', ''), jsonb_build_object('dish_id', oi.dish_id));
end $$;

create or replace function public.mark_notifications_read(p_ids uuid[] default null) returns void
language sql security definer set search_path = public, internal as $$
  update public.notifications set read_at = internal.app_now()
  where customer_id = internal.my_customer_id() and read_at is null and (p_ids is null or id = any (p_ids))
$$;

create or replace function public.my_insights() returns jsonb
language plpgsql stable security definer set search_path = public, internal as $$
declare v_cid uuid := internal.my_customer_id(); v_lunches integer; v_fav text; v_streak integer := 0; d date;
begin
  if v_cid is null then raise exception 'not_registered'; end if;
  select coalesce(sum(oi.quantity), 0) into v_lunches from public.orders o join public.order_items oi on oi.order_id = o.id
   where o.customer_id = v_cid and o.status in ('delivered', 'resolved');
  select oi.dish_name into v_fav from public.orders o join public.order_items oi on oi.order_id = o.id
   where o.customer_id = v_cid and o.status in ('delivered', 'resolved') group by oi.dish_name order by sum(oi.quantity) desc, max(o.date) desc limit 1;
  d := internal.ist_today();
  if not exists (select 1 from public.orders where customer_id = v_cid and date = d and status in ('delivered', 'resolved')) then d := d - 1; end if;
  loop
    exit when v_streak > 365;
    if extract(isodow from d) > 5 then d := d - 1; continue; end if;
    exit when not exists (select 1 from public.orders where customer_id = v_cid and date = d and status in ('delivered', 'resolved'));
    v_streak := v_streak + 1; d := d - 1;
  end loop;
  return jsonb_build_object('lunches', v_lunches, 'streak_days', v_streak, 'favourite_dish', v_fav,
    'member_since', (select created_at from public.customers where id = v_cid),
    'to_review', (select count(*) from public.order_items oi join public.orders o on o.id = oi.order_id
                  where o.customer_id = v_cid and o.status in ('delivered', 'resolved') and not exists (select 1 from public.reviews r where r.order_item_id = oi.id)));
end $$;

-- =====================================================================
-- Chef: kitchen, dishes, menus, orders, money
-- =====================================================================
create or replace function public.chef_me() returns jsonb
language sql stable security definer set search_path = public, internal as $$
  select to_jsonb(ch) || jsonb_build_object('name', c.name, 'code', c.code, 'phone', c.phone,
    'fee_slabs', coalesce((select jsonb_agg(to_jsonb(f) order by f.from_m) from public.chef_fee_slabs f where f.chef_id = ch.id), '[]'),
    'slots', coalesce((select jsonb_agg(to_jsonb(sl) order by sl.sort, sl.start_time) from public.delivery_slots sl where sl.chef_id = ch.id), '[]'),
    'rating', (select round(avg(r.rating)::numeric, 1) from public.reviews r where r.chef_id = ch.id),
    'reviews', (select count(*) from public.reviews r where r.chef_id = ch.id))
  from public.chefs ch join public.customers c on c.id = ch.id where ch.id = internal.my_chef_id()
$$;

create or replace function public.chef_update_kitchen(p_kitchen_name text default null, p_bio text default null, p_photo_url text default null,
  p_area text default null, p_lat double precision default null, p_lng double precision default null, p_address text default null,
  p_max_delivery_m integer default null, p_cutoff_time time default null, p_max_meals integer default null,
  p_offers_free_meal boolean default null, p_free_meal_cap integer default null, p_upi_id text default null, p_fssai text default null)
returns jsonb language plpgsql security definer set search_path = public, internal as $$
declare v_chef uuid := internal.assert_chef(); s public.settings;
begin
  select * into s from public.settings where id;
  if p_cutoff_time is not null and (p_cutoff_time > s.latest_cutoff_time or p_cutoff_time < '12:00') then raise exception 'bad_cutoff'; end if;
  if p_max_delivery_m is not null and (p_max_delivery_m < 500 or p_max_delivery_m > s.max_chef_distance_m) then raise exception 'bad_distance'; end if;
  if (p_lat is null) <> (p_lng is null) then raise exception 'bad_location'; end if;
  update public.chefs set
    kitchen_name = coalesce(nullif(trim(p_kitchen_name), ''), kitchen_name),
    bio = case when p_bio is null then bio else nullif(trim(p_bio), '') end,
    photo_url = case when p_photo_url is null then photo_url else nullif(p_photo_url, '') end,
    area_name = coalesce(nullif(trim(p_area), ''), area_name),
    kitchen_lat = coalesce(p_lat, kitchen_lat), kitchen_lng = coalesce(p_lng, kitchen_lng), kitchen_address = coalesce(p_address, kitchen_address),
    max_delivery_m = coalesce(p_max_delivery_m, max_delivery_m), cutoff_time = coalesce(p_cutoff_time, cutoff_time),
    max_meals_per_order = coalesce(p_max_meals, max_meals_per_order), offers_free_meal = coalesce(p_offers_free_meal, offers_free_meal),
    free_meal_daily_cap = coalesce(p_free_meal_cap, free_meal_daily_cap),
    upi_id = case when p_upi_id is null then upi_id else nullif(trim(p_upi_id), '') end,
    fssai_number = case when p_fssai is null then fssai_number else nullif(trim(p_fssai), '') end,
    updated_at = now()
  where id = v_chef;
  if p_photo_url is not null then update public.customers set photo_url = nullif(p_photo_url, '') where id = v_chef; end if;
  return public.chef_me();
end $$;

-- p_slabs: [{"from_m":0,"to_m":2000,"fee":0}, ...]
create or replace function public.chef_set_fee_slabs(p_slabs jsonb) returns void
language plpgsql security definer set search_path = public, internal as $$
declare v_chef uuid := internal.assert_chef();
begin
  if p_slabs is null or jsonb_typeof(p_slabs) <> 'array' or jsonb_array_length(p_slabs) = 0 then raise exception 'bad_fee'; end if;
  delete from public.chef_fee_slabs where chef_id = v_chef;
  insert into public.chef_fee_slabs (chef_id, from_m, to_m, fee)
  select v_chef, (e ->> 'from_m')::int, (e ->> 'to_m')::int, (e ->> 'fee')::int from jsonb_array_elements(p_slabs) e;
end $$;

-- p_slots: [{"label":"12:00–12:30","start_time":"12:00","end_time":"12:30"}, ...]
create or replace function public.chef_set_slots(p_slots jsonb) returns void
language plpgsql security definer set search_path = public, internal as $$
declare v_chef uuid := internal.assert_chef();
begin
  if p_slots is null or jsonb_typeof(p_slots) <> 'array' or jsonb_array_length(p_slots) = 0 then raise exception 'bad_slot'; end if;
  update public.delivery_slots set is_active = false where chef_id = v_chef;
  insert into public.delivery_slots (chef_id, label, start_time, end_time, sort)
  select v_chef, e ->> 'label', (e ->> 'start_time')::time, (e ->> 'end_time')::time, ordinality::int from jsonb_array_elements(p_slots) with ordinality e;
end $$;

create or replace function public.chef_set_status(p_status public.chef_status) returns void
language plpgsql security definer set search_path = public, internal as $$
declare v_chef uuid := internal.assert_chef();
begin
  if p_status = 'suspended' then raise exception 'owner_only'; end if;
  update public.chefs set status = p_status, updated_at = now() where id = v_chef and status <> 'suspended';
  if not found then raise exception 'chef_suspended'; end if;
end $$;

create or replace function public.chef_save_dish(p_dish_id uuid, p_name text, p_category public.meal_category, p_dish_type public.dish_type,
  p_price integer, p_sides text default null, p_description text default null, p_photo_url text default null,
  p_kcal integer default null, p_spice public.spice_level default null, p_allergens text[] default '{}')
returns jsonb language plpgsql security definer set search_path = public, internal as $$
declare v_chef uuid := internal.assert_chef(); v_id uuid;
begin
  if coalesce(trim(p_name), '') = '' then raise exception 'name_required'; end if;
  if p_price is null or p_price < 0 then raise exception 'bad_price'; end if;
  if (p_category = 'veg') <> (p_dish_type = 'veg') then raise exception 'bad_dish_type'; end if;
  if p_dish_id is null then
    insert into public.dishes (chef_id, name, category, dish_type, price, sides, description, photo_url, kcal_approx, spice, allergens)
    values (v_chef, trim(p_name), p_category, p_dish_type, p_price, p_sides, p_description, p_photo_url, p_kcal, p_spice, coalesce(p_allergens, '{}'))
    returning id into v_id;
  else
    update public.dishes set name = trim(p_name), category = p_category, dish_type = p_dish_type, price = p_price, sides = p_sides,
      description = p_description, photo_url = p_photo_url, kcal_approx = p_kcal, spice = p_spice, allergens = coalesce(p_allergens, '{}')
    where id = p_dish_id and chef_id = v_chef returning id into v_id;
    if v_id is null then raise exception 'dish_not_found'; end if;
  end if;
  return (select to_jsonb(d) from public.dishes d where d.id = v_id);
end $$;

create or replace function public.chef_archive_dish(p_dish_id uuid) returns void
language plpgsql security definer set search_path = public, internal as $$
declare v_chef uuid := internal.assert_chef();
begin
  update public.dishes set is_active = false where id = p_dish_id and chef_id = v_chef;
  if not found then raise exception 'dish_not_found'; end if;
end $$;

-- p_items: [{"dish_id": "...", "is_special": false, "free_meal_ok": true}, ...]
create or replace function public.chef_publish_menu(p_date date, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare v_chef uuid := internal.assert_chef(); ch public.chefs; v_n integer; v_first boolean; v_removed integer := 0; r record;
begin
  select * into ch from public.chefs where id = v_chef;
  if p_date <= internal.ist_today() then raise exception 'date_in_past'; end if;
  if extract(isodow from p_date) > 5 then raise exception 'not_a_service_day'; end if;
  if internal.is_closed(v_chef, p_date) then raise exception 'kitchen_closed'; end if;
  if internal.app_now() >= internal.chef_cutoff_at(v_chef, p_date) then raise exception 'ordering_closed'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'menu_empty'; end if;
  select count(*) into v_n from jsonb_array_elements(p_items) e join public.dishes d on d.id = (e ->> 'dish_id')::uuid and d.is_active and d.chef_id = v_chef;
  if v_n <> jsonb_array_length(p_items) then raise exception 'dish_not_found'; end if;

  select not coalesce((select published from public.menu_days where chef_id = v_chef and date = p_date), false) into v_first;
  insert into public.menu_days (chef_id, date, published, published_at) values (v_chef, p_date, true, internal.app_now())
  on conflict (chef_id, date) do update set published = true, published_at = coalesce(public.menu_days.published_at, excluded.published_at);

  for r in
    select distinct o.id, o.customer_id from public.orders o join public.order_items oi on oi.order_id = o.id join public.menu_items mi on mi.id = oi.menu_item_id
    where mi.chef_id = v_chef and mi.menu_date = p_date and mi.removed_at is null and o.status in ('awaiting_payment', 'confirmed')
      and mi.dish_id not in (select (e ->> 'dish_id')::uuid from jsonb_array_elements(p_items) e)
  loop
    perform internal.cancel_and_refund(r.id, 'menu_changed', 'menu_changed');
    perform internal.notify(r.customer_id, 'order_cancelled', 'Menu changed',
      'A dish in your order from ' || ch.kitchen_name || ' was taken off the menu, so we''ve cancelled it and refunded you in full. Please order again 🙏', jsonb_build_object('order_id', r.id));
    v_removed := v_removed + 1;
  end loop;

  update public.menu_items set removed_at = internal.app_now()
   where chef_id = v_chef and menu_date = p_date and removed_at is null and dish_id not in (select (e ->> 'dish_id')::uuid from jsonb_array_elements(p_items) e);
  insert into public.menu_items (chef_id, menu_date, dish_id, is_special, free_meal_ok)
  select v_chef, p_date, (e ->> 'dish_id')::uuid, coalesce((e ->> 'is_special')::boolean, false), coalesce((e ->> 'free_meal_ok')::boolean, false)
  from jsonb_array_elements(p_items) e
  on conflict (chef_id, menu_date, dish_id) do update set removed_at = null, is_special = excluded.is_special, free_meal_ok = excluded.free_meal_ok;

  if v_first then
    -- tell customers whose default address this chef delivers to
    insert into public.notifications (customer_id, type, title, body, data)
    select c.id, 'menu_published', '🍱 ' || ch.kitchen_name || ' published tomorrow''s menu',
      (select string_agg(case when d.category = 'veg' then '🌱 ' else '🍗 ' end || d.name, ' · ' order by d.category desc, d.name)
         from jsonb_array_elements(p_items) e join public.dishes d on d.id = (e ->> 'dish_id')::uuid)
        || '. Order before ' || to_char(least(ch.cutoff_time, (select latest_cutoff_time from public.settings where id)), 'FMHH12:MI AM') || '.',
      jsonb_build_object('date', p_date, 'chef_id', v_chef)
    from public.customers c join public.addresses a on a.id = c.default_address_id
    where c.role = 'customer' and internal.chef_delivers(v_chef, internal.distance_m(ch.kitchen_lat, ch.kitchen_lng, a.lat, a.lng));
  end if;
  return jsonb_build_object('date', p_date, 'first_publish', v_first, 'orders_refunded', v_removed);
end $$;

create or replace function public.chef_menu(p_date date) returns jsonb
language sql stable security definer set search_path = public, internal as $$
  select jsonb_build_object('date', p_date, 'published', internal.is_published(internal.my_chef_id(), p_date),
    'closed', internal.is_closed(internal.my_chef_id(), p_date), 'cutoff_at', internal.chef_cutoff_at(internal.my_chef_id(), p_date),
    'items', coalesce((select jsonb_agg(jsonb_build_object('menu_item_id', mi.id, 'dish_id', mi.dish_id, 'is_special', mi.is_special, 'free_meal_ok', mi.free_meal_ok))
                       from public.menu_items mi where mi.chef_id = internal.my_chef_id() and mi.menu_date = p_date and mi.removed_at is null), '[]'))
$$;

create or replace function internal.assert_my_order(p_order uuid) returns public.orders
language plpgsql security definer set search_path = public, internal as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order for update;
  if o.id is null or (o.chef_id is distinct from internal.my_chef_id() and not public.is_owner()) then raise exception 'order_not_found'; end if;
  return o;
end $$;

create or replace function public.chef_mark_delivered(p_order_id uuid) returns void
language plpgsql security definer set search_path = public, internal as $$
declare o public.orders := internal.assert_my_order(p_order_id);
begin
  update public.orders set status = 'delivered', delivered_at = internal.app_now() where id = o.id and status = 'confirmed';
  if not found then raise exception 'cannot_mark_delivered'; end if;
  perform internal.notify(o.customer_id, 'delivered', 'Lunch delivered 🍱', 'Enjoy your homemade meal! Tap to rate it later.', jsonb_build_object('order_id', o.id));
end $$;

create or replace function public.chef_report_issue(p_order_id uuid, p_note text default null) returns void
language plpgsql security definer set search_path = public, internal as $$
declare o public.orders := internal.assert_my_order(p_order_id);
begin
  if o.status not in ('confirmed', 'delivered') then raise exception 'cannot_report'; end if;
  update public.orders set status = 'delivery_issue', issue_reported_by = 'chef', issue_reported_at = internal.app_now(), issue_note = p_note where id = o.id;
  if o.amount > 0 and internal.paid_total(o.id) - internal.refunded_total(o.id) > 0 then
    insert into public.refunds (order_id, payment_id, amount, reason, status)
    values (o.id, internal.last_paid_payment(o.id), internal.paid_total(o.id) - internal.refunded_total(o.id), 'delivery_issue', 'pending_review');
  end if;
  perform internal.notify(o.customer_id, 'delivery_issue', 'About today''s lunch', 'So sorry, there was a problem delivering today 😔 We''ll contact you and sort it out.', jsonb_build_object('order_id', o.id));
end $$;

-- The chef verifies a delivery issue: refund p_amount (0 = no refund)
create or replace function public.chef_decide_refund(p_order_id uuid, p_amount integer, p_note text default null, p_allow_free_meal_again boolean default false)
returns void language plpgsql security definer set search_path = public, internal as $$
declare o public.orders := internal.assert_my_order(p_order_id); rf public.refunds; v_max integer;
begin
  if o.status <> 'delivery_issue' then raise exception 'no_issue_to_decide'; end if;
  select * into rf from public.refunds where order_id = o.id and status = 'pending_review' order by created_at desc limit 1 for update;
  v_max := internal.paid_total(o.id) - (internal.refunded_total(o.id) - coalesce(rf.amount, 0));
  if p_amount < 0 or p_amount > v_max then raise exception 'bad_refund_amount'; end if;
  if rf.id is not null then
    if p_amount > 0 then update public.refunds set amount = p_amount, status = 'requested', decision_note = p_note, decided_by = internal.my_customer_id() where id = rf.id;
    else update public.refunds set status = 'declined', decision_note = p_note, decided_by = internal.my_customer_id() where id = rf.id; end if;
  elsif p_amount > 0 then raise exception 'bad_refund_amount';
  end if;
  if o.order_type = 'free_meal' and p_allow_free_meal_again then delete from public.free_meals where order_id = o.id; end if;
  update public.orders set status = 'resolved', resolved_at = internal.app_now() where id = o.id;
  perform internal.notify(o.customer_id, 'delivery_issue_resolved', 'About your lunch',
    case when p_amount > 0 then 'We''ve refunded ' || internal.rupees(p_amount) || ' for order ' || o.number || '. Sorry again!'
         when o.order_type = 'free_meal' and p_allow_free_meal_again then 'Sorry about that! You can claim your free meal again.'
         else 'We checked order ' || o.number || ': ' || coalesce(p_note, 'it was delivered') || '. Message us if anything''s wrong.' end,
    jsonb_build_object('order_id', o.id));
end $$;

create or replace function public.chef_move_slot(p_order_id uuid, p_slot_id uuid) returns void
language plpgsql security definer set search_path = public, internal as $$
declare o public.orders := internal.assert_my_order(p_order_id);
begin
  if not exists (select 1 from public.delivery_slots where id = p_slot_id and chef_id = o.chef_id and is_active) then raise exception 'bad_slot'; end if;
  update public.orders set slot_id = p_slot_id, slot_label = (select label from public.delivery_slots where id = p_slot_id)
   where id = o.id and status in ('awaiting_payment', 'confirmed');
  if not found then raise exception 'order_not_found'; end if;
end $$;

-- Close one chef's kitchen on a date (owner: p_chef null = whole platform)
create or replace function internal.close_kitchen(p_chef uuid, p_date date, p_reason text, p_confirm_emergency boolean) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare v_emergency boolean; v_orders integer := 0; v_amount integer := 0; v_r integer; r record; v_name text;
begin
  if p_date < internal.ist_today() then raise exception 'date_in_past'; end if;
  if exists (select 1 from public.kitchen_closures where date = p_date and chef_id is not distinct from p_chef) then raise exception 'already_closed'; end if;
  v_emergency := (p_date - internal.ist_today()) < (select closure_notice_days from public.settings where id);
  if v_emergency and not p_confirm_emergency then raise exception 'emergency_confirmation_required'; end if;
  insert into public.kitchen_closures (chef_id, date, reason, is_emergency) values (p_chef, p_date, trim(p_reason), v_emergency);
  update public.menu_days set published = false where date = p_date and (p_chef is null or chef_id = p_chef);
  for r in select o.id, o.customer_id, o.chef_id from public.orders o where o.date = p_date and o.status in ('awaiting_payment', 'confirmed') and (p_chef is null or o.chef_id = p_chef) loop
    v_r := internal.cancel_and_refund(r.id, 'kitchen_closed', 'kitchen_closed');
    v_amount := v_amount + v_r; v_orders := v_orders + 1;
    select kitchen_name into v_name from public.chefs where id = r.chef_id;
    perform internal.notify(r.customer_id, 'kitchen_closed', '🪔 ' || v_name || ' is closed on ' || to_char(p_date, 'FMDay DD Mon'),
      'Sorry! ' || trim(p_reason) || '. Your order is cancelled' || case when v_r > 0 then ' and ' || internal.rupees(v_r) || ' is being refunded.' else '.' end,
      jsonb_build_object('order_id', r.id));
  end loop;
  return jsonb_build_object('date', p_date, 'emergency', v_emergency, 'orders_cancelled', v_orders, 'refund_amount', v_amount);
end $$;

create or replace function public.chef_create_closure(p_date date, p_reason text, p_confirm_emergency boolean default false) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
begin return internal.close_kitchen(internal.assert_chef(), p_date, p_reason, p_confirm_emergency); end $$;

create or replace function public.owner_create_closure(p_date date, p_reason text, p_confirm_emergency boolean default false) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
begin perform internal.assert_owner(); return internal.close_kitchen(null, p_date, p_reason, p_confirm_emergency); end $$;

create or replace function public.chef_kitchen_summary(p_date date)
returns table (slot_label text, veg integer, chicken integer, fish integer, egg integer, meals integer, orders integer)
language plpgsql stable security definer set search_path = public, internal as $$
declare v_chef uuid := internal.assert_chef();
begin
  return query
  select o.slot_label,
    coalesce(sum(oi.quantity) filter (where oi.dish_type = 'veg'), 0)::int, coalesce(sum(oi.quantity) filter (where oi.dish_type = 'chicken'), 0)::int,
    coalesce(sum(oi.quantity) filter (where oi.dish_type = 'fish'), 0)::int, coalesce(sum(oi.quantity) filter (where oi.dish_type = 'egg'), 0)::int,
    coalesce(sum(oi.quantity), 0)::int, count(distinct o.id)::int
  from public.orders o join public.order_items oi on oi.order_id = o.id
  where o.chef_id = v_chef and o.date = p_date and o.status in ('confirmed', 'delivered', 'delivery_issue', 'resolved')
  group by o.slot_label order by o.slot_label;
end $$;

-- What to cook: dish counts for a date
create or replace function public.chef_dish_counts(p_date date) returns jsonb
language sql stable security definer set search_path = public, internal as $$
  select coalesce(jsonb_agg(jsonb_build_object('dish_name', x.dish_name, 'category', x.category, 'dish_type', x.dish_type, 'quantity', x.q) order by x.category desc, x.dish_name), '[]')
  from (select oi.dish_name, oi.category, oi.dish_type, sum(oi.quantity)::int q from public.orders o join public.order_items oi on oi.order_id = o.id
        where o.chef_id = internal.my_chef_id() and o.date = p_date and o.status in ('confirmed', 'delivered', 'delivery_issue', 'resolved')
        group by 1, 2, 3) x
$$;

create or replace function public.chef_delivery_run(p_date date)
returns table (order_id uuid, number text, status public.order_status, order_type public.order_type, customer_name text, phone text,
               slot_label text, distance_m integer, lat double precision, lng double precision, address jsonb, items text, meals integer, amount integer)
language plpgsql stable security definer set search_path = public, internal as $$
declare v_chef uuid := internal.assert_chef();
begin
  return query
  select o.id, o.number, o.status, o.order_type, c.name, c.phone, o.slot_label, o.distance_m,
    (o.address_snapshot ->> 'lat')::double precision, (o.address_snapshot ->> 'lng')::double precision, o.address_snapshot,
    (select string_agg(oi.quantity || ' × ' || oi.dish_name, ', ' order by oi.dish_name) from public.order_items oi where oi.order_id = o.id),
    (select sum(oi.quantity)::int from public.order_items oi where oi.order_id = o.id), o.amount
  from public.orders o join public.customers c on c.id = o.customer_id
  where o.chef_id = v_chef and o.date = p_date and o.status in ('confirmed', 'delivered', 'delivery_issue', 'resolved')
  order by o.slot_label, o.distance_m nulls last;
end $$;

-- Earnings for one chef (or any chef, for the owner) in a period — the same maths as payouts.
create or replace function internal.earnings(p_chef uuid, p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = public, internal as $$
  with o as (
    select o.* from public.orders o
    where o.chef_id = p_chef and o.order_type = 'paid' and o.date between p_from and p_to and o.status in ('delivered', 'resolved', 'delivery_issue')
  ), r as (
    select coalesce(sum(rf.amount), 0)::int amt from public.refunds rf join o on o.id = rf.order_id where rf.status in ('requested', 'processed', 'pending_review')
  )
  select jsonb_build_object('orders', (select count(*) from o), 'food_total', (select coalesce(sum(items_total), 0) from o),
    'delivery_total', (select coalesce(sum(delivery_fee), 0) from o), 'refunds_total', (select amt from r),
    'commission', (select coalesce(sum(round(items_total * commission_bps / 10000.0)), 0)::int from o),
    'amount', (select coalesce(sum(items_total + delivery_fee), 0) from o) - (select amt from r) - (select coalesce(sum(round(items_total * commission_bps / 10000.0)), 0)::int from o),
    'free_meals', (select count(*) from public.orders x where x.chef_id = p_chef and x.order_type = 'free_meal' and x.date between p_from and p_to and x.status in ('delivered', 'resolved')))
$$;

create or replace function public.chef_money(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public, internal as $$
declare v_chef uuid := internal.assert_chef();
begin
  return internal.earnings(v_chef, p_from, p_to) || jsonb_build_object(
    'to_verify', (select count(*) from public.orders where chef_id = v_chef and status = 'delivery_issue'),
    'payouts', coalesce((select jsonb_agg(to_jsonb(p) order by p.period_start desc) from public.payouts p where p.chef_id = v_chef), '[]'));
end $$;

-- =====================================================================
-- Owner (HomeBite admin)
-- =====================================================================
create or replace function public.owner_chefs()
returns table (id uuid, code text, name text, phone text, kitchen_name text, area_name text, status public.chef_status, rating numeric, reviews bigint,
               orders_30d bigint, offers_free_meal boolean, upi_id text, created_at timestamptz)
language plpgsql stable security definer set search_path = public, internal as $$
begin
  perform internal.assert_owner();
  return query
  select ch.id, c.code, c.name, c.phone, ch.kitchen_name, ch.area_name, ch.status,
    (select round(avg(r.rating)::numeric, 1) from public.reviews r where r.chef_id = ch.id), (select count(*) from public.reviews r where r.chef_id = ch.id),
    (select count(*) from public.orders o where o.chef_id = ch.id and o.status in ('confirmed', 'delivered', 'resolved') and o.date >= internal.ist_today() - 30),
    ch.offers_free_meal, ch.upi_id, ch.created_at
  from public.chefs ch join public.customers c on c.id = ch.id order by ch.created_at;
end $$;

create or replace function public.owner_set_chef_status(p_chef uuid, p_status public.chef_status, p_note text default null) returns void
language plpgsql security definer set search_path = public, internal as $$
begin
  perform internal.assert_owner();
  update public.chefs set status = p_status, status_note = p_note, updated_at = now() where id = p_chef;
  if not found then raise exception 'chef_not_found'; end if;
  perform internal.notify(p_chef, 'chef_status', case p_status when 'suspended' then 'Your kitchen is paused by HomeBite' when 'live' then 'Your kitchen is live again 🎉' else 'Kitchen paused' end,
    coalesce(p_note, 'Message HomeBite if you have questions.'));
end $$;

-- Weekly payouts: preview per chef for a period, then create the payout rows, then mark each paid.
create or replace function public.owner_payout_preview(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public, internal as $$
begin
  perform internal.assert_owner();
  return coalesce((select jsonb_agg(jsonb_build_object('chef_id', ch.id, 'kitchen_name', ch.kitchen_name, 'upi_id', ch.upi_id,
           'existing', (select to_jsonb(p) from public.payouts p where p.chef_id = ch.id and p.period_start = p_from and p.period_end = p_to))
         || internal.earnings(ch.id, p_from, p_to) order by ch.kitchen_name) from public.chefs ch), '[]');
end $$;

create or replace function public.owner_create_payouts(p_from date, p_to date) returns integer
language plpgsql security definer set search_path = public, internal as $$
declare e jsonb; r record; v integer := 0;
begin
  perform internal.assert_owner();
  if p_to < p_from or p_to >= internal.ist_today() then raise exception 'bad_period'; end if;
  for r in select id from public.chefs loop
    e := internal.earnings(r.id, p_from, p_to);
    if (e ->> 'orders')::int = 0 then continue; end if;
    insert into public.payouts (chef_id, period_start, period_end, orders_count, food_total, delivery_total, refunds_total, commission, amount)
    values (r.id, p_from, p_to, (e ->> 'orders')::int, (e ->> 'food_total')::int, (e ->> 'delivery_total')::int, (e ->> 'refunds_total')::int,
            (e ->> 'commission')::int, greatest((e ->> 'amount')::int, 0))
    on conflict (chef_id, period_start, period_end) do nothing;
    if found then v := v + 1; end if;
  end loop;
  return v;
end $$;

create or replace function public.owner_mark_payout_paid(p_payout_id uuid, p_method text, p_reference text default null) returns void
language plpgsql security definer set search_path = public, internal as $$
declare p public.payouts;
begin
  perform internal.assert_owner();
  update public.payouts set status = 'paid', method = p_method, reference = p_reference, paid_at = internal.app_now()
   where id = p_payout_id and status = 'pending' returning * into p;
  if p.id is null then raise exception 'payout_not_found'; end if;
  perform internal.notify(p.chef_id, 'payout_paid', 'Payout sent 💸',
    internal.rupees(p.amount) || ' for ' || to_char(p.period_start, 'DD Mon') || ' – ' || to_char(p.period_end, 'DD Mon') || ' was paid by ' || p_method || '.', jsonb_build_object('payout_id', p.id));
end $$;

create or replace function public.owner_money(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public, internal as $$
declare v_paid integer; v_ref integer;
begin
  perform internal.assert_owner();
  select coalesce(sum(p.amount), 0) into v_paid from public.payments p where p.status = 'paid' and (p.paid_at at time zone internal.tz())::date between p_from and p_to;
  select coalesce(sum(r.amount), 0) into v_ref from public.refunds r where r.status in ('requested', 'processed') and (r.created_at at time zone internal.tz())::date between p_from and p_to;
  return jsonb_build_object('paid', v_paid, 'refunds', v_ref, 'net', v_paid - v_ref,
    'payouts_pending', (select coalesce(sum(amount), 0) from public.payouts where status = 'pending'),
    'to_verify', (select count(*) from public.refunds where status = 'pending_review'),
    'failed_refunds', (select count(*) from public.refunds where status = 'failed'),
    'chefs_live', (select count(*) from public.chefs where status = 'live'));
end $$;

create or replace function public.owner_customers()
returns table (id uuid, code text, name text, phone text, owner_note text, created_at timestamptz, last_order_date date, orders bigint)
language plpgsql stable security definer set search_path = public, internal as $$
begin
  perform internal.assert_owner();
  return query
  select c.id, c.code, c.name, c.phone, c.owner_note, c.created_at,
    (select max(date) from public.orders o where o.customer_id = c.id and o.status in ('confirmed', 'delivered', 'resolved')),
    (select count(*) from public.orders o where o.customer_id = c.id and o.status in ('confirmed', 'delivered', 'resolved'))
  from public.customers c where c.role = 'customer' order by c.code;
end $$;

-- =====================================================================
-- Payments (Edge Functions only, service role). One payment per checkout.
-- =====================================================================
create or replace function public.svc_checkout_for_payment(p_checkout_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(c) || jsonb_build_object('customer_name', cu.name, 'customer_phone', cu.phone, 'user_id', cu.user_id,
    'kitchens', (select string_agg(ch.kitchen_name, ', ') from public.orders o join public.chefs ch on ch.id = o.chef_id where o.checkout_id = c.id))
  from public.checkouts c join public.customers cu on cu.id = c.customer_id where c.id = p_checkout_id
$$;

create or replace function public.svc_create_payment(p_checkout_id uuid, p_rzp_order_id text) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare c public.checkouts; v_id uuid;
begin
  select * into c from public.checkouts where id = p_checkout_id for update;
  if c.id is null then raise exception 'order_not_found'; end if;
  if c.status <> 'awaiting_payment' or c.expires_at <= internal.app_now() then raise exception 'order_not_payable'; end if;
  insert into public.payments (checkout_id, customer_id, rzp_order_id, amount, expires_at) values (c.id, c.customer_id, p_rzp_order_id, c.amount, c.expires_at) returning id into v_id;
  return jsonb_build_object('payment_id', v_id, 'amount', c.amount, 'expires_at', c.expires_at);
end $$;

create or replace function public.svc_open_payment(p_checkout_id uuid) returns jsonb
language sql stable security definer set search_path = public, internal as $$
  select jsonb_build_object('payment_id', p.id, 'rzp_order_id', p.rzp_order_id, 'amount', p.amount, 'expires_at', p.expires_at)
  from public.payments p join public.checkouts c on c.id = p.checkout_id
  where p.checkout_id = p_checkout_id and p.status = 'created' and p.amount = c.amount and c.status = 'awaiting_payment' and p.expires_at > internal.app_now()
  order by p.created_at desc limit 1
$$;

-- Returns 'confirmed' | 'partly_refunded' | 'refund_late' | 'duplicate' | 'unknown_payment'
create or replace function public.svc_confirm_payment(p_rzp_order_id text, p_rzp_payment_id text, p_amount integer, p_method text default 'upi', p_upi_app text default null, p_raw jsonb default null)
returns text language plpgsql security definer set search_path = public, internal as $$
declare pay public.payments; c public.checkouts; o record; v_ok integer := 0; v_late integer := 0; v_kitchen text;
begin
  select * into pay from public.payments where rzp_order_id = p_rzp_order_id for update;
  if pay.id is null then return 'unknown_payment'; end if;
  if pay.status = 'paid' then return 'duplicate'; end if;
  update public.payments set status = 'paid', rzp_payment_id = p_rzp_payment_id, amount = p_amount, method = p_method, upi_app = p_upi_app, paid_at = internal.app_now(), raw = p_raw where id = pay.id;
  select * into c from public.checkouts where id = pay.checkout_id for update;

  if c.status <> 'awaiting_payment' or p_amount <> c.amount then
    -- the checkout had closed (or wrong amount): refund every order's share; any remainder goes on the first order
    update public.checkouts set status = case when status = 'awaiting_payment' then 'expired' else status end where id = c.id;
    for o in select * from public.orders where checkout_id = c.id order by created_at loop
      insert into public.refunds (order_id, payment_id, amount, reason, status) values (o.id, pay.id, o.amount, 'late_payment', 'requested');
      update public.orders set status = 'expired', cancel_reason = 'paid_late' where id = o.id and status = 'awaiting_payment';
    end loop;
    update public.refunds set amount = amount + (p_amount - (select coalesce(sum(amount), 0) from public.refunds where payment_id = pay.id and reason = 'late_payment'))
     where id = (select id from public.refunds where payment_id = pay.id and reason = 'late_payment' order by created_at limit 1);
    delete from public.refunds where payment_id = pay.id and reason = 'late_payment' and amount <= 0;
    perform internal.notify(c.customer_id, 'late_payment_refunded', 'Payment came in too late',
      'Your payment arrived after the order closed, so we''ve refunded ' || internal.rupees(p_amount) || '.', jsonb_build_object('checkout_id', c.id));
    return 'refund_late';
  end if;

  update public.checkouts set status = 'paid', paid_at = internal.app_now() where id = c.id;
  for o in select * from public.orders where checkout_id = c.id and status = 'awaiting_payment' for update loop
    select kitchen_name into v_kitchen from public.chefs where id = o.chef_id;
    if internal.app_now() < internal.chef_cutoff_at(o.chef_id, o.date) and not internal.is_closed(o.chef_id, o.date)
       and (select status from public.chefs where id = o.chef_id) = 'live' then
      update public.orders set status = 'confirmed', confirmed_at = internal.app_now() where id = o.id;
      perform internal.notify(o.chef_id, 'new_order', 'New order ' || o.number || ' 🍱',
        (select string_agg(quantity || ' × ' || dish_name, ', ' order by dish_name) from public.order_items where order_id = o.id) || ' · ' || coalesce(o.slot_label, ''), jsonb_build_object('order_id', o.id));
      v_ok := v_ok + 1;
    else
      update public.orders set status = 'expired', cancel_reason = 'paid_after_chef_cutoff' where id = o.id;
      insert into public.refunds (order_id, payment_id, amount, reason, status) values (o.id, pay.id, o.amount, 'late_payment', 'requested');
      perform internal.notify(c.customer_id, 'late_payment_refunded', v_kitchen || ' had closed', 'Your part of the order from ' || v_kitchen || ' missed their cutoff, so ' || internal.rupees(o.amount) || ' is being refunded.', jsonb_build_object('order_id', o.id));
      v_late := v_late + 1;
    end if;
  end loop;
  if v_ok > 0 then
    perform internal.notify(c.customer_id, 'order_confirmed', '✅ Order confirmed!',
      to_char(c.date, 'FMDay DD Mon') || ' · ' || (select string_agg(oi.quantity || ' × ' || oi.dish_name, ', ' order by oi.dish_name)
        from public.order_items oi join public.orders x on x.id = oi.order_id where x.checkout_id = c.id and x.status = 'confirmed') || ' · ' || internal.rupees(p_amount) || ' paid. Eat well. Stay happy ❤️',
      jsonb_build_object('checkout_id', c.id, 'order_id', (select id from public.orders where checkout_id = c.id and status = 'confirmed' order by created_at limit 1)));
  end if;
  return case when v_late = 0 then 'confirmed' when v_ok = 0 then 'refund_late' else 'partly_refunded' end;
end $$;

create or replace function public.svc_payment_failed(p_rzp_order_id text, p_raw jsonb default null) returns void
language sql security definer set search_path = public as $$
  update public.payments set status = 'failed', raw = p_raw where rzp_order_id = p_rzp_order_id and status = 'created'
$$;
create or replace function public.svc_record_webhook(p_event_id text, p_type text, p_payload jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
begin insert into public.webhook_events (event_id, type, payload) values (p_event_id, p_type, p_payload); return true;
exception when unique_violation then return false; end $$;

create or replace function public.svc_claim_refunds(p_limit integer default 20)
returns table (refund_id uuid, order_id uuid, rzp_payment_id text, amount integer, attempts integer)
language plpgsql security definer set search_path = public, internal as $$
begin
  return query
  with c as (
    select r.id from public.refunds r join public.payments p on p.id = r.payment_id
    where (r.status = 'requested' or (r.status = 'failed' and r.attempts < 5)) and r.rzp_refund_id is null and r.amount > 0 and p.rzp_payment_id is not null
      and (r.claimed_at is null or r.claimed_at < internal.app_now() - interval '10 minutes')
    order by r.created_at limit p_limit for update of r skip locked
  )
  update public.refunds r set claimed_at = internal.app_now() from c, public.payments p
  where r.id = c.id and p.id = r.payment_id
  returning r.id, r.order_id, p.rzp_payment_id, r.amount, r.attempts;
end $$;

create or replace function public.svc_refund_done(p_refund_id uuid, p_rzp_refund_id text, p_ok boolean, p_error text default null) returns void
language plpgsql security definer set search_path = public, internal as $$
declare rf public.refunds; v_cust uuid;
begin
  update public.refunds set attempts = attempts + 1, rzp_refund_id = coalesce(p_rzp_refund_id, rzp_refund_id),
    status = (case when p_ok then 'processed' else 'failed' end)::public.refund_status, error = p_error, claimed_at = null,
    processed_at = case when p_ok then internal.app_now() else processed_at end
  where id = p_refund_id returning * into rf;
  select customer_id into v_cust from public.orders where id = rf.order_id;
  if p_ok then
    perform internal.notify(v_cust, 'refund_processed', 'Refund sent ✓', internal.rupees(rf.amount) || ' has been refunded to your UPI.', jsonb_build_object('order_id', rf.order_id));
  elsif rf.attempts >= 3 then
    perform internal.notify_owners('refund_failed', 'Refund failed', 'A refund of ' || internal.rupees(rf.amount) || ' keeps failing at Razorpay. Open Money to retry.', jsonb_build_object('refund_id', rf.id));
  end if;
end $$;

create or replace function public.svc_refund_webhook_failed(p_rzp_refund_id text, p_error text default null) returns void
language plpgsql security definer set search_path = public, internal as $$
declare rf public.refunds;
begin
  update public.refunds set status = 'failed', error = coalesce(p_error, 'refund.failed webhook'), rzp_refund_id = null, claimed_at = null, processed_at = null
  where rzp_refund_id = p_rzp_refund_id returning * into rf;
  if rf.id is not null and rf.attempts >= 3 then
    perform internal.notify_owners('refund_failed', 'Refund failed', 'A refund of ' || internal.rupees(rf.amount) || ' failed at Razorpay. Open Money to retry.', jsonb_build_object('refund_id', rf.id));
  end if;
end $$;

-- =====================================================================
-- Scheduled jobs (run_due_jobs every 5 minutes via pg_cron)
-- =====================================================================
create or replace function internal.claim_job(p_job text, p_for date, p_key text default '') returns boolean
language plpgsql security definer set search_path = public as $$
begin insert into public.job_runs (job, run_for, key) values (p_job, p_for, coalesce(p_key, '')); return true;
exception when unique_violation then return false; end $$;

create or replace function public.expire_stale_orders() returns integer
language plpgsql security definer set search_path = public, internal as $$
declare v integer;
begin
  update public.checkouts set status = 'expired' where status = 'awaiting_payment' and expires_at <= internal.app_now();
  update public.orders set status = 'expired', cancel_reason = 'not_paid' where status = 'awaiting_payment' and expires_at <= internal.app_now();
  get diagnostics v = row_count;
  update public.payments set status = 'expired' where status = 'created' and expires_at <= internal.app_now();
  return v;
end $$;

create or replace function public.send_payment_reminders() returns integer
language plpgsql security definer set search_path = public, internal as $$
declare v integer := 0; r record;
begin
  for r in select * from public.checkouts where status = 'awaiting_payment' and payment_reminded_at is null
             and created_at <= internal.app_now() - interval '10 minutes' and expires_at > internal.app_now() for update skip locked loop
    perform internal.notify(r.customer_id, 'payment_unfinished', 'Your lunch isn''t booked yet',
      'Tap to finish paying ' || internal.rupees(r.amount) || ' before ' || to_char(r.expires_at at time zone internal.tz(), 'FMHH12:MI AM') || '.',
      jsonb_build_object('order_id', (select id from public.orders where checkout_id = r.id order by created_at limit 1), 'checkout_id', r.id));
    update public.checkouts set payment_reminded_at = internal.app_now() where id = r.id;
    v := v + 1;
  end loop;
  return v;
end $$;

-- Per chef, once their cutoff passes: tell them what to cook.
create or replace function public.run_cutoffs(p_date date) returns integer
language plpgsql security definer set search_path = public, internal as $$
declare r record; v integer := 0; v_orders integer; v_meals integer;
begin
  for r in select id from public.chefs where internal.app_now() >= internal.chef_cutoff_at(id, p_date) loop
    if not internal.claim_job('cutoff', p_date, r.id::text) then continue; end if;
    select count(distinct o.id), coalesce(sum(oi.quantity), 0) into v_orders, v_meals
      from public.orders o join public.order_items oi on oi.order_id = o.id where o.chef_id = r.id and o.date = p_date and o.status = 'confirmed';
    if v_orders > 0 then
      perform internal.notify(r.id, 'cutoff_done', 'Orders locked for ' || to_char(p_date, 'FMDay'),
        v_meals || ' meals in ' || v_orders || ' orders. Open Kitchen for what to cook.', jsonb_build_object('date', p_date));
    end if;
    v := v + 1;
  end loop;
  return v;
end $$;

create or replace function public.send_order_reminders(p_date date) returns integer
language plpgsql security definer set search_path = public, internal as $$
declare v integer;
begin
  if not internal.claim_job('reminder', p_date) then return 0; end if;
  insert into public.notifications (customer_id, type, title, body, data)
  select c.id, 'order_reminder', '⏰ Last call for tomorrow''s lunch', 'Home chefs near you close orders soon. Pick your meal now!', jsonb_build_object('date', p_date)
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
  select o.customer_id, 'feedback_request', 'How was today''s lunch? ⭐', 'Tap to rate it. ' || ch.kitchen_name || ' reads every review.', jsonb_build_object('order_id', o.id)
  from public.orders o join public.chefs ch on ch.id = o.chef_id
  where o.date = p_date and o.status = 'delivered' and not exists (select 1 from public.reviews r where r.order_id = o.id);
  get diagnostics v = row_count;
  return v;
end $$;

create or replace function public.run_due_jobs() returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare s public.settings; v_now timestamp := internal.ist_now(); v_today date := internal.ist_now()::date; v_target date; v_out jsonb := '{}';
begin
  select * into s from public.settings where id;
  v_target := internal.next_weekday(v_today);
  v_out := v_out || jsonb_build_object('expired', public.expire_stale_orders(), 'payment_reminders', public.send_payment_reminders(), 'cutoffs', public.run_cutoffs(v_target));
  if v_now::time >= s.reminder_time and internal.app_now() < internal.platform_cutoff_at(v_target) then
    v_out := v_out || jsonb_build_object('order_reminders', public.send_order_reminders(v_target));
  end if;
  if extract(isodow from v_today) <= 5 and v_now::time >= s.feedback_time then
    v_out := v_out || jsonb_build_object('feedback_requests', public.request_feedback(v_today));
  end if;
  return v_out;
end $$;
