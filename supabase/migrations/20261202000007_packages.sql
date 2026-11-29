-- HomeBite · 007 · weekly meal packages, add-ons, Kutti Wallet, same-day choice (spec.md §22)
-- Each package day is an ORDER (order_type 'package'), so the chef's delivery run, Delivered/Problem,
-- refunds-to-verify, reviews and payouts keep working. Credits are never stored as a number: they are
-- worked out from the package's orders (reserved = confirmed, consumed = delivered/resolved/issue/closed).
-- Kutti Wallet is an append-only ledger with idempotency keys; balance = sum of entries, never negative.

-- =====================================================================
-- Settings & chef fields
-- =====================================================================
alter table public.settings
  add column if not exists menu_push_time      time not null default '08:00',
  add column if not exists reminder_push_time  time not null default '09:30',
  add column if not exists chef_followup_time  time not null default '09:45',
  add column if not exists max_skips_per_package integer not null default 2 check (max_skips_per_package between 0 and 10),
  add column if not exists credit_expiry_days  integer not null default 14 check (credit_expiry_days between 0 and 90);
alter table public.chefs
  add column if not exists selection_cutoff time not null default '10:00' check (selection_cutoff between '08:30' and '12:00');
alter table public.menu_items
  add column if not exists sold_out boolean not null default false,
  add column if not exists capacity integer check (capacity is null or capacity >= 0);   -- max portions that day (null = no limit)

-- =====================================================================
-- Plans, subscriptions
-- =====================================================================
create type public.subscription_status as enum ('awaiting_payment', 'active', 'completed', 'expired');

create table public.package_plans (
  id           uuid primary key default gen_random_uuid(),
  chef_id      uuid not null references public.chefs (id) on delete cascade,
  name         text not null check (length(trim(name)) between 1 and 60),
  description  text,
  price        integer not null check (price > 0),
  meals        integer not null check (meals between 1 and 30),
  nonveg_meals integer not null default 0 check (nonveg_meals >= 0),
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  check (nonveg_meals <= meals)
);
create index on public.package_plans (chef_id);

create table public.subscriptions (
  id               uuid primary key default gen_random_uuid(),
  customer_id      uuid not null references public.customers (id),
  chef_id          uuid not null references public.chefs (id),
  plan_id          uuid references public.package_plans (id) on delete set null,
  name             text not null,                 -- plan snapshot (price changes never touch a bought package)
  price            integer not null,
  meals            integer not null,
  nonveg_meals     integer not null,
  status           public.subscription_status not null default 'awaiting_payment',
  address_id       uuid references public.addresses (id),
  address_snapshot jsonb not null,
  distance_m       integer,
  window_start     time,
  start_date       date,
  end_date         date,                          -- expected last day (extended by skips)
  credits_expire_on date,                         -- unused credits lapse after this day
  skips_used       integer not null default 0,
  paid_at          timestamptz,
  created_at       timestamptz not null default now()
);
create index on public.subscriptions (chef_id, status);
create index on public.subscriptions (customer_id, status);

alter table public.checkouts
  add column if not exists kind text not null default 'order' check (kind in ('order', 'subscription', 'addons')),
  add column if not exists subscription_id uuid references public.subscriptions (id),
  add column if not exists order_id uuid references public.orders (id);

alter table public.orders
  add column if not exists subscription_id   uuid references public.subscriptions (id),
  add column if not exists selected_by       text check (selected_by in ('customer', 'chef')),
  add column if not exists selected_by_id    uuid references public.customers (id),
  add column if not exists selected_at       timestamptz,
  add column if not exists notified_at       timestamptz,
  add column if not exists reminded_at       timestamptz,
  add column if not exists chef_alerted_at   timestamptz,
  add column if not exists addons_total      integer not null default 0,
  add column if not exists addons_wallet_paid integer not null default 0,
  add column if not exists addons_upi_due    integer not null default 0,
  add column if not exists addons_status     text not null default 'none' check (addons_status in ('none', 'paid', 'pending_payment'));
create unique index orders_one_per_package_day on public.orders (subscription_id, date) where subscription_id is not null;

-- =====================================================================
-- Add-ons
-- =====================================================================
create table public.addons (
  id          uuid primary key default gen_random_uuid(),
  chef_id     uuid not null references public.chefs (id) on delete cascade,
  name        text not null check (length(trim(name)) between 1 and 60),
  description text,
  photo_url   text,
  price       integer not null check (price > 0),
  max_qty     integer not null default 3 check (max_qty between 1 and 20),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);
create index on public.addons (chef_id);

create table public.order_addons (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references public.orders (id) on delete cascade,
  addon_id   uuid not null references public.addons (id),
  name       text not null,
  quantity   integer not null check (quantity between 1 and 20),
  unit_price integer not null check (unit_price >= 0),
  line_total integer generated always as (quantity * unit_price) stored
);
create index on public.order_addons (order_id);

-- =====================================================================
-- Kutti Wallet (ledger) · push tokens · push outbox
-- =====================================================================
create table public.wallet_entries (
  id              uuid primary key default gen_random_uuid(),
  customer_id     uuid not null references public.customers (id),
  amount          integer not null check (amount <> 0),          -- + credit, − debit (paise)
  kind            text not null check (kind in ('refund', 'addon_payment', 'addon_refund', 'adjustment')),
  description     text not null,
  order_id        uuid references public.orders (id),
  subscription_id uuid references public.subscriptions (id),
  idempotency_key text not null unique,
  created_at      timestamptz not null default now()
);
create index on public.wallet_entries (customer_id, created_at desc);

alter table public.refunds alter column order_id drop not null;
alter table public.refunds
  add column if not exists checkout_id uuid references public.checkouts (id),
  add column if not exists to_wallet boolean not null default false;

create table public.push_tokens (
  token       text primary key,
  customer_id uuid not null references public.customers (id) on delete cascade,
  platform    text,
  updated_at  timestamptz not null default now()
);
create table public.push_outbox (
  id              uuid primary key default gen_random_uuid(),
  notification_id uuid not null unique references public.notifications (id) on delete cascade,
  customer_id     uuid not null,
  title           text not null,
  body            text not null,
  data            jsonb not null default '{}',
  status          text not null default 'queued' check (status in ('queued', 'sent', 'failed', 'no_device')),
  attempts        integer not null default 0,
  error           text,
  created_at      timestamptz not null default now(),
  sent_at         timestamptz
);
-- every in-app notification is also queued once for push (send-push Edge Function delivers it; W4)
create or replace function internal.queue_push() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.customer_id is not null then
    insert into public.push_outbox (notification_id, customer_id, title, body, data) values (new.id, new.customer_id, new.title, new.body, new.data)
    on conflict (notification_id) do nothing;
  end if;
  return null;
