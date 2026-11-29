-- HomeBite · development seed data (never load this into production)
-- Sign in with the test phone numbers (set them in Supabase → Authentication → Phone → Test OTPs):
--   Owner  : +91 90000 00000  (OTP 123456)
--   HB001–HB005 : +91 90000 00001 … 00005 (OTP 123456)
-- The profile is linked to the login automatically the first time each number signs in (claim_profile()).

do $$
declare
  k_lat constant double precision := 12.9010;   -- placeholder kitchen pin, Sholinganallur (the chef sets the real one)
  k_lng constant double precision := 80.2279;
  s1 uuid; s2 uuid; d date; i integer;
  v_owner uuid; c uuid[] := '{}'; a uuid[] := '{}'; v_id uuid;
  dish_ids jsonb := '{}';
  rot text[][] := array[
    array['Sambar Rice Meal',    'Chicken Curry Meal'],
    array['Lemon Rice Meal',     'Egg Curry Meal'],
    array['Rasam Rice Meal',     'Chicken Gravy Meal'],
    array['Chapati Kurma Meal',  'Fish Curry Meal'],
    array['Veg Biryani',         'Chicken Biryani']];
  v_mi_veg uuid; v_mi_nv uuid; v_order uuid; v_target date;
begin
  -- settings (placeholders until the chef finishes first-run setup)
  update public.settings set
    kitchen_name = 'HomeBite Kitchen', kitchen_lat = k_lat, kitchen_lng = k_lng, kitchen_address = 'Sholinganallur, Chennai 600119',
    veg_price = 8900, nonveg_price = 11900, max_delivery_m = 5000, max_meals_per_order = 10,
    chef_name = 'Chef Lakshmi', chef_bio = 'I cook it the way I cook for my own family.', owner_name = 'Kitchen Owner',
    whatsapp_number = '919000000000', setup_completed_at = now()
  where id;

  insert into public.delivery_slots (label, start_time, end_time, sort) values ('12:00–12:30', '12:00', '12:30', 1) returning id into s1;
  insert into public.delivery_slots (label, start_time, end_time, sort) values ('12:30–1:00', '12:30', '13:00', 2) returning id into s2;
  insert into public.delivery_fee_slabs (from_m, to_m, fee) values (0, 2000, 0), (2000, 4000, 1500), (4000, 5000, 2500);

  -- dish library
  insert into public.dishes (name, category, dish_type, sides, description, kcal_approx, spice, allergens, price_override) values
    ('Sambar Rice Meal',   'veg',     'veg',     'Sambar rice • Potato fry • Curd', 'Tangy toor dal sambar mixed with rice, with crisp potato fry and fresh curd.', 480, 'mild',   '{dairy}', null),
    ('Lemon Rice Meal',    'veg',     'veg',     'Lemon rice • Vadai • Pickle', 'Turmeric-yellow lemon rice with peanuts and curry leaves.', 450, 'mild',   '{nuts}',  null),
    ('Rasam Rice Meal',    'veg',     'veg',     'Rasam rice • Poriyal • Appalam', 'Peppery tomato rasam with rice and a seasonal poriyal.', 430, 'medium', '{}',      null),
    ('Chapati Kurma Meal', 'veg',     'veg',     '3 Chapati • Veg kurma • Salad', 'Soft chapatis with a coconut vegetable kurma.', 520, 'mild',   '{gluten}', null),
    ('Veg Biryani',        'veg',     'veg',     'Veg biryani • Raita • Brinjal curry', 'Friday special: fragrant vegetable biryani.', 560, 'medium', '{dairy}', 9900),
    ('Chicken Curry Meal', 'non_veg', 'chicken', 'Steamed rice • Home-style chicken curry • Boiled egg', 'Tender chicken in a home-style onion-tomato gravy.', 620, 'medium', '{egg}', null),
    ('Egg Curry Meal',     'non_veg', 'egg',     'Steamed rice • Egg curry • Papad', 'Boiled eggs in a tangy tomato-onion gravy.', 540, 'medium', '{egg}', null),
    ('Chicken Gravy Meal', 'non_veg', 'chicken', 'Steamed rice • Chicken gravy • Cabbage poriyal', 'Chettinad-style chicken gravy.', 610, 'spicy',  '{}',    null),
    ('Fish Curry Meal',    'non_veg', 'fish',    'Steamed rice • Fish curry • Fried fish piece', 'Tamarind fish kuzhambu, Chennai style.', 580, 'spicy',  '{fish}', null),
    ('Chicken Biryani',    'non_veg', 'chicken', 'Chicken biryani • Raita • Boiled egg', 'Friday special: home-style chicken biryani.', 690, 'medium', '{egg,dairy}', 13900);

  -- one week of published menus, starting with the next service day
  v_target := internal.order_target_date();
  d := v_target;
  for i in 1..5 loop
    while extract(isodow from d) > 5 loop d := d + 1; end loop;
    insert into public.menu_days (date, published, published_at) values (d, true, now());
    insert into public.menu_items (menu_date, dish_id, is_standard_nonveg)
      select d, id, false from public.dishes where name = rot[(extract(isodow from d))::int][1];
    insert into public.menu_items (menu_date, dish_id, is_standard_nonveg)
      select d, id, true from public.dishes where name = rot[(extract(isodow from d))::int][2];
    d := d + 1;
  end loop;

  -- people (owner first, with its own code so customers start at HB001)
  insert into public.customers (code, name, phone, role) values ('OWNER', 'Kitchen Owner', '919000000000', 'owner') returning id into v_owner;
  insert into public.customers (name, phone, usual_meal, preferred_slot_id) values ('Priya S',   '919000000001', 'veg',     s1) returning id into v_id; c := c || v_id;
  insert into public.customers (name, phone, usual_meal, preferred_slot_id) values ('Arjun M',   '919000000002', 'non_veg', s2) returning id into v_id; c := c || v_id;
  insert into public.customers (name, phone, usual_meal, preferred_slot_id) values ('Karthik V', '919000000003', 'non_veg', s2) returning id into v_id; c := c || v_id;
  insert into public.customers (name, phone, usual_meal, preferred_slot_id) values ('Sneha P',   '919000000004', 'veg',     s2) returning id into v_id; c := c || v_id;
  insert into public.customers (name, phone, usual_meal, preferred_slot_id) values ('Vikram T',  '919000000005', 'non_veg', s1) returning id into v_id; c := c || v_id;

  -- pinned addresses (distance + range are worked out by recheck_addresses)
  insert into public.addresses (customer_id, label, lat, lng, formatted_address, flat_floor, building, landmark) values
    (c[1], 'work', 12.9105, 80.2275, 'Elnet Software City, Sholinganallur, Chennai 600119', 'Desk 2A', 'Tower 1', 'Near the food court') returning id into v_id; a := a || v_id;
  insert into public.addresses (customer_id, label, lat, lng, formatted_address, flat_floor, building, instructions) values
    (c[2], 'work', 12.9360, 80.2300, 'HCL Tech, OMR, Chennai', 'Reception', 'Block A', 'Call at reception') returning id into v_id; a := a || v_id;
  insert into public.addresses (customer_id, label, lat, lng, formatted_address, flat_floor, building, instructions) values
    (c[3], 'work', 12.8885, 80.2290, 'Accenture, Sholinganallur, Chennai', 'Gate 2', 'Security desk', 'Ask for Karthik at security') returning id into v_id; a := a || v_id;
  insert into public.addresses (customer_id, label, lat, lng, formatted_address, flat_floor, building) values
    (c[4], 'work', 12.8790, 80.2300, 'Sify Technologies, Sholinganallur', 'Block C', '3rd floor') returning id into v_id; a := a || v_id;
  insert into public.addresses (customer_id, label, lat, lng, formatted_address, flat_floor, building) values
    (c[5], 'home', 12.8400, 80.2260, 'Green Acres, Navalur, Chennai 600130', 'Flat 12', 'Green Acres') returning id into v_id; a := a || v_id;
  for i in 1..5 loop update public.customers set default_address_id = a[i] where id = c[i]; end loop;
  perform internal.recheck_addresses(null);

  -- orders for the next service day: HB001 + HB002 paid, HB003 not paid yet, HB004 free meal
  select id into v_mi_veg from public.menu_items mi where menu_date = v_target and not is_standard_nonveg;
  select id into v_mi_nv  from public.menu_items mi where menu_date = v_target and is_standard_nonveg;

  for i in 1..3 loop
    insert into public.orders (customer_id, date, order_type, address_id, address_snapshot, distance_m, slot_id, items_total, delivery_fee, amount, status, expires_at, confirmed_at)
    select c[i], v_target, 'paid', ad.id,
           jsonb_build_object('label', ad.label, 'formatted_address', ad.formatted_address, 'flat_floor', ad.flat_floor, 'building', ad.building, 'landmark', ad.landmark, 'instructions', ad.instructions, 'lat', ad.lat, 'lng', ad.lng),
           ad.distance_m, case when i = 1 then s1 else s2 end,
           case i when 1 then 8900 when 2 then 23800 else 47600 end,
           internal.fee_for(ad.distance_m),
           case i when 1 then 8900 when 2 then 23800 else 47600 end + internal.fee_for(ad.distance_m),
           case when i = 3 then 'awaiting_payment' else 'confirmed' end::public.order_status,
           case when i = 3 then least(now() + interval '15 minutes', internal.cutoff_at(v_target)) end,
           case when i = 3 then null else now() end
    from public.addresses ad where ad.id = a[i]
    returning id into v_order;
    insert into public.order_items (order_id, menu_item_id, dish_id, dish_name, dish_type, category, quantity, unit_price)
    select v_order, mi.id, ds.id, ds.name, ds.dish_type, ds.category, case i when 1 then 1 when 2 then 2 else 4 end,
           case when ds.category = 'veg' then 8900 else 11900 end
    from public.menu_items mi join public.dishes ds on ds.id = mi.dish_id where mi.id = case when i = 1 then v_mi_veg else v_mi_nv end;
    if i < 3 then
      insert into public.payments (order_id, customer_id, rzp_order_id, rzp_payment_id, amount, status, method, upi_app, paid_at)
      select v_order, c[i], 'order_seed_' || i, 'pay_seed_' || i, o.amount, 'paid', 'upi', case when i = 1 then 'gpay' else 'phonepe' end, now()
      from public.orders o where o.id = v_order;
    end if;
  end loop;

  insert into public.orders (customer_id, date, order_type, address_id, address_snapshot, distance_m, slot_id, items_total, delivery_fee, amount, status, confirmed_at)
  select c[4], v_target, 'free_meal', ad.id,
         jsonb_build_object('label', ad.label, 'formatted_address', ad.formatted_address, 'flat_floor', ad.flat_floor, 'building', ad.building, 'lat', ad.lat, 'lng', ad.lng),
         ad.distance_m, s2, 0, 0, 0, 'confirmed', now()
  from public.addresses ad where ad.id = a[4] returning id into v_order;
  insert into public.order_items (order_id, menu_item_id, dish_id, dish_name, dish_type, category, quantity, unit_price)
  select v_order, mi.id, ds.id, ds.name, ds.dish_type, ds.category, 1, 0 from public.menu_items mi join public.dishes ds on ds.id = mi.dish_id where mi.id = v_mi_veg;
  insert into public.free_meals (customer_id, order_id, date) values (c[4], v_order, v_target);

  insert into public.notifications (customer_id, type, title, body) values
    (c[1], 'welcome', 'Welcome to HomeBite! 🍱', 'Hi Priya! Your ID is HB001. Your first meal is on us ❤️'),
    (v_owner, 'welcome', 'Your kitchen is set up 🎉', 'Seed data is loaded for development.');
end $$;
