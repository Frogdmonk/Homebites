// Chef-side reads and calls (spec §21.2). Every rule is checked on the server (only your own kitchen, dishes, orders).
import type { Dish } from './api';
import { supabase } from './supabase';

export type ChefMe = {
  id: string; name: string; code: string; phone: string; kitchen_name: string; bio: string | null; photo_url: string | null; area_name: string | null;
  kitchen_lat: number; kitchen_lng: number; kitchen_address: string | null; max_delivery_m: number; cutoff_time: string; max_meals_per_order: number;
  offers_free_meal: boolean; free_meal_daily_cap: number; fssai_number: string | null; upi_id: string | null; status: 'live' | 'paused' | 'suspended';
  status_note: string | null; selection_cutoff: string; max_subscribers: number | null; fee_slabs: { from_m: number; to_m: number; fee: number }[]; slots: { id: string; label: string; is_active: boolean }[];
  rating: number | null; reviews: number;
};
export type ChefDish = Dish & { price: number; is_active: boolean; created_at: string; daily_limit: number | null };
export type ChefMenuDay = { date: string; published: boolean; closed: boolean; cutoff_at: string; items: { menu_item_id: string; dish_id: string; is_special: boolean; free_meal_ok: boolean; sold_out: boolean; capacity: number | null; taken: number }[] };
export type Run = {
  order_id: string; number: string; status: string; order_type: 'paid' | 'free_meal' | 'package'; customer_name: string; phone: string; slot_label: string | null;
  distance_m: number | null; lat: number; lng: number; address: { label?: string; formatted_address?: string; flat_floor?: string; building?: string; landmark?: string; instructions?: string };
  items: string; meals: number; amount: number;
};
export type DishCount = { dish_name: string; category: 'veg' | 'non_veg'; dish_type: string; quantity: number };
export type Money = {
  orders: number; food_total: number; delivery_total: number; refunds_total: number; commission: number; amount: number; free_meals: number; to_verify: number;
  payouts: { id: string; period_start: string; period_end: string; amount: number; status: 'pending' | 'paid'; method: string | null; reference: string | null; paid_at: string | null; orders_count: number }[];
};

function must<T>(r: { data: T | null; error: unknown }): T { if (r.error) throw r.error; return r.data as T; }

export const chefMe = async () => must(await supabase.rpc('chef_me')) as ChefMe;
export const chefDishes = async () => must(await supabase.from('dishes').select('*').eq('chef_id', (await chefMe()).id).order('is_active', { ascending: false }).order('created_at')) as ChefDish[];
export const chefMenu = async (date: string) => must(await supabase.rpc('chef_menu', { p_date: date })) as ChefMenuDay;
export const dishCounts = async (date: string) => (must(await supabase.rpc('chef_dish_counts', { p_date: date })) as DishCount[]) ?? [];
export const deliveryRun = async (date: string) => (must(await supabase.rpc('chef_delivery_run', { p_date: date })) as Run[]) ?? [];
export const chefMoney = async (from: string, to: string) => must(await supabase.rpc('chef_money', { p_from: from, p_to: to })) as Money;

/** The next Mon–Fri date after an IST date (YYYY-MM-DD). Display only; the server checks every date. */
export function nextWeekday(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  let t = Date.UTC(y, m - 1, d);
  do { t += 864e5; } while ([0, 6].includes(new Date(t).getUTCDay()));
  return new Date(t).toISOString().slice(0, 10);
}
export const isWeekday = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return ![0, 6].includes(new Date(Date.UTC(y, m - 1, d)).getUTCDay()); };

/** Monday–Sunday of the week containing an IST date (YYYY-MM-DD). */
export function weekOf(iso: string): { from: string; to: string } {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = (dt.getUTCDay() + 6) % 7;
  const mon = new Date(dt.getTime() - dow * 864e5), sun = new Date(mon.getTime() + 6 * 864e5);
  return { from: mon.toISOString().slice(0, 10), to: sun.toISOString().slice(0, 10) };
}

