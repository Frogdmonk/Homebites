// Typed reads + calls for the HomeBite marketplace (spec §21). Every rule (prices, range, per-chef cutoff,
// payment) is enforced on the server; these helpers only fetch what RLS / the RPCs let the signed-in person see.
import { supabase } from './supabase';

export type LunchWindow = { label: string; start: string; end: string };
export type PublicSettings = {
  platform_name: string; payment_window_minutes: number; latest_cutoff_time: string; cutoff_time: string; reminder_time: string; feedback_time: string;
  area_lat: number; area_lng: number; whatsapp_number: string | null;
  order_date: string; cutoff_at: string; server_now: string; today: string; order_date_closed: boolean;
  lunch_windows: LunchWindow[];
};
export type Dish = {
  id: string; name: string; category: 'veg' | 'non_veg'; dish_type: 'veg' | 'chicken' | 'fish' | 'egg';
  sides: string | null; description: string | null; photo_url: string | null; price?: number;
  kcal_approx: number | null; spice: 'mild' | 'medium' | 'spicy' | null; allergens: string[];
};
export type ChefCard = {
  id: string; kitchen_name: string; name: string; photo_url: string | null; bio: string | null; area_name: string | null;
  offers_free_meal: boolean; status: string; rating: number | null; reviews: number; since: string;
};
export type MenuItem = { id: string; is_special: boolean; free_meal_ok: boolean; price: number; dish: Dish; rating: number | null; reviews: number };
export type ChefMenu = {
  chef: ChefCard; distance_m: number; delivery_fee: number; cutoff_at: string; closed: boolean; open: boolean; max_meals: number;
  free_meal_left: boolean; items: MenuItem[];
};
export type Browse = { date: string; server_now: string; chefs: ChefMenu[] };
export type Review = { id: string; rating: number; comment: string | null; created_at: string; name: string; photo_url: string | null };
export type DishDetail = {
  menu_item: { id: string; menu_date: string; is_special: boolean; free_meal_ok: boolean; price: number };
  dish: Dish; chef: ChefCard; rating: number | null; review_count: number; reviews: Review[];
};
export type Address = {
  id: string; label: 'home' | 'work' | 'other'; lat: number; lng: number; formatted_address: string;
  flat_floor: string | null; building: string | null; landmark: string | null; instructions: string | null;
  chefs_nearby: number; in_range: boolean;
};
export type QuoteGroup = {
  chef_id: string; kitchen_name: string; meals: number; items_total: number; delivery_fee: number; amount: number; distance_m: number; cutoff_at: string;
  items: { menu_item_id: string; dish_name: string; category: 'veg' | 'non_veg'; quantity: number; unit_price: number; line_total: number }[];
};
export type Quote = { date: string; groups: QuoteGroup[]; meals: number; items_total: number; delivery_total: number; amount: number };

export type OrderStatus = 'awaiting_payment' | 'confirmed' | 'cancelled' | 'expired' | 'delivered' | 'delivery_issue' | 'resolved'
  | 'awaiting_selection' | 'skipped' | 'pending_chef' | 'unconfirmed';
