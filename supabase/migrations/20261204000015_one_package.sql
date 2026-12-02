-- HomeBite · 015 · one weekly package at a time (any chef).
-- To switch chefs, the customer cancels the current package first (unused meals are refunded to UPI, migration 014).
--  • a new package (bought, or a free test one) is refused while another is active: 'one_package_at_a_time'
--  • starting a purchase closes the customer's other unpaid purchases
--  • a payment that arrives for an older purchase while another package is active is refunded, not activated

create or replace function internal.subscription_before_insert() returns trigger
language plpgsql security definer set search_path = public, internal as $$
declare v_cap integer;
begin
  -- one package at a time (lock the customer's packages so two quick purchases can't both pass)
  perform 1 from public.subscriptions where customer_id = new.customer_id for update;
  if exists (select 1 from public.subscriptions where customer_id = new.customer_id and status = 'active') then
    raise exception 'one_package_at_a_time';
  end if;
  -- any other unpaid purchase is closed (its payment link stops working)
  update public.checkouts set status = 'expired'
   where kind = 'subscription' and status = 'awaiting_payment'
     and subscription_id in (select id from public.subscriptions where customer_id = new.customer_id and status = 'awaiting_payment');
  update public.subscriptions set status = 'expired' where customer_id = new.customer_id and status = 'awaiting_payment';

  if new.plan_id is not null then
    select veg_flexible into new.veg_flexible from public.package_plans where id = new.plan_id;
    new.veg_flexible := coalesce(new.veg_flexible, true);
  end if;
  select max_subscribers into v_cap from public.chefs where id = new.chef_id for update;   -- serialise buyers per chef
  if v_cap is not null and internal.kitchen_taken(new.chef_id) >= v_cap then raise exception 'kitchen_full'; end if;
  return new;
end $$;

-- Activation after payment: if another package became active in the meantime, refund this payment instead.
create or replace function internal.activate_subscription(p_sub uuid) returns void
language plpgsql security definer set search_path = public, internal as $$
declare s public.subscriptions; v_start date; v_end date; v_co uuid; v_pay uuid; v_amt integer; v_other text;
begin
  select * into s from public.subscriptions where id = p_sub for update;
  if s.status <> 'awaiting_payment' and s.status <> 'expired' then return; end if;
  perform 1 from public.subscriptions where customer_id = s.customer_id for update;
  select ch.kitchen_name into v_other from public.subscriptions x join public.chefs ch on ch.id = x.chef_id
   where x.customer_id = s.customer_id and x.status = 'active' and x.id <> s.id limit 1;
  if v_other is not null then
    update public.subscriptions set status = 'expired' where id = s.id;
    select c.id, p.id, p.amount into v_co, v_pay, v_amt from public.checkouts c join public.payments p on p.checkout_id = c.id
     where c.subscription_id = s.id and c.kind = 'subscription' and p.status = 'paid' order by p.paid_at desc nulls last limit 1;
    if v_pay is not null and v_amt > 0 and not exists (select 1 from public.refunds where payment_id = v_pay) then
      insert into public.refunds (checkout_id, payment_id, amount, reason, status, decision_note)
      values (v_co, v_pay, v_amt, 'late_payment', 'requested', 'one_package_at_a_time');
    end if;
    perform internal.notify(s.customer_id, 'package_refunded', 'Payment refunded',
      'You already have a package with ' || v_other || ', so we didn’t start “' || s.name || '”. '
      || coalesce(internal.rupees(v_amt), 'Your payment') || ' is on its way back to your UPI 💸 To switch chefs, cancel your current package first.',
      jsonb_build_object('subscription_id', s.id));
    return;
  end if;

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

revoke all on function internal.subscription_before_insert(), internal.activate_subscription(uuid) from public, anon, authenticated;