// ---------------------------------------------------------------------------------------------
// Weekly packages · chef side (spec §22)
// ---------------------------------------------------------------------------------------------
export type BoardCustomer = {
  order_id: string; number: string; status: string; kitchen_stage: 'preparing' | 'prepared' | 'out_for_delivery' | null; subscription_id: string;
  selected_by: 'customer' | 'chef' | null; selected_at: string | null; veg_flexible: boolean;
  notified_at: string | null; reminded_at: string | null; chef_alerted_at: string | null;
  customer: { name: string; phone: string; photo_url: string | null };
  dish: { name: string; category: 'veg' | 'non_veg' } | null; addons: { name: string; quantity: number }[]; addons_status: string;
  address: { label?: string; formatted_address?: string; flat_floor?: string; building?: string; instructions?: string };
  slot_label: string | null; distance_m: number | null;
  usage: { used: number; reserved: number; remaining: number; nv_used: number; nv_reserved: number; nv_remaining: number }; meals: number; nonveg_meals: number;
};
export type Board = {
  date: string; cutoff_at: string; server_now: string; active_subscribers: number;
  counts: { veg: number; non_veg: number; confirmed: number; skipped: number; pending: number; needs_you: number; unconfirmed: number; addon_orders: number;
    to_start: number; preparing: number; prepared: number; out_for_delivery: number; delivered: number };
  prep: { kind: 'dish' | 'addon'; name: string; category: 'veg' | 'non_veg' | null; quantity: number }[];
  customers: BoardCustomer[];
};
export type SubscriberRow = {
  subscription_id: string; name: string; status: string; start_date: string; end_date: string; meals: number; nonveg_meals: number; skips_used: number;
  weeks: number; max_skips: number;
  customer: { name: string; phone: string; photo_url: string | null };
  used: number; reserved: number; remaining: number; nv_used: number; nv_reserved: number; nv_remaining: number;
};
export type ChefPlan = { id: string; name: string; description: string | null; price: number; meals: number; nonveg_meals: number; is_active: boolean; veg_flexible: boolean };
export type ChefAddon = { id: string; name: string; description: string | null; photo_url: string | null; price: number; max_qty: number; is_active: boolean };

export const packageBoard = async (date: string) => must(await supabase.rpc('chef_package_day', { p_date: date })) as Board;
export const kitchenLoad = async () => must(await supabase.rpc('chef_kitchen_load')) as { max_subscribers: number | null; taken: number };
export const chefSubscribers = async () => ((must(await supabase.rpc('chef_subscribers')) as SubscriberRow[]) ?? []);
export const chefPlans = async () => (must(await supabase.from('package_plans').select('*').eq('chef_id', (await chefMe()).id).order('created_at')) as ChefPlan[]);
export const chefAddons = async () => (must(await supabase.from('addons').select('*').eq('chef_id', (await chefMe()).id).order('created_at')) as ChefAddon[]);

/** The chef's most recent posted menu before a date (for "Same as Monday"). */
export async function lastMenu(chefId: string, before: string): Promise<{ date: string; items: { dish_id: string; is_special: boolean }[] } | null> {
  const rows = must(await supabase.from('menu_items').select('dish_id, menu_date, is_special').eq('chef_id', chefId).lt('menu_date', before)
    .is('removed_at', null).order('menu_date', { ascending: false }).limit(40)) as { dish_id: string; menu_date: string; is_special: boolean }[];
  if (!rows?.length) return null;
  const date = rows[0].menu_date;
  return { date, items: rows.filter((r) => r.menu_date === date).map((r) => ({ dish_id: r.dish_id, is_special: r.is_special })) };
}

// Days off: close the kitchen for a date (sick today, festival, family function) and reopen a coming one (migration 018).
export type ClosurePreview = { date: string; emergency: boolean; chosen: number; subscribers: number; already_closed: boolean };
export type Closure = { date: string; reason: string; is_emergency: boolean };
export const closurePreview = async (date: string) => must(await supabase.rpc('chef_closure_preview', { p_date: date })) as ClosurePreview;
export const chefClosures = async () => ((must(await supabase.rpc('chef_closures')) as Closure[]) ?? []);
export const closeKitchen = async (date: string, reason: string, confirmShortNotice: boolean) =>
  must(await supabase.rpc('chef_create_closure', { p_date: date, p_reason: reason, p_confirm_emergency: confirmShortNotice })) as
    { orders_cancelled: number; refund_amount: number; subscribers_told: number; emergency: boolean };
export const reopenKitchen = async (date: string) => must(await supabase.rpc('chef_remove_closure', { p_date: date })) as { subscribers_told: number };