end $$;
create trigger notifications_queue_push after insert on public.notifications for each row execute function internal.queue_push();

-- =====================================================================
-- Helpers
-- =====================================================================
-- The n-th service weekday counting d itself (d must be a weekday; weekends are skipped)
create or replace function internal.add_weekdays(d date, n integer) returns date
language plpgsql immutable as $$
declare x date := d; k integer := 0;
begin
  if n <= 0 then return d; end if;
  loop
    if extract(isodow from x) <= 5 then k := k + 1; exit when k = n; end if;
    x := x + 1;
  end loop;
  return x;
end $$;

create or replace function internal.package_cutoff_at(p_chef uuid, d date) returns timestamptz
language sql stable security definer set search_path = public as $$
  select (d + c.selection_cutoff) at time zone s.timezone from public.chefs c, public.settings s where c.id = p_chef and s.id
$$;
create or replace function internal.today_at(t time) returns timestamptz
language sql stable security definer set search_path = public, internal as $$
  select (internal.ist_today() + t) at time zone (select timezone from public.settings where id)
$$;

-- Value of one package meal (for payouts and refunds-to-wallet)
create or replace function internal.meal_value(p_sub uuid) returns integer
language sql stable security definer set search_path = public as $$
  select round(price::numeric / greatest(meals, 1))::int from public.subscriptions where id = p_sub
$$;

-- Credits worked out from the package's own orders (never stored)
create or replace function internal.sub_usage(p_sub uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with o as (
    select o.status, o.cancel_reason, exists (select 1 from public.order_items oi where oi.order_id = o.id and oi.category = 'non_veg') as nv
    from public.orders o where o.subscription_id = p_sub
  ), c as (
    select
      count(*) filter (where status in ('delivered', 'resolved', 'delivery_issue') or (status = 'cancelled' and cancel_reason = 'kitchen_closed'))::int as used,
      count(*) filter (where status = 'confirmed')::int as reserved,
      count(*) filter (where nv and (status in ('delivered', 'resolved', 'delivery_issue') or (status = 'cancelled' and cancel_reason = 'kitchen_closed')))::int as nv_used,
      count(*) filter (where nv and status = 'confirmed')::int as nv_reserved,
      count(*) filter (where status = 'skipped')::int as skipped
    from o)
  select jsonb_build_object('used', c.used, 'reserved', c.reserved, 'remaining', s.meals - c.used - c.reserved,
    'nv_used', c.nv_used, 'nv_reserved', c.nv_reserved, 'nv_remaining', s.nonveg_meals - c.nv_used - c.nv_reserved, 'skipped', c.skipped)
  from c, public.subscriptions s where s.id = p_sub
$$;

create or replace function internal.wallet_balance(p_customer uuid) returns integer
language sql stable security definer set search_path = public as $$
  select coalesce(sum(amount), 0)::int from public.wallet_entries where customer_id = p_customer
$$;

-- Post one wallet entry. Same key twice = no-op. Debits never take the balance below zero (customer row locked).
create or replace function internal.wallet_post(p_customer uuid, p_amount integer, p_kind text, p_desc text, p_key text,
  p_order uuid default null, p_sub uuid default null) returns boolean
language plpgsql security definer set search_path = public, internal as $$
begin
  if p_amount = 0 then return false; end if;
  perform 1 from public.customers where id = p_customer for update;
  if exists (select 1 from public.wallet_entries where idempotency_key = p_key) then return false; end if;
  if p_amount < 0 and internal.wallet_balance(p_customer) + p_amount < 0 then raise exception 'insufficient_wallet'; end if;
  insert into public.wallet_entries (customer_id, amount, kind, description, order_id, subscription_id, idempotency_key)
  values (p_customer, p_amount, p_kind, p_desc, p_order, p_sub, p_key);
  return true;
end $$;

-- Refunds on package orders without a UPI payment go to Kutti Wallet straight away (processed, once).
create or replace function internal.refund_to_wallet() returns trigger
language plpgsql security definer set search_path = public, internal as $$
declare o public.orders;
begin
  if new.status <> 'requested' or new.payment_id is not null or new.order_id is null then return new; end if;
  select * into o from public.orders where id = new.order_id;
  if o.order_type <> 'package' then return new; end if;
  perform internal.wallet_post(o.customer_id, new.amount, 'refund', 'Refund · ' || o.number, 'refund:' || new.id, o.id, o.subscription_id);
  new.status := 'processed'; new.to_wallet := true; new.processed_at := internal.app_now();
  perform internal.notify(o.customer_id, 'wallet_credit', 'Kutti Wallet +' || internal.rupees(new.amount), 'Refund for ' || o.number || ' is in your Kutti Wallet.', jsonb_build_object('order_id', o.id));
  return new;
end $$;
create trigger refunds_package_wallet before insert or update of status on public.refunds for each row execute function internal.refund_to_wallet();

-- Package orders: money "paid" = meal value + add-ons paid; refunds of package orders never go back via the meal's UPI
create or replace function internal.paid_total(p_order uuid) returns integer
language sql stable security definer set search_path = public, internal as $$
  select case
    when o.order_type = 'package' then case when o.status in ('confirmed', 'delivered', 'delivery_issue', 'resolved', 'cancelled') then o.items_total else 0 end
    when o.order_type = 'paid' and c.status = 'paid' then o.amount else 0 end
  from public.orders o left join public.checkouts c on c.id = o.checkout_id where o.id = p_order
$$;
create or replace function internal.last_paid_payment(p_order uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select p.id from public.payments p join public.orders o on o.checkout_id = p.checkout_id
  where o.id = p_order and o.order_type <> 'package' and p.status = 'paid' order by p.paid_at desc nulls last limit 1
$$;

-- Give back a package order's add-on money (wallet part → wallet, UPI part → the UPI it came from)
create or replace function internal.refund_addons(p_order uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, internal as $$
declare o public.orders; v_pay uuid; v_upi integer;
begin
  select * into o from public.orders where id = p_order for update;
  if o.addons_wallet_paid > 0 then
    perform internal.wallet_post(o.customer_id, o.addons_wallet_paid, 'addon_refund', 'Add-ons refunded · ' || o.number,
      'addon_refund:' || o.id || ':' || coalesce(o.selected_at::text, ''), o.id, o.subscription_id);
  end if;
  select p.id, p.amount into v_pay, v_upi from public.checkouts c join public.payments p on p.checkout_id = c.id
   where c.order_id = o.id and c.kind = 'addons' and p.status = 'paid' order by p.paid_at desc limit 1;
  if o.addons_status = 'paid' and v_pay is not null and v_upi > 0
     and not exists (select 1 from public.refunds where payment_id = v_pay) then
    insert into public.refunds (order_id, payment_id, amount, reason, status, decision_note) values (o.id, v_pay, v_upi, 'customer_cancel', 'requested', p_reason);
  end if;
  delete from public.order_addons where order_id = o.id;
  update public.checkouts set status = 'cancelled' where order_id = o.id and kind = 'addons' and status = 'awaiting_payment';
  update public.orders set addons_total = 0, addons_wallet_paid = 0, addons_upi_due = 0, addons_status = 'none',
    items_total = items_total - o.addons_total, amount = amount - o.addons_total where id = o.id;
end $$;

-- Cancel & refund (closures, menu changes): package orders → meal value + add-ons back to Kutti Wallet; credit counts as used
create or replace function internal.cancel_and_refund(p_order uuid, p_reason public.refund_reason, p_note text) returns integer
language plpgsql security definer set search_path = public, internal as $$
declare o public.orders; v_amt integer;
begin
  select * into o from public.orders where id = p_order for update;
  if o.order_type = 'package' then
    if o.status <> 'confirmed' then
      update public.orders set status = 'unconfirmed', cancel_reason = p_note where id = o.id and status in ('awaiting_selection', 'pending_chef');
      return 0;
    end if;
    update public.orders set status = 'cancelled', cancelled_at = internal.app_now(), cancel_reason = p_note where id = o.id;
    v_amt := o.items_total;
    if v_amt > 0 then insert into public.refunds (order_id, amount, reason, status) values (o.id, v_amt, p_reason, 'requested'); end if;
    return v_amt;
  end if;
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

-- Skips and the expected end date always follow the package's orders (a skip changed back to a meal gives the skip back).
create or replace function internal.recalc_sub(p_sub uuid) returns void
language plpgsql security definer set search_path = public, internal as $$
declare v_skips integer;
begin
  select count(*) into v_skips from public.orders where subscription_id = p_sub and status = 'skipped';
  update public.subscriptions set skips_used = v_skips,
    end_date = internal.add_weekdays(start_date, meals + v_skips),
    credits_expire_on = internal.add_weekdays(start_date, meals + v_skips) + (select credit_expiry_days from public.settings where id)
  where id = p_sub and start_date is not null;
end $$;

create or replace function internal.sub_json(p_sub uuid) returns jsonb
language sql stable security definer set search_path = public, internal as $$
  select to_jsonb(s) - 'address_snapshot' || internal.sub_usage(s.id) || jsonb_build_object(
    'chef', internal.chef_card(s.chef_id), 'meal_value', internal.meal_value(s.id),
    'max_skips', (select max_skips_per_package from public.settings where id))
  from public.subscriptions s where s.id = p_sub
$$;

-- =====================================================================
-- Customer: discover chefs' packages, buy, see, choose, skip, wallet
-- =====================================================================
-- Chefs who deliver to an address, with their plans and a peek at their dishes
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
      'my_active', exists (select 1 from public.subscriptions s where s.chef_id = c.id and s.customer_id = v_cid and s.status = 'active')) as j
    from public.chefs c where c.status = 'live'
      and internal.chef_delivers(c.id, internal.distance_m(c.kitchen_lat, c.kitchen_lng, a.lat, a.lng))
      and exists (select 1 from public.package_plans p where p.chef_id = c.id and p.is_active)) x), '[]');
