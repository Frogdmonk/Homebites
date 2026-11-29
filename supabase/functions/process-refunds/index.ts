// HomeBite · process-refunds (spec §7.4)
// Sends refunds in 'requested' (or 'failed', up to 5 tries) to the Razorpay Refunds API.
// Each refund is CLAIMED first (svc_claim_refunds, skip-locked), so two runs at the same time never refund twice.
//
// Who may call it:
//   - pg_cron every 5 minutes (header x-cron-secret: CRON_SECRET), see README "Refunds every 5 minutes"
//   - the app right after a customer cancels (signed-in user; it only processes the queue, it can't choose amounts)
//   - razorpay-webhook after a late payment
// Secrets: RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, CRON_SECRET. In PAYMENTS_MODE=test (no keys) test payments are "refunded" instantly.
// Deploy with "Verify JWT" OFF (it checks the cron secret or the user itself).
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

type Claimed = { refund_id: string; order_id: string; rzp_payment_id: string; amount: number; attempts: number };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  const cron = Deno.env.get('CRON_SECRET');
  const viaCron = !!cron && req.headers.get('x-cron-secret') === cron;
  if (!viaCron) {
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data } = await db.auth.getUser(token);
    if (!data?.user) return json({ error: 'not_signed_in' }, 401);
  }

  const keyId = Deno.env.get('RAZORPAY_KEY_ID'), keySecret = Deno.env.get('RAZORPAY_KEY_SECRET');
  const testMode = !keyId && Deno.env.get('PAYMENTS_MODE') === 'test';

  const { data: rows, error } = await db.rpc('svc_claim_refunds', { p_limit: 20 });
  if (error) return json({ error: error.message }, 500);

  const out: { refund_id: string; ok: boolean; error?: string }[] = [];
  for (const r of (rows ?? []) as Claimed[]) {
    let ok = false, rzpId: string | null = null, err: string | null = null;
    try {
      if (r.rzp_payment_id.startsWith('pay_test_') || r.rzp_payment_id.startsWith('pay_seed_')) {
        if (!testMode) throw new Error('test payment can only be refunded in test mode');
        ok = true; rzpId = `rfnd_test_${crypto.randomUUID().replaceAll('-', '').slice(0, 14)}`;
      } else {
        if (!keyId || !keySecret) throw new Error('Razorpay keys not set');
        const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(r.rzp_payment_id)}/refund`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + btoa(`${keyId}:${keySecret}`) },
          body: JSON.stringify({ amount: r.amount, speed: 'normal', receipt: r.refund_id.slice(0, 40), notes: { refund_id: r.refund_id, order_id: r.order_id } }),
        });
        const body = await res.json();
        if (res.ok) { ok = true; rzpId = body.id; } else err = body?.error?.description ?? `HTTP ${res.status}`;
      }
    } catch (e) { err = (e as Error).message; }
    await db.rpc('svc_refund_done', { p_refund_id: r.refund_id, p_rzp_refund_id: rzpId, p_ok: ok, p_error: err });
    out.push({ refund_id: r.refund_id, ok, ...(err ? { error: err } : {}) });
  }
  return json({ processed: out.length, results: out });
});
