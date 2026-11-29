-- HomeBite · 003 · row-level security & permissions (spec.md §16 + §21)
-- Customers read only their own rows; chefs read their own kitchen and the orders placed with them;
-- the owner (HomeBite admin) reads everything. All rule-bound writes go through the functions in 002.
-- A chef's exact kitchen pin is never readable by customers (only through chef_me / the owner).

revoke all on schema internal from public, anon, authenticated;
revoke all on all tables in schema internal from public, anon, authenticated;
revoke execute on all functions in schema internal from public, anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function
  public.is_owner(), public.get_public_settings(), public.claim_profile(),
  public.register_customer(text, public.meal_category, time),
  public.register_chef(text, text, text, text, double precision, double precision, text, text, integer, integer, time, boolean, text, text),
  public.update_my_profile(text, text, time, public.meal_category, text),
  public.save_address(double precision, double precision, text, public.address_label, text, text, text, text, boolean, uuid),
  public.delete_address(uuid), public.preview_location(double precision, double precision), public.my_addresses(),
  public.browse_menu(uuid), public.dish_detail(uuid), public.chef_cards(uuid[]),
  public.quote_checkout(jsonb, uuid), public.place_checkout(jsonb, uuid, time), public.cancel_order(uuid),
  public.claim_free_meal(uuid, uuid, time), public.report_not_received(uuid, text), public.submit_review(uuid, integer, text),
  public.mark_notifications_read(uuid[]), public.my_insights(),
  -- chef functions check the caller is a chef inside
  public.chef_me(), public.chef_update_kitchen(text, text, text, text, double precision, double precision, text, integer, time, integer, boolean, integer, text, text),
  public.chef_set_fee_slabs(jsonb), public.chef_set_slots(jsonb), public.chef_set_status(public.chef_status),
  public.chef_save_dish(uuid, text, public.meal_category, public.dish_type, integer, text, text, text, integer, public.spice_level, text[]),
  public.chef_archive_dish(uuid), public.chef_publish_menu(date, jsonb), public.chef_menu(date),
  public.chef_mark_delivered(uuid), public.chef_report_issue(uuid, text), public.chef_decide_refund(uuid, integer, text, boolean),
  public.chef_move_slot(uuid, uuid), public.chef_create_closure(date, text, boolean),
  public.chef_kitchen_summary(date), public.chef_dish_counts(date), public.chef_delivery_run(date), public.chef_money(date, date),
  -- owner functions check is_owner() inside
  public.owner_chefs(), public.owner_set_chef_status(uuid, public.chef_status, text), public.owner_payout_preview(date, date),
  public.owner_create_payouts(date, date), public.owner_mark_payout_paid(uuid, text, text), public.owner_money(date, date),
  public.owner_customers(), public.owner_create_closure(date, text, boolean)
to authenticated;

grant execute on function
  public.svc_checkout_for_payment(uuid), public.svc_create_payment(uuid, text), public.svc_open_payment(uuid),
  public.svc_confirm_payment(text, text, integer, text, text, jsonb), public.svc_payment_failed(text, jsonb),
  public.svc_record_webhook(text, text, jsonb), public.svc_claim_refunds(integer), public.svc_refund_done(uuid, text, boolean, text),
  public.svc_refund_webhook_failed(text, text),
  public.expire_stale_orders(), public.send_payment_reminders(), public.run_cutoffs(date), public.send_order_reminders(date),
  public.request_feedback(date), public.run_due_jobs()
to service_role;

-- helpers used inside policies run as the caller
grant usage on schema internal to authenticated, service_role;
grant execute on function internal.my_customer_id(), internal.my_chef_id() to authenticated, service_role;