end $$;

-- Buy a plan: creates the package (awaiting payment) + a checkout to pay with the existing UPI flow.
create or replace function public.buy_package(p_plan_id uuid, p_address_id uuid, p_window_start time default null) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare v_cid uuid := internal.my_customer_id(); p public.package_plans; a public.addresses; v_dist integer; v_sub uuid; v_co uuid; s public.settings; v_snap jsonb;
begin
  if v_cid is null then raise exception 'not_registered'; end if;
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
  insert into public.subscriptions (customer_id, chef_id, plan_id, name, price, meals, nonveg_meals, address_id, address_snapshot, distance_m, window_start)
  values (v_cid, p.chef_id, p.id, p.name, p.price, p.meals, p.nonveg_meals, a.id, v_snap, v_dist,
          coalesce(p_window_start, (select preferred_window_start from public.customers where id = v_cid)))
  returning id into v_sub;
  insert into public.checkouts (customer_id, date, address_id, address_snapshot, items_total, delivery_total, amount, expires_at, kind, subscription_id)
  values (v_cid, internal.next_weekday(internal.ist_today()), a.id, v_snap, p.price, 0, p.price,
          internal.app_now() + make_interval(mins => s.payment_window_minutes), 'subscription', v_sub)
  returning id into v_co;
  return jsonb_build_object('subscription_id', v_sub, 'checkout_id', v_co, 'amount', p.price);
end $$;

create or replace function internal.activate_subscription(p_sub uuid) returns void
language plpgsql security definer set search_path = public, internal as $$
declare s public.subscriptions; v_start date; v_end date;
begin
  select * into s from public.subscriptions where id = p_sub for update;
  if s.status <> 'awaiting_payment' and s.status <> 'expired' then return; end if;
  v_start := internal.next_weekday(internal.ist_today());
  v_end := internal.add_weekdays(v_start, s.meals);
  update public.subscriptions set status = 'active', paid_at = internal.app_now(), start_date = v_start, end_date = v_end,
    credits_expire_on = v_end + (select credit_expiry_days from public.settings where id) where id = s.id;
  perform internal.notify(s.customer_id, 'package_active', 'Your weekly package is active 🎉',
    s.meals || ' home-cooked meals from ' || (select kitchen_name from public.chefs where id = s.chef_id) || ', starting ' || to_char(v_start, 'FMDay DD Mon') || '. I’ll send the menu every morning at 8.',
    jsonb_build_object('subscription_id', s.id));
  perform internal.notify(s.chef_id, 'new_subscriber', 'New weekly subscriber 🎉',
    (select name from public.customers where id = s.customer_id) || ' bought “' || s.name || '” starting ' || to_char(v_start, 'FMDay DD Mon') || '.', jsonb_build_object('subscription_id', s.id));
end $$;

create or replace function public.my_packages() returns jsonb
language sql stable security definer set search_path = public, internal as $$
  select coalesce(jsonb_agg(internal.sub_json(s.id) || jsonb_build_object(
      'today', (select jsonb_build_object('order_id', o.id, 'date', o.date, 'status', o.status, 'selected_by', o.selected_by,
                  'dish', (select jsonb_build_object('name', oi.dish_name, 'category', oi.category) from public.order_items oi where oi.order_id = o.id limit 1),
                  'addons', coalesce((select jsonb_agg(jsonb_build_object('name', x.name, 'quantity', x.quantity)) from public.order_addons x where x.order_id = o.id), '[]'),
                  'addons_status', o.addons_status, 'addons_upi_due', o.addons_upi_due,
                  'cutoff_at', internal.package_cutoff_at(o.chef_id, o.date))
                from public.orders o where o.subscription_id = s.id and o.date = internal.ist_today()))
    order by s.status = 'active' desc, s.created_at desc), '[]')
  from public.subscriptions s where s.customer_id = internal.my_customer_id() and s.status in ('active', 'completed', 'expired') and s.paid_at is not null
