// HomeBite · razorpay-webhook (spec §7.2 step 4, §7.4)
// Razorpay → this URL. The ONLY place a payment can confirm an order.
//  1. verify X-Razorpay-Signature (HMAC-SHA256 of the raw body with the webhook secret)
//  2. record the event once (duplicates are ignored)
//  3. payment.captured / order.paid → svc_confirm_payment (checks amount = order total, cutoff, closure; else refunds)
//     payment.failed → svc_payment_failed · refund.failed → back into the refund queue
//
// Secrets: RAZORPAY_WEBHOOK_SECRET (the secret you type when creating the webhook in Razorpay),
//          CRON_SECRET (shared with process-refunds, used to kick off late-payment refunds right away)
// Razorpay dashboard → Webhooks → URL = https://<project>.supabase.co/functions/v1/razorpay-webhook
//   events: payment.captured, order.paid, payment.failed, refund.processed, refund.failed
// Deploy with "Verify JWT" OFF (Razorpay can't send a Supabase login; the signature check replaces it).
import { createClient } from 'npm:@supabase/supabase-js@2';

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

const enc = new TextEncoder();
async function hmacHex(secret: string, body: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(body));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
// Best guess of the UPI app from the payer's VPA handle (for the owner's money view only).
function upiApp(vpa?: string | null): string | null {
  const h = (vpa ?? '').split('@')[1]?.toLowerCase() ?? '';
  if (/^ok(hdfcbank|axis|icici|sbi)$/.test(h)) return 'gpay';
  if (/^(ybl|ibl|axl)$/.test(h)) return 'phonepe';
  if (/^(paytm|pthdfc|ptsbi|ptyes|ptaxis)$/.test(h)) return 'paytm';
  return h ? 'other' : null;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  const secret = Deno.env.get('RAZORPAY_WEBHOOK_SECRET');
  if (!secret) return new Response('webhook secret not set', { status: 500 });

  const raw = await req.text();
  const sig = req.headers.get('x-razorpay-signature') ?? '';
  if (!safeEqual(await hmacHex(secret, raw), sig)) return new Response('bad signature', { status: 401 });

  let evt: { event: string; payload: Record<string, { entity: Record<string, unknown> }> };
  try { evt = JSON.parse(raw); } catch { return new Response('bad json', { status: 400 }); }
  const eventId = req.headers.get('x-razorpay-event-id') ?? (await hmacHex('event-id', raw));

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: fresh, error: re } = await db.rpc('svc_record_webhook', { p_event_id: eventId, p_type: evt.event, p_payload: evt });
  if (re) { console.error(re); return new Response('db error', { status: 500 }); } // Razorpay retries
  if (fresh === false) return new Response('duplicate', { status: 200 });

  const pay = evt.payload?.payment?.entity as { id: string; order_id: string; amount: number; method: string; vpa?: string; upi?: { vpa?: string } } | undefined;
  let result: unknown = 'ignored';

  if ((evt.event === 'payment.captured' || evt.event === 'order.paid') && pay?.order_id) {
    const { data, error } = await db.rpc('svc_confirm_payment', {
      p_rzp_order_id: pay.order_id, p_rzp_payment_id: pay.id, p_amount: pay.amount,
      p_method: pay.method ?? 'upi', p_upi_app: upiApp(pay.upi?.vpa ?? pay.vpa), p_raw: pay,
    });
    if (error) { console.error(error); return new Response('db error', { status: 500 }); }
    result = data;
    if (data === 'refund_late') kickRefunds();
  } else if (evt.event === 'payment.failed' && pay?.order_id) {
    await db.rpc('svc_payment_failed', { p_rzp_order_id: pay.order_id, p_raw: pay });
    result = 'failed';
  } else if (evt.event === 'refund.failed') {
    const rf = evt.payload?.refund?.entity as { id: string; error_description?: string } | undefined;
    if (rf?.id) await db.rpc('svc_refund_webhook_failed', { p_rzp_refund_id: rf.id, p_error: rf.error_description ?? 'refund.failed' });
    result = 'refund_failed';
  }
  return new Response(JSON.stringify({ ok: true, result }), { status: 200, headers: { 'Content-Type': 'application/json' } });
});

// Late or wrong-amount payments get a refund row; send it to Razorpay now instead of waiting for the 5-minute run.
function kickRefunds() {
  const cron = Deno.env.get('CRON_SECRET');
  if (!cron) return;
  const p = fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/process-refunds`, { method: 'POST', headers: { 'x-cron-secret': cron } }).catch(console.error);
  if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(p);
}
