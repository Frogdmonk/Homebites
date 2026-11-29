-- HomeBite · 009 · a daily limit on each dish (spec §22.4: chef capacity).
-- "How many can you cook a day?" lives on the dish. Every time the dish goes on a menu, that day starts with
-- the same limit (menu_items.capacity); the chef can still change one day on the Menu tab. Customers see
-- "N left" and can't choose it at 0 (enforced in internal.choose, migration 007).

alter table public.dishes
  add column if not exists daily_limit integer check (daily_limit is null or daily_limit between 1 and 500);   -- null = no limit

-- New menu items start with the dish's limit, unless a limit was given.
create or replace function internal.menu_item_default_capacity() returns trigger
language plpgsql security definer set search_path = public, internal as $$
begin
  if new.capacity is null then
    select d.daily_limit into new.capacity from public.dishes d where d.id = new.dish_id;
  end if;
  return new;
end $$;
drop trigger if exists menu_item_default_capacity on public.menu_items;
create trigger menu_item_default_capacity before insert on public.menu_items
  for each row execute function internal.menu_item_default_capacity();

-- Set or clear (null) a dish's daily limit. Today's and future menus that still follow the dish's limit
-- (no limit, or the old one) switch to the new one; days the chef changed by hand keep theirs.
create or replace function public.chef_set_dish_limit(p_dish_id uuid, p_limit integer) returns void
language plpgsql security definer set search_path = public, internal as $$
declare v_chef uuid := internal.assert_chef(); v_old integer;
begin
  if p_limit is not null and (p_limit < 1 or p_limit > 500) then raise exception 'bad_limit'; end if;
  select daily_limit into v_old from public.dishes where id = p_dish_id and chef_id = v_chef for update;
  if not found then raise exception 'dish_not_found'; end if;
  update public.dishes set daily_limit = p_limit where id = p_dish_id;
  update public.menu_items set capacity = p_limit
   where dish_id = p_dish_id and chef_id = v_chef and menu_date >= internal.ist_today() and removed_at is null
     and capacity is not distinct from v_old;
end $$;
revoke all on function public.chef_set_dish_limit(uuid, integer) from public, anon;
grant execute on function public.chef_set_dish_limit(uuid, integer) to authenticated;