$$;

-- Today's choice screen for one package order: the chef's menu (with what this package still allows) + add-ons.
create or replace function public.package_day(p_order_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, internal as $$
declare v_cid uuid := internal.my_customer_id(); v_chef uuid := internal.my_chef_id(); o public.orders; u jsonb;
begin
  select * into o from public.orders where id = p_order_id and order_type = 'package';
  if o.id is null or (o.customer_id is distinct from v_cid and o.chef_id is distinct from v_chef and not public.is_owner()) then raise exception 'order_not_found'; end if;
  u := internal.sub_usage(o.subscription_id);
  return jsonb_build_object(
    'order', jsonb_build_object('id', o.id, 'number', o.number, 'date', o.date, 'status', o.status, 'selected_by', o.selected_by,
       'addons_status', o.addons_status, 'addons_upi_due', o.addons_upi_due, 'addons_total', o.addons_total,
       'menu_item_id', (select oi.menu_item_id from public.order_items oi where oi.order_id = o.id limit 1),
       'addons', coalesce((select jsonb_agg(jsonb_build_object('addon_id', x.addon_id, 'quantity', x.quantity)) from public.order_addons x where x.order_id = o.id), '[]')),
    'cutoff_at', internal.package_cutoff_at(o.chef_id, o.date), 'server_now', internal.app_now(),
    'usage', u, 'subscription', internal.sub_json(o.subscription_id), 'wallet', internal.wallet_balance(o.customer_id),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', mi.id, 'is_special', mi.is_special, 'sold_out', mi.sold_out,
        'left', case when mi.capacity is null then null else greatest(mi.capacity - (select count(*) from public.orders x join public.order_items xi on xi.order_id = x.id
                  where xi.menu_item_id = mi.id and x.status in ('confirmed', 'delivered') and x.id <> o.id), 0) end,
        'dish', jsonb_build_object('id', d.id, 'name', d.name, 'category', d.category, 'dish_type', d.dish_type, 'sides', d.sides,
                                   'description', d.description, 'photo_url', d.photo_url, 'kcal_approx', d.kcal_approx, 'spice', d.spice),
        'rating', (select round(avg(r.rating)::numeric, 1) from public.reviews r where r.dish_id = d.id),
        'reviews', (select count(*) from public.reviews r where r.dish_id = d.id)) order by d.category desc, mi.is_special desc, d.name)
      from public.menu_items mi join public.dishes d on d.id = mi.dish_id
      where mi.chef_id = o.chef_id and mi.menu_date = o.date and mi.removed_at is null and internal.is_published(o.chef_id, o.date)), '[]'),
    'addon_menu', coalesce((select jsonb_agg(to_jsonb(ad) - 'chef_id' order by ad.price) from public.addons ad where ad.chef_id = o.chef_id and ad.is_active), '[]'));
end $$;

-- Shared by the customer's choice and the chef recording a customer-approved choice.
-- p_menu_item null + p_skip = skip the day. p_addons: [{"addon_id": "...", "quantity": 1}] (customer only).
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
    select max_skips_per_package into v_max_skips from public.settings where id;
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

create or replace function public.package_choose(p_order_id uuid, p_menu_item_id uuid, p_addons jsonb default '[]') returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order_id and order_type = 'package' and customer_id = internal.my_customer_id() for update;
  if o.id is null then raise exception 'order_not_found'; end if;
  return internal.choose(o, p_menu_item_id, false, p_addons, 'customer');
end $$;

create or replace function public.package_skip(p_order_id uuid) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order_id and order_type = 'package' and customer_id = internal.my_customer_id() for update;
  if o.id is null then raise exception 'order_not_found'; end if;
  return internal.choose(o, null, true, null, 'customer');
end $$;

-- Chef records a customer-approved choice (after a call / WhatsApp). Allowed after the cutoff (chef approval).
create or replace function public.chef_record_choice(p_order_id uuid, p_menu_item_id uuid, p_skip boolean default false) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order_id and order_type = 'package' and chef_id = internal.my_chef_id() for update;
  if o.id is null then raise exception 'order_not_found'; end if;
  return internal.choose(o, p_menu_item_id, coalesce(p_skip, false), null, 'chef');
end $$;

create or replace function public.my_wallet() returns jsonb
language sql stable security definer set search_path = public, internal as $$
  select jsonb_build_object('balance', internal.wallet_balance(internal.my_customer_id()),
    'entries', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'amount', w.amount, 'kind', w.kind, 'description', w.description,
                'order_id', w.order_id, 'order_number', (select number from public.orders where id = w.order_id), 'created_at', w.created_at) order by w.created_at desc)
              from public.wallet_entries w where w.customer_id = internal.my_customer_id()), '[]'),
    'meal_credits', coalesce((select sum((internal.sub_usage(s.id) ->> 'remaining')::int) from public.subscriptions s
                              where s.customer_id = internal.my_customer_id() and s.status = 'active'), 0))
$$;

create or replace function public.register_push_token(p_token text, p_platform text default null) returns void
language plpgsql security definer set search_path = public, internal as $$
declare v_cid uuid := internal.my_customer_id();
begin
  if v_cid is null then raise exception 'not_registered'; end if;
  insert into public.push_tokens (token, customer_id, platform) values (p_token, v_cid, p_platform)
  on conflict (token) do update set customer_id = excluded.customer_id, platform = excluded.platform, updated_at = now();
end $$;

-- =====================================================================
-- Chef: plans, add-ons, menu controls, the day's package board
-- =====================================================================
create or replace function public.chef_save_plan(p_plan_id uuid, p_name text, p_price integer, p_meals integer, p_nonveg integer,
  p_description text default null, p_active boolean default true) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare v_chef uuid := internal.assert_chef(); v_id uuid;
begin
  if coalesce(trim(p_name), '') = '' then raise exception 'name_required'; end if;
  if p_price is null or p_price <= 0 then raise exception 'bad_price'; end if;
  if p_meals is null or p_meals < 1 or p_meals > 30 or p_nonveg < 0 or p_nonveg > p_meals then raise exception 'bad_plan'; end if;
  if p_plan_id is null then
    insert into public.package_plans (chef_id, name, description, price, meals, nonveg_meals, is_active)
    values (v_chef, trim(p_name), p_description, p_price, p_meals, p_nonveg, coalesce(p_active, true)) returning id into v_id;
  else
    update public.package_plans set name = trim(p_name), description = p_description, price = p_price, meals = p_meals, nonveg_meals = p_nonveg, is_active = coalesce(p_active, is_active)
    where id = p_plan_id and chef_id = v_chef returning id into v_id;
    if v_id is null then raise exception 'plan_not_found'; end if;
  end if;
  return (select to_jsonb(p) from public.package_plans p where p.id = v_id);
