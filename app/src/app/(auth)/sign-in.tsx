// Phone sign-in (spec §15.1 #1). The 6-digit code arrives on WhatsApp (send-sms hook → WhatsApp Cloud API).
// Development: Supabase test numbers, e.g. 90000 00001 with code 123456 (nothing is sent).
import { router } from 'expo-router';
import { useState } from 'react';
import { KuttiBubble } from '@/components/Kutti';
import { Screen } from '@/components/Screen';
import { Button, Field, T } from '@/components/ui';
import { friendlyError } from '@/lib/errors';
import { cleanIndianMobile } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { C } from '@/theme/tokens';

export default function SignIn() {
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const digits = cleanIndianMobile(phone);
  const valid = /^[6-9]\d{9}$/.test(digits);

  async function send() {
    if (!valid) { setError('Enter your 10-digit mobile number.'); return; }
    setBusy(true); setError(null);
    const { error: e } = await supabase.auth.signInWithOtp({ phone: `+91${digits}` });
    setBusy(false);
    if (e) { setError(friendlyError(e)); return; }
    router.push({ pathname: '/otp', params: { phone: digits } });
  }

  return (
    <Screen footer={<>
      <Button label="Send code on WhatsApp" onPress={send} loading={busy} disabled={!digits} />
      <T v="small" center style={{ marginTop: 8 }}>By continuing you agree to our Terms and Privacy Policy.</T>
    </>}>
      <T v="h1">Sign in</T>
      <KuttiBubble state="thinking" title="What's your WhatsApp number?" body="I'll send you a 6-digit code on WhatsApp. No password to remember." />
      <Field
        label="WhatsApp number" prefix="+91" value={phone} onChangeText={(t) => { setPhone(t); setError(null); }}
        keyboardType="phone-pad" textContentType="telephoneNumber" autoComplete="tel" maxLength={14}
        placeholder="98765 43210" returnKeyType="done" onSubmitEditing={send} error={error}
        hint="The code comes as a WhatsApp message from HomeBite."
      />
      <T v="small" color={C.muted}>Testing? Use 90000 00001 with code 123456.</T>
    </Screen>
  );
}
