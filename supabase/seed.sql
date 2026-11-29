-- HomeBite · development seed data · marketplace (never load this into production)
-- Test phone numbers (Supabase → Authentication → Phone → Test OTPs, all with OTP 123456):
--   Owner (you)  : +91 90000 00000
--   Customers    : +91 90000 00001 … 00005  (HB001–HB005)
--   Chefs        : +91 90000 00006 Lakshmi · 00007 Meena · 00008 Rahim  (CH001–CH003)
--   New person   : +91 90000 00009 (goes through Kutti's onboarding; pick customer or chef)
-- All prices, ranges, charges and times are placeholders the chefs/owner change in the app.

do $$
declare
  v_owner uuid; ch uuid[] := '{}'; cu uuid[] := '{}'; ad uuid[] := '{}'; v uuid; d date; i int; k int;
  v_target date; v_dish uuid; v_mi uuid; v_co uuid; v_ord uuid; v_item uuid; v_pay uuid; past date[];
begin
  update public.settings set support_whatsapp = '919000000000', commission_bps = 0 where id;
  insert into public.lunch_windows (label, start_time, end_time, sort) values ('12:00–12:30', '12:00', '12:30', 1), ('12:30–1:00', '12:30', '13:00', 2);

  -- ---------- people ----------
  insert into public.customers (code, role, name, phone) values ('OWNER', 'owner', 'HomeBite Owner', '919000000000') returning id into v_owner;

  insert into public.customers (code, role, name, phone) values ('CH001', 'chef', 'Lakshmi Raman', '919000000006') returning id into v; ch := ch || v;
  insert into public.customers (code, role, name, phone) values ('CH002', 'chef', 'Meena Krishnan', '919000000007') returning id into v; ch := ch || v;
  insert into public.customers (code, role, name, phone) values ('CH003', 'chef', 'Rahim Basha', '919000000008') returning id into v; ch := ch || v;
  perform setval('public.chef_code_seq', 3);

  insert into public.chefs (id, kitchen_name, bio, area_name, kitchen_lat, kitchen_lng, kitchen_address, max_delivery_m, cutoff_time, offers_free_meal, free_meal_daily_cap, upi_id) values
    (ch[1], 'Lakshmi’s Kitchen', 'I cook it the way I cook for my own family.', 'Sholinganallur', 12.9010, 80.2279, 'Sholinganallur, Chennai 600119', 5000, '21:00', true, 3, 'lakshmi@okaxis'),
    (ch[2], 'Meena Amma’s Veg', 'Pure veg, less oil, lots of love. Grandma’s recipes.', 'Navalur', 12.8460, 80.2265, 'Navalur, Chennai 600130', 6000, '20:30', false, 0, 'meena@ybl'),
    (ch[3], 'Rahim Bhai’s Biryani', 'Slow-cooked dum biryani, every single day.', 'Karapakkam', 12.9200, 80.2290, 'Karapakkam, Chennai 600097', 4000, '20:00', true, 2, 'rahim@paytm');
  insert into public.chef_fee_slabs (chef_id, from_m, to_m, fee) values
    (ch[1], 0, 2000, 0), (ch[1], 2000, 5000, 2000),
    (ch[2], 0, 6000, 1500),
    (ch[3], 0, 1500, 0), (ch[3], 1500, 4000, 2500);
  for i in 1..3 loop
    insert into public.delivery_slots (chef_id, label, start_time, end_time, sort) select ch[i], label, start_time, end_time, sort from public.lunch_windows;
  end loop;

  insert into public.customers (name, phone, usual_meal, preferred_window_start) values ('Priya S', '919000000001', 'veg', '12:00') returning id into v; cu := cu || v;
  insert into public.customers (name, phone, usual_meal, preferred_window_start) values ('Arjun M', '919000000002', 'non_veg', '12:30') returning id into v; cu := cu || v;
  insert into public.customers (name, phone, usual_meal, preferred_window_start) values ('Karthik V', '919000000003', 'non_veg', '12:30') returning id into v; cu := cu || v;
  insert into public.customers (name, phone, usual_meal, preferred_window_start) values ('Sneha P', '919000000004', 'veg', '12:30') returning id into v; cu := cu || v;
  insert into public.customers (name, phone, usual_meal, preferred_window_start) values ('Vikram T', '919000000005', 'non_veg', '12:00') returning id into v; cu := cu || v;

  insert into public.addresses (customer_id, label, lat, lng, formatted_address, flat_floor, building, landmark) values (cu[1], 'work', 12.9105, 80.2275, 'Elnet Software City, Sholinganallur, Chennai 600119', 'Desk 2A', 'Tower 1', 'Near the food court') returning id into v; ad := ad || v;
  insert into public.addresses (customer_id, label, lat, lng, formatted_address, flat_floor, building, instructions) values (cu[2], 'work', 12.9360, 80.2300, 'HCL Tech, OMR, Chennai', 'Reception', 'Block A', 'Call at reception') returning id into v; ad := ad || v;
  insert into public.addresses (customer_id, label, lat, lng, formatted_address, flat_floor, building, instructions) values (cu[3], 'work', 12.8885, 80.2290, 'Accenture, Sholinganallur, Chennai', 'Gate 2', 'Security desk', 'Ask for Karthik at security') returning id into v; ad := ad || v;
  insert into public.addresses (customer_id, label, lat, lng, formatted_address, flat_floor, building) values (cu[4], 'work', 12.8790, 80.2300, 'Sify Technologies, Sholinganallur', 'Block C', '3rd floor') returning id into v; ad := ad || v;
  insert into public.addresses (customer_id, label, lat, lng, formatted_address, flat_floor, building) values (cu[5], 'home', 12.8400, 80.2260, 'Green Acres, Navalur, Chennai 600130', 'Flat 12', 'Green Acres') returning id into v; ad := ad || v;
  for i in 1..5 loop update public.customers set default_address_id = ad[i] where id = cu[i]; end loop;

  -- ---------- dish libraries ----------
  insert into public.dishes (chef_id, name, category, dish_type, price, sides, description, kcal_approx, spice, allergens) values
    (ch[1], 'Sambar Rice Meal',    'veg',     'veg',     8900,  'Sambar rice • Potato fry • Curd', 'Tangy toor dal sambar mixed with rice, crisp potato fry and fresh curd.', 480, 'mild', '{dairy}'),
    (ch[1], 'Curd Rice & Poriyal', 'veg',     'veg',     7900,  'Curd rice • Beans poriyal • Pickle', 'Cool, comforting curd rice with a seasonal poriyal.', 420, 'mild', '{dairy}'),
    (ch[1], 'Chicken Curry Meal',  'non_veg', 'chicken', 11900, 'Steamed rice • Home-style chicken curry • Boiled egg', 'Tender chicken in a home-style onion-tomato gravy.', 620, 'medium', '{egg}'),
    (ch[1], 'Egg Curry Meal',      'non_veg', 'egg',     10900, 'Steamed rice • Egg curry • Papad', 'Boiled eggs in a tangy tomato-onion gravy.', 540, 'medium', '{egg}'),
    (ch[2], 'Veg Biryani',         'veg',     'veg',     9900,  'Veg biryani • Raita • Brinjal curry', 'Fragrant vegetable biryani, slow-cooked.', 560, 'medium', '{dairy}'),
    (ch[2], 'Chapati Kurma Meal',  'veg',     'veg',     8900,  '3 Chapati • Veg kurma • Salad', 'Soft chapatis with a coconut vegetable kurma.', 520, 'mild', '{gluten}'),
    (ch[2], 'Lemon Rice Combo',    'veg',     'veg',     7900,  'Lemon rice • Vadai • Coconut chutney', 'Turmeric-yellow lemon rice with peanuts and curry leaves.', 450, 'mild', '{nuts}'),
    (ch[3], 'Chicken Biryani',     'non_veg', 'chicken', 14900, 'Chicken dum biryani • Raita • Boiled egg', 'Home-style dum biryani with tender chicken.', 690, 'medium', '{egg,dairy}'),
    (ch[3], 'Fish Curry Meal',     'non_veg', 'fish',    13900, 'Steamed rice • Fish kuzhambu • Fried fish piece', 'Tamarind fish kuzhambu, Chennai style.', 580, 'spicy', '{fish}'),
    (ch[3], 'Egg Biryani',         'non_veg', 'egg',     11900, 'Egg biryani • Raita • Onion salad', 'Fragrant biryani with masala-roasted eggs.', 600, 'medium', '{egg,dairy}');

  -- ---------- menus: the next 5 service days + the last 3 (history for reviews) ----------
  v_target := internal.order_target_date();
  d := v_target;
  for i in 1..5 loop
    while extract(isodow from d) > 5 loop d := d + 1; end loop;
    for k in 1..3 loop
      insert into public.menu_days (chef_id, date, published, published_at) values (ch[k], d, true, now());
      insert into public.menu_items (chef_id, menu_date, dish_id, is_special, free_meal_ok)
      select ch[k], d, ds.id,
             ds.name = case k when 1 then 'Chicken Curry Meal' when 2 then 'Veg Biryani' else 'Chicken Biryani' end,
             (k = 1 and ds.name in ('Sambar Rice Meal', 'Chicken Curry Meal')) or (k = 3 and ds.name = 'Egg Biryani')
      from public.dishes ds where ds.chef_id = ch[k];
    end loop;
    d := d + 1;
  end loop;

  d := internal.ist_today(); past := '{}';
  while coalesce(array_length(past, 1), 0) < 3 loop
    d := d - 1;
    if extract(isodow from d) <= 5 then past := past || d; end if;
  end loop;
  foreach d in array past loop
    for k in 1..3 loop
      insert into public.menu_days (chef_id, date, published, published_at) values (ch[k], d, true, now());
      insert into public.menu_items (chef_id, menu_date, dish_id) select ch[k], d, ds.id from public.dishes ds where ds.chef_id = ch[k];
    end loop;
  end loop;

  -- ---------- past delivered orders (paid) with verified reviews ----------
  -- (customer index, chef index, dish name, quantity, day index, rating, comment)
  declare
    rows text[][] := array[
      array['1','1','Sambar Rice Meal','1','1','5','Tastes exactly like my amma’s sambar. The potato fry was crisp!'],
      array['3','1','Chicken Curry Meal','1','1','5','Soft chicken, not too oily. Felt like a Sunday lunch at home.'],
      array['2','3','Chicken Biryani','2','2','5','Best biryani on OMR, and it came hot. Bought one for my teammate too.'],
      array['3','3','Chicken Biryani','1','3','4','Great taste, a little spicy for me but loved it.'],
      array['4','2','Veg Biryani','1','2','5','So light and fresh. No heaviness after lunch!'],
      array['1','2','Lemon Rice Combo','1','3','4','The vadai was perfect. Lemon rice could be a bit more tangy.'],
      array['4','1','Sambar Rice Meal','1','3','5','Homely and comforting. Will order every Monday.']];
    r text[]; v_unit int; v_fee int;
  begin
    foreach r slice 1 in array rows loop
      d := past[r[5]::int];
      select mi.id, ds.id, ds.price into v_mi, v_dish, v_unit from public.menu_items mi join public.dishes ds on ds.id = mi.dish_id
       where mi.chef_id = ch[r[2]::int] and mi.menu_date = d and ds.name = r[3];
      v_fee := coalesce(internal.chef_fee(ch[r[2]::int], internal.chef_distance(ch[r[2]::int], (select lat from public.addresses where id = ad[r[1]::int]), (select lng from public.addresses where id = ad[r[1]::int]))), 0);
      insert into public.checkouts (customer_id, date, address_id, address_snapshot, items_total, delivery_total, amount, status, paid_at, created_at)
      select cu[r[1]::int], d, a.id, jsonb_build_object('label', a.label, 'formatted_address', a.formatted_address, 'flat_floor', a.flat_floor, 'building', a.building, 'lat', a.lat, 'lng', a.lng),
             v_unit * r[4]::int, v_fee, v_unit * r[4]::int + v_fee, 'paid', d - 1 + time '19:30', d - 1 + time '19:25'
      from public.addresses a where a.id = ad[r[1]::int] returning id into v_co;
      insert into public.payments (checkout_id, customer_id, rzp_order_id, rzp_payment_id, amount, status, method, upi_app, paid_at)
      values (v_co, cu[r[1]::int], 'order_seed_' || left(v_co::text, 8), 'pay_seed_' || left(v_co::text, 8), v_unit * r[4]::int + v_fee, 'paid', 'upi', 'gpay', d - 1 + time '19:30');
      insert into public.orders (checkout_id, chef_id, customer_id, date, order_type, address_id, address_snapshot, slot_id, slot_label, items_total, delivery_fee, amount, status, confirmed_at, delivered_at, created_at)
      select v_co, ch[r[2]::int], cu[r[1]::int], d, 'paid', c.address_id, c.address_snapshot,
             (select id from public.delivery_slots where chef_id = ch[r[2]::int] order by sort limit 1), '12:00–12:30',
             c.items_total, c.delivery_total, c.amount, 'delivered', d - 1 + time '19:30', d + time '12:20', d - 1 + time '19:25'
      from public.checkouts c where c.id = v_co returning id into v_ord;
      insert into public.order_items (order_id, menu_item_id, dish_id, dish_name, dish_type, category, quantity, unit_price)
      select v_ord, v_mi, ds.id, ds.name, ds.dish_type, ds.category, r[4]::int, v_unit from public.dishes ds where ds.id = v_dish returning id into v_item;
      insert into public.reviews (order_item_id, order_id, dish_id, chef_id, customer_id, rating, comment, created_at)
      values (v_item, v_ord, v_dish, ch[r[2]::int], cu[r[1]::int], r[6]::int, r[7], d + time '14:30');
    end loop;
  end;

  -- ---------- one paid order for tomorrow (Priya → Lakshmi) ----------
  select mi.id, ds.id into v_mi, v_dish from public.menu_items mi join public.dishes ds on ds.id = mi.dish_id
   where mi.chef_id = ch[1] and mi.menu_date = v_target and ds.name = 'Sambar Rice Meal';
  insert into public.checkouts (customer_id, date, address_id, address_snapshot, items_total, delivery_total, amount, status, paid_at)
  select cu[1], v_target, a.id, jsonb_build_object('label', a.label, 'formatted_address', a.formatted_address, 'flat_floor', a.flat_floor, 'building', a.building, 'lat', a.lat, 'lng', a.lng),
         8900, 0, 8900, 'paid', now() from public.addresses a where a.id = ad[1] returning id into v_co;
  insert into public.payments (checkout_id, customer_id, rzp_order_id, rzp_payment_id, amount, status, method, upi_app, paid_at)
  values (v_co, cu[1], 'order_seed_next', 'pay_seed_next', 8900, 'paid', 'upi', 'gpay', now());
  insert into public.orders (checkout_id, chef_id, customer_id, date, order_type, address_id, address_snapshot, distance_m, slot_id, slot_label, items_total, delivery_fee, amount, status, confirmed_at)
  select v_co, ch[1], cu[1], v_target, 'paid', c.address_id, c.address_snapshot, 1057, (select id from public.delivery_slots where chef_id = ch[1] order by sort limit 1), '12:00–12:30',
         8900, 0, 8900, 'confirmed', now() from public.checkouts c where c.id = v_co returning id into v_ord;
  insert into public.order_items (order_id, menu_item_id, dish_id, dish_name, dish_type, category, quantity, unit_price)
  select v_ord, v_mi, ds.id, ds.name, ds.dish_type, ds.category, 1, 8900 from public.dishes ds where ds.id = v_dish;

  insert into public.notifications (customer_id, type, title, body) values
    (cu[1], 'welcome', 'Welcome to HomeBite! 🍱', 'Hi Priya! Three home chefs deliver to your office. Tap Home to see tomorrow’s menu.'),
    (ch[1], 'welcome_chef', 'Welcome, Chef Lakshmi 👩‍🍳', 'Your kitchen is live. Seed data is loaded for development.'),
    (v_owner, 'welcome', 'HomeBite marketplace is set up 🎉', '3 chefs, 5 customers and a week of menus are loaded for development.');
end $$;

-- weekly plans + add-ons (needs migrations 006–007)
do $$
declare l uuid := (select id from public.customers where code = 'CH001');
        m uuid := (select id from public.customers where code = 'CH002');
        r uuid := (select id from public.customers where code = 'CH003');
begin
  if l is null then return; end if;
  if not exists (select 1 from public.package_plans where chef_id = l) then
    insert into public.package_plans (chef_id, name, description, price, meals, nonveg_meals) values
      (l, 'Weekly Lunch', 'Five home lunches, veg or non-veg. Delivery included.', 50000, 5, 2);
    insert into public.addons (chef_id, name, price, max_qty, description) values
      (l, 'Extra chapati', 2000, 3, '2 soft chapatis'), (l, 'Curd cup', 1500, 2, 'Fresh home-set curd');
  end if;
  if m is not null and not exists (select 1 from public.package_plans where chef_id = m) then
    insert into public.package_plans (chef_id, name, description, price, meals, nonveg_meals) values
      (m, 'Veg Week', 'Pure veg, less oil, five weekday lunches.', 45000, 5, 0);
    insert into public.addons (chef_id, name, price, max_qty, description) values (m, 'Payasam', 3000, 2, 'Sweet of the day');
  end if;
  if r is not null and not exists (select 1 from public.package_plans where chef_id = r) then
    insert into public.package_plans (chef_id, name, description, price, meals, nonveg_meals) values
      (r, 'Biryani Week', 'Five days of slow-cooked biryani.', 65000, 5, 5);
    insert into public.addons (chef_id, name, price, max_qty, description) values
      (r, 'Extra raita', 1500, 2, null), (r, 'Chicken 65', 6000, 2, 'Crispy, spicy, 6 pieces');
  end if;
end $$;
