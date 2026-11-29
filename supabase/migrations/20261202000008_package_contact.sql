-- HomeBite · 008 · package day: the chef's phone for the customer (call / WhatsApp), subscribers only.
create or replace function public.package_day_contact(p_order_id uuid) returns jsonb
language sql stable security definer set search_path = public, internal as $$
  select jsonb_build_object('chef_phone', c.phone, 'chef_name', c.name)
  from public.orders o join public.customers c on c.id = o.chef_id
  where o.id = p_order_id and o.order_type = 'package' and o.customer_id = internal.my_customer_id()
$$;
revoke all on function public.package_day_contact(uuid) from public, anon;
grant execute on function public.package_day_contact(uuid) to authenticated;

-- The chef's menu for one day, now with package controls: sold out, capacity, how many chose it, and the
-- same-day selection cutoff (packages choose on the day, spec §22).
create or replace function public.chef_menu(p_date date) returns jsonb
language sql stable security definer set search_path = public, internal as $$
  select jsonb_build_object('date', p_date, 'published', internal.is_published(internal.my_chef_id(), p_date),
    'closed', internal.is_closed(internal.my_chef_id(), p_date), 'cutoff_at', internal.package_cutoff_at(internal.my_chef_id(), p_date),
    'items', coalesce((select jsonb_agg(jsonb_build_object('menu_item_id', mi.id, 'dish_id', mi.dish_id, 'is_special', mi.is_special, 'free_meal_ok', mi.free_meal_ok,
                         'sold_out', mi.sold_out, 'capacity', mi.capacity,
                         'taken', (select count(*) from public.orders o join public.order_items oi on oi.order_id = o.id
                                   where oi.menu_item_id = mi.id and o.status in ('confirmed', 'delivered', 'delivery_issue', 'resolved'))))
                       from public.menu_items mi where mi.chef_id = internal.my_chef_id() and mi.menu_date = p_date and mi.removed_at is null), '[]'))
$$;

-- The chef's same-day selection cutoff (spec §22.3). After the 9:30 reminder and 9:45 follow-up, so 10:00–11:30.
create or replace function public.chef_set_selection_cutoff(p_time time) returns void
language plpgsql security definer set search_path = public, internal as $$
declare v_chef uuid := internal.assert_chef();
begin
  if p_time is null or p_time < '10:00' or p_time > '11:30' then raise exception 'bad_cutoff'; end if;
  update public.chefs set selection_cutoff = p_time where id = v_chef;
end $$;
revoke all on function public.chef_set_selection_cutoff(time) from public, anon;
grant execute on function public.chef_set_selection_cutoff(time) to authenticated;