-- ---------- RLS ----------
alter table public.settings enable row level security;
alter table public.lunch_windows enable row level security;
alter table public.customers enable row level security;
alter table public.chefs enable row level security;
alter table public.chef_fee_slabs enable row level security;
alter table public.delivery_slots enable row level security;
alter table public.addresses enable row level security;
alter table public.dishes enable row level security;
alter table public.menu_days enable row level security;
alter table public.menu_items enable row level security;
alter table public.kitchen_closures enable row level security;
alter table public.checkouts enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payments enable row level security;
alter table public.refunds enable row level security;
alter table public.webhook_events enable row level security;
alter table public.free_meals enable row level security;
alter table public.reviews enable row level security;
alter table public.payouts enable row level security;
alter table public.notifications enable row level security;
alter table public.job_runs enable row level security;

create policy settings_owner on public.settings for all to authenticated using (public.is_owner()) with check (public.is_owner());
create policy windows_read on public.lunch_windows for select to authenticated using (true);
create policy windows_owner on public.lunch_windows for all to authenticated using (public.is_owner()) with check (public.is_owner());

create policy customers_self on public.customers for select to authenticated using (user_id = auth.uid() or public.is_owner());
create policy customers_owner_update on public.customers for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy chefs_self on public.chefs for select to authenticated using (id = internal.my_chef_id() or public.is_owner());
create policy slabs_self on public.chef_fee_slabs for select to authenticated using (chef_id = internal.my_chef_id() or public.is_owner());
create policy slots_read on public.delivery_slots for select to authenticated using (true);
create policy addresses_self on public.addresses for select to authenticated using (customer_id = internal.my_customer_id() or public.is_owner());

create policy dishes_read on public.dishes for select to authenticated using (is_active or chef_id = internal.my_chef_id() or public.is_owner());
create policy menu_days_read on public.menu_days for select to authenticated using (published or chef_id = internal.my_chef_id() or public.is_owner());
create policy menu_items_read on public.menu_items for select to authenticated
  using (chef_id = internal.my_chef_id() or public.is_owner()
         or (removed_at is null and exists (select 1 from public.menu_days d where d.chef_id = menu_items.chef_id and d.date = menu_date and d.published)));
create policy closures_read on public.kitchen_closures for select to authenticated using (true);

create policy checkouts_self on public.checkouts for select to authenticated using (customer_id = internal.my_customer_id() or public.is_owner());
create policy orders_read on public.orders for select to authenticated
  using (customer_id = internal.my_customer_id() or chef_id = internal.my_chef_id() or public.is_owner());
create policy order_items_read on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and (o.customer_id = internal.my_customer_id() or o.chef_id = internal.my_chef_id() or public.is_owner())));
create policy payments_self on public.payments for select to authenticated using (customer_id = internal.my_customer_id() or public.is_owner());
create policy refunds_read on public.refunds for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and (o.customer_id = internal.my_customer_id() or o.chef_id = internal.my_chef_id() or public.is_owner())));
create policy free_meals_self on public.free_meals for select to authenticated using (customer_id = internal.my_customer_id() or chef_id = internal.my_chef_id() or public.is_owner());
create policy reviews_read on public.reviews for select to authenticated using (true);
create policy payouts_read on public.payouts for select to authenticated using (chef_id = internal.my_chef_id() or public.is_owner());
create policy notifications_self on public.notifications for select to authenticated using (customer_id = internal.my_customer_id());
create policy webhook_events_owner on public.webhook_events for select to authenticated using (public.is_owner());
create policy job_runs_owner on public.job_runs for select to authenticated using (public.is_owner());

-- Table privileges: read through RLS; the owner may edit platform settings, windows and customer notes directly.
revoke all on all tables in schema public from anon;
grant select on all tables in schema public to authenticated;
revoke insert, update, delete on all tables in schema public from authenticated;
grant insert, update, delete on public.lunch_windows to authenticated;
grant update on public.settings to authenticated;
grant update (owner_note) on public.customers to authenticated;
grant all on all tables in schema public to service_role;
grant usage on all sequences in schema public to service_role;

-- Realtime: the app listens to its own orders, checkouts and inbox
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.orders, public.checkouts, public.notifications;
  end if;
end $$;
