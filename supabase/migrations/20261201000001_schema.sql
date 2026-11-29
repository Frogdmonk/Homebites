-- HomeBite · 001 · marketplace schema (spec.md §21 + §14)
-- Money in paise (integer). Distances in metres. Service dates are IST calendar dates.
-- Many home chefs; each delivers from their own kitchen. Customers can mix chefs in one checkout.

-- ---------- enums ----------
create type public.user_role       as enum ('customer', 'chef', 'owner');   -- owner = HomeBite admin
create type public.chef_status     as enum ('live', 'paused', 'suspended');
create type public.meal_category   as enum ('veg', 'non_veg');
create type public.dish_type       as enum ('veg', 'chicken', 'fish', 'egg');
create type public.spice_level     as enum ('mild', 'medium', 'spicy');
create type public.address_label   as enum ('home', 'work', 'other');
create type public.order_type      as enum ('paid', 'free_meal');
create type public.order_status    as enum ('awaiting_payment', 'confirmed', 'cancelled', 'expired', 'delivered', 'delivery_issue', 'resolved');
create type public.checkout_status as enum ('awaiting_payment', 'paid', 'expired', 'cancelled');
create type public.payment_status  as enum ('created', 'paid', 'failed', 'expired');
create type public.refund_reason   as enum ('customer_cancel', 'late_payment', 'kitchen_closed', 'menu_changed', 'delivery_issue', 'owner_goodwill');
create type public.refund_status   as enum ('pending_review', 'requested', 'processed', 'failed', 'declined');
create type public.payout_status   as enum ('pending', 'paid');

create schema if not exists internal;
-- Test clock: empty in production (app_now() = now()). Only the database admin can write it.
create table internal.app_clock (id boolean primary key default true check (id), fake_now timestamptz not null);

-- ---------- platform settings (single row, owner-managed) ----------
create table public.settings (
  id                     boolean primary key default true check (id),
  platform_name          text not null default 'HomeBite',
  commission_bps         integer not null default 0 check (commission_bps between 0 and 5000),   -- 0% now (owner decision); 1000 = 10 %
  payment_window_minutes integer not null default 15 check (payment_window_minutes between 5 and 60),
  latest_cutoff_time     time not null default '21:00',   -- no chef's cutoff can be later than this
  reminder_time          time not null default '20:30',
  feedback_time          time not null default '14:00',
  closure_notice_days    integer not null default 2 check (closure_notice_days >= 0),
  max_chef_distance_m    integer not null default 10000 check (max_chef_distance_m between 1000 and 50000),
  area_lat               double precision not null default 12.901,  -- map start (Sholinganallur); not a kitchen
  area_lng               double precision not null default 80.2279,
  support_whatsapp       text,
  timezone               text not null default 'Asia/Kolkata',
  updated_at             timestamptz not null default now()
);
insert into public.settings default values;

-- Standard lunch windows customers choose from; new chefs start with these as their delivery slots.
create table public.lunch_windows (
  id         uuid primary key default gen_random_uuid(),
  label      text not null,
  start_time time not null unique,
  end_time   time not null check (end_time > start_time),
  sort       integer not null default 0
);

-- ---------- people (customers, chefs and the owner share one profile table) ----------
create sequence public.customer_code_seq start 1;
create sequence public.chef_code_seq start 1;
create sequence public.order_number_seq start 1001;

