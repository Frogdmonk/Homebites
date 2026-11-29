// HomeBite · create-payment (spec §7.2 step 2)
// The app calls this right after place_checkout(). It returns what the in-app Razorpay checkout needs.
// One payment pays a whole checkout (which can hold several chefs' orders). The amount ALWAYS comes from
// the database checkout, never from the app.
//
// POST { checkout_id } or { order_id }  → { mode: 'razorpay' | 'test', key_id?, rzp_order_id, amount, ... }
// POST { ..., action: 'test_pay' }      → only when PAYMENTS_MODE=test and no Razorpay keys: simulates a paid UPI payment
// POST { ..., action: 'test_fail' }     → same, simulates a failed payment
//
// Secrets (Edge Functions → Secrets):
//   RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET   Razorpay test keys in development, live keys in production
//   PAYMENTS_MODE=test                     development only, when you have no Razorpay keys yet.
//                                          Ignored as soon as Razorpay keys are set, so it can never run in production.
// Deploy with "Verify JWT" OFF: this function checks the signed-in user itself (works with the new API keys).
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// ---- payment provider (spec §7.3: swap providers without touching the app) ----
interface PaymentProvider {
  mode: 'razorpay' | 'test';
  createOrder(amountPaise: number, receipt: string, notes: Record<string, string>): Promise<string>;
}
function razorpay(keyId: string, keySecret: string): PaymentProvider {
  return {
    mode: 'razorpay',
    async createOrder(amount, receipt, notes) {
      const res = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + btoa(`${keyId}:${keySecret}`) },
        body: JSON.stringify({ amount, currency: 'INR', receipt: receipt.slice(0, 40), notes }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(`razorpay_order_failed: ${body?.error?.description ?? res.status}`);
      return body.id as string;
    },
  };
}
const testProvider: PaymentProvider = {
  mode: 'test',
  createOrder: async () => `order_test_${crypto.randomUUID().replaceAll('-', '').slice(0, 14)}`,
};
function provider(): PaymentProvider | null {
  const id = Deno.env.get('RAZORPAY_KEY_ID'), secret = Deno.env.get('RAZORPAY_KEY_SECRET');
  if (id && secret) return razorpay(id, secret);
  if (Deno.env.get('PAYMENTS_MODE') === 'test') return testProvider;
  return null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: who } = await admin.auth.getUser(token);
  if (!who?.user) return json({ error: 'not_signed_in' }, 401);

  let body: { order_id?: string; checkout_id?: string; action?: string };
  try { body = await req.json(); } catch { return json({ error: 'bad_request' }, 400); }
  if (!body.order_id && !body.checkout_id) return json({ error: 'bad_request' }, 400);

  // The checkout must belong to this user (read through RLS as the user, not as admin).
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } },
  });
  let checkoutId = body.checkout_id;
  if (!checkoutId) {
    const { data: o } = await asUser.from('orders').select('checkout_id').eq('id', body.order_id!).maybeSingle();
    checkoutId = o?.checkout_id ?? undefined;
  }
  if (!checkoutId) return json({ error: 'order_not_found' }, 404);
  const { data: mine } = await asUser.from('checkouts').select('id').eq('id', checkoutId).maybeSingle();
  if (!mine) return json({ error: 'order_not_found' }, 404);
  const { data: co } = await admin.rpc('svc_checkout_for_payment', { p_checkout_id: checkoutId });
  if (!co) return json({ error: 'order_not_found' }, 404);
  if (co.status === 'paid') return json({ error: 'already_paid' }, 409);
  if (co.status !== 'awaiting_payment' || new Date(co.expires_at) <= new Date()) return json({ error: 'order_not_payable' }, 409);

  const p = provider();
  if (!p) return json({ error: 'payments_not_configured' }, 503);

  // Re-use an open attempt, or create a new provider order + payments row.
  const { data: open } = await admin.rpc('svc_open_payment', { p_checkout_id: checkoutId });
  let rzpOrderId: string | undefined = open?.rzp_order_id;
  if (!rzpOrderId) {
    try { rzpOrderId = await p.createOrder(co.amount, `HB-${String(checkoutId).slice(0, 8)}`, { checkout_id: String(checkoutId) }); }
    catch (e) { console.error(e); return json({ error: 'provider_error' }, 502); }
    const { error: ce } = await admin.rpc('svc_create_payment', { p_checkout_id: checkoutId, p_rzp_order_id: rzpOrderId });
    if (ce) return json({ error: ce.message.split(':')[0] }, 409);
  }

  // ---- development test mode: simulate the Razorpay webhook ----
  if (body.action === 'test_pay' || body.action === 'test_fail') {
    if (p.mode !== 'test') return json({ error: 'test_mode_off' }, 403);
    if (body.action === 'test_fail') {
      await admin.rpc('svc_payment_failed', { p_rzp_order_id: rzpOrderId, p_raw: { simulated: true } });
      return json({ result: 'failed' });
    }
    const { data: result, error: pe } = await admin.rpc('svc_confirm_payment', {
      p_rzp_order_id: rzpOrderId, p_rzp_payment_id: `pay_test_${crypto.randomUUID().replaceAll('-', '').slice(0, 14)}`,
      p_amount: co.amount, p_method: 'upi', p_upi_app: 'test', p_raw: { simulated: true },
    });
    if (pe) return json({ error: pe.message }, 500);
    return json({ result });
  }

  return json({
    mode: p.mode,
    key_id: p.mode === 'razorpay' ? Deno.env.get('RAZORPAY_KEY_ID') : null, // the key id is public by design; the secret never leaves the server
    rzp_order_id: rzpOrderId,
    amount: co.amount,
    currency: 'INR',
    checkout_id: checkoutId,
    order_number: `Lunch from ${co.kitchens ?? 'HomeBite'}`,
    expires_at: co.expires_at,
    business_name: 'HomeBite',
    prefill: { name: co.customer_name ?? '', contact: co.customer_phone ? `+${co.customer_phone}` : '' },
  });
});
});
