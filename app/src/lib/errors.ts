// Server error codes (raised in supabase/migrations/002) → friendly, plain-language text.
const MESSAGES: Record<string, string> = {
  not_signed_in: 'Please sign in again.',
  not_registered: 'Please finish setting up your profile first.',
  no_phone: 'We couldn\'t read your phone number. Please sign in again.',
  name_required: 'Please enter your name.',
  bad_slot: 'That delivery slot isn\'t available. Pick another one.',
  bad_location: 'We couldn\'t read that location. Move the pin and try again.',
  address_not_found: 'That address isn\'t saved any more. Pick another one.',
  address_out_of_range: 'We don\'t deliver to that address yet. Pick an address closer to our kitchen.',
  kitchen_closed: 'The kitchen is closed that day.',
  menu_not_published: 'Tomorrow\'s menu isn\'t out yet. It comes out in the evening.',
  ordering_closed: 'One of these chefs has closed orders for tomorrow. Remove their dishes to continue.',
  cart_empty: 'Add at least one meal.',
  bad_quantity: 'Please check the quantities.',
  item_not_on_menu: 'One of those dishes isn\'t on tomorrow\'s menu any more. Please refresh.',
  too_many_meals: 'That\'s more than the maximum meals in one order.',
  too_many_unpaid_orders: 'Please finish paying your open orders first.',
  no_delivery_slot: 'No delivery slots are available.',
  order_not_found: 'We couldn\'t find that order.',
  cannot_cancel: 'This order can\'t be cancelled.',
  cancel_window_closed: 'Orders can only be cancelled before 9 PM.',
  free_meal_used: 'You\'ve already had your free first meal.',
  not_standard_meal: 'The free meal can be the veg meal or the standard non-veg meal.',
  free_meals_full: 'Today\'s free meals are all taken. Try again tomorrow evening!',
  owner_only: 'Only HomeBite can do that.',
  chef_only: 'Only chefs can do that.',
  chef_unavailable: 'This chef isn’t taking orders right now.',
  chef_suspended: 'HomeBite has paused your kitchen. Message HomeBite to reopen.',
  not_free_meal_dish: 'That dish isn’t offered as a free first meal.',
  kitchen_name_required: 'Give your kitchen a name.',
  bad_distance: 'Pick a delivery distance between 0.5 and 10 km.',
  bad_fee: 'Please check the delivery charge.',
  veg_quota_exceeded: 'Your veg days for this package are used up. Please pick a non-veg dish (or skip today).',
  kitchen_full: 'This kitchen is full right now. Please try another chef, or check back next week.',
  bad_capacity: 'Max subscribers is a number from 1 to 1000 (or no limit).',
  bad_stage: 'That kitchen step isn’t valid.',
  bad_weeks: 'Choose 1 to 4 weeks.',
  bad_limit: 'A daily limit is a number from 1 to 500 (or leave it empty for no limit).',
  bad_cutoff: 'Choose a cutoff between 10:00 and 11:30 AM.',
  already_registered: 'This number already has a HomeBite account.',
  phone_in_use: 'This number already has a HomeBite account.',
  menu_empty: 'Switch on at least one dish.',
  dish_not_found: 'That dish isn’t in your library any more.',
  date_in_past: 'That date has passed.',
  already_closed: 'Your kitchen is already closed that day.',
  emergency_confirmation_required: 'That’s short notice: please confirm closing.',
  not_a_weekday: 'Lunch is only on weekdays, so there’s nothing to close that day.',
  reason_required: 'Add a short reason for your subscribers.',
  closure_started: 'Today’s closure can’t be undone: today’s lunches were already cancelled and refunded.',
  not_closed: 'Your kitchen isn’t closed that day.',
  not_a_service_day: 'Lunch runs Monday to Friday.',
  bad_price: 'Please add a price.',
  bad_dish_type: 'Pick chicken, fish or egg for a non-veg dish.',
  cannot_mark_delivered: 'Only confirmed orders can be marked delivered.',
  no_issue_to_decide: 'There’s no problem to decide on this order.',
  bad_refund_amount: 'That refund amount isn’t possible.',
  plan_not_found: 'That package isn’t available any more.',
  package_already_active: 'You already have an active package with this chef.',
  chef_contact_support: 'Chef accounts are deleted by HomeBite. Please message us on WhatsApp.',
  already_cooking: 'Your chef has already started cooking this lunch, so it can’t be changed or skipped now.',
  one_package_at_a_time: 'You can have one package at a time. Cancel your current package to switch chefs.',
  package_not_found: 'We couldn’t find that package.',
  package_not_active: 'This package isn’t active.',
  cannot_change: 'This day can’t be changed any more.',
  selection_closed: 'Today’s choices are closed. Call your chef if you need a change.',
  sold_out: 'That dish just sold out. Please pick another one.',
  no_meals_left: 'All meals in this package are used. Renew to keep lunch coming!',
  nonveg_quota_exceeded: 'You’ve used this week’s non-veg meals. Pick a veg dish today.',
  max_skips: 'You’ve used both skips for this package.',
  bad_addon: 'One of those add-ons isn’t available.',
  insufficient_wallet: 'Not enough in your Kutti Wallet.',
  cannot_report: 'You can report a missing lunch only after it’s marked delivered.',
  report_window_closed: 'Missing lunches can be reported until 2 PM on the day. Please message us on WhatsApp.',
  not_delivered_yet: 'You can rate it after it’s delivered.',
  bad_rating: 'Please pick 1 to 5 stars.',
  already_rated: 'You’ve already rated this lunch. Thank you!',
  order_not_payable: 'This order closed before it was paid. Nothing was charged. Please order again.',
};

export function friendlyError(e: unknown): string {
  const raw = (e as { message?: string })?.message ?? String(e ?? '');
  if (__DEV__) console.warn('[error]', raw, (e as { code?: string })?.code ?? '');   // the real cause, in the dev server log
  const code = raw.split(':')[0].trim();
  if (MESSAGES[code]) return MESSAGES[code];
  // Supabase Auth errors carry a `code` (e.g. phone_provider_disabled) separate from the message.
  const authCode = (e as { code?: string })?.code;
  if (authCode === 'phone_provider_disabled' || /Unsupported phone provider/i.test(raw))
    return 'Phone sign-in is turned off in Supabase (Authentication → Sign In / Providers → Phone).';
  if (authCode === 'sms_send_failed') return 'We couldn’t send your code. Please try again in a minute.';
  if (/network|fetch|timed out/i.test(raw)) return 'No internet connection. Check your network and try again.';
  if (/Token has expired|invalid.*otp|otp.*invalid/i.test(raw)) return 'That code isn\'t right or has expired. Try again.';
  if (/rate limit|too many/i.test(raw)) return 'Too many tries. Please wait a minute and try again.';
  return 'Something went wrong. Please try again.';
}