export type RefundStatus = 'pending_review' | 'requested' | 'processed' | 'failed' | 'declined';
export type Order = {
  id: string; number: string; date: string; order_type: 'paid' | 'free_meal' | 'package'; status: OrderStatus; chef_id: string; checkout_id: string | null;
  subscription_id: string | null; selected_by: 'customer' | 'chef' | null; addons_total: number; addons_status: 'none' | 'paid' | 'pending_payment';
  items_total: number; delivery_fee: number; amount: number; distance_m: number | null; slot_label: string | null;
  expires_at: string | null; created_at: string; confirmed_at: string | null; cancelled_at: string | null; delivered_at: string | null;
  issue_reported_at: string | null; resolved_at: string | null; cancel_reason: string | null;
  address_snapshot: { label?: string; formatted_address?: string; flat_floor?: string; building?: string; landmark?: string; instructions?: string };
  order_items: { id: string; dish_id: string; dish_name: string; category: 'veg' | 'non_veg'; dish_type: string; quantity: number; unit_price: number; dishes?: { photo_url: string | null } | null }[];
  kitchen_stage?: KitchenStage;
  delivered_auto?: boolean;   // marked delivered by the 4 PM job (the chef never tapped Delivered)
  order_addons: { id: string; name: string; quantity: number; unit_price: number }[];
  refunds: { id: string; amount: number; reason: string; status: RefundStatus; created_at: string; processed_at: string | null; decision_note: string | null }[];
  checkouts: { status: string; amount: number; paid_at: string | null; payments: { id: string; status: string; amount: number; upi_app: string | null; rzp_payment_id: string | null; paid_at: string | null }[] } | null;
  chef?: ChefCard;
  reviewed?: string[];   // order_item ids already reviewed
  ratings?: Record<string, number>;   // order_item id → your stars
};
export type Notification = { id: string; type: string; title: string; body: string; data: Record<string, unknown>; read_at: string | null; created_at: string };

export const ORDER_SELECT =
  'id, number, date, order_type, status, chef_id, checkout_id, subscription_id, selected_by, addons_total, addons_status, items_total, delivery_fee, amount, distance_m, slot_label, expires_at, created_at, ' +
  'confirmed_at, cancelled_at, delivered_at, issue_reported_at, resolved_at, cancel_reason, address_snapshot, ' +
  'kitchen_stage, delivered_auto, order_items(id, dish_id, dish_name, category, dish_type, quantity, unit_price, dishes(photo_url)), order_addons(id, name, quantity, unit_price), ' +
  'refunds(id, amount, reason, status, created_at, processed_at, decision_note), ' +
  'checkouts!orders_checkout_id_fkey(status, amount, paid_at, payments(id, status, amount, upi_app, rzp_payment_id, paid_at))';   // the order's own checkout (an add-on checkout also points back at the order)

function must<T>(r: { data: T | null; error: unknown }): T {
  if (r.error) throw r.error;
  return r.data as T;
}

export async function getSettings(): Promise<PublicSettings> {
  return must(await supabase.rpc('get_public_settings')) as PublicSettings;
}
export async function browseMenu(addressId: string): Promise<Browse> {
  return must(await supabase.rpc('browse_menu', { p_address_id: addressId })) as Browse;
}
export async function dishDetail(menuItemId: string): Promise<DishDetail | null> {
  return must(await supabase.rpc('dish_detail', { p_menu_item_id: menuItemId })) as DishDetail | null;
}
export async function getAddresses(): Promise<Address[]> {
  return (must(await supabase.rpc('my_addresses')) as Address[]) ?? [];
}
export async function chefCards(ids: string[]): Promise<Record<string, ChefCard>> {
  if (!ids.length) return {};
  return (must(await supabase.rpc('chef_cards', { p_ids: [...new Set(ids)] })) as Record<string, ChefCard>) ?? {};
}

