-- HomeBite · DEVELOPMENT ONLY · weekly plans + add-ons for the three test chefs (placeholders; chefs edit them in the app).
-- Safe to run more than once. Also included at the end of seed.sql.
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

-- Package options for Lakshmi (CH001): one plan per "non-veg days a week" choice (spec §22.4). Placeholder prices
-- (Pure Veg ₹425, 3-Day ₹509, Full ₹565 from the original seed list; 4-Day ₹539 is a placeholder). Safe to re-run.
do $$
declare l uuid := (select id from public.customers where code = 'CH001');
begin
  if l is null then return; end if;
  insert into public.package_plans (chef_id, name, description, price, meals, nonveg_meals)
  select l, x.name, x.description, x.price, 5, x.nv from (values
      ('Pure Veg', 'Five veg home lunches a week.', 42500, 0),
      ('3-Day Non-Veg', 'Up to 3 non-veg days a week, veg the rest.', 50900, 3),
      ('4-Day Non-Veg', 'Up to 4 non-veg days a week, veg the rest.', 53900, 4),
      ('Full Non-Veg', 'Non-veg any day of the week.', 56500, 5)) as x(name, description, price, nv)
  where not exists (select 1 from public.package_plans p where p.chef_id = l and p.nonveg_meals = x.nv);
end $$;
