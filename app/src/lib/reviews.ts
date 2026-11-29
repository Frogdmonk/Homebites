// Which lunches Kutti should ask about ("How was the food?"): delivered in the last week, a dish not rated yet, and not
// put off with "Later". One question per dish, newest first.
import type { Order } from './api';

export type ReviewAskItem = {
  orderId: string; itemId: string; date: string; dish: string; category: 'veg' | 'non_veg';
  chef: string; kitchen: string | null; index: number; of: number;   // "1 of 2" when the order had several dishes
};

const KEY = 'hb.reviewLater';
const store = () => (globalThis as { localStorage?: Storage }).localStorage;

function laterIds(): string[] {
  try { const v = JSON.parse(store()?.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
/** "Later": Kutti stops asking about this order (remembered on this phone). */
export function askLater(orderId: string) {
  try { store()?.setItem(KEY, JSON.stringify([orderId, ...laterIds().filter((x) => x !== orderId)].slice(0, 40))); } catch { /* just asks again next time */ }
}

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86_400_000);
}

/**
 * Dishes waiting for a rating. `today` is the server's IST date; `nowMs` (server clock) + `graceMin` hold back a lunch
 * that only just arrived (let them eat first).
 */
export function reviewQueue(orders: Order[], today: string, opts: { nowMs?: number; graceMin?: number; maxDays?: number } = {}): ReviewAskItem[] {
  const later = new Set(laterIds());
  const out: ReviewAskItem[] = [];
  for (const o of orders) {
    if (o.status !== 'delivered' && o.status !== 'resolved') continue;
    if (later.has(o.id) || daysBetween(o.date, today) > (opts.maxDays ?? 7)) continue;
    if (opts.nowMs && opts.graceMin && o.delivered_at && opts.nowMs - Date.parse(o.delivered_at) < opts.graceMin * 60_000) continue;
    const todo = o.order_items.filter((i) => !(o.reviewed ?? []).includes(i.id));
    todo.forEach((i, k) => out.push({
      orderId: o.id, itemId: i.id, date: o.date, dish: i.dish_name, category: i.category,
      chef: o.chef?.name?.split(' ')[0] ?? 'your chef', kitchen: o.chef?.kitchen_name ?? null, index: k + 1, of: todo.length,
    }));
  }
  return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** "today" · "yesterday" · "on Monday" */
export function whenWord(date: string, today: string) {
  const d = daysBetween(date, today);
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  return 'on ' + ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(date + 'T00:00:00Z').getUTCDay()];
}
