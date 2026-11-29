-- HomeBite · 001 · types and tables (spec.md §14)
-- Money is stored in paise (integer). Distances in metres. Service dates are IST calendar dates.

-- ---------- enums ----------
create type public.user_role      as enum ('customer', 'owner');
create type public.meal_category  as enum ('veg', 'non_veg');
create type public.dish_type      as enum ('veg', 'chicken', 'fish', 'egg');
create type public.spice_level    as enum ('mild', 'medium', 'spicy');
create type public.address_label  as enum ('home', 'work', 'other');
create type public.order_type     as enum ('paid', 'free_meal');
create type public.order_status   as enum ('awaiting_payment', 'confirmed', 'cancelled', 'expired', 'delivered', 'delivery_issue', 'resolved');
create type public.payment_status as enum ('created', 'paid', 'failed', 'expired');
create type public.refund_reason  as enum ('customer_cancel', 'late_payment', 'kitchen_closed', 'menu_changed', 'delivery_issue', 'owner_goodwill');
create type public.refund_status  as enum ('pending_review', 'requested', 'processed', 'failed', 'declined');

-- ---------- private helpers schema (not exposed through the API) ----------
create schema if not exists internal;

-- Test clock: empty in production (app_now() = now()). Only the database admin can write it.
create table internal.app_clock (id boolean primary key default true check (id), fake_now timestamptz not null);

-- ---------- settings (single row, owner-managed) ----------
create table public.settings (
  id                     boolean primary key default true check (id),
  setup_completed_at     timestamptz,
  kitchen_name           text not null default 'HomeBite Kitchen',
  veg_price              integer not null default 8900  check (veg_price >= 0),
  nonveg_price           integer not null default 11900 check (nonveg_price >= 0),
  kitchen_lat            double precision check (kitchen_lat between -90 and 90),
  kitchen_lng            double precision check (kitchen_lng between -180 and 180),
  kitchen_address        text,
  max_delivery_m         integer not null default 5000 check (max_delivery_m between 500 and 50000),
  free_delivery_above    integer check (free_delivery_above is null or free_delivery_above >= 0),
  max_meals_per_order    integer not null default 10 check (max_meals_per_order between 1 and 100),
  payment_window_minutes integer not null default 15 check (payment_window_minutes between 5 and 60),
  menu_publish_time      time not null default '19:00',
  reminder_time          time not null default '20:30',
  cutoff_time            time not null default '21:00',
  feedback_time          time not null default '14:00',
  free_meal_daily_cap    integer not null default 3 check (free_meal_daily_cap >= 0),
  closure_notice_days    integer not null default 2 check (closure_notice_days >= 0),
  timezone               text not null default 'Asia/Kolkata',
  chef_name              text,
  chef_photo_url         text,
  chef_bio               text,
  owner_name             text,
  whatsapp_number        text,
  updated_at             timestamptz not null default now()
);
insert into public.settings default values;

-- ---------- delivery ----------
create table public.delivery_slots (
  id         uuid primary key default gen_random_uuid(),
  label      text not null,
  start_time time not null,
  end_time   time not null check (end_time > start_time),
  is_active  boolean not null default true,
  sort       integer not null default 0
);

create table public.delivery_fee_slabs (
  id     uuid primary key default gen_random_uuid(),
  from_m integer not null check (from_m >= 0),
  to_m   integer not null,
  fee    integer not null check (fee >= 0),
  check (to_m > from_m)
);

-- ---------- people ----------
create sequence public.customer_code_seq start 1;
create sequence public.order_number_seq start 1001;

create table public.customers (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid unique references auth.users (id) on delete set null,
  code               text not null unique default ('HB' || lpad(nextval('public.customer_code_seq')::text, 3, '0')),
  name               text not null check (length(trim(name)) between 1 and 80),
  nickname           text check (nickname is null or length(nickname) <= 40),
  phone              text not null unique check (phone ~ '^[0-9]{10,15}$'),
  default_address_id uuid,
  preferred_slot_id  uuid references public.delivery_slots (id) on delete set null,
  usual_meal         public.meal_category not null default 'veg',
  role               public.user_role not null default 'customer',
  owner_note         text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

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
  distance_m        integer,
  in_range          boolean not null default false,
  checked_at        timestamptz,
  is_deleted        boolean not null default false,
  created_at        timestamptz not null default now()
);
alter table public.customers
  add constraint customers_default_address_fk foreign key (default_address_id) references public.addresses (id) on delete set null deferrable initially deferred;