end $$;

create or replace function public.chef_save_addon(p_addon_id uuid, p_name text, p_price integer, p_max_qty integer default 3,
  p_description text default null, p_photo_url text default null, p_active boolean default true) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare v_chef uuid := internal.assert_chef(); v_id uuid;
begin
  if coalesce(trim(p_name), '') = '' then raise exception 'name_required'; end if;
  if p_price is null or p_price <= 0 then raise exception 'bad_price'; end if;
  if p_addon_id is null then
    insert into public.addons (chef_id, name, price, max_qty, description, photo_url, is_active)
    values (v_chef, trim(p_name), p_price, coalesce(p_max_qty, 3), p_description, p_photo_url, coalesce(p_active, true)) returning id into v_id;
  else
    update public.addons set name = trim(p_name), price = p_price, max_qty = coalesce(p_max_qty, max_qty), description = p_description,
      photo_url = p_photo_url, is_active = coalesce(p_active, is_active)
    where id = p_addon_id and chef_id = v_chef returning id into v_id;
    if v_id is null then raise exception 'addon_not_found'; end if;
  end if;
  return (select to_jsonb(a) from public.addons a where a.id = v_id);
end $$;

-- Sold out / capacity for one dish on one day. Sold out → customers who chose it are asked to choose again.
create or replace function public.chef_set_menu_item(p_menu_item_id uuid, p_sold_out boolean default null, p_capacity integer default null, p_clear_capacity boolean default false)
returns integer language plpgsql security definer set search_path = public, internal as $$
declare v_chef uuid := internal.assert_chef(); mi public.menu_items; r record; v integer := 0;
begin
  update public.menu_items set sold_out = coalesce(p_sold_out, sold_out),
    capacity = case when p_clear_capacity then null else coalesce(p_capacity, capacity) end
  where id = p_menu_item_id and chef_id = v_chef returning * into mi;
  if mi.id is null then raise exception 'item_not_on_menu'; end if;
  if coalesce(p_sold_out, false) then
    for r in select o.id, o.customer_id, o.number from public.orders o join public.order_items oi on oi.order_id = o.id
             where oi.menu_item_id = mi.id and o.order_type = 'package' and o.status = 'confirmed' loop
      delete from public.order_items where order_id = r.id;
      update public.orders set status = 'awaiting_selection', items_total = items_total - (select internal.meal_value(subscription_id) from public.orders where id = r.id),
        amount = amount - (select internal.meal_value(subscription_id) from public.orders where id = r.id) where id = r.id;
      perform internal.notify(r.customer_id, 'menu_update', 'Please choose again 🙏', 'Your dish just sold out. Tap to pick another one for today.', jsonb_build_object('order_id', r.id));
      v := v + 1;
    end loop;
  end if;
  return v;
end $$;

-- The chef's package board for one day: counts + every subscriber's status, choice and add-ons.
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
        'addon_orders', count(*) filter (where o.addons_status = 'paid'))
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
        'order_id', o.id, 'number', o.number, 'status', o.status, 'selected_by', o.selected_by, 'selected_at', o.selected_at,
        'notified_at', o.notified_at, 'reminded_at', o.reminded_at, 'chef_alerted_at', o.chef_alerted_at,
        'customer', jsonb_build_object('name', c.name, 'phone', c.phone, 'photo_url', c.photo_url),
        'dish', (select jsonb_build_object('name', oi.dish_name, 'category', oi.category) from public.order_items oi where oi.order_id = o.id limit 1),
        'addons', coalesce((select jsonb_agg(jsonb_build_object('name', x.name, 'quantity', x.quantity)) from public.order_addons x where x.order_id = o.id), '[]'),
        'addons_status', o.addons_status, 'address', o.address_snapshot, 'slot_label', o.slot_label, 'distance_m', o.distance_m,
        'usage', internal.sub_usage(o.subscription_id), 'nonveg_meals', s.nonveg_meals, 'meals', s.meals)
        order by (o.status = 'pending_chef') desc, c.name)
      from public.orders o join public.customers c on c.id = o.customer_id join public.subscriptions s on s.id = o.subscription_id
      where o.chef_id = v_chef and o.date = p_date and o.order_type = 'package'), '[]'));
end $$;

-- Weekly non-veg table + subscriber list (active packages)
create or replace function public.chef_subscribers() returns jsonb
language sql stable security definer set search_path = public, internal as $$
  select coalesce(jsonb_agg(jsonb_build_object('subscription_id', s.id, 'name', s.name, 'status', s.status, 'start_date', s.start_date, 'end_date', s.end_date,
      'meals', s.meals, 'nonveg_meals', s.nonveg_meals, 'skips_used', s.skips_used,
      'customer', jsonb_build_object('name', c.name, 'phone', c.phone, 'photo_url', c.photo_url)) || internal.sub_usage(s.id)
    order by s.status = 'active' desc, c.name), '[]')
  from public.subscriptions s join public.customers c on c.id = s.customer_id
  where s.chef_id = internal.my_chef_id() and s.status in ('active', 'completed') and s.paid_at is not null
$$;