async function withChefsAndReviews(orders: Order[]): Promise<Order[]> {
  const [cards, reviews] = await Promise.all([
    chefCards(orders.map((o) => o.chef_id)),
    orders.length ? supabase.from('reviews').select('order_item_id, rating').in('order_id', orders.map((o) => o.id)) : Promise.resolve({ data: [], error: null }),
  ]);
  const stars = new Map(((reviews.data ?? []) as { order_item_id: string; rating: number }[]).map((r) => [r.order_item_id, r.rating]));
  return orders.map((o) => ({
    ...o, chef: cards[o.chef_id],
    reviewed: o.order_items.filter((i) => stars.has(i.id)).map((i) => i.id),
    ratings: Object.fromEntries(o.order_items.filter((i) => stars.has(i.id)).map((i) => [i.id, stars.get(i.id)!])),
  }));
}
export async function getOrders(opts: { from?: string; date?: string; limit?: number } = {}): Promise<Order[]> {
  let q = supabase.from('orders').select(ORDER_SELECT).order('date', { ascending: false }).order('created_at', { ascending: false });
  if (opts.date) q = q.eq('date', opts.date);
  if (opts.from) q = q.gte('date', opts.from);
  q = q.limit(opts.limit ?? 60);
  return withChefsAndReviews(must(await q) as unknown as Order[]);
}
export async function getOrder(id: string): Promise<Order | null> {
  const o = must(await supabase.from('orders').select(ORDER_SELECT).eq('id', id).maybeSingle()) as unknown as Order | null;
  return o ? (await withChefsAndReviews([o]))[0] : null;
}
export async function getCheckoutOrders(checkoutId: string): Promise<Order[]> {
  return withChefsAndReviews(must(await supabase.from('orders').select(ORDER_SELECT).eq('checkout_id', checkoutId).order('created_at')) as unknown as Order[]);
}
export async function hasUsedFreeMeal(): Promise<boolean> {
  const r = await supabase.from('free_meals').select('customer_id', { count: 'exact', head: true });
  if (r.error) throw r.error;
  return (r.count ?? 0) > 0;
}

/** Edge Function call with the user's session. Errors come back as { error: code }. */
export async function callFn<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    let code = error.message;
    try { const b = ctx ? await ctx.json() : null; if (b?.error) code = b.error; } catch { /* keep message */ }
    throw new Error(code);
  }
  return data as T;
}

/** Ask the server to send queued refunds now (also runs every 5 minutes). Never blocks the UI. */
export function kickRefunds() {
  supabase.functions.invoke('process-refunds', { body: {} }).catch(() => undefined);
}

/** Upload a picked photo to Storage (bucket avatars|dishes, inside the user's own folder) → public URL. */
export async function uploadPhoto(bucket: 'avatars' | 'dishes', uri: string, name: string): Promise<string> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error('not_signed_in');
  const res = await fetch(uri);
  const buf = await res.arrayBuffer();
  const type = res.headers.get('content-type') ?? 'image/jpeg';
  const ext = type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : 'jpg';
  const path = `${u.user.id}/${name}-${Date.now()}.${ext}`;   // unique name: no upsert (that needs extra storage permissions)
  const up = await supabase.storage.from(bucket).upload(path, buf, { contentType: type, upsert: false });
  if (up.error) throw up.error;
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

// ---------------------------------------------------------------------------------------------
// Weekly packages (spec §22)
// ---------------------------------------------------------------------------------------------
export type Usage = { used: number; reserved: number; remaining: number; nv_used: number; nv_reserved: number; nv_remaining: number; skipped: number;
  veg_flexible: boolean; veg_max: number; veg_used: number; veg_reserved: number; veg_remaining: number };