-- ---------- menu ----------
create table public.dishes (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (length(trim(name)) between 1 and 80),
  category       public.meal_category not null,
  dish_type      public.dish_type not null,
  sides          text,
  description    text,
  photo_url      text,
  price_override integer check (price_override is null or price_override >= 0),
  kcal_approx    integer check (kcal_approx is null or kcal_approx between 0 and 5000),
  spice          public.spice_level,
  allergens      text[] not null default '{}',
  tags           text[] not null default '{}',
  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  check ((category = 'veg') = (dish_type = 'veg'))
);

create table public.menu_days (
  date         date primary key,
  published    boolean not null default false,
  published_at timestamptz
);

create table public.menu_items (
  id                 uuid primary key default gen_random_uuid(),
  menu_date          date not null references public.menu_days (date) on delete cascade,
  dish_id            uuid not null references public.dishes (id),
  is_standard_nonveg boolean not null default false,
  is_premium         boolean not null default false,
  extra_price        integer not null default 0,
  removed_at         timestamptz,          -- removed from the menu after publishing (rows are kept for order history)
  unique (menu_date, dish_id)
);
create unique index menu_items_one_standard on public.menu_items (menu_date) where is_standard_nonveg and removed_at is null;

create table public.kitchen_closures (
  id           uuid primary key default gen_random_uuid(),
  date         date not null unique,
  reason       text not null check (length(trim(reason)) between 1 and 120),
  is_emergency boolean not null default false,
  created_at   timestamptz not null default now()
);

-- ---------- orders & money ----------
create table public.orders (
  id                uuid primary key default gen_random_uuid(),
  number            text not null unique default ('HB-' || nextval('public.order_number_seq')::text),
  customer_id       uuid not null references public.customers (id),
  date              date not null,
  order_type        public.order_type not null default 'paid',
  address_id        uuid references public.addresses (id),
  address_snapshot  jsonb not null,
  distance_m        integer,
  slot_id           uuid references public.delivery_slots (id),
  items_total       integer not null check (items_total >= 0),
  delivery_fee      integer not null default 0 check (delivery_fee >= 0),
  amount            integer not null check (amount >= 0),
  status            public.order_status not null,
  expires_at        timestamptz,
  payment_reminded_at timestamptz,
  created_at        timestamptz not null default now(),
  confirmed_at      timestamptz,
  cancelled_at      timestamptz,
  cancel_reason     text,
  delivered_at      timestamptz,
  issue_reported_by text check (issue_reported_by in ('owner', 'customer')),
  issue_reported_at timestamptz,
  issue_note        text,
  resolved_at       timestamptz,
  check (amount = items_total + delivery_fee)
);
create index orders_date_status on public.orders (date, status);
create index orders_customer_date on public.orders (customer_id, date);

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
create index order_items_order on public.order_items (order_id);

create table public.payments (
  id             uuid primary key default gen_random_uuid(),
  order_id       uuid not null references public.orders (id),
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
create index payments_order on public.payments (order_id);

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
  created_at    timestamptz not null default now(),
  processed_at  timestamptz
);
create index refunds_status on public.refunds (status);

create table public.webhook_events (
  event_id    text primary key,
  type        text not null,
  received_at timestamptz not null default now(),
  payload     jsonb
);

create table public.free_meals (
  customer_id uuid primary key references public.customers (id),
  order_id    uuid not null references public.orders (id),
  date        date not null
);
create index free_meals_date on public.free_meals (date);

create table public.feedback (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null unique references public.orders (id),
  customer_id uuid not null references public.customers (id),
  rating      integer not null check (rating between 1 and 5),
  tags        text[] not null default '{}',
  comment     text check (comment is null or length(comment) <= 1000),
  created_at  timestamptz not null default now()
);

create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  customer_id uuid references public.customers (id) on delete cascade, -- null = everyone
  type        text not null,
  title       text not null,
  body        text not null,
  data        jsonb not null default '{}',
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index notifications_customer on public.notifications (customer_id, created_at desc);

create table public.job_runs (
  job     text not null,
  run_for date not null,
  ran_at  timestamptz not null default now(),
  result  jsonb,
  primary key (job, run_for)
);
