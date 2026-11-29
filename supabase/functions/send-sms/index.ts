// Supabase "Send SMS" auth hook → MSG91 (spec.md §16, CLAUDE.md E2)
// Development: SMS_MODE is unset → nothing is sent (use the test phone numbers, they never reach this hook).
// Production:  SMS_MODE=msg91 + MSG91_AUTH_KEY + MSG91_TEMPLATE_ID (DLT-approved OTP template with an ##OTP## variable).
// The hook secret comes from Authentication → Hooks → Send SMS (looks like "v1,whsec_…"), stored as SEND_SMS_HOOK_SECRET.
import { Webhook } from 'npm:standardwebhooks@1.0.0';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: { http_code: 405, message: 'Method not allowed' } }, 405);

  const payload = await req.text();
  const secret = (Deno.env.get('SEND_SMS_HOOK_SECRET') ?? '').replace('v1,whsec_', '');
  let data: { user: { phone: string }; sms: { otp: string } };
  try {
    data = new Webhook(secret).verify(payload, Object.fromEntries(req.headers)) as typeof data;
  } catch {
    return json({ error: { http_code: 401, message: 'Invalid hook signature' } }, 401);
  }

  const phone = data.user.phone.replace(/[^0-9]/g, ''); // e.g. 919876543210
  if (Deno.env.get('SMS_MODE') !== 'msg91') {
    console.log(`[dev] OTP requested for …${phone.slice(-4)} (not sent; use a test number)`);
    return json({});
  }

  const url = new URL('https://control.msg91.com/api/v5/otp');
  url.searchParams.set('template_id', Deno.env.get('MSG91_TEMPLATE_ID') ?? '');
  url.searchParams.set('mobile', phone);
  url.searchParams.set('otp', data.sms.otp);
  const res = await fetch(url, { method: 'POST', headers: { authkey: Deno.env.get('MSG91_AUTH_KEY') ?? '', 'Content-Type': 'application/json' } });
  const out = await res.json().catch(() => ({}));
  if (!res.ok || out.type === 'error') {
    console.error('MSG91 error', res.status, out.message ?? '');
    return json({ error: { http_code: 502, message: 'Could not send the code. Please try again.' } }, 502);
  }
  return json({});
});
