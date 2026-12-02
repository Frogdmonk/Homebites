// Supabase "Send SMS" auth hook: delivers the 6-digit sign-in code on WhatsApp (Meta WhatsApp Cloud API), with
// MSG91 SMS as an optional backup. Supabase generates and checks the code; this function only delivers it.
//
// SMS_MODE (comma-separated, tried in order):
//   unset            → development: nothing is sent (use Supabase test phone numbers; they never reach this hook)
//   whatsapp         → WhatsApp authentication template (≈ ₹0.115 + GST per code in India, no DLT needed)
//   whatsapp,msg91   → WhatsApp first; if Meta refuses the request, SMS through MSG91
//   msg91            → SMS only (needs DLT registration)
//
// Secrets (Edge Functions → Secrets):
//   SEND_SMS_HOOK_SECRET        from Authentication → Hooks → Send SMS ("v1,whsec_…")
//   WHATSAPP_TOKEN              a permanent System User access token (WhatsApp Business account)
//   WHATSAPP_PHONE_NUMBER_ID    the sending number's "Phone number ID" (not the phone number itself)
//   WHATSAPP_TEMPLATE           approved Authentication template name (default homebite_otp)
//   WHATSAPP_TEMPLATE_LANG      its language code (default en)
//   WHATSAPP_GRAPH_VERSION      optional, default v23.0
//   MSG91_AUTH_KEY, MSG91_TEMPLATE_ID   only for the msg91 backup
//
// Note: Meta accepts a message before delivering it, so a number that isn't on WhatsApp still "succeeds" here; the
// app's sign-in screen tells people the code comes on WhatsApp. Supabase gives hooks ~5 s, so each try is capped.
import { Webhook } from 'npm:standardwebhooks@1.0.0';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const env = (k: string, d = '') => Deno.env.get(k) ?? d;
const TRY_MS = 2200;

async function viaWhatsApp(phone: string, otp: string): Promise<string | null> {
  const id = env('WHATSAPP_PHONE_NUMBER_ID'), token = env('WHATSAPP_TOKEN');
  if (!id || !token) return 'WhatsApp is not configured';
  const res = await fetch(`https://graph.facebook.com/${env('WHATSAPP_GRAPH_VERSION', 'v23.0')}/${id}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(TRY_MS),
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: phone,
      type: 'template',
      template: {
        name: env('WHATSAPP_TEMPLATE', 'homebite_otp'),
        language: { code: env('WHATSAPP_TEMPLATE_LANG', 'en') },
        components: [
          { type: 'body', parameters: [{ type: 'text', text: otp }] },
          // the template's "Copy code" button carries the code too
          { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: otp }] },
        ],
      },
    }),
  });
  if (res.ok) return null;
  const out = await res.json().catch(() => ({}));
  return `WhatsApp ${res.status} ${out?.error?.code ?? ''} ${out?.error?.message ?? ''}`.trim();
}

async function viaMsg91(phone: string, otp: string): Promise<string | null> {
  const key = env('MSG91_AUTH_KEY'), tpl = env('MSG91_TEMPLATE_ID');
  if (!key || !tpl) return 'MSG91 is not configured';
  const url = new URL('https://control.msg91.com/api/v5/otp');
  url.searchParams.set('template_id', tpl);
  url.searchParams.set('mobile', phone);
  url.searchParams.set('otp', otp);
  const res = await fetch(url, { method: 'POST', signal: AbortSignal.timeout(TRY_MS), headers: { authkey: key, 'Content-Type': 'application/json' } });
  const out = await res.json().catch(() => ({}));
  return res.ok && out.type !== 'error' ? null : `MSG91 ${res.status} ${out.message ?? ''}`.trim();
}

const SENDERS: Record<string, (phone: string, otp: string) => Promise<string | null>> = { whatsapp: viaWhatsApp, msg91: viaMsg91 };

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: { http_code: 405, message: 'Method not allowed' } }, 405);

  const payload = await req.text();
  const secret = env('SEND_SMS_HOOK_SECRET').replace('v1,whsec_', '');
  let data: { user: { phone: string }; sms: { otp: string } };
  try {
    data = new Webhook(secret).verify(payload, Object.fromEntries(req.headers)) as typeof data;
  } catch {
    return json({ error: { http_code: 401, message: 'Invalid hook signature' } }, 401);
  }

  const phone = data.user.phone.replace(/[^0-9]/g, ''); // e.g. 919876543210
  const channels = env('SMS_MODE').split(',').map((s) => s.trim().toLowerCase()).filter((s) => s in SENDERS);
  if (!channels.length) {
    console.log(`[dev] code requested for …${phone.slice(-4)} (not sent; use a test number)`);
    return json({});
  }

  for (const ch of channels) {
    try {
      const problem = await SENDERS[ch](phone, data.sms.otp);
      if (!problem) return json({});
      console.error(`[send-sms] ${ch} failed for …${phone.slice(-4)}: ${problem}`);   // never log the code or the full number
    } catch (e) {
      console.error(`[send-sms] ${ch} error for …${phone.slice(-4)}: ${(e as Error).message}`);
    }
  }
  return json({ error: { http_code: 502, message: 'We couldn’t send your code. Please try again in a minute.' } }, 502);
});
