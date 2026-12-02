// HomeBite marketplace database tests: migrations + seed + business rules + RLS, in PGlite (real Postgres in WASM).
// Run:  cd supabase/tests/db && npm install && npm test
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const db = new PGlite();
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log(`  ✓ ${name}`); } else { fail++; console.log(`  ✗ ${name} ${extra}`); } };

// ---------- Supabase stand-ins ----------
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, phone text);
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb) $$;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on all functions in schema auth to anon, authenticated, service_role;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`);

// ---------- migrations (schedule needs pg_cron, storage needs Supabase storage → hosted only) ----------
const migs = readdirSync(join(ROOT, 'migrations')).filter((f) => f.endsWith('.sql') && !/_schedule|_storage/.test(f)).sort();
for (const f of migs) {
  try { await db.exec(readFileSync(join(ROOT, 'migrations', f), 'utf8')); console.log(`migration ${f} ✓`); }
  catch (e) { console.log(`migration ${f} ✗ ${e.message}${e.where ? `\n    at ${e.where}` : ''}`); process.exit(1); }
}
await db.exec(`grant select, insert, update, delete on all tables in schema public to service_role; grant usage on all sequences in schema public to service_role, authenticated;`);

// Freeze the clock: Sunday 6 Dec 2026, 6:30 PM IST → orders are for Monday 7 Dec.
// Cutoffs: Lakshmi 9 PM, Meena 8:30 PM, Rahim 8 PM.
const setClock = (ts) => db.exec(`reset role; delete from internal.app_clock; insert into internal.app_clock (fake_now) values ('${ts}');`);
await setClock('2026-12-06 18:30:00+05:30');
try { await db.exec(readFileSync(join(ROOT, 'seed.sql'), 'utf8')); console.log('seed ✓'); }
catch (e) { console.log(`seed ✗ ${e.message}${e.where ? `\n    at ${e.where}` : ''}`); process.exit(1); }

// ---------- helpers ----------
const users = {};
async function signIn(phone) {
  await db.exec('reset role');
  if (!users[phone]) { const id = crypto.randomUUID(); users[phone] = id; await db.query('insert into auth.users (id, phone) values ($1, $2)', [id, phone]); }
  return users[phone];
}
const claimed = new Set();
async function as(phone, sql, params = []) {
  const uid = await signIn(phone);
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: uid, phone, role: 'authenticated' })]);
  await db.exec('set role authenticated');
  try {
    if (!claimed.has(phone)) { claimed.add(phone); await db.query('select public.claim_profile()'); }
    return (await db.query(sql, params)).rows;
  } finally { await db.exec('reset role'); }
}
const svc = async (sql, params = []) => { await db.exec('set role service_role'); try { return (await db.query(sql, params)).rows; } finally { await db.exec('reset role'); } };
const admin = async (sql, params = []) => { await db.exec('reset role'); return (await db.query(sql, params)).rows; };
const err = async (fn) => { try { await fn(); return null; } catch (e) { return e.message; } };

const OWNER = '919000000000', P1 = '919000000001', P2 = '919000000002', P3 = '919000000003', P4 = '919000000004', P5 = '919000000005';
const LAKSHMI = '919000000006', MEENA = '919000000007', RAHIM = '919000000008', NEWC = '919876543210', NEWCHEF = '919876500000';
const T = '2026-12-07';
const one = async (phone, sql, params) => (await as(phone, sql, params))[0];
const item = async (phone, chefKitchen, dish) => (await admin(
  `select mi.id from public.menu_items mi join public.dishes d on d.id = mi.dish_id join public.chefs c on c.id = mi.chef_id
   where mi.menu_date = $1 and d.name = $2 and c.kitchen_name = $3`, [T, dish, chefKitchen]))[0].id;
const myAddr = async (phone) => (await one(phone, 'select default_address_id a from public.customers'))?.a;

try {
console.log('\nPrivacy & security');
ok('customer sees only own orders', (await one(P1, 'select count(distinct customer_id)::int n from public.orders')).n === 1);
ok('customer cannot read the chefs table (kitchen pins)', (await one(P1, 'select count(*)::int n from public.chefs')).n === 0);
const browse1 = (await one(P1, 'select public.browse_menu($1) b', [await myAddr(P1)])).b;
ok('browse never sends a kitchen pin', !JSON.stringify(browse1).includes('kitchen_lat') && !JSON.stringify(browse1).includes('80.2279'));
ok('customer cannot use chef functions', /chef_only/.test(await err(() => as(P1, `select public.chef_me_check()`).catch(() => as(P1, `select public.chef_publish_menu('${T}', '[]'::jsonb)`)))));
ok('customer cannot use owner functions', /owner_only/.test(await err(() => as(P1, 'select * from public.owner_chefs()'))));
ok('customer cannot call payment functions', !!(await err(() => as(P1, `select public.svc_confirm_payment('x','y',100)`))));
ok('customer cannot insert orders directly', !!(await err(() => as(P1, `insert into public.orders (chef_id, customer_id, date, address_snapshot, items_total, amount, status) select (select id from public.customers where code='CH001'), id, current_date, '{}', 0, 0, 'confirmed' from public.customers`))));

console.log('\nFood nearby');
const names = (b) => b.chefs.map((c) => c.chef.kitchen_name).sort();
ok('Priya (Sholinganallur) sees Lakshmi + Rahim, not Meena (out of range)', JSON.stringify(names(browse1)) === JSON.stringify(['Lakshmi’s Kitchen', 'Rahim Bhai’s Biryani']), JSON.stringify(names(browse1)));
const browse5 = (await one(P5, 'select public.browse_menu($1) b', [await myAddr(P5)])).b;
ok('Vikram (Navalur) sees only Meena', JSON.stringify(names(browse5)) === JSON.stringify(['Meena Amma’s Veg']), JSON.stringify(names(browse5)));
const lak = browse1.chefs.find((c) => c.chef.kitchen_name.startsWith('Lakshmi'));
ok('chef card has name, note, rating from verified reviews', lak.chef.name === 'Lakshmi Raman' && !!lak.chef.bio && Number(lak.chef.rating) > 0);
const sambar = lak.items.find((x) => x.dish.name === 'Sambar Rice Meal');
ok('dish carries its own price and rating', sambar.price === 8900 && Number(sambar.rating) === 5, JSON.stringify(sambar));
const dd = (await one(P2, 'select public.dish_detail($1) d', [sambar.id])).d;
ok('dish details list reviews with first name + photo, no phone', dd.reviews.length >= 2 && dd.reviews[0].name && !JSON.stringify(dd).includes('9190000'), JSON.stringify(dd.reviews[0]));
const pv = (await one(P1, 'select public.preview_location(12.9105, 80.2275) p')).p;
ok('map preview says how many chefs deliver there', pv.chefs_nearby === 2 && pv.in_range === true, JSON.stringify(pv));
ok('chef cards for order lists (no pin)', await (async () => { const ids = (await as(P1, 'select array_agg(distinct chef_id) a from public.orders'))[0].a; const cards = (await one(P1, 'select public.chef_cards($1::uuid[]) c', [ids])).c; return Object.values(cards)[0]?.kitchen_name && !JSON.stringify(cards).includes('kitchen_lat'); })());
ok('map preview far away: none', (await one(P1, 'select public.preview_location(13.0827, 80.2707) p')).p.chefs_nearby === 0);

console.log('\nMixed-chef checkout (one payment, one order per chef)');
const cc = await item(P2, 'Lakshmi’s Kitchen', 'Chicken Curry Meal');
const cb = await item(P2, 'Rahim Bhai’s Biryani', 'Chicken Biryani');
const cart = JSON.stringify([{ menu_item_id: cc, quantity: 1 }, { menu_item_id: cb, quantity: 2 }]);
const q = (await one(P2, 'select public.quote_checkout($1::jsonb, $2) q', [cart, await myAddr(P2)])).q;
ok('quote: 2 chef groups, each with their own delivery charge', q.groups.length === 2 && q.delivery_total === 4500, JSON.stringify(q.groups.map((g) => [g.kitchen_name, g.delivery_fee])));
ok('quote total = food + both charges (₹462)', q.amount === 11900 + 2 * 14900 + 2000 + 2500, String(q.amount));
const co = (await one(P2, 'select public.place_checkout($1::jsonb, $2) c', [cart, await myAddr(P2)])).c;
ok('placing creates one checkout + 2 unpaid orders', co.orders.length === 2 && (await admin(`select count(*)::int n from public.orders where checkout_id = $1 and status = 'awaiting_payment'`, [co.checkout_id]))[0].n === 2);
ok('checkout expires by the earliest chef cutoff (Rahim 8 PM) or the 15-min window', new Date(co.expires_at) <= new Date('2026-12-06T20:00:00+05:30'));
await svc(`select public.svc_create_payment($1, 'order_mix')`, [co.checkout_id]);
ok('reusing the open payment', (await svc(`select public.svc_open_payment($1) p`, [co.checkout_id]))[0].p?.rzp_order_id === 'order_mix');
ok('payment confirms every chef order', (await svc(`select public.svc_confirm_payment('order_mix', 'pay_mix', $1, 'upi', 'gpay') r`, [q.amount]))[0].r === 'confirmed');
ok('both orders confirmed', (await admin(`select count(*)::int n from public.orders where checkout_id = $1 and status = 'confirmed'`, [co.checkout_id]))[0].n === 2);
ok('each chef is told about their new order', (await one(RAHIM, `select count(*)::int n from public.notifications where type = 'new_order'`)).n === 1 && (await one(LAKSHMI, `select count(*)::int n from public.notifications where type = 'new_order'`)).n === 1);
ok('duplicate webhook ignored', (await svc(`select public.svc_confirm_payment('order_mix', 'pay_mix', $1) r`, [q.amount]))[0].r === 'duplicate');
ok('a chef sees only their own orders', (await one(RAHIM, 'select count(distinct chef_id)::int n from public.orders')).n === 1);
const lakOrder = (await admin(`select o.id from public.orders o join public.chefs c on c.id = o.chef_id where o.checkout_id = $1 and c.kitchen_name like 'Lakshmi%'`, [co.checkout_id]))[0].id;
const c1 = (await one(P2, 'select public.cancel_order($1) c', [lakOrder])).c;
ok('cancelling one chef’s part refunds just that part (₹139)', c1.refund_amount === 13900, JSON.stringify(c1));
ok('…the other chef’s order stays confirmed', (await admin(`select count(*)::int n from public.orders where checkout_id = $1 and status = 'confirmed'`, [co.checkout_id]))[0].n === 1);
ok('refund queued against the checkout’s payment', (await svc(`select count(*)::int n from public.svc_claim_refunds(20)`))[0].n >= 1);

console.log('\nRules per chef');
ok('out of a chef’s range is refused', /address_out_of_range/.test(await err(() => as(P5, `select public.quote_checkout($1::jsonb, $2)`, [JSON.stringify([{ menu_item_id: cc, quantity: 1 }]), null]).catch(async () => as(P5, `select public.quote_checkout($1::jsonb, (select default_address_id from public.customers))`, [JSON.stringify([{ menu_item_id: cc, quantity: 1 }])])))));
ok('more than a chef’s max meals is refused', /too_many_meals/.test(await err(() => as(P1, `select public.quote_checkout($1::jsonb, (select default_address_id from public.customers))`, [JSON.stringify([{ menu_item_id: cc, quantity: 11 }])]))));
await setClock('2026-12-06 20:05:00+05:30');
ok('after Rahim’s 8 PM cutoff his dishes are closed', /ordering_closed/.test(await err(() => as(P1, `select public.quote_checkout($1::jsonb, (select default_address_id from public.customers))`, [JSON.stringify([{ menu_item_id: cb, quantity: 1 }])]))));
ok('…while Lakshmi (9 PM) still takes orders', (await one(P1, `select public.quote_checkout($1::jsonb, (select default_address_id from public.customers)) q`, [JSON.stringify([{ menu_item_id: cc, quantity: 1 }])])).q.amount === 11900);
const browseLate = (await one(P1, 'select public.browse_menu($1) b', [await myAddr(P1)])).b;
ok('browse shows Rahim closed, Lakshmi open', browseLate.chefs.find((c) => c.chef.kitchen_name.startsWith('Rahim')).open === false && browseLate.chefs.find((c) => c.chef.kitchen_name.startsWith('Lakshmi')).open === true);
// unpaid checkout → cancel drops it
const coU = (await one(P3, 'select public.place_checkout($1::jsonb, (select default_address_id from public.customers)) c', [JSON.stringify([{ menu_item_id: cc, quantity: 1 }])])).c;
const cU = (await one(P3, 'select public.cancel_order($1) c', [coU.orders[0].order_id])).c;
ok('cancelling an unpaid checkout drops it, nothing charged', cU.checkout_cancelled === true && (await admin(`select status from public.checkouts where id = $1`, [coU.checkout_id]))[0].status === 'cancelled');
// late payment → refunded
const coL = (await one(P4, 'select public.place_checkout($1::jsonb, (select default_address_id from public.customers)) c', [JSON.stringify([{ menu_item_id: cc, quantity: 1 }])])).c;
await svc(`select public.svc_create_payment($1, 'order_late')`, [coL.checkout_id]);
await setClock('2026-12-06 21:01:00+05:30');
ok('payment after the cutoff is refunded automatically', (await svc(`select public.svc_confirm_payment('order_late', 'pay_late', $1) r`, [coL.amount]))[0].r === 'refund_late');
ok('…and the late refund equals the payment', (await admin(`select sum(amount)::int s from public.refunds where payment_id = (select id from public.payments where rzp_order_id = 'order_late')`))[0].s === coL.amount);
ok('cutoff job tells each chef what to cook', (await svc(`select public.run_cutoffs('${T}') n`))[0].n === 3 && (await one(LAKSHMI, `select count(*)::int n from public.notifications where type = 'cutoff_done'`)).n === 1);
ok('cutoff job runs once per chef', (await svc(`select public.run_cutoffs('${T}') n`))[0].n === 0);
await setClock('2026-12-06 18:40:00+05:30');

console.log('\nFree first meal (opt-in per chef)');
const sambarId = await item(P3, 'Lakshmi’s Kitchen', 'Sambar Rice Meal');
const fm = (await one(P3, 'select public.claim_free_meal($1, (select default_address_id from public.customers)) f', [sambarId])).f;
ok('free meal from a chef who offers it', !!fm.order_id && (await admin(`select amount, status from public.orders where id = $1`, [fm.order_id]))[0].status === 'confirmed');
ok('only once per customer', /free_meal_used/.test(await err(() => as(P3, 'select public.claim_free_meal($1, (select default_address_id from public.customers))', [sambarId]))));
const veg = await item(P4, 'Meena Amma’s Veg', 'Veg Biryani');
ok('a chef who doesn’t offer it can’t be chosen', /not_free_meal_dish/.test(await err(() => as(P4, 'select public.claim_free_meal($1, (select default_address_id from public.customers))', [veg]))));
const cbItem = await item(P4, 'Lakshmi’s Kitchen', 'Egg Curry Meal');
ok('only dishes the chef marked as free-meal eligible', /not_free_meal_dish/.test(await err(() => as(P4, 'select public.claim_free_meal($1, (select default_address_id from public.customers))', [cbItem]))));

console.log('\nVerified reviews');
const priyaItem = (await admin(`select oi.id from public.order_items oi join public.orders o on o.id = oi.order_id join public.customers c on c.id = o.customer_id where c.phone = $1 and o.date = $2`, [P1, T]))[0].id;
ok('can’t review before delivery', /not_delivered_yet/.test(await err(() => as(P1, 'select public.submit_review($1, 5, $2)', [priyaItem, 'yum']))));
ok('can’t review someone else’s order', /order_not_found/.test(await err(() => as(P2, 'select public.submit_review($1, 5, null)', [priyaItem]))));
const rahimOrder = (await admin(`select o.id from public.orders o join public.chefs c on c.id = o.chef_id where o.checkout_id = $1 and c.kitchen_name like 'Rahim%'`, [co.checkout_id]))[0].id;
ok('another chef can’t mark Rahim’s order delivered', /order_not_found/.test(await err(() => as(LAKSHMI, 'select public.chef_mark_delivered($1)', [rahimOrder]))));
await setClock('2026-12-07 12:40:00+05:30');
await as(RAHIM, 'select public.chef_mark_delivered($1)', [rahimOrder]);
const arjunItem = (await admin('select id from public.order_items where order_id = $1', [rahimOrder]))[0].id;
await as(P2, 'select public.submit_review($1, 4, $2)', [arjunItem, 'Lovely biryani, came hot!']);
ok('after delivery the customer can review it', (await admin('select rating from public.reviews where order_item_id = $1', [arjunItem]))[0].rating === 4);
ok('one review per dish line', /already_rated/.test(await err(() => as(P2, 'select public.submit_review($1, 5, null)', [arjunItem]))));
ok('the chef is told about the review', (await one(RAHIM, `select count(*)::int n from public.notifications where type = 'new_review'`)).n === 1);

console.log('\nChefs');
ok('chef can’t publish another chef’s dish', /dish_not_found/.test(await err(async () => {
  const other = (await admin(`select d.id from public.dishes d join public.chefs c on c.id = d.chef_id where c.kitchen_name like 'Meena%' limit 1`))[0].id;
  return as(LAKSHMI, `select public.chef_publish_menu('2026-12-09', $1::jsonb)`, [JSON.stringify([{ dish_id: other }])]);
})));
const dish = (await one(LAKSHMI, `select public.chef_save_dish(null, 'Rasam Rice Meal', 'veg', 'veg', 8500, 'Rasam rice • Appalam', 'Peppery rasam', null, 430, 'medium', '{}') d`)).d;
ok('chef adds a dish with their own price', dish.price === 8500);
ok('chef publishes a menu', (await one(LAKSHMI, `select public.chef_publish_menu('2026-12-09', $1::jsonb) r`, [JSON.stringify([{ dish_id: dish.id, is_special: true, free_meal_ok: true }])])).r.date === '2026-12-09');
ok('kitchen summary counts the chef’s own dishes', (await as(RAHIM, `select * from public.chef_kitchen_summary('${T}')`)).reduce((a, r) => a + r.meals, 0) === 2);
ok('chef earnings: delivered food + delivery − refunds − commission (0%)', (await one(RAHIM, `select public.chef_money('${T}', '${T}') m`)).m.amount === 2 * 14900 + 2500);
ok('chef can pause but not un-suspend themselves', /owner_only/.test(await err(() => as(RAHIM, `select public.chef_set_status('suspended')`))));

console.log('\nSign-up');
await signIn(NEWCHEF);
const reg = (await one(NEWCHEF, `select public.register_chef('Anitha R', 'Anitha’s Tiffin', 'Soft idlis and big hearts', null, 12.9050, 80.2280, 'OMR', 'Sholinganallur', 3000, 1000, '20:00', true, 'anitha@okicici') r`)).r;
ok('new chef signs up and is live immediately', reg.role === 'chef' && reg.code.startsWith('CH') && reg.chef.status === 'live', JSON.stringify(reg));
ok('new chef starts with the standard lunch slots + their delivery charge', (await one(NEWCHEF, 'select public.chef_me() m')).m.slots.length === 2 && (await one(NEWCHEF, 'select public.chef_me() m')).m.fee_slabs[0].fee === 1000);
ok('chef cutoff can’t be later than the platform’s', /bad_cutoff/.test(await err(() => as('919876500001', `select public.register_chef('X', 'X', null, null, 12.9, 80.2, null, null, 3000, 0, '22:00', false, null)`))));
const regC = (await one(NEWC, `select public.register_customer('Meera Iyer', 'non_veg', '12:30') r`)).r;
ok('new customer signs up with HB code and lunch time', regC.role === 'customer' && regC.code.startsWith('HB') && regC.preferred_window_start === '12:30');
ok('one phone = one role', /already_registered/.test(await err(() => as(NEWC, `select public.register_chef('M', 'M', null, null, 12.9, 80.2, null, null, 3000, 0, '20:00', false, null)`))));

console.log('\nOwner: payouts & chefs');
const prev = (await one(OWNER, `select public.owner_payout_preview('2026-11-30', '2026-12-06') p`)).p;
ok('weekly payout preview per chef from delivered orders', prev.find((p) => p.kitchen_name.startsWith('Lakshmi')).orders >= 2, JSON.stringify(prev.map((p) => [p.kitchen_name, p.orders, p.amount])));
ok('owner creates the week’s payouts', (await one(OWNER, `select public.owner_create_payouts('2026-11-30', '2026-12-06') n`)).n >= 2);
const po = (await admin(`select p.id from public.payouts p join public.chefs c on c.id = p.chef_id where c.kitchen_name like 'Lakshmi%'`))[0].id;
await as(OWNER, `select public.owner_mark_payout_paid($1, 'UPI', 'UTR123')`, [po]);
ok('marking a payout paid tells the chef', (await one(LAKSHMI, `select count(*)::int n from public.notifications where type = 'payout_paid'`)).n === 1);
ok('chef sees their payouts', (await one(LAKSHMI, `select public.chef_money('2026-11-30', '2026-12-06') m`)).m.payouts.length === 1);
ok('another chef can’t see Lakshmi’s payouts', (await one(RAHIM, `select count(*)::int n from public.payouts where chef_id <> (select id from public.customers where phone = '${RAHIM}')`)).n === 0);
await as(OWNER, `select public.owner_set_chef_status((select id from public.customers where code = 'CH003'), 'suspended', 'Paused for FSSAI check')`);
const browseSusp = (await one(P1, 'select public.browse_menu($1) b', [await myAddr(P1)])).b;
ok('a suspended chef disappears from customers’ menus', !names(browseSusp).includes('Rahim Bhai’s Biryani'));
ok('owner chef list shows ratings and orders', (await as(OWNER, 'select * from public.owner_chefs()')).length === 4);
ok('commission is an owner setting (0% now)', (await admin('select commission_bps from public.settings'))[0].commission_bps === 0);

console.log('\nJobs');
ok('run_due_jobs runs end to end', typeof (await svc('select public.run_due_jobs() r'))[0].r.expired === 'number');

// =====================================================================================
console.log('\nWeekly packages (spec §22)');
await setClock('2026-12-07 13:00:00+05:30');   // Monday afternoon
const plan = (await one(LAKSHMI, `select public.chef_save_plan(null, 'Weekly Lunch', 50000, 5, 2, 'Five home lunches') p`)).p;
ok('chef creates a plan: ₹500 · 5 meals · 2 non-veg', plan.price === 50000 && plan.meals === 5 && plan.nonveg_meals === 2);
const chapati = (await one(LAKSHMI, `select public.chef_save_addon(null, 'Extra chapati', 2000, 3) a`)).a;
ok('chef creates an add-on (₹20)', chapati.price === 2000);
const pc = (await one(P2, 'select public.package_chefs($1) p', [await myAddr(P2)])).p;
ok('customer sees nearby chefs with their plans', pc.some((c) => c.chef.kitchen_name.startsWith('Lakshmi') && c.plans.some((p) => p.id === plan.id)));
const buy = async (phone, key) => {
  const b = (await one(phone, 'select public.buy_package($1, (select default_address_id from public.customers)) b', [plan.id])).b;
  await svc(`select public.svc_create_payment($1, $2)`, [b.checkout_id, key]);
  const r = (await svc(`select public.svc_confirm_payment($1, $2, 50000) r`, [key, 'pay_' + key]))[0].r;
  return { ...b, r };
};
const subA = await buy(P2, 'pkg_arjun');
ok('paying activates the package', subA.r === 'confirmed' && (await admin('select status from public.subscriptions where id = $1', [subA.subscription_id]))[0].status === 'active');
const sA = (await admin('select start_date::text s, end_date::text e from public.subscriptions where id = $1', [subA.subscription_id]))[0];
ok('starts the next weekday, covers 5 weekdays (Tue 8 → Mon 14)', sA.s === '2026-12-08' && sA.e === '2026-12-14', JSON.stringify(sA));
ok('one active package per chef', /package_already_active/.test(await err(() => as(P2, 'select public.buy_package($1, (select default_address_id from public.customers))', [plan.id]))));
const subK = await buy(P3, 'pkg_karthik'), subS = await buy(P4, 'pkg_sneha');
ok('chef is told about each new subscriber', (await one(LAKSHMI, `select count(*)::int n from public.notifications where type = 'new_subscriber'`)).n === 3);
const bad = (await one(P1, 'select public.buy_package($1, (select default_address_id from public.customers)) b', [plan.id])).b;
await svc(`select public.svc_create_payment($1, 'pkg_bad')`, [bad.checkout_id]);
ok('wrong amount for a package → refunded, not activated', (await svc(`select public.svc_confirm_payment('pkg_bad', 'pay_bad', 100) r`))[0].r === 'refund_late'
  && (await svc(`select count(*)::int n from public.svc_claim_refunds(50) where amount = 100`))[0].n === 1);

const pkgOrder = async (phone, date) => (await admin(`select o.id from public.orders o join public.customers c on c.id = o.customer_id where c.phone = $1 and o.date = $2 and o.order_type = 'package'`, [phone, date]))[0]?.id;
const day = async (phone, id) => (await one(phone, 'select public.package_day($1) d', [id])).d;
const pick = async (phone, id, dish, addons = []) => {
  const d = await day(phone, id);
  const it = d.items.find((x) => x.dish.name === dish);
  return (await one(phone, 'select public.package_choose($1, $2, $3::jsonb) r', [id, it.id, JSON.stringify(addons)])).r;
};

await setClock('2026-12-08 07:30:00+05:30');
ok('nothing opens before 8 AM', (await svc('select public.run_package_jobs() r'))[0].r.opened === 0);
await setClock('2026-12-08 08:01:00+05:30');
ok('8 AM: today’s package orders open for all 3 subscribers', (await svc('select public.run_package_jobs() r'))[0].r.opened === 3);
ok('…and running again sends nothing twice', (await svc('select public.run_package_jobs() r'))[0].r.opened === 0);
ok('“menu is ready” arrives (and is queued for push)', (await one(P2, `select count(*)::int n from public.notifications where type = 'menu_ready'`)).n === 1
  && (await admin(`select count(*)::int n from public.push_outbox where title like 'Good morning%'`))[0].n === 3);
const aTue = await pkgOrder(P2, '2026-12-08');
const dA = await day(P2, aTue);
ok('choice screen: chef’s menu + add-ons + what’s left', dA.items.length === 4 && dA.addon_menu.length === 3 && dA.usage.remaining === 5 && dA.usage.nv_remaining === 2);
let rA = await pick(P2, aTue, 'Chicken Curry Meal');
ok('choosing non-veg reserves a meal + a non-veg', rA.usage.remaining === 4 && rA.usage.nv_remaining === 1, JSON.stringify(rA.usage));
rA = await pick(P2, aTue, 'Sambar Rice Meal');
ok('changing to veg gives the non-veg back', rA.usage.remaining === 4 && rA.usage.nv_remaining === 2);
rA = await pick(P2, aTue, 'Chicken Curry Meal', [{ addon_id: chapati.id, quantity: 1 }]);
ok('add-on with an empty wallet → UPI for ₹20', rA.upi_due === 2000 && !!rA.checkout_id && rA.from_wallet === 0);
await svc(`select public.svc_create_payment($1, 'addon_a')`, [rA.checkout_id]);
ok('paying the add-on confirms it', (await svc(`select public.svc_confirm_payment('addon_a', 'pay_addon_a', 2000) r`))[0].r === 'confirmed'
  && (await admin('select addons_status s from public.orders where id = $1', [aTue]))[0].s === 'paid');

const kId = (await admin(`select id from public.customers where phone = $1`, [P3]))[0].id;
await admin(`select internal.wallet_post($1, 5000, 'adjustment', 'Test credit', 'test:k1')`, [kId]);
ok('wallet posts once per key (no double credit)', (await admin(`select internal.wallet_post($1, 5000, 'adjustment', 'Test credit', 'test:k1') r`, [kId]))[0].r === false);
const kTue = await pkgOrder(P3, '2026-12-08');
const rK = await pick(P3, kTue, 'Sambar Rice Meal', [{ addon_id: chapati.id, quantity: 2 }]);
ok('add-ons paid from Kutti Wallet first (₹40 of ₹50)', rK.from_wallet === 4000 && rK.upi_due === 0);
ok('wallet balance = sum of the ledger (₹10 left)', (await one(P3, 'select public.my_wallet() w')).w.balance === 1000);
ok('a debit can never take the wallet below zero', /insufficient_wallet/.test(await err(() => admin(`select internal.wallet_post($1, -2000, 'addon_payment', 'x', 'test:neg')`, [kId]))));

await setClock('2026-12-08 09:31:00+05:30');
ok('9:30: reminder only to the one who hasn’t chosen', (await svc('select public.run_package_jobs() r'))[0].r.reminded === 1
  && (await one(P4, `select count(*)::int n from public.notifications where type = 'selection_reminder'`)).n === 1);
await setClock('2026-12-08 09:46:00+05:30');
ok('9:45: still no answer → chef follows up', (await svc('select public.run_package_jobs() r'))[0].r.chef_alerts === 1
  && (await one(LAKSHMI, `select count(*)::int n from public.notifications where type = 'pending_confirmation'`)).n === 1);
const board = (await one(LAKSHMI, `select public.chef_package_day('2026-12-08') b`)).b;
ok('chef board: 2 confirmed (1 veg, 1 non-veg), 1 needs a call', board.counts.confirmed === 2 && board.counts.veg === 1 && board.counts.non_veg === 1 && board.counts.needs_you === 1, JSON.stringify(board.counts));
ok('prep sheet counts paid add-ons (3 extra chapati)', board.prep.find((p) => p.name === 'Extra chapati')?.quantity === 3, JSON.stringify(board.prep));
const sTue = await pkgOrder(P4, '2026-12-08');
const eggId = (await day(LAKSHMI, sTue)).items.find((x) => x.dish.name === 'Egg Curry Meal').id;
await as(LAKSHMI, 'select public.chef_record_choice($1, $2)', [sTue, eggId]);
ok('chef records the customer-approved choice (who + when kept)', (await admin('select status, selected_by from public.orders where id = $1', [sTue]))[0].selected_by === 'chef');
ok('another chef can’t record it', /order_not_found|chef_only/.test(await err(() => as(MEENA, 'select public.chef_record_choice($1, $2)', [sTue, eggId]))));
await setClock('2026-12-08 10:31:00+05:30');
ok('after the cutoff the customer can’t change', /selection_closed/.test(await err(() => pick(P2, aTue, 'Sambar Rice Meal'))));
await setClock('2026-12-08 12:30:00+05:30');
await as(LAKSHMI, 'select public.chef_mark_delivered($1)', [aTue]);
const uA = (await admin(`select internal.sub_usage($1) u`, [subA.subscription_id]))[0].u;
ok('delivery uses up the meal + the non-veg', uA.used === 1 && uA.nv_used === 1 && uA.remaining === 4 && uA.nv_remaining === 1, JSON.stringify(uA));

// Wednesday: only Rasam on the menu, capacity 1
await setClock('2026-12-08 13:00:00+05:30');
const rasamWed = (await admin(`select mi.id from public.menu_items mi join public.dishes d on d.id = mi.dish_id join public.chefs c on c.id = mi.chef_id where c.kitchen_name like 'Lakshmi%' and mi.menu_date = '2026-12-09' and mi.removed_at is null`))[0].id;
await as(LAKSHMI, 'select public.chef_set_menu_item($1, null, 1)', [rasamWed]);
await setClock('2026-12-09 08:01:00+05:30');
await svc('select public.run_package_jobs()');
const aWed = await pkgOrder(P2, '2026-12-09'), kWed = await pkgOrder(P3, '2026-12-09');
await pick(P2, aWed, 'Rasam Rice Meal');
ok('chef capacity is enforced (Rasam: 1 portion)', /sold_out/.test(await err(() => pick(P3, kWed, 'Rasam Rice Meal'))));
const skip1 = (await one(P3, 'select public.package_skip($1) r', [kWed])).r;
ok('skip keeps the meal credit', skip1.status === 'skipped' && skip1.usage.remaining === 4, JSON.stringify(skip1.usage));
ok('…and extends the package by a weekday (→ Tue 15)', (await admin('select end_date::text e, skips_used from public.subscriptions where id = $1', [subK.subscription_id]))[0].e === '2026-12-15');
await setClock('2026-12-09 10:31:00+05:30');
ok('no answer by the cutoff → unconfirmed, no credit used', (await svc('select public.run_package_jobs() r'))[0].r.unconfirmed === 1
  && (await admin(`select internal.sub_usage($1) u`, [subS.subscription_id]))[0].u.remaining === 4);

// Thursday + Friday: non-veg limit and skip limit
await setClock('2026-12-10 08:01:00+05:30');
await svc('select public.run_package_jobs()');
const aThu = await pkgOrder(P2, '2026-12-10');
ok('2nd non-veg is allowed', (await pick(P2, aThu, 'Chicken Curry Meal')).usage.nv_remaining === 0);
const kThu = await pkgOrder(P3, '2026-12-10');
ok('2nd skip is allowed', (await one(P3, 'select public.package_skip($1) r', [kThu])).r.status === 'skipped');
await setClock('2026-12-11 08:01:00+05:30');
await svc('select public.run_package_jobs()');
const aFri = await pkgOrder(P2, '2026-12-11'), kFri = await pkgOrder(P3, '2026-12-11'), sFri = await pkgOrder(P4, '2026-12-11');
ok('a 3rd non-veg is refused', /nonveg_quota_exceeded/.test(await err(() => pick(P2, aFri, 'Egg Curry Meal'))));
ok('a 3rd skip is refused', /max_skips/.test(await err(() => as(P3, 'select public.package_skip($1)', [kFri]))));
await pick(P4, sFri, 'Sambar Rice Meal');
const sId = (await admin(`select id from public.customers where phone = $1`, [P4]))[0].id;
const before = (await admin('select internal.wallet_balance($1) b', [sId]))[0].b;
await as(LAKSHMI, `select public.chef_create_closure('2026-12-11', 'Family emergency', true)`);
ok('chef closes the kitchen → package meal value back to Kutti Wallet', (await admin('select internal.wallet_balance($1) b', [sId]))[0].b - before === 10000);
ok('…the refund is recorded as processed to the wallet', (await admin(`select status, to_wallet from public.refunds where order_id = $1`, [sFri]))[0].to_wallet === true);

console.log('\nWallet & privacy');
ok('customer sees only their own wallet', (await one(P2, 'select count(distinct customer_id)::int n from public.wallet_entries')).n <= 1);
ok('customer can’t run the package jobs', !!(await err(() => as(P2, 'select public.run_package_jobs()'))));
ok('chef sees their subscribers with non-veg usage', (await one(LAKSHMI, 'select public.chef_subscribers() s')).s.find((x) => x.customer.name === 'Arjun M').nv_remaining === 0);
const lm = (await one(LAKSHMI, `select public.chef_money('2026-12-08', '2026-12-08') m`)).m;
ok('chef earnings include the delivered package meal (₹100) + its add-on (₹20)', lm.package_meals === 1 && lm.food_total === 10000 + 2000, JSON.stringify(lm));

console.log('\nChef menu controls & contact (migration 008)');
const mWed = (await one(LAKSHMI, `select public.chef_menu('2026-12-09') m`)).m;
const rasamRow = mWed.items.find((x) => x.menu_item_id === rasamWed);
ok('chef menu shows capacity + how many chose it', rasamRow?.capacity === 1 && rasamRow?.taken === 1 && rasamRow?.sold_out === false, JSON.stringify(rasamRow));
ok('chef menu uses the same-day cutoff (10:30 IST by default)', new Date(mWed.cutoff_at).toISOString() === '2026-12-09T05:00:00.000Z', mWed.cutoff_at);
ok('cutoff before the 9:45 follow-up is refused', /bad_cutoff/.test(await err(() => as(LAKSHMI, `select public.chef_set_selection_cutoff('09:30')`))));
await as(LAKSHMI, `select public.chef_set_selection_cutoff('11:00')`);
ok('chef moves the cutoff to 11:00', new Date((await one(LAKSHMI, `select public.chef_menu('2026-12-14') m`)).m.cutoff_at).toISOString() === '2026-12-14T05:30:00.000Z');
await as(LAKSHMI, `select public.chef_set_selection_cutoff('10:30')`);
ok('a customer can’t change a chef’s cutoff', !!(await err(() => as(P2, `select public.chef_set_selection_cutoff('11:00')`))));
ok('customer gets their own chef’s phone for a package day', (await one(P2, 'select public.package_day_contact($1) c', [aTue])).c?.chef_phone === '919000000006');
ok('…but not for someone else’s order', (await one(P3, 'select public.package_day_contact($1) c', [aTue])).c === null);

console.log('\nDish daily limit (migration 009)');
const sDish = (await one(LAKSHMI, `select id from public.dishes where name = 'Sambar Rice Meal'`)).id;
ok('a bad limit is refused', /bad_limit/.test(await err(() => as(LAKSHMI, 'select public.chef_set_dish_limit($1, 0)', [sDish]))));
ok('another chef can’t set Lakshmi’s limit', /dish_not_found|chef_only/.test(await err(() => as(MEENA, 'select public.chef_set_dish_limit($1, 5)', [sDish]))));
await as(LAKSHMI, 'select public.chef_set_dish_limit($1, 5)', [sDish]);
await as(LAKSHMI, `select public.chef_publish_menu('2026-12-14', $1::jsonb)`, [JSON.stringify([{ dish_id: sDish }])]);
const capOf = async () => (await one(LAKSHMI, `select public.chef_menu('2026-12-14') m`)).m.items.find((x) => x.dish_id === sDish)?.capacity;
ok('publishing the dish starts the day with its limit (5)', (await capOf()) === 5);
await as(LAKSHMI, 'select public.chef_set_dish_limit($1, 8)', [sDish]);
ok('changing the dish limit updates upcoming menus (8)', (await capOf()) === 8);
const sItem = (await one(LAKSHMI, `select public.chef_menu('2026-12-14') m`)).m.items.find((x) => x.dish_id === sDish).menu_item_id;
await as(LAKSHMI, 'select public.chef_set_menu_item($1, null, 3)', [sItem]);
await as(LAKSHMI, 'select public.chef_set_dish_limit($1, 10)', [sDish]);
ok('a day the chef changed by hand keeps its own limit (3)', (await capOf()) === 3);
await as(LAKSHMI, 'select public.chef_set_dish_limit($1, null)', [sDish]);
ok('no limit can be set back', (await one(LAKSHMI, 'select daily_limit from public.dishes where id = $1', [sDish])).daily_limit === null);

console.log('\nSame-day menu, veg rule, kitchen progress, kitchen cap (migration 010)');
await setClock('2026-12-11 13:00:00+05:30');
// kitchen cap
await as(LAKSHMI, 'select public.chef_set_capacity(3)');
ok('a full kitchen shows as full to customers', (await one(P1, 'select public.package_chefs($1) p', [await myAddr(P1)])).p.find((c) => c.chef.kitchen_name.startsWith('Lakshmi'))?.full === true);
ok('a full kitchen stops new packages', /kitchen_full/.test(await err(() => as(P1, 'select public.buy_package($1, (select default_address_id from public.customers))', [plan.id]))));
ok('a bad cap is refused', /bad_capacity/.test(await err(() => as(LAKSHMI, 'select public.chef_set_capacity(0)'))));
await as(LAKSHMI, 'select public.chef_set_capacity(null)');
// strict veg plan: 2 meals = up to 1 veg + up to 1 non-veg
const strict = (await one(LAKSHMI, `select public.chef_save_plan(null, 'Strict Duo', 50000, 2, 1) p`)).p;
await as(LAKSHMI, 'select public.chef_set_plan_veg_rule($1, false)', [strict.id]);
const bS = (await one(P1, 'select public.buy_package($1, (select default_address_id from public.customers)) b', [strict.id])).b;
await svc(`select public.svc_create_payment($1, 'pkg_strict')`, [bS.checkout_id]);
await svc(`select public.svc_confirm_payment('pkg_strict', 'pay_strict', 50000)`);
ok('the plan’s veg rule is copied onto the package', (await admin('select veg_flexible from public.subscriptions where id = $1', [bS.subscription_id]))[0].veg_flexible === false);
// same-day publish → subscribers told at once
const dishId = async (name) => (await one(LAKSHMI, 'select id from public.dishes where name = $1', [name])).id;
const sambarD = await dishId('Sambar Rice Meal'), chickenD = await dishId('Chicken Curry Meal');
await setClock('2026-12-14 07:00:00+05:30');
await as(LAKSHMI, `select public.chef_publish_menu('2026-12-14', $1::jsonb)`, [JSON.stringify([{ dish_id: sambarD }, { dish_id: chickenD }])]);
const p1Mon = await pkgOrder(P1, '2026-12-14');
ok('publishing today’s menu opens the day at once (7 AM)', !!p1Mon && (await one(P1, `select count(*)::int n from public.notifications where type = 'menu_ready'`)).n === 1);
await setClock('2026-12-14 08:01:00+05:30');
const n8 = (await svc('select public.run_same_day_jobs() r'))[0].r;
ok('8:00 reminder to people told before 8', n8.nudged >= 1 && (await one(P1, `select count(*)::int n from public.notifications where type = 'selection_reminder'`)).n === 1, JSON.stringify(n8));
ok('…sent once', (await svc('select public.run_same_day_jobs() r'))[0].r.nudged === 0);
const r1 = await pick(P1, p1Mon, 'Sambar Rice Meal');
ok('strict plan: veg reserved, veg left 0', r1.usage.veg_remaining === 0 && r1.usage.veg_flexible === false, JSON.stringify(r1.usage));
await setClock('2026-12-14 09:31:00+05:30'); await svc('select public.run_package_jobs()');
await setClock('2026-12-14 09:46:00+05:30'); await svc('select public.run_package_jobs()');
const told = (await svc('select public.run_same_day_jobs() r'))[0].r.told;
ok('after the chef follow-up the customer is asked to call the chef', told >= 1 && (await one(P2, `select count(*)::int n from public.notifications where type = 'pending_confirmation'`)).n >= 1, String(told));
ok('…never auto-confirmed or auto-skipped', (await admin(`select status from public.orders where id = $1`, [await pkgOrder(P2, '2026-12-14')]))[0].status === 'pending_chef');
ok('a customer can’t run the same-day jobs', !!(await err(() => as(P1, 'select public.run_same_day_jobs()'))));
// kitchen progress
await setClock('2026-12-14 11:00:00+05:30');
ok('Preparing: all confirmed meals at once', (await one(LAKSHMI, `select public.chef_set_stage('2026-12-14', 'preparing') n`)).n >= 1);
ok('board shows the stage', (await one(LAKSHMI, `select public.chef_package_day('2026-12-14') b`)).b.customers.find((c) => c.order_id === p1Mon)?.kitchen_stage === 'preparing');
await as(LAKSHMI, `select public.chef_set_stage('2026-12-14', 'out_for_delivery')`);
ok('Out for delivery → the customer is told', (await one(P1, `select count(*)::int n from public.notifications where type = 'out_for_delivery'`)).n === 1);
ok('stages never go backwards', (await one(LAKSHMI, `select public.chef_set_stage('2026-12-14', 'preparing') n`)).n === 0);
ok('customer sees the stage on Home', (await one(P1, 'select public.my_packages() p')).p.find((x) => x.id === bS.subscription_id)?.today?.kitchen_stage === 'out_for_delivery');
ok('a customer can’t move kitchen stages', !!(await err(() => as(P1, `select public.chef_set_stage('2026-12-14', 'prepared')`))));
ok('a bad stage is refused', /bad_stage/.test(await err(() => as(LAKSHMI, `select public.chef_set_stage('2026-12-14', 'cooked')`))));
// strict veg limit on the next day
await setClock('2026-12-15 07:00:00+05:30');
await as(LAKSHMI, `select public.chef_publish_menu('2026-12-15', $1::jsonb)`, [JSON.stringify([{ dish_id: sambarD }, { dish_id: chickenD }])]);
const p1Tue = await pkgOrder(P1, '2026-12-15');
ok('strict plan: a 2nd veg is refused', /veg_quota_exceeded/.test(await err(() => pick(P1, p1Tue, 'Sambar Rice Meal'))));
ok('…non-veg still allowed', (await pick(P1, p1Tue, 'Chicken Curry Meal')).usage.nv_remaining === 0);
ok('flexible plan: veg any day (Arjun’s plan unchanged)', (await admin('select veg_flexible from public.subscriptions where id = $1', [subA.subscription_id]))[0].veg_flexible === true);
// dish available again
await as(LAKSHMI, 'select public.chef_set_dish_active($1, false)', [sambarD]);
await as(LAKSHMI, 'select public.chef_set_dish_active($1, true)', [sambarD]);
ok('chef can make an archived dish available again', (await admin('select is_active from public.dishes where id = $1', [sambarD]))[0].is_active === true);

console.log('\nChoose your package: non-veg days + weeks (migration 011)');
{
  const opts = (await one(LAKSHMI, `select public.chef_save_plan(null, '3-Day Non-Veg', 50900, 5, 3) p`)).p;
  ok('weeks outside 1–4 are refused', /bad_weeks/.test(await err(() => as(P5, 'select public.buy_package($1, (select default_address_id from public.customers), null, 5)', [opts.id]))));
  // P1's strict package with Lakshmi is active; P1 buys from another chef is out of scope → use the free test customer path below
  await admin(`update public.subscriptions set status = 'completed' where id = $1`, [subS.subscription_id]);   // Sneha's first package is done
  const pick = P4;
  if (pick) {
    let b2 = null;
    try { b2 = (await one(pick, 'select public.buy_package($1, (select default_address_id from public.customers), null, 2) b', [opts.id])).b; } catch (e) { b2 = { error: e.message }; }
    if (b2 && !b2.error) {
      const sub2 = (await admin('select name, price, meals, nonveg_meals, weeks, max_skips from public.subscriptions where id = $1', [b2.subscription_id]))[0];
      ok('2 weeks of “3 non-veg a week”: price × 2, 10 lunches, a pool of 6 non-veg, 4 skips', sub2.price === 101800 && sub2.meals === 10 && sub2.nonveg_meals === 6 && sub2.weeks === 2 && sub2.max_skips === 4 && /2 weeks/.test(sub2.name), JSON.stringify(sub2));
      ok('the checkout asks for the full amount', (await admin('select amount from public.checkouts where id = $1', [b2.checkout_id]))[0].amount === 101800);
    } else ok('2-week purchase', false, JSON.stringify(b2));
  } else ok('a customer without a Lakshmi package exists for the weeks test', false);
  ok('older packages keep the platform skip limit (2)', (await admin('select internal.sub_max_skips($1) n', [subA.subscription_id]))[0].n === 2);
}

console.log('\nChef profile (migration 012)');
{
  const lid = (await admin(`select id from public.customers where code = 'CH001'`))[0].id;
  const prof = (await one(P2, 'select public.chef_profile($1) p', [lid])).p;
  const dist = Object.values(prof.distribution).reduce((a, n) => a + Number(n), 0);
  ok('profile: rating, 5→1 breakdown adds up to the review count', Number(prof.chef.reviews) === dist && prof.chef.kitchen_name.startsWith('Lakshmi'), JSON.stringify(prof.distribution));
  ok('profile: the menu with each dish’s rating and times served', prof.dishes.length > 0 && prof.dishes.every((d) => 'served' in d && 'rating' in d));
  ok('profile: verified reviews show first name + dish, never a phone', prof.reviews.length > 0 && !JSON.stringify(prof.reviews).includes('9190000') && !!prof.reviews[0].dish_name);
  ok('profile: never the kitchen pin', !JSON.stringify(prof).includes('kitchen_lat'));
  ok('profile: active packages, veg first', prof.plans.length > 0 && prof.plans[0].nonveg_meals <= prof.plans[prof.plans.length - 1].nonveg_meals);
}

console.log('\nCancel a package (migrations 013–014)');
{
  // Tuesday 15 Dec, 7 AM: Arjun's day is open (not chosen) → cancelled with the package; P1's strict package after the cutoff
  const aToday = await pkgOrder(P2, '2026-12-15');
  const before = (await admin('select internal.sub_usage($1) u', [subA.subscription_id]))[0].u;
  ok('someone else can’t see or cancel your package', /package_not_found/.test(await err(() => as(P3, 'select public.cancel_package_quote($1)', [subA.subscription_id])))
    && /package_not_found/.test(await err(() => as(P3, 'select public.cancel_package($1)', [subA.subscription_id]))));
  const q = (await one(P2, 'select public.cancel_package_quote($1) q', [subA.subscription_id])).q;
  ok('quote: unused meals × meal value, today will be cancelled', q.meals_left === before.remaining && q.refund === before.remaining * 10000 && q.today === 'cancelled' && q.paid === true, JSON.stringify(q));
  const c = (await one(P2, `select public.cancel_package($1, 'Moving to Bangalore') r`, [subA.subscription_id])).r;
  ok('cancel: refund matches the quote', c.refund === q.refund && c.today === 'cancelled', JSON.stringify(c));
  ok('…package is cancelled, with the reason', (await admin('select status, cancel_reason from public.subscriptions where id = $1', [subA.subscription_id]))[0].cancel_reason === 'Moving to Bangalore');
  ok('…today’s open day is cancelled', (await admin('select status from public.orders where id = $1', [aToday]))[0].status === 'cancelled');
  ok('…the refund goes to the UPI it was paid with (refund queue)', (await svc(`select count(*)::int n from public.svc_claim_refunds(50) where rzp_payment_id = 'pay_pkg_arjun' and amount = $1`, [q.refund]))[0].n === (q.refund > 0 ? 1 : 0));
  ok('…the chef is told, with the reason', (await one(LAKSHMI, `select count(*)::int n from public.notifications where type = 'package_cancelled' and body like '%Bangalore%'`)).n === 1);
  ok('…the customer still sees it, with the refund', (await one(P2, 'select public.my_packages() p')).p.find((x) => x.id === subA.subscription_id)?.cancel_refund?.amount === q.refund);
  ok('cancelling twice is refused', /cannot_cancel/.test(await err(() => as(P2, 'select public.cancel_package($1)', [subA.subscription_id]))));

  await setClock('2026-12-15 11:30:00+05:30');   // after Lakshmi's 10:30 cutoff: P1's confirmed lunch is being made
  const p1Today = await pkgOrder(P1, '2026-12-15');
  const c2 = (await one(P1, 'select public.cancel_package($1) r', [bS.subscription_id])).r;
  ok('after the cutoff, today’s lunch is kept and still comes', c2.today === 'kept' && (await admin('select status from public.orders where id = $1', [p1Today]))[0].status === 'confirmed', JSON.stringify(c2));
  ok('…and only meals not already booked are refunded', c2.refund === c2.meals_left * 25000, JSON.stringify(c2));
  ok('the package jobs leave a cancelled package alone', !!(await svc('select public.run_package_jobs() r'))[0].r
    && (await admin('select status from public.subscriptions where id = $1', [bS.subscription_id]))[0].status === 'cancelled');
  ok('a new package from the same chef is allowed again', !(await err(() => as(P2, 'select public.buy_package($1, (select default_address_id from public.customers))', [plan.id]))));
}

console.log('\nOne package at a time (migration 015)');
{
  const cid = async (phone) => (await admin('select id from public.customers where phone = $1', [phone]))[0].id;
  const meenaChef = (await admin(`select id from public.chefs where kitchen_name like 'Meena%'`))[0].id;
  // Arjun bought a new Lakshmi package after cancelling (above): pay it → active
  const nb = (await admin(`select s.id, c.id co from public.subscriptions s join public.checkouts c on c.subscription_id = s.id
    where s.customer_id = $1 and s.status = 'awaiting_payment' order by s.created_at desc limit 1`, [await cid(P2)]))[0];
  await svc(`select public.svc_create_payment($1, 'pkg_arjun2')`, [nb.co]);
  ok('the new package (after cancelling) activates', (await svc(`select public.svc_confirm_payment('pkg_arjun2', 'pay_arjun2', 50000) r`))[0].r === 'confirmed'
    && (await admin('select status from public.subscriptions where id = $1', [nb.id]))[0].status === 'active');
  const arjun = await cid(P2);
  ok('a package from another chef is refused while one is active', /one_package_at_a_time/.test(await err(() => admin(
    `insert into public.subscriptions (customer_id, chef_id, name, price, meals, nonveg_meals, address_snapshot) values ($1, $2, 'Other chef', 40000, 5, 0, '{}')`, [arjun, meenaChef]))));

  // payment race: Sneha's 2-week Lakshmi purchase is still unpaid; meanwhile another package becomes active; then she pays
  const sneha = await cid(P4);
  const b2 = (await admin(`select s.id, c.id co, c.amount from public.subscriptions s join public.checkouts c on c.subscription_id = s.id
    where s.customer_id = $1 and s.status = 'awaiting_payment' order by s.created_at desc limit 1`, [sneha]))[0];
  ok('Sneha has an unpaid purchase waiting', !!b2);
  await admin(`update public.checkouts set expires_at = internal.app_now() + interval '1 hour' where id = $1`, [b2.co]);   // (still within the payment window)
  await svc(`select public.svc_create_payment($1, 'pkg_sneha2')`, [b2.co]);   // she opened the payment page
  await admin(`insert into public.subscriptions (customer_id, chef_id, name, price, meals, nonveg_meals, address_snapshot, status, paid_at, start_date, end_date, credits_expire_on)
    values ($1, $2, 'Meena week', 40000, 5, 0, '{}', 'active', now(), current_date, current_date + 7, current_date + 21)`, [sneha, meenaChef]);
  ok('starting another package closes the unpaid one', (await admin('select status from public.subscriptions where id = $1', [b2.id]))[0].status === 'expired');
  await svc(`select public.svc_confirm_payment('pkg_sneha2', 'pay_sneha2', $1)`, [b2.amount]);
  ok('…paying it late does NOT start a second package', (await admin('select status from public.subscriptions where id = $1', [b2.id]))[0].status === 'expired'
    && (await admin(`select count(*)::int n from public.subscriptions where customer_id = $1 and status = 'active'`, [sneha]))[0].n === 1);
  ok('…the payment is refunded to UPI', (await admin(`select count(*)::int n from public.refunds r join public.payments p on p.id = r.payment_id
    where p.rzp_payment_id = 'pay_sneha2' and r.amount = $1 and r.status = 'requested'`, [b2.amount]))[0].n === 1);
  ok('…and she is told why', (await one(P4, `select count(*)::int n from public.notifications where type = 'package_refunded'`)).n === 1);
  await admin(`update public.subscriptions set status = 'completed' where customer_id = $1 and name = 'Meena week'`, [sneha]);   // tidy up for the dev-tools tests
}

console.log('\nTest round 1: privacy, price changes, cancel with add-ons, expiry');
{
  const cidOf = async (phone) => (await admin('select id from public.customers where phone = $1', [phone]))[0].id;
  // privacy: a customer sees only their own rows in every personal table
  for (const t of ['subscriptions', 'notifications', 'addresses', 'checkouts', 'wallet_entries']) {
    const n = (await one(P1, `select count(*)::int n from public.${t} where customer_id is distinct from internal.my_customer_id()`)).n;
    ok(`privacy: a customer can’t read anyone else’s ${t}`, n === 0, String(n));
  }
  ok('privacy: payments only for your own checkouts', (await one(P1, `select count(*)::int n from public.payments p join public.checkouts c on c.id = p.checkout_id where c.customer_id is distinct from internal.my_customer_id()`)).n === 0);
  ok('privacy: refunds only for your own orders / checkouts', (await one(P1, `select count(*)::int n from public.refunds r
      left join public.orders o on o.id = r.order_id left join public.checkouts c on c.id = r.checkout_id
     where coalesce(o.customer_id, c.customer_id) is distinct from internal.my_customer_id()`)).n === 0);
  ok('privacy: a customer can’t write another customer’s package', !!(await err(() => as(P1, `update public.subscriptions set price = 1 where customer_id <> internal.my_customer_id()`)))
    || (await admin(`select count(*)::int n from public.subscriptions where price = 1`))[0].n === 0);

  // price change: a package already bought keeps its price; new buyers see the new one
  const arjun = await cidOf(P2);
  const live = (await admin(`select id, price from public.subscriptions where customer_id = $1 and status = 'active'`, [arjun]))[0];
  await as(LAKSHMI, `select public.chef_save_plan($1, 'Weekly Lunch', 60000, 5, 2, 'Five home lunches')`, [plan.id]);
  ok('chef raises the price: a package already bought keeps ₹500', (await admin('select price from public.subscriptions where id = $1', [live.id]))[0].price === 50000);
  ok('…new buyers see ₹600', (await one(P3, 'select public.package_chefs($1) p', [await myAddr(P3)])).p
    .find((c) => c.chef.kitchen_name.startsWith('Lakshmi'))?.plans.find((p) => p.id === plan.id)?.price === 60000);
  await as(LAKSHMI, `select public.chef_save_plan($1, 'Weekly Lunch', 50000, 5, 2, 'Five home lunches')`, [plan.id]);

  // cancel a package on a day with paid add-ons: the add-on UPI payment comes back too, once
  await setClock('2026-12-16 07:00:00+05:30');   // Wednesday: Arjun's new package starts today
  await as(LAKSHMI, `select public.chef_publish_menu('2026-12-16', $1::jsonb)`, [JSON.stringify([{ dish_id: sambarD }, { dish_id: chickenD }])]);
  const aWed2 = await pkgOrder(P2, '2026-12-16');
  ok('the new package’s first day opens', !!aWed2);
  const rAdd = await pick(P2, aWed2, 'Sambar Rice Meal', [{ addon_id: chapati.id, quantity: 1 }]);
  await svc(`select public.svc_create_payment($1, 'addon_cancel')`, [rAdd.checkout_id]);
  await svc(`select public.svc_confirm_payment('addon_cancel', 'pay_addon_cancel', 2000)`);
  ok('…with a paid ₹20 add-on', (await admin('select addons_status s from public.orders where id = $1', [aWed2]))[0].s === 'paid');
  const cq = (await one(P2, 'select public.cancel_package_quote($1) q', [live.id])).q;
  ok('quote: nothing eaten yet → the full price back', cq.refund === 50000 && cq.today === 'cancelled', JSON.stringify(cq));
  await as(P2, 'select public.cancel_package($1)', [live.id]);
  ok('cancel: the package refund (₹500) goes to UPI', (await admin(`select count(*)::int n from public.refunds r join public.payments p on p.id = r.payment_id
    where p.rzp_payment_id = 'pay_arjun2' and r.amount = 50000 and r.decision_note = 'package_cancelled'`))[0].n === 1);
  ok('…and the add-on’s ₹20 too, once', (await admin(`select count(*)::int n from public.refunds r join public.payments p on p.id = r.payment_id
    where p.rzp_payment_id = 'pay_addon_cancel' and r.amount = 2000`))[0].n === 1);
  ok('…today’s order is cancelled with no add-ons left on it', (await admin('select status, addons_total from public.orders where id = $1', [aWed2]))[0].addons_total === 0
    && (await admin('select status from public.orders where id = $1', [aWed2]))[0].status === 'cancelled');
  ok('…and it never reaches the chef’s kitchen count', (await one(LAKSHMI, `select public.chef_package_day('2026-12-16') b`)).b.counts.confirmed === 0);

  // unused credits lapse after credits_expire_on (no meal reserved)
  const p5 = await cidOf(P5);
  const ex = (await admin(`insert into public.subscriptions (customer_id, chef_id, name, price, meals, nonveg_meals, address_snapshot, status, paid_at, start_date, end_date, credits_expire_on)
    values ($1, (select id from public.chefs where kitchen_name like 'Lakshmi%'), 'Old week', 50000, 5, 0, '{}', 'active', now(), '2026-11-02', '2026-11-06', '2026-11-20') returning id`, [p5]))[0].id;
  await svc('select public.run_package_jobs()');
  ok('credits past their expiry date → the package expires', (await admin('select status from public.subscriptions where id = $1', [ex]))[0].status === 'expired');
}

console.log('\nTest round 2: logic audit (migration 016)');
{
  // once the chef starts cooking, the customer can't change or skip that lunch (even before the cutoff)
  const kWed2 = await pkgOrder(P3, '2026-12-16');
  ok('Karthik’s day is open (Wed 16, 7 AM)', !!kWed2);
  await pick(P3, kWed2, 'Sambar Rice Meal');
  await as(LAKSHMI, `select public.chef_set_stage('2026-12-16', 'preparing')`);
  ok('after “Start cooking”, the customer can’t change the dish', /already_cooking/.test(await err(() => pick(P3, kWed2, 'Chicken Curry Meal'))));
  ok('…or skip it', /already_cooking/.test(await err(() => as(P3, 'select public.package_skip($1)', [kWed2]))));
  ok('…and the chosen dish stays', (await admin(`select oi.dish_name from public.order_items oi where oi.order_id = $1`, [kWed2]))[0]?.dish_name === 'Sambar Rice Meal');

  // "meals about to expire" reminder: once per package, 2 days ahead, only with meals left
  await setClock('2026-12-16 09:00:00+05:30');
  const p1 = (await admin('select id from public.customers where phone = $1', [P1]))[0].id;
  const exp = (await admin(`insert into public.subscriptions (customer_id, chef_id, name, price, meals, nonveg_meals, address_snapshot, status, paid_at, start_date, end_date, credits_expire_on)
    values ($1, (select id from public.chefs where kitchen_name like 'Meena%'), 'Meena week', 40000, 5, 0, '{}', 'active', now(), '2026-12-01', '2026-12-07', '2026-12-17') returning id`, [p1]))[0].id;
  const first = (await admin('select internal.remind_expiring_credits() n'))[0].n;
  ok('meals expiring tomorrow → the customer is reminded', first >= 1
    && (await one(P1, `select count(*)::int n from public.notifications where type = 'credits_expiring' and data ->> 'subscription_id' = $1`, [exp])).n === 1);
  ok('…once (running again sends nothing)', (await admin('select internal.remind_expiring_credits() n'))[0].n === 0);
  ok('…the message offers the way out (cancel → UPI refund)', /refunded to your UPI/.test((await one(P1, `select body from public.notifications where type = 'credits_expiring'`)).body));
  ok('the scheduler runs the reminder', 'expiring' in (await svc('select public.run_due_jobs() r'))[0].r);
  ok('the 8:00 reminder names the app correctly', (await admin(`select prosrc like '%Open HomeBite%' and prosrc not like '%Home Meals%' ok from pg_proc where proname = 'run_same_day_jobs'`))[0].ok === true);
  await admin(`update public.subscriptions set status = 'completed' where id = $1`, [exp]);   // tidy up for the dev-tools tests
}

console.log('\nMissed days, auto-delivery, package address, delete account (migration 017)');
{
  const cidOf = async (phone) => (await admin('select id from public.customers where phone = $1', [phone]))[0].id;
  const meenaId = (await admin(`select id from public.chefs where kitchen_name like 'Meena%'`))[0].id;
  const meenaPhone = (await admin('select phone from public.customers where id = $1', [meenaId]))[0].phone;
  // A. Meena has a subscriber but posts no menu on Wed 16
  const sneha = await cidOf(P4);
  const ms = (await admin(`insert into public.subscriptions (customer_id, chef_id, name, price, meals, nonveg_meals, address_snapshot, status, paid_at, start_date, end_date, credits_expire_on)
    values ($1, $2, 'Meena week 2', 40000, 5, 0, '{}', 'active', now(), '2026-12-14', '2026-12-18', '2027-01-01') returning id`, [sneha, meenaId]))[0].id;
  await setClock('2026-12-16 08:45:00+05:30');
  await admin('select internal.nudge_unposted_menus()');   // (the 9:00 scheduler run above may already have sent it)
  ok('after 8:30: a chef with subscribers and no menu yet is nudged', (await one(meenaPhone, `select count(*)::int n from public.notifications where type = 'menu_nudge'`)).n === 1);
  ok('…once', (await admin('select internal.nudge_unposted_menus() n'))[0].n === 0);
  ok('…a chef who posted (Lakshmi) isn’t nudged', (await one(LAKSHMI, `select count(*)::int n from public.notifications where type = 'menu_nudge'`)).n === 0);
  await setClock('2026-12-16 11:45:00+05:30');   // after every cutoff
  const before = (await admin('select end_date::text e from public.subscriptions where id = $1', [ms]))[0].e;
  ok('after the cutoff with no lunch offered: the subscriber is protected', (await admin('select internal.protect_missed_days() n'))[0].n >= 1);
  const after = (await admin('select end_date::text e, missed_days m from public.subscriptions where id = $1', [ms]))[0];
  ok('…the package runs one weekday longer (Fri 18 → Mon 21)', before === '2026-12-18' && after.e === '2026-12-21' && after.m === 1, JSON.stringify({ before, after }));
  ok('…and is told “your meal is saved”', /meal is saved/.test((await one(P4, `select body from public.notifications where type = 'missed_day'`))?.body ?? ''));
  ok('…once per day', (await admin('select internal.protect_missed_days() n'))[0].n === 0);
  ok('…someone who had a lunch today (Karthik) isn’t extended', (await admin(`select missed_days from public.subscriptions where customer_id = $1 and status = 'active'`, [await cidOf(P3)]))[0]?.missed_days === 0);
  await admin(`update public.subscriptions set status = 'completed' where id = $1`, [ms]);

  // B. lunches the chef never marked → delivered automatically at 4 PM
  const kWed3 = await pkgOrder(P3, '2026-12-16');
  await setClock('2026-12-16 15:00:00+05:30');
  await admin('select internal.auto_deliver()');   // (the scheduler runs above may already have done the older days)
  ok('older days the chef never marked are delivered automatically', true
    && (await admin(`select count(*)::int n from public.orders where order_type = 'package' and status = 'confirmed' and date < '2026-12-16'`))[0].n === 0);
  ok('…but today’s lunch isn’t, before 4 PM', (await admin('select status from public.orders where id = $1', [kWed3]))[0].status === 'confirmed');
  await setClock('2026-12-16 16:05:00+05:30');
  ok('4 PM: today’s still-confirmed lunch is marked delivered', (await admin('select internal.auto_deliver() n'))[0].n >= 1
    && (await admin('select status, delivered_auto from public.orders where id = $1', [kWed3]))[0].delivered_auto === true);
  await setClock('2026-12-16 17:00:00+05:30');
  await as(P3, 'select public.report_not_received($1)', [kWed3]);
  ok('…the customer can still say “not received” in the evening', (await admin('select status from public.orders where id = $1', [kWed3]))[0].status === 'delivery_issue');

  // C. change the package's delivery address
  const karthik = await cidOf(P3);
  const kSub = (await admin(`select id from public.subscriptions where customer_id = $1 and status = 'active'`, [karthik]))[0].id;
  const home = (await admin(`insert into public.addresses (customer_id, label, lat, lng, formatted_address, building) values ($1, 'home', 12.9010, 80.2279, 'Sholinganallur', 'Karthik Home') returning id`, [karthik]))[0].id;
  const far = (await admin(`insert into public.addresses (customer_id, label, lat, lng, formatted_address) values ($1, 'other', 28.6139, 77.2090, 'New Delhi') returning id`, [karthik]))[0].id;
  ok('a far-away address is refused (chef doesn’t deliver there)', /address_out_of_range/.test(await err(() => as(P3, 'select public.package_set_address($1, $2)', [kSub, far]))));
  const p1Addr = await myAddr(P1);
  ok('someone else’s address is refused', /address_not_found/.test(await err(() => as(P3, 'select public.package_set_address($1, $2)', [kSub, p1Addr]))));
  await as(P3, 'select public.package_set_address($1, $2)', [kSub, home]);
  ok('a nearby address is saved on the package', (await admin('select address_snapshot ->> $2 b from public.subscriptions where id = $1', [kSub, 'building']))[0].b === 'Karthik Home');
  ok('…and the chef is told', (await one(LAKSHMI, `select count(*)::int n from public.notifications where type = 'address_changed'`)).n === 1);

  // D. delete my account: active package cancelled with refund, personal data erased, the number can sign up again
  const del = (await one(P3, `select public.delete_my_account('Moving abroad') r`)).r;
  const gone = (await admin('select name, phone, user_id, deleted_at from public.customers where id = $1', [karthik]))[0];
  ok('delete account: the active package is cancelled', (await admin('select status from public.subscriptions where id = $1', [kSub]))[0].status === 'cancelled' && del.deleted === true, JSON.stringify(del));
  ok('…name / phone erased, login removed', gone.name === 'Deleted user' && /^000\d{12}$/.test(gone.phone) && gone.user_id === null && !!gone.deleted_at
    && (await admin('select count(*)::int n from auth.users where id = $1', [users[P3]]))[0].n === 0, JSON.stringify(gone));
  ok('…addresses wiped, orders kept without the address', (await admin(`select count(*)::int n from public.addresses where customer_id = $1 and (formatted_address <> '' or not is_deleted)`, [karthik]))[0].n === 0
    && (await admin(`select count(*)::int n from public.orders where customer_id = $1 and address_snapshot <> '{}'::jsonb`, [karthik]))[0].n === 0
    && (await admin(`select count(*)::int n from public.orders where customer_id = $1`, [karthik]))[0].n > 0);
  ok('…messages deleted', (await admin('select count(*)::int n from public.notifications where customer_id = $1', [karthik]))[0].n === 0);
  ok('a chef can’t delete their account by themselves (HomeBite handles subscribers / payouts)', /chef_contact_support/.test(await err(() => as(LAKSHMI, 'select public.delete_my_account()'))));
  delete users[P3]; claimed.delete(P3);   // same phone, brand-new login
  const again = (await one(P3, `select public.register_customer('Karthik Again') r`)).r;
  ok('the same phone number can sign up again as a new customer', !!again && again.name === 'Karthik Again' && again.id !== karthik, JSON.stringify(again));
}

console.log('\nChef closes the kitchen for a day (migration 018)');
{
  const cidOf = async (phone) => (await admin('select id from public.customers where phone = $1', [phone]))[0].id;
  const lak = (await admin(`select id from public.chefs where kitchen_name like 'Lakshmi%'`))[0].id;
  const mk = async (phone, name) => (await admin(`insert into public.subscriptions (customer_id, chef_id, name, price, meals, nonveg_meals, address_snapshot, status, paid_at, start_date, end_date, credits_expire_on)
    values ($1, $2, $3, 50000, 5, 2, '{}', 'active', now(), '2026-12-14', '2026-12-18', '2027-01-10') returning id`, [await cidOf(phone), lak, name]))[0].id;
  const s1 = await mk(P1, 'Close test A'), s5 = await mk(P5, 'Close test B');
  await setClock('2026-12-17 07:00:00+05:30');   // Thursday morning
  await as(LAKSHMI, `select public.chef_publish_menu('2026-12-17', $1::jsonb)`, [JSON.stringify([{ dish_id: sambarD }, { dish_id: chickenD }])]);
  const o1 = (await admin(`select id from public.orders where subscription_id = $1 and date = '2026-12-17'`, [s1]))[0].id;
  const o5 = (await admin(`select id from public.orders where subscription_id = $1 and date = '2026-12-17'`, [s5]))[0].id;
  await pick(P1, o1, 'Sambar Rice Meal');                       // A chose; B hasn't
  const pv = (await one(LAKSHMI, `select public.chef_closure_preview('2026-12-17') p`)).p;
  ok('preview: today is short notice, 1 chosen lunch, 2+ subscribers', pv.emergency === true && Number(pv.chosen) === 1 && Number(pv.subscribers) >= 2, JSON.stringify(pv));
  ok('closing today needs the short-notice confirmation', /emergency_confirmation_required/.test(await err(() => as(LAKSHMI, `select public.chef_create_closure('2026-12-17', 'Not well today')`))));
  ok('a weekend can’t be “closed”', /not_a_weekday/.test(await err(() => as(LAKSHMI, `select public.chef_create_closure('2026-12-19', 'Away', true)`))));
  const p1Wallet = (await admin('select internal.wallet_balance($1) b', [await cidOf(P1)]))[0].b;
  const res = (await one(LAKSHMI, `select public.chef_create_closure('2026-12-17', 'Not well today', true) r`)).r;
  ok('“I’m not well today”: the chosen lunch is cancelled, its value back to Kutti Wallet', (await admin('select status from public.orders where id = $1', [o1]))[0].status === 'cancelled'
    && (await admin('select internal.wallet_balance($1) b', [await cidOf(P1)]))[0].b - p1Wallet === 10000, JSON.stringify(res));
  ok('…the day not chosen yet is removed (nothing left hanging)', (await admin('select count(*)::int n from public.orders where id = $1', [o5]))[0].n === 0);
  ok('…and that subscriber is told at once: “your meal is saved”', /meal is saved/.test((await one(P5, `select body from public.notifications where type = 'kitchen_closed' order by created_at desc limit 1`))?.body ?? ''));
  ok('Home knows the kitchen is closed today (with the reason)', (await one(P5, 'select public.my_packages() p')).p.find((x) => x.id === s5)?.closed_today === 'Not well today');
  await setClock('2026-12-17 11:45:00+05:30');
  await admin('select internal.protect_missed_days()');
  ok('after the cutoff, that package runs one weekday longer (quietly: already told)', (await admin('select missed_days from public.subscriptions where id = $1', [s5]))[0].missed_days === 1
    && (await one(P5, `select count(*)::int n from public.notifications where type = 'missed_day'`)).n === 0);
  ok('…the refunded customer isn’t extended too', (await admin('select missed_days from public.subscriptions where id = $1', [s1]))[0].missed_days === 0);
  // a coming day: close, see it listed, then reopen
  await as(LAKSHMI, `select public.chef_create_closure('2026-12-21', 'Family function')`);
  ok('a coming day (with notice) closes without the emergency step and is listed', (await one(LAKSHMI, 'select public.chef_closures() c')).c.some((c) => c.date === '2026-12-21' && c.is_emergency === false));
  const re = (await one(LAKSHMI, `select public.chef_remove_closure('2026-12-21') r`)).r;
  ok('…and can be reopened; subscribers are told', !(await one(LAKSHMI, 'select public.chef_closures() c')).c.some((c) => c.date === '2026-12-21') && re.subscribers_told >= 2
    && (await one(P5, `select count(*)::int n from public.notifications where type = 'kitchen_open'`)).n === 1);
  ok('today’s closure can’t be undone (lunches already refunded)', /closure_started/.test(await err(() => as(LAKSHMI, `select public.chef_remove_closure('2026-12-17')`))));
  ok('a customer can’t close a kitchen', !!(await err(() => as(P1, `select public.chef_create_closure('2026-12-22', 'x', true)`))));
  await admin(`update public.subscriptions set status = 'completed' where id in ($1, $2)`, [s1, s5]);
}

console.log('\nDev tools (supabase/dev-tools.sql, development only)');
await db.exec('reset role'); await db.exec(readFileSync(join(ROOT, 'dev-tools.sql'), 'utf8'));
const clk = (await one(P3, `select public.dev_set_clock('07:30') c`)).c;
ok('test clock: a weekday at 7:30 AM IST', clk.fake === true && /7:30 AM/.test(clk.ist), JSON.stringify(clk));
const today3 = (await admin('select internal.ist_today()::text d'))[0].d;
const meena = (await admin(`select p.id from public.package_plans p join public.chefs c on c.id = p.chef_id where c.kitchen_name like 'Meena%' limit 1`))[0]?.id;
const rahim = (await admin(`select p.id from public.package_plans p join public.chefs c on c.id = p.chef_id where c.kitchen_name like 'Rahim%' limit 1`))[0]?.id;
let free = null;
for (const [ph, pl] of [[P1, meena], [P2, meena], [P3, meena], [P1, rahim], [P2, rahim], [P3, rahim], [P4, rahim], [P4, meena]]) {
  if (free || !pl) continue;
  try { free = (await one(ph, 'select public.dev_subscribe_free($1) r', [pl])).r; } catch (e) { if (process.env.DEBUG_FREE) console.log('    free try', ph, e.message); /* out of range / already active → try the next */ }
}
ok('free test package: active, starts today (a weekday before the cutoff)', !!free && free.start_date === today3
  && (await admin('select status from public.subscriptions where id = $1', [free.subscription_id]))[0].status === 'active', JSON.stringify(free));
ok('…and its checkout is closed (nothing to pay)', (await admin(`select count(*)::int n from public.checkouts where subscription_id = $1 and status = 'cancelled'`, [free?.subscription_id]))[0].n === 1);
ok('dev_run_jobs runs the scheduler', !!(await one(P3, 'select public.dev_run_jobs() r')).r);

// reset today: the free subscriber's chef posts, the customer chooses, then everything for today starts over
const fSub = (await admin('select s.customer_id, s.chef_id, c.phone from public.subscriptions s join public.customers c on c.id = s.chef_id where s.id = $1', [free.subscription_id]))[0];
const fCust = (await admin('select phone from public.customers where id = $1', [fSub.customer_id]))[0].phone;
const chefPhone = fSub.phone, custPhone = fCust;
const fDish = (await admin('select id from public.dishes where chef_id = $1 and is_active limit 1', [fSub.chef_id]))[0].id;
await as(chefPhone, `select public.chef_publish_menu($1, $2::jsonb)`, [today3, JSON.stringify([{ dish_id: fDish }])]);
const fOrder = (await admin(`select id from public.orders where subscription_id = $1 and date = $2`, [free.subscription_id, today3]))[0]?.id;
const fItem = (await one(custPhone, 'select public.package_day($1) d', [fOrder])).d.items[0].id;
await as(custPhone, 'select public.package_choose($1, $2, $3::jsonb)', [fOrder, fItem, '[]']);
const rs = (await one(custPhone, 'select public.dev_reset_today() r')).r;
ok('reset today: lunches removed + menu un-posted', rs.orders_removed >= 1 && rs.menus_unposted >= 1
  && (await admin(`select count(*)::int n from public.orders where order_type = 'package' and date = $1`, [today3]))[0].n === 0, JSON.stringify(rs));
ok('…the meal is back in the package', (await admin('select internal.sub_usage($1) u', [free.subscription_id]))[0].u.reserved === 0);
await as(chefPhone, `select public.chef_publish_menu($1, $2::jsonb)`, [today3, JSON.stringify([{ dish_id: fDish }])]);
ok('…the chef posts again and the customer is told again', (await admin(`select count(*)::int n from public.orders where subscription_id = $1 and date = $2 and status = 'awaiting_selection'`, [free.subscription_id, today3]))[0].n === 1
  && (await one(custPhone, `select count(*)::int n from public.notifications where type = 'menu_ready'`)).n === 1);
ok('real time again', (await one(P3, 'select public.dev_set_clock(null) c')).c.fake === false);
} catch (e) { fail++; console.log(`\n  ✗ STOPPED: ${e.message}${e.where ? `\n    at ${e.where}` : ''}`); }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