-- Publishing now works for the same day until the chef's selection cutoff (packages choose on the day).
create or replace function public.chef_publish_menu(p_date date, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare v_chef uuid := internal.assert_chef(); v_n integer; v_first boolean; v_removed integer := 0; r record; ch public.chefs;
begin
  select * into ch from public.chefs where id = v_chef;
  if p_date < internal.ist_today() then raise exception 'date_in_past'; end if;
  if extract(isodow from p_date) > 5 then raise exception 'not_a_service_day'; end if;
  if internal.is_closed(v_chef, p_date) then raise exception 'kitchen_closed'; end if;
  if internal.app_now() >= internal.package_cutoff_at(v_chef, p_date) then raise exception 'ordering_closed'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'menu_empty'; end if;
  select count(*) into v_n from jsonb_array_elements(p_items) e join public.dishes d on d.id = (e ->> 'dish_id')::uuid and d.is_active and d.chef_id = v_chef;
  if v_n <> jsonb_array_length(p_items) then raise exception 'dish_not_found'; end if;
  select not coalesce((select published from public.menu_days where chef_id = v_chef and date = p_date), false) into v_first;
  insert into public.menu_days (chef_id, date, published, published_at) values (v_chef, p_date, true, internal.app_now())
  on conflict (chef_id, date) do update set published = true, published_at = coalesce(public.menu_days.published_at, excluded.published_at);
  -- dishes taken off: package customers who chose them choose again (credit kept)
  for r in select distinct o.id, o.customer_id from public.orders o join public.order_items oi on oi.order_id = o.id join public.menu_items mi on mi.id = oi.menu_item_id
           where mi.chef_id = v_chef and mi.menu_date = p_date and mi.removed_at is null and o.status = 'confirmed' and o.order_type = 'package'
             and mi.dish_id not in (select (e ->> 'dish_id')::uuid from jsonb_array_elements(p_items) e) loop
    delete from public.order_items where order_id = r.id;
    update public.orders set status = 'awaiting_selection', items_total = items_total - internal.meal_value(subscription_id), amount = amount - internal.meal_value(subscription_id) where id = r.id;
    perform internal.notify(r.customer_id, 'menu_update', 'Menu changed — please choose again', ch.kitchen_name || ' changed today’s menu. Tap to pick your meal.', jsonb_build_object('order_id', r.id));
    v_removed := v_removed + 1;
  end loop;
  update public.menu_items set removed_at = internal.app_now()
   where chef_id = v_chef and menu_date = p_date and removed_at is null and dish_id not in (select (e ->> 'dish_id')::uuid from jsonb_array_elements(p_items) e);
  insert into public.menu_items (chef_id, menu_date, dish_id, is_special, free_meal_ok)
  select v_chef, p_date, (e ->> 'dish_id')::uuid, coalesce((e ->> 'is_special')::boolean, false), false from jsonb_array_elements(p_items) e
  on conflict (chef_id, menu_date, dish_id) do update set removed_at = null, is_special = excluded.is_special;
  -- published after the 8 AM push for today → open the day for subscribers now
  if p_date = internal.ist_today() and internal.ist_now()::time >= (select menu_push_time from public.settings where id) then
    perform internal.open_package_day(v_chef, p_date);
  end if;
  return jsonb_build_object('date', p_date, 'first_publish', v_first, 'orders_reset', v_removed);
end $$;

-- =====================================================================
-- The daily rhythm (run_due_jobs every 5 minutes)
-- =====================================================================
-- Create today's package orders for one chef and send "menu is ready" (each customer once).
create or replace function internal.open_package_day(p_chef uuid, d date) returns integer
language plpgsql security definer set search_path = public, internal as $$
declare s record; v integer := 0; v_order uuid; v_slot uuid;
begin
  if not internal.is_published(p_chef, d) or internal.is_closed(p_chef, d) or extract(isodow from d) > 5 then return 0; end if;
  if internal.app_now() >= internal.package_cutoff_at(p_chef, d) then return 0; end if;
  for s in select * from public.subscriptions where chef_id = p_chef and status = 'active' and start_date <= d and credits_expire_on >= d loop
    if (internal.sub_usage(s.id) ->> 'remaining')::int <= 0 then continue; end if;
    v_slot := internal.pick_slot(p_chef, s.window_start);
    v_order := null;
    insert into public.orders (chef_id, customer_id, date, order_type, subscription_id, address_id, address_snapshot, distance_m, slot_id, slot_label,
                               items_total, delivery_fee, amount, status, notified_at)
    values (p_chef, s.customer_id, d, 'package', s.id, s.address_id, s.address_snapshot, s.distance_m, v_slot, (select label from public.delivery_slots where id = v_slot),
            0, 0, 0, 'awaiting_selection', internal.app_now())
    on conflict (subscription_id, date) where subscription_id is not null do nothing
    returning id into v_order;
    if v_order is not null then
      perform internal.notify(s.customer_id, 'menu_ready', 'Good morning! Today’s home-cooked menu is ready 🍱',
        'What would you like to eat today? Choose before ' || to_char(internal.package_cutoff_at(p_chef, d) at time zone internal.tz(), 'FMHH12:MI AM') || '.',
        jsonb_build_object('order_id', v_order, 'date', d));
      v := v + 1;
    end if;
  end loop;
  return v;
end $$;

create or replace function public.run_package_jobs() returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare st public.settings; v_today date := internal.ist_today(); v_time time := internal.ist_now()::time; ch record; r record;
        v_open integer := 0; v_rem integer := 0; v_alert integer := 0; v_unconf integer := 0; v_done integer := 0;
begin
  select * into st from public.settings where id;
  -- 8:00 menu ready
  if v_time >= st.menu_push_time then
    for ch in select id from public.chefs where status = 'live' loop v_open := v_open + internal.open_package_day(ch.id, v_today); end loop;
  end if;
  -- 9:30 reminder (once per order)
  if v_time >= st.reminder_push_time then
    for r in update public.orders o set reminded_at = internal.app_now()
             where o.order_type = 'package' and o.date = v_today and o.status = 'awaiting_selection' and o.reminded_at is null
               and internal.app_now() < internal.package_cutoff_at(o.chef_id, o.date)
             returning o.id, o.customer_id, o.chef_id, o.date loop
      perform internal.notify(r.customer_id, 'selection_reminder', 'Your meal selection is still pending! ⏰',
        'Please select today’s meal before ' || to_char(internal.package_cutoff_at(r.chef_id, r.date) at time zone internal.tz(), 'FMHH12:MI AM') || '.',
        jsonb_build_object('order_id', r.id));
      v_rem := v_rem + 1;
    end loop;
  end if;
  -- 9:45 chef follow-up (once per order)
  if v_time >= st.chef_followup_time then
    for r in update public.orders o set status = 'pending_chef', chef_alerted_at = internal.app_now()
             where o.order_type = 'package' and o.date = v_today and o.status = 'awaiting_selection' and o.reminded_at is not null and o.chef_alerted_at is null
               and internal.app_now() < internal.package_cutoff_at(o.chef_id, o.date)
             returning o.id, o.customer_id, o.chef_id loop
      perform internal.notify(r.chef_id, 'pending_confirmation', 'Needs a call: ' || (select name from public.customers where id = r.customer_id),
        'Hasn’t chosen today’s meal. Call or WhatsApp, then record their choice.', jsonb_build_object('order_id', r.id));
      perform internal.notify(r.customer_id, 'chef_will_call', 'Your chef will check with you 📞', 'You haven’t chosen today’s meal yet. Choose now, or your chef will call.', jsonb_build_object('order_id', r.id));
      v_alert := v_alert + 1;
    end loop;
  end if;
  -- cutoff: unresolved → unconfirmed (no credit used)
  update public.orders o set status = 'unconfirmed'
   where o.order_type = 'package' and o.date <= v_today and o.status in ('awaiting_selection', 'pending_chef') and internal.app_now() >= internal.package_cutoff_at(o.chef_id, o.date);
  get diagnostics v_unconf = row_count;
  -- add-on UPI not paid by the cutoff → those add-ons are dropped (wallet part returned)
  for r in select o.id from public.orders o where o.order_type = 'package' and o.addons_status = 'pending_payment' and internal.app_now() >= internal.package_cutoff_at(o.chef_id, o.date) loop
    perform internal.refund_addons(r.id, 'not_paid_by_cutoff');
  end loop;
  -- packages: completed when every meal is used; expired when credits lapse; renewal reminder when 1 meal is left
  for r in select s.id, s.customer_id, s.meals, s.credits_expire_on, internal.sub_usage(s.id) u from public.subscriptions s where s.status = 'active' loop
    if (r.u ->> 'used')::int >= r.meals then
      update public.subscriptions set status = 'completed' where id = r.id;
      perform internal.notify(r.customer_id, 'package_completed', 'Package complete 🎉', 'You enjoyed all ' || r.meals || ' meals! Renew to keep lunch coming.', jsonb_build_object('subscription_id', r.id));
      v_done := v_done + 1;
    elsif r.credits_expire_on < v_today and (r.u ->> 'reserved')::int = 0 then
      update public.subscriptions set status = 'expired' where id = r.id;
    elsif (r.u ->> 'remaining')::int = 1 and (r.u ->> 'reserved')::int = 0 and internal.claim_job('renewal_reminder', v_today, r.id::text) then
      perform internal.notify(r.customer_id, 'renewal_reminder', 'One meal left in your package', 'Renew now so lunch doesn’t stop next week.', jsonb_build_object('subscription_id', r.id));
    end if;
  end loop;
  return jsonb_build_object('opened', v_open, 'reminded', v_rem, 'chef_alerts', v_alert, 'unconfirmed', v_unconf, 'completed', v_done);
end $$;

create or replace function public.run_due_jobs() returns jsonb
language plpgsql security definer set search_path = public, internal as $$
declare s public.settings; v_now timestamp := internal.ist_now(); v_today date := internal.ist_now()::date; v_out jsonb := '{}';
begin
  select * into s from public.settings where id;
  v_out := v_out || jsonb_build_object('expired', public.expire_stale_orders(), 'packages', public.run_package_jobs());
  if extract(isodow from v_today) <= 5 and v_now::time >= s.feedback_time then
    v_out := v_out || jsonb_build_object('feedback_requests', public.request_feedback(v_today));
  end if;
  return v_out;
end $$;

-- =====================================================================
-- Payments: package purchase + add-on top-ups go through the same signed webhook
-- =====================================================================
create or replace function public.svc_confirm_payment(p_rzp_order_id text, p_rzp_payment_id text, p_amount integer, p_method text default 'upi', p_upi_app text default null, p_raw jsonb default null)
returns text language plpgsql security definer set search_path = public, internal as $$
declare pay public.payments; c public.checkouts; o record; v_ok integer := 0; v_late integer := 0; v_kitchen text; ord public.orders;
begin
  select * into pay from public.payments where rzp_order_id = p_rzp_order_id for update;
  if pay.id is null then return 'unknown_payment'; end if;
  if pay.status = 'paid' then return 'duplicate'; end if;
  update public.payments set status = 'paid', rzp_payment_id = p_rzp_payment_id, amount = p_amount, method = p_method, upi_app = p_upi_app, paid_at = internal.app_now(), raw = p_raw where id = pay.id;
  select * into c from public.checkouts where id = pay.checkout_id for update;

  -- weekly package purchase: active from the next weekday (a slightly late payment still counts)
  if c.kind = 'subscription' then
    if p_amount <> c.amount then
      insert into public.refunds (checkout_id, payment_id, amount, reason, status) values (c.id, pay.id, p_amount, 'late_payment', 'requested');
      update public.checkouts set status = 'expired' where id = c.id;
      return 'refund_late';
    end if;
    update public.checkouts set status = 'paid', paid_at = internal.app_now() where id = c.id;
    perform internal.activate_subscription(c.subscription_id);
    return 'confirmed';
  end if;

  -- add-on top-up for a package day: only if still before the cutoff and the order still owes it
  if c.kind = 'addons' then
    select * into ord from public.orders where id = c.order_id for update;
    if c.status = 'awaiting_payment' and p_amount = c.amount and ord.status = 'confirmed' and ord.addons_status = 'pending_payment'
       and internal.app_now() < internal.package_cutoff_at(ord.chef_id, ord.date) then
      update public.checkouts set status = 'paid', paid_at = internal.app_now() where id = c.id;
      update public.orders set addons_status = 'paid', addons_upi_due = 0, items_total = items_total + addons_total, amount = amount + addons_total where id = ord.id;
      perform internal.notify(ord.customer_id, 'addons_confirmed', 'Add-ons added ✅', 'Your extras are on today’s order.', jsonb_build_object('order_id', ord.id));
      return 'confirmed';
    end if;
    insert into public.refunds (order_id, checkout_id, payment_id, amount, reason, status) values (ord.id, c.id, pay.id, p_amount, 'late_payment', 'requested');
    update public.checkouts set status = 'expired' where id = c.id and status = 'awaiting_payment';
    return 'refund_late';
  end if;

  -- (legacy) pay-per-meal checkout
  if c.status <> 'awaiting_payment' or p_amount <> c.amount then
    update public.checkouts set status = case when status = 'awaiting_payment' then 'expired' else status end where id = c.id;
    for o in select * from public.orders where checkout_id = c.id order by created_at loop
      insert into public.refunds (order_id, payment_id, amount, reason, status) values (o.id, pay.id, o.amount, 'late_payment', 'requested');
      update public.orders set status = 'expired', cancel_reason = 'paid_late' where id = o.id and status = 'awaiting_payment';
    end loop;
    update public.refunds set amount = amount + (p_amount - (select coalesce(sum(amount), 0) from public.refunds where payment_id = pay.id and reason = 'late_payment'))
     where id = (select id from public.refunds where payment_id = pay.id and reason = 'late_payment' order by created_at limit 1);
    delete from public.refunds where payment_id = pay.id and reason = 'late_payment' and amount <= 0;
    return 'refund_late';
  end if;
  update public.checkouts set status = 'paid', paid_at = internal.app_now() where id = c.id;
  for o in select * from public.orders where checkout_id = c.id and status = 'awaiting_payment' for update loop
    select kitchen_name into v_kitchen from public.chefs where id = o.chef_id;
    if internal.app_now() < internal.chef_cutoff_at(o.chef_id, o.date) and not internal.is_closed(o.chef_id, o.date) and (select status from public.chefs where id = o.chef_id) = 'live' then
      update public.orders set status = 'confirmed', confirmed_at = internal.app_now() where id = o.id;
      perform internal.notify(o.chef_id, 'new_order', 'New order ' || o.number || ' 🍱',
        (select string_agg(quantity || ' × ' || dish_name, ', ' order by dish_name) from public.order_items where order_id = o.id) || ' · ' || coalesce(o.slot_label, ''), jsonb_build_object('order_id', o.id));
      v_ok := v_ok + 1;
    else
      update public.orders set status = 'expired', cancel_reason = 'paid_after_chef_cutoff' where id = o.id;
      insert into public.refunds (order_id, payment_id, amount, reason, status) values (o.id, pay.id, o.amount, 'late_payment', 'requested');
      v_late := v_late + 1;
    end if;
  end loop;
  return case when v_late = 0 then 'confirmed' when v_ok = 0 then 'refund_late' else 'partly_refunded' end;
end $$;

-- refunds without an order (package purchase paid with the wrong amount) are still sent back by process-refunds
create or replace function public.svc_refund_done(p_refund_id uuid, p_rzp_refund_id text, p_ok boolean, p_error text default null) returns void
language plpgsql security definer set search_path = public, internal as $$
declare rf public.refunds; v_cust uuid;
begin
  update public.refunds set attempts = attempts + 1, rzp_refund_id = coalesce(p_rzp_refund_id, rzp_refund_id),
    status = (case when p_ok then 'processed' else 'failed' end)::public.refund_status, error = p_error, claimed_at = null,
    processed_at = case when p_ok then internal.app_now() else processed_at end
  where id = p_refund_id returning * into rf;
  select coalesce((select customer_id from public.orders where id = rf.order_id), (select customer_id from public.checkouts where id = rf.checkout_id)) into v_cust;
  if p_ok then
    perform internal.notify(v_cust, 'refund_processed', 'Refund sent ✓', internal.rupees(rf.amount) || ' has been refunded to your UPI.', jsonb_build_object('order_id', rf.order_id));
  elsif rf.attempts >= 3 then
    perform internal.notify_owners('refund_failed', 'Refund failed', 'A refund of ' || internal.rupees(rf.amount) || ' keeps failing at Razorpay. Open Money to retry.', jsonb_build_object('refund_id', rf.id));
  end if;
end $$;

-- Chef earnings + payouts now include delivered package meals (meal value) and their paid add-ons.
create or replace function internal.earnings(p_chef uuid, p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = public, internal as $$
  with o as (
    select o.* from public.orders o
    where o.chef_id = p_chef and o.order_type in ('paid', 'package') and o.date between p_from and p_to and o.status in ('delivered', 'resolved', 'delivery_issue')
  ), r as (
    select coalesce(sum(rf.amount), 0)::int amt from public.refunds rf join o on o.id = rf.order_id where rf.status in ('requested', 'processed', 'pending_review')
  )
  select jsonb_build_object('orders', (select count(*) from o), 'food_total', (select coalesce(sum(items_total), 0) from o),
    'delivery_total', (select coalesce(sum(delivery_fee), 0) from o), 'refunds_total', (select amt from r),
    'commission', (select coalesce(sum(round(items_total * commission_bps / 10000.0)), 0)::int from o),
    'amount', (select coalesce(sum(items_total + delivery_fee), 0) from o) - (select amt from r) - (select coalesce(sum(round(items_total * commission_bps / 10000.0)), 0)::int from o),
    'package_meals', (select count(*) from o where order_type = 'package'), 'free_meals', 0)
$$;

-- =====================================================================
-- Security
-- =====================================================================
revoke all on function internal.add_weekdays(date, integer), internal.recalc_sub(uuid), internal.package_cutoff_at(uuid, date), internal.today_at(time), internal.meal_value(uuid),
  internal.sub_usage(uuid), internal.wallet_balance(uuid), internal.wallet_post(uuid, integer, text, text, text, uuid, uuid), internal.refund_addons(uuid, text),
  internal.sub_json(uuid), internal.activate_subscription(uuid), internal.choose(public.orders, uuid, boolean, jsonb, text), internal.open_package_day(uuid, date)
  from public, anon, authenticated;
revoke all on function public.package_chefs(uuid), public.buy_package(uuid, uuid, time), public.my_packages(), public.package_day(uuid),
  public.package_choose(uuid, uuid, jsonb), public.package_skip(uuid), public.chef_record_choice(uuid, uuid, boolean), public.my_wallet(),
  public.register_push_token(text, text), public.chef_save_plan(uuid, text, integer, integer, integer, text, boolean),
  public.chef_save_addon(uuid, text, integer, integer, text, text, boolean), public.chef_set_menu_item(uuid, boolean, integer, boolean),
  public.chef_package_day(date), public.chef_subscribers(), public.run_package_jobs() from public, anon;
grant execute on function public.package_chefs(uuid), public.buy_package(uuid, uuid, time), public.my_packages(), public.package_day(uuid),
  public.package_choose(uuid, uuid, jsonb), public.package_skip(uuid), public.chef_record_choice(uuid, uuid, boolean), public.my_wallet(),
  public.register_push_token(text, text), public.chef_save_plan(uuid, text, integer, integer, integer, text, boolean),
  public.chef_save_addon(uuid, text, integer, integer, text, text, boolean), public.chef_set_menu_item(uuid, boolean, integer, boolean),
  public.chef_package_day(date), public.chef_subscribers() to authenticated;
revoke execute on function public.run_package_jobs() from authenticated;
grant execute on function public.run_package_jobs() to service_role;

alter table public.package_plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.addons enable row level security;
alter table public.order_addons enable row level security;
alter table public.wallet_entries enable row level security;
alter table public.push_tokens enable row level security;
alter table public.push_outbox enable row level security;

create policy plans_read on public.package_plans for select to authenticated using (is_active or chef_id = internal.my_chef_id() or public.is_owner());
create policy subs_read on public.subscriptions for select to authenticated
  using (customer_id = internal.my_customer_id() or chef_id = internal.my_chef_id() or public.is_owner());
create policy addons_read on public.addons for select to authenticated using (is_active or chef_id = internal.my_chef_id() or public.is_owner());
create policy order_addons_read on public.order_addons for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and (o.customer_id = internal.my_customer_id() or o.chef_id = internal.my_chef_id() or public.is_owner())));
create policy wallet_self on public.wallet_entries for select to authenticated using (customer_id = internal.my_customer_id() or public.is_owner());
create policy push_tokens_self on public.push_tokens for select to authenticated using (customer_id = internal.my_customer_id());
create policy push_outbox_owner on public.push_outbox for select to authenticated using (public.is_owner());

grant select on public.package_plans, public.subscriptions, public.addons, public.order_addons, public.wallet_entries, public.push_tokens, public.push_outbox to authenticated;
revoke insert, update, delete on public.package_plans, public.subscriptions, public.addons, public.order_addons, public.wallet_entries, public.push_tokens, public.push_outbox from authenticated;
grant all on public.package_plans, public.subscriptions, public.addons, public.order_addons, public.wallet_entries, public.push_tokens, public.push_outbox to service_role;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.subscriptions, public.wallet_entries;
  end if;
end $$;