create table public.customers (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid unique references auth.users (id) on delete set null,
  code                   text not null unique default ('HB' || lpad(nextval('public.customer_code_seq')::text, 3, '0')),
  role                   public.user_role not null default 'customer',
  name                   text not null check (length(trim(name)) between 1 and 80),
  nickname               text check (nickname is null or length(nickname) <= 40),
  phone                  text not null unique check (phone ~ '^[0-9]{10,15}$'),
  photo_url              text,
  usual_meal             public.meal_category not null default 'veg',
  preferred_window_start time,
  default_address_id     uuid,
  owner_note             text,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

create table public.chefs (
  id                  uuid primary key references public.customers (id) on delete cascade,
  kitchen_name        text not null check (length(trim(kitchen_name)) between 1 and 60),
  bio                 text check (bio is null or length(bio) <= 160),          -- the chef's one-line note
  photo_url           text,
  area_name           text,                                                    -- public, e.g. "Sholinganallur"
  kitchen_lat         double precision not null check (kitchen_lat between -90 and 90),   -- PRIVATE (never sent to customers)
  kitchen_lng         double precision not null check (kitchen_lng between -180 and 180),
  kitchen_address     text,                                                    -- PRIVATE
  max_delivery_m      integer not null default 4000 check (max_delivery_m between 500 and 50000),
  cutoff_time         time not null default '21:00' check (cutoff_time between '12:00' and '23:00'),
  max_meals_per_order integer not null default 10 check (max_meals_per_order between 1 and 100),
  offers_free_meal    boolean not null default false,
  free_meal_daily_cap integer not null default 3 check (free_meal_daily_cap >= 0),
  fssai_number        text,
  upi_id              text,                                                    -- for weekly payouts
  status              public.chef_status not null default 'live',
  status_note         text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create table public.chef_fee_slabs (
  id      uuid primary key default gen_random_uuid(),
  chef_id uuid not null references public.chefs (id) on delete cascade,
  from_m  integer not null check (from_m >= 0),
  to_m    integer not null,
  fee     integer not null check (fee >= 0),
  check (to_m > from_m)
);
create index on public.chef_fee_slabs (chef_id, from_m);

create table public.delivery_slots (
  id         uuid primary key default gen_random_uuid(),
  chef_id    uuid not null references public.chefs (id) on delete cascade,
  label      text not null,
  start_time time not null,
  end_time   time not null check (end_time > start_time),
  is_active  boolean not null default true,
  sort       integer not null default 0
);
create index on public.delivery_slots (chef_id);

create table public.addresses (
  id                uuid primary key default gen_random_uuid(),
  customer_id       uuid not null references public.customers (id) on delete cascade,
  label             public.address_label not null default 'work',
  lat               double precision not null check (lat between -90 and 90),
  lng               double precision not null check (lng between -180 and 180),
  formatted_address text not null default '',
  flat_floor        text,
  building          text,
  landmark          text,
  instructions      text,
  is_deleted        boolean not null default false,
  created_at        timestamptz not null default now()
);
alter table public.customers add constraint customers_default_address_fk foreign key (default_address_id) references public.addresses (id) on delete set null;

-- ---------- dishes & menus (per chef) ----------
create table public.dishes (
  id          uuid primary key default gen_random_uuid(),
  chef_id     uuid not null references public.chefs (id) on delete cascade,
  name        text not null check (length(trim(name)) between 1 and 80),
  category    public.meal_category not null,
  dish_type   public.dish_type not null,
  sides       text,
  description text,
  photo_url   text,
  price       integer not null check (price between 0 and 1000000),
  kcal_approx integer check (kcal_approx is null or kcal_approx between 0 and 5000),
  spice       public.spice_level,
  allergens   text[] not null default '{}',
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  check ((category = 'veg') = (dish_type = 'veg'))
);
create index on public.dishes (chef_id);

create table public.menu_days (
  chef_id      uuid not null references public.chefs (id) on delete cascade,
  date         date not null,
  published    boolean not null default false,
  published_at timestamptz,
  primary key (chef_id, date)
);

create table public.menu_items (
  id           uuid primary key default gen_random_uuid(),
  chef_id      uuid not null,
  menu_date    date not null,
  dish_id      uuid not null references public.dishes (id),
  is_special   boolean not null default false,   -- "Chef's special" badge
  free_meal_ok boolean not null default false,   -- can be the customer's free first meal (if the chef offers it)
  extra_price  integer not null default 0,       -- premium (off in v1)
  removed_at   timestamptz,                      -- taken off after publishing (kept for order history)
  unique (chef_id, menu_date, dish_id),
  foreign key (chef_id, menu_date) references public.menu_days (chef_id, date) on delete cascade
);

create table public.kitchen_closures (
  id           uuid primary key default gen_random_uuid(),
  chef_id      uuid references public.chefs (id) on delete cascade,   -- null = whole platform closed
  date         date not null,
  reason       text not null check (length(trim(reason)) between 1 and 120),
  is_emergency boolean not null default false,
  created_at   timestamptz not null default now()
);
create unique index kitchen_closures_one_per_day on public.kitchen_closures (coalesce(chef_id, '00000000-0000-0000-0000-000000000000'::uuid), date);

-- ---------- checkout → orders (one per chef) → payment ----------
create table public.checkouts (
  id               uuid primary key default gen_random_uuid(),
  customer_id      uuid not null references public.customers (id),
  date             date not null,
  address_id       uuid references public.addresses (id),
  address_snapshot jsonb not null,
  items_total      integer not null check (items_total >= 0),
  delivery_total   integer not null default 0 check (delivery_total >= 0),
  amount           integer not null check (amount >= 0),
  status           public.checkout_status not null default 'awaiting_payment',
  expires_at       timestamptz,
  payment_reminded_at timestamptz,
  paid_at          timestamptz,
  created_at       timestamptz not null default now(),
  check (amount = items_total + delivery_total)
);

create table public.orders (
  id                uuid primary key default gen_random_uuid(),
  number            text not null unique default ('HB-' || nextval('public.order_number_seq')::text),
  checkout_id       uuid references public.checkouts (id),            -- null for free meals
  chef_id           uuid not null references public.chefs (id),
  customer_id       uuid not null references public.customers (id),
  date              date not null,
  order_type        public.order_type not null default 'paid',
  address_id        uuid references public.addresses (id),
  address_snapshot  jsonb not null,
  distance_m        integer,
  slot_id           uuid references public.delivery_slots (id) on delete set null,
  slot_label        text,
  items_total       integer not null check (items_total >= 0),
  delivery_fee      integer not null default 0 check (delivery_fee >= 0),
  amount            integer not null check (amount >= 0),
  commission_bps    integer not null default 0,
  status            public.order_status not null,
  expires_at        timestamptz,
  created_at        timestamptz not null default now(),
  confirmed_at      timestamptz,
  cancelled_at      timestamptz,
  cancel_reason     text,
  delivered_at      timestamptz,
  issue_reported_by text check (issue_reported_by in ('chef', 'customer', 'owner')),
  issue_reported_at timestamptz,
  issue_note        text,
  resolved_at       timestamptz,
  check (amount = items_total + delivery_fee)
);
create index on public.orders (chef_id, date);
create index on public.orders (customer_id, date);
create index on public.orders (checkout_id);

create table public.order_items (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.orders (id) on delete cascade,
  menu_item_id uuid not null references public.menu_items (id),
  dish_id      uuid not null references public.dishes (id),
  dish_name    text not null,
  dish_type    public.dish_type not null,
  category     public.meal_category not null,
  quantity     integer not null check (quantity between 1 and 100),
  unit_price   integer not null check (unit_price >= 0),
  line_total   integer generated always as (quantity * unit_price) stored
);
create index on public.order_items (order_id);

create table public.payments (
  id             uuid primary key default gen_random_uuid(),
  checkout_id    uuid not null references public.checkouts (id),
  customer_id    uuid not null references public.customers (id),
  provider       text not null default 'razorpay',
  rzp_order_id   text unique,
  rzp_payment_id text unique,
  amount         integer not null check (amount > 0),
  status         public.payment_status not null default 'created',
  method         text,
  upi_app        text,
  expires_at     timestamptz,
  paid_at        timestamptz,
  raw            jsonb,
  created_at     timestamptz not null default now()
);

create table public.refunds (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references public.orders (id),
  payment_id    uuid references public.payments (id),
  amount        integer not null check (amount >= 0),
  reason        public.refund_reason not null,
  status        public.refund_status not null,
  decision_note text,
  decided_by    uuid references public.customers (id),
  rzp_refund_id text unique,
  attempts      integer not null default 0,
  error         text,
  claimed_at    timestamptz,
  created_at    timestamptz not null default now(),
  processed_at  timestamptz
);

create table public.webhook_events (
  event_id    text primary key,
  type        text not null,
  received_at timestamptz not null default now(),
  payload     jsonb
);

create table public.free_meals (
  customer_id uuid primary key references public.customers (id),
  order_id    uuid not null references public.orders (id),
  chef_id     uuid not null references public.chefs (id),
  date        date not null
);

-- Verified reviews: one per delivered dish line, from the customer who received it.
create table public.reviews (
  id            uuid primary key default gen_random_uuid(),
  order_item_id uuid not null unique references public.order_items (id),
  order_id      uuid not null references public.orders (id),
  dish_id       uuid not null references public.dishes (id),
  chef_id       uuid not null references public.chefs (id),
  customer_id   uuid not null references public.customers (id),
  rating        integer not null check (rating between 1 and 5),
  comment       text check (comment is null or length(comment) <= 600),
  created_at    timestamptz not null default now()
);
create index on public.reviews (dish_id, created_at desc);
create index on public.reviews (chef_id);

create table public.payouts (
  id             uuid primary key default gen_random_uuid(),
  chef_id        uuid not null references public.chefs (id),
  period_start   date not null,
  period_end     date not null,
  orders_count   integer not null default 0,
  food_total     integer not null default 0,
  delivery_total integer not null default 0,
  refunds_total  integer not null default 0,
  commission     integer not null default 0,
  amount         integer not null,
  status         public.payout_status not null default 'pending',
  method         text,
  reference      text,
  paid_at        timestamptz,
  created_at     timestamptz not null default now(),
  unique (chef_id, period_start, period_end)
);

create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  customer_id uuid references public.customers (id) on delete cascade,  -- recipient profile (customer, chef or owner)
  type        text not null,
  title       text not null,
  body        text not null,
  data        jsonb not null default '{}',
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index on public.notifications (customer_id, created_at desc);

create table public.job_runs (
  job     text not null,
  run_for date not null,
  key     text not null default '',   -- e.g. the chef id for per-chef jobs
  ran_at  timestamptz not null default now(),
  result  jsonb,
  primary key (job, run_for, key)
);
