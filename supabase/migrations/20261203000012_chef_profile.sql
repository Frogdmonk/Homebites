-- HomeBite · 012 · a chef's public profile (spec §21.3): rating summary, the menu they've served with each dish's
-- rating and how often it was served, verified reviews, and their packages. Public facts only — never the kitchen pin.

create or replace function public.chef_profile(p_chef uuid) returns jsonb
language sql stable security definer set search_path = public, internal as $$
  select jsonb_build_object(
    'chef', internal.chef_card(ch.id),
    'selection_cutoff', to_char(ch.selection_cutoff, 'HH24:MI'),
    -- 5 → 1 stars: how many reviews gave each
    'distribution', (select jsonb_build_object('5', count(*) filter (where r.rating = 5), '4', count(*) filter (where r.rating = 4),
                       '3', count(*) filter (where r.rating = 3), '2', count(*) filter (where r.rating = 2), '1', count(*) filter (where r.rating = 1))
                     from public.reviews r where r.chef_id = ch.id),
    'lunches_served', (select count(*) from public.orders o where o.chef_id = ch.id and o.status in ('delivered', 'resolved')),
    -- the menu they've served: every active dish, most-served first, with its own rating
    'dishes', coalesce((select jsonb_agg(x order by x.served desc, x.rating desc nulls last, x.name) from (
        select d.id, d.name, d.category, d.dish_type, d.photo_url, d.sides, d.description, d.kcal_approx, d.spice,
          (select round(avg(r.rating)::numeric, 1) from public.reviews r where r.dish_id = d.id) as rating,
          (select count(*) from public.reviews r where r.dish_id = d.id) as reviews,
          (select count(*) from public.order_items oi join public.orders o on o.id = oi.order_id
            where oi.dish_id = d.id and o.status in ('delivered', 'resolved')) as served,
          (select max(o.date) from public.order_items oi join public.orders o on o.id = oi.order_id
            where oi.dish_id = d.id and o.status in ('delivered', 'resolved')) as last_served
        from public.dishes d where d.chef_id = ch.id and d.is_active) x), '[]'),
    -- verified reviews (only people who received the dish can write one): first name + photo, never the phone
    'reviews', coalesce((select jsonb_agg(x order by x.created_at desc) from (
        select r.id, r.rating, r.comment, r.created_at, d.name as dish_name, d.category as dish_category,
               split_part(c.name, ' ', 1) as name, c.photo_url
        from public.reviews r join public.customers c on c.id = r.customer_id join public.dishes d on d.id = r.dish_id
        where r.chef_id = ch.id order by r.created_at desc limit 30) x), '[]'),
    'plans', coalesce((select jsonb_agg(to_jsonb(p) - 'chef_id' order by p.nonveg_meals, p.price) from public.package_plans p where p.chef_id = ch.id and p.is_active), '[]'))
  from public.chefs ch where ch.id = p_chef and ch.status = 'live'
$$;

revoke all on function public.chef_profile(uuid) from public, anon;
grant execute on function public.chef_profile(uuid) to authenticated;