export type KitchenStage = 'preparing' | 'prepared' | 'out_for_delivery' | null;
export type Plan = { id: string; name: string; description: string | null; price: number; meals: number; nonveg_meals: number; is_active: boolean; veg_flexible: boolean };
export type PackageToday = {
  order_id: string; date: string; status: OrderStatus; selected_by: 'customer' | 'chef' | null; kitchen_stage: KitchenStage;
  dish: { name: string; category: 'veg' | 'non_veg' } | null; addons: { name: string; quantity: number }[];
  addons_status: 'none' | 'paid' | 'pending_payment'; addons_upi_due: number; cutoff_at: string;
};
export type Subscription = Usage & {
  id: string; name: string; price: number; meals: number; nonveg_meals: number; status: 'awaiting_payment' | 'active' | 'completed' | 'expired' | 'cancelled';
  cancelled_at?: string | null; cancel_reason?: string | null; address_id?: string | null; closed_today?: string | null; cancel_refund?: { amount: number; status: RefundStatus } | null;
  start_date: string; end_date: string; credits_expire_on: string; skips_used: number; max_skips: number; weeks: number; meal_value: number; window_start: string | null;
  chef: ChefCard; today: PackageToday | null;
};
export type PackageChef = {
  chef: ChefCard; distance_m: number; selection_cutoff: string; plans: Plan[]; my_active: boolean; full: boolean; spots_left: number | null;
  dishes: { id: string; name: string; category: 'veg' | 'non_veg'; photo_url: string | null; sides: string | null }[];
  addons: { name: string; price: number }[];
};
export type DayItem = {
  id: string; is_special: boolean; sold_out: boolean; left: number | null; rating: number | null; reviews: number;
  dish: { id: string; name: string; category: 'veg' | 'non_veg'; dish_type: string; sides: string | null; description: string | null; photo_url: string | null; kcal_approx: number | null; spice: string | null };
};
export type Addon = { id: string; name: string; description: string | null; photo_url: string | null; price: number; max_qty: number; is_active: boolean };
export type PackageDay = {
  order: { id: string; number: string; date: string; status: OrderStatus; selected_by: string | null; addons_status: string; addons_upi_due: number; addons_total: number;
           menu_item_id: string | null; addons: { addon_id: string; quantity: number }[] };
  cutoff_at: string; server_now: string; usage: Usage; subscription: Subscription; wallet: number; items: DayItem[]; addon_menu: Addon[];
};
export type WalletEntry = { id: string; amount: number; kind: 'refund' | 'addon_payment' | 'addon_refund' | 'adjustment'; description: string; order_id: string | null; order_number: string | null; created_at: string };
export type Wallet = { balance: number; entries: WalletEntry[]; meal_credits: number };

export const myPackages = async () => ((must(await supabase.rpc('my_packages')) as Subscription[]) ?? []);
export const packageDay = async (orderId: string) => must(await supabase.rpc('package_day', { p_order_id: orderId })) as PackageDay;
export type CancelQuote = { meals_left: number; refund: number; paid: boolean; today: 'cancelled' | 'kept' | 'none'; meal_value: number; today_dish: string | null };
export const cancelPackageQuote = async (subId: string) => must(await supabase.rpc('cancel_package_quote', { p_sub: subId })) as CancelQuote;
export const cancelPackage = async (subId: string, reason: string | null) =>
  must(await supabase.rpc('cancel_package', { p_sub: subId, p_reason: reason })) as { refund: number; meals_left: number; today: CancelQuote['today'] };
export const deleteMyAccount = async () => must(await supabase.rpc('delete_my_account', { p_reason: null })) as { deleted: boolean; refund: number };
export const packageSetAddress = async (subId: string, addressId: string) =>
  must(await supabase.rpc('package_set_address', { p_sub: subId, p_address_id: addressId })) as { orders_moved: number };
export const packageChefs = async (addressId: string) => ((must(await supabase.rpc('package_chefs', { p_address_id: addressId })) as PackageChef[]) ?? []);
export const myWallet = async () => must(await supabase.rpc('my_wallet')) as Wallet;

// ---------------------------------------------------------------------------------------------
// A chef's public profile (spec §21.3): rating summary, the menu they've served, verified reviews, packages
// ---------------------------------------------------------------------------------------------
export type ProfileDish = {
  id: string; name: string; category: 'veg' | 'non_veg'; dish_type: string; photo_url: string | null; sides: string | null; description: string | null;
  kcal_approx: number | null; spice: string | null; rating: number | null; reviews: number; served: number; last_served: string | null;
};
export type ProfileReview = { id: string; rating: number; comment: string | null; created_at: string; dish_name: string; dish_category: 'veg' | 'non_veg'; name: string; photo_url: string | null };
export type ChefProfile = {
  chef: ChefCard; selection_cutoff: string; distribution: Record<'1' | '2' | '3' | '4' | '5', number>; lunches_served: number;
  dishes: ProfileDish[]; reviews: ProfileReview[]; plans: Plan[];
};
export const chefProfile = async (chefId: string) => must(await supabase.rpc('chef_profile', { p_chef: chefId })) as ChefProfile | null;
