-- HomeBite · 003 · row-level security & permissions (spec.md §16)
-- Customers read only their own rows and write only through the functions in 002.
-- The owner can read everything and edit setup data directly.

-- ---------- lock down the internal schema and service-only functions ----------
revoke all on schema internal from public, anon, authenticated;
revoke all on all tables in schema internal from public, anon, authenticated;
revoke execute on all functions in schema internal from public, anon, authenticated;

-- Functions are executable by PUBLIC by default: remove that, then grant what each role needs.
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function
  public.is_owner(),
  public.get_public_settings(),
  public.claim_profile(),
  public.register_customer(text, public.meal_category, uuid),
  public.update_my_profile(text, text, uuid, public.meal_category),
  public.save_address(double precision, double precision, text, public.address_label, text, text, text, text, boolean, uuid),
  public.delete_address(uuid),
  public.quote_order(jsonb, uuid),
  public.place_order(jsonb, uuid, uuid),
  public.cancel_order(uuid),
  public.claim_free_meal(uuid, uuid, uuid),
  public.report_not_received(uuid, text),
  public.submit_feedback(uuid, integer, text[], text),
  public.mark_notifications_read(uuid[]),
  public.my_insights(),
  -- owner functions check is_owner() inside
  public.owner_publish_menu(date, jsonb),
  public.owner_mark_delivered(uuid),
  public.owner_report_issue(uuid, text),
  public.owner_decide_refund(uuid, integer, text, boolean),
  public.owner_goodwill_refund(uuid, integer, text),
  public.owner_move_slot(uuid, uuid),
  public.owner_create_closure(date, text, boolean),
  public.owner_complete_setup(),
  public.kitchen_summary(date),
  public.delivery_run(date),
  public.owner_money(date, date),
  public.owner_customers()
to authenticated;

-- Payment + scheduled-job functions: service role only (Edge Functions and pg_cron)
grant execute on function
  public.svc_create_payment(uuid, text),
  public.svc_confirm_payment(text, text, integer, text, text, jsonb),
  public.svc_payment_failed(text, jsonb),
  public.svc_record_webhook(text, text, jsonb),
  public.svc_refunds_to_process(integer),
  public.svc_refund_result(uuid, text, boolean, text),
  public.expire_stale_orders(),
  public.send_payment_reminders(),
  public.run_cutoff(date),
  public.send_order_reminders(date),
  public.request_feedback(date),
  public.run_due_jobs()
to service_role;

-- RLS helper functions are used inside policies; they run as the policy caller.
grant usage on schema internal to authenticated, service_role;
grant execute on function internal.my_customer_id() to authenticated, service_role;

-- ---------- row-level security ----------
alter table public.settings            enable row level security;
alter table public.delivery_slots      enable row level security;
alter table public.delivery_fee_slabs  enable row level security;
alter table public.customers           enable row level security;
alter table public.addresses           enable row level security;
alter table public.dishes              enable row level security;
alter table public.menu_days           enable row level security;
alter table public.menu_items          enable row level security;
alter table public.kitchen_closures    enable row level security;
alter table public.orders              enable row level security;
alter table public.order_items         enable row level security;
alter table public.payments            enable row level security;
alter table public.refunds             enable row level security;
alter table public.webhook_events      enable row level security;
alter table public.free_meals          enable row level security;
alter table public.feedback            enable row level security;
alter table public.notifications       enable row level security;
alter table public.job_runs            enable row level security;

-- Anonymous visitors see nothing (sign-in happens through Supabase Auth, not tables).
revoke all on all tables in schema public from anon;

-- settings: owner only (customers use get_public_settings(), which hides exact kitchen coordinates)
create policy settings_owner_all on public.settings for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- reference data the app needs to show
create policy slots_read on public.delivery_slots for select to authenticated using (true);
create policy slots_owner on public.delivery_slots for all to authenticated using (public.is_owner()) with check (public.is_owner());
create policy slabs_read on public.delivery_fee_slabs for select to authenticated using (true);
create policy slabs_owner on public.delivery_fee_slabs for all to authenticated using (public.is_owner()) with check (public.is_owner());

create policy dishes_read on public.dishes for select to authenticated using (is_active or public.is_owner());
create policy dishes_owner on public.dishes for all to authenticated using (public.is_owner()) with check (public.is_owner());

create policy menu_days_read on public.menu_days for select to authenticated using (published or public.is_owner());
create policy menu_days_owner_delete on public.menu_days for delete to authenticated using (public.is_owner());
create policy menu_items_read on public.menu_items for select to authenticated
  using (public.is_owner() or (removed_at is null and exists (select 1 from public.menu_days d where d.date = menu_date and d.published)));

create policy closures_read on public.kitchen_closures for select to authenticated using (true);
create policy closures_owner_delete on public.kitchen_closures for delete to authenticated using (public.is_owner() and date > (now() at time zone 'Asia/Kolkata')::date);

-- people: own row / own addresses (writes go through functions)
create policy customers_self on public.customers for select to authenticated using (user_id = auth.uid() or public.is_owner());
create policy customers_owner_update on public.customers for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy addresses_self on public.addresses for select to authenticated using (customer_id = internal.my_customer_id() or public.is_owner());

-- orders & money: read own, owner reads all; nobody writes directly
create policy orders_self on public.orders for select to authenticated using (customer_id = internal.my_customer_id() or public.is_owner());
create policy order_items_self on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and (o.customer_id = internal.my_customer_id() or public.is_owner())));
create policy payments_self on public.payments for select to authenticated using (customer_id = internal.my_customer_id() or public.is_owner());
create policy refunds_self on public.refunds for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and (o.customer_id = internal.my_customer_id() or public.is_owner())));
create policy free_meals_self on public.free_meals for select to authenticated using (customer_id = internal.my_customer_id() or public.is_owner());
create policy feedback_self on public.feedback for select to authenticated using (customer_id = internal.my_customer_id() or public.is_owner());
create policy notifications_self on public.notifications for select to authenticated using (customer_id = internal.my_customer_id());

-- logs: owner can read
create policy webhook_events_owner on public.webhook_events for select to authenticated using (public.is_owner());
create policy job_runs_owner on public.job_runs for select to authenticated using (public.is_owner());

-- Table privileges for signed-in users (RLS above decides which rows)
grant select on all tables in schema public to authenticated;
grant insert, update, delete on public.dishes, public.delivery_slots, public.delivery_fee_slabs to authenticated;
grant update on public.settings, public.customers to authenticated;
grant delete on public.menu_days, public.kitchen_closures to authenticated;
-- customers may only change the owner-note column through the owner; column-level guard:
revoke update on public.customers from authenticated;
grant update (owner_note) on public.customers to authenticated;

-- Realtime: the app listens to its own orders and notifications (RLS still applies)
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.orders, public.notifications;
  end if;
end $$;
