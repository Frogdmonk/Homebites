-- HomeBite · Phase 2 additions: safe refund claiming, refund webhooks, reuse of open payments,
-- map preview (distance + charge for a dragged pin) without revealing the kitchen's exact location.
-- Run after migrations 1–4 (SQL Editor → paste → Run).

-- ---------------------------------------------------------------------
-- 1. Map support. The kitchen is the chef's home, so its exact pin is never sent to the app.
--    get_public_settings gets a rough map centre (rounded to ~1 km) and preview_location() returns
--    distance (rounded to 100 m), range and charge for the pin the customer is dragging.
--    The database still re-calculates both exactly when the address is saved.
-- ---------------------------------------------------------------------
create or replace function public.get_public_settings() returns jsonb
language sql stable security definer set search_path = public, internal as $$
  select jsonb_build_object(
    'kitchen_name', s.kitchen_name, 'setup_completed', s.setup_completed_at is not null,
    'area_lat', round(s.kitchen_lat::numeric, 2), 'area_lng', round(s.kitchen_lng::numeric, 2),
    'veg_price', s.veg_price, 'nonveg_price', s.nonveg_price,
    'max_delivery_m', s.max_delivery_m, 'free_delivery_above', s.free_delivery_above,
    'max_meals_per_order', s.max_meals_per_order, 'payment_window_minutes', s.payment_window_minutes,
    'menu_publish_time', s.menu_publish_time, 'reminder_time', s.reminder_time, 'cutoff_time', s.cutoff_time,
    'feedback_time', s.feedback_time, 'free_meal_daily_cap', s.free_meal_daily_cap,
    'chef_name', s.chef_name, 'chef_photo_url', s.chef_photo_url, 'chef_bio', s.chef_bio, 'whatsapp_number', s.whatsapp_number,
    'order_date', internal.order_target_date(), 'cutoff_at', internal.cutoff_at(internal.order_target_date()),
    'server_now', internal.app_now(), 'today', internal.ist_today(), 'order_date_closed', internal.is_closed(internal.order_target_date()),
    'slots', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'label', label) order by sort, start_time) from public.delivery_slots where is_active), '[]'),
    'fee_slabs', coalesce((select jsonb_agg(jsonb_build_object('from_m', from_m, 'to_m', to_m, 'fee', fee) order by from_m) from public.delivery_fee_slabs), '[]')
  ) from public.settings s where s.id
$$;

create or replace function public.preview_location(p_lat double precision, p_lng double precision) returns jsonb
language plpgsql stable security definer set search_path = public, internal as $$
declare s public.settings; v_d integer;
begin
  if internal.my_customer_id() is null and auth.uid() is null then raise exception 'not_signed_in'; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then raise exception 'bad_location'; end if;
  select * into s from public.settings where id;
  if s.kitchen_lat is null then return jsonb_build_object('distance_m', null, 'in_range', false, 'delivery_fee', null); end if;
  v_d := internal.distance_m(s.kitchen_lat, s.kitchen_lng, p_lat, p_lng);
  return jsonb_build_object('distance_m', round(v_d / 100.0) * 100, 'in_range', internal.in_range(v_d), 'delivery_fee', internal.fee_for(v_d),
                            'max_delivery_m', s.max_delivery_m);
end $$;

-- ---------------------------------------------------------------------
-- 2. Refund claiming: two process-refunds runs at the same moment must never send
--    the same refund to Razorpay twice. A run claims rows first (skip locked);
--    a claim older than 10 minutes is treated as abandoned and can be retried.
-- ---------------------------------------------------------------------
alter table public.refunds add column if not exists claimed_at timestamptz;

create or replace function public.svc_claim_refunds(p_limit integer default 20)
returns table (refund_id uuid, order_id uuid, rzp_payment_id text, amount integer, attempts integer)
language plpgsql security definer set search_path = public, internal as $$
begin
  return query
  with c as (
    select r.id from public.refunds r join public.payments p on p.id = r.payment_id
    where (r.status = 'requested' or (r.status = 'failed' and r.attempts < 5))
      and r.rzp_refund_id is null and r.amount > 0 and p.rzp_payment_id is not null
      and (r.claimed_at is null or r.claimed_at < internal.app_now() - interval '10 minutes')
    order by r.created_at limit p_limit
    for update of r skip locked
  )
  update public.refunds r set claimed_at = internal.app_now() from c, public.payments p
  where r.id = c.id and p.id = r.payment_id
  returning r.id, r.order_id, p.rzp_payment_id, r.amount, r.attempts;
end $$;

-- Result of one Razorpay refund call. Same as svc_refund_result, but also releases the claim.
create or replace function public.svc_refund_done(p_refund_id uuid, p_rzp_refund_id text, p_ok boolean, p_error text default null) returns void
language plpgsql security definer set search_path = public, internal as $$
begin
  perform public.svc_refund_result(p_refund_id, p_rzp_refund_id, p_ok, p_error);
  update public.refunds set claimed_at = null where id = p_refund_id;
end $$;

-- Razorpay webhook refund.failed: the refund went back to "failed" and will be retried.
-- (refund.processed needs no change: the row is already 'processed' when Razorpay accepted it.)
create or replace function public.svc_refund_webhook_failed(p_rzp_refund_id text, p_error text default null) returns void
language plpgsql security definer set search_path = public, internal as $$
declare rf public.refunds;
begin
  update public.refunds set status = 'failed', error = coalesce(p_error, 'refund.failed webhook'), rzp_refund_id = null, claimed_at = null, processed_at = null
  where rzp_refund_id = p_rzp_refund_id returning * into rf;
  if rf.id is not null and rf.attempts >= 3 then
    perform internal.notify_owners('refund_failed', 'Refund failed',
      'A refund of ' || internal.rupees(rf.amount) || ' failed at Razorpay. Open Money to retry.', jsonb_build_object('refund_id', rf.id));
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 3. Payment attempts: re-use the open Razorpay order when the customer taps "Pay" again
--    (instead of creating a new Razorpay order every time).
-- ---------------------------------------------------------------------
create or replace function public.svc_open_payment(p_order_id uuid) returns jsonb
language sql stable security definer set search_path = public, internal as $$
  select jsonb_build_object('payment_id', p.id, 'rzp_order_id', p.rzp_order_id, 'amount', p.amount, 'expires_at', p.expires_at)
  from public.payments p join public.orders o on o.id = p.order_id
  where p.order_id = p_order_id and p.status = 'created' and p.amount = o.amount and o.status = 'awaiting_payment'
    and p.expires_at > internal.app_now()
  order by p.created_at desc limit 1
$$;

-- ---------------------------------------------------------------------
-- 4. Permissions: service-role only (Edge Functions). Never callable from the app.
-- ---------------------------------------------------------------------
revoke all on function public.preview_location(double precision, double precision) from public, anon;
grant execute on function public.preview_location(double precision, double precision) to authenticated;
revoke all on function public.svc_claim_refunds(integer) from public, anon, authenticated;
revoke all on function public.svc_refund_done(uuid, text, boolean, text) from public, anon, authenticated;
revoke all on function public.svc_refund_webhook_failed(text, text) from public, anon, authenticated;
revoke all on function public.svc_open_payment(uuid) from public, anon, authenticated;
grant execute on function public.svc_claim_refunds(integer) to service_role;
grant execute on function public.svc_refund_done(uuid, text, boolean, text) to service_role;
grant execute on function public.svc_refund_webhook_failed(text, text) to service_role;
grant execute on function public.svc_open_payment(uuid) to service_role;
