// Enter the 6-digit code that came on WhatsApp. WhatsApp codes can't be auto-filled from the keyboard like SMS, so
// there's "Open WhatsApp" and "Paste code" (reads the copied code). On success the root layout routes onwards.
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, TextInput, View } from 'react-native';
import { Screen } from '@/components/Screen';
import { Button, T } from '@/components/ui';
import { friendlyError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { C, F, R, S } from '@/theme/tokens';

export default function Otp() {
  const { phone } = useLocalSearchParams<{ phone: string }>();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(30);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function verify(token = code) {
    if (token.length !== 6) return;
    setBusy(true); setError(null);
    const { error: e } = await supabase.auth.verifyOtp({ phone: `+91${phone}`, token, type: 'sms' });
    setBusy(false);
    if (e) { setError(friendlyError(e)); setCode(''); input.current?.focus(); return; }
    router.replace('/');
  }

  // after tapping "Copy code" in WhatsApp
  async function paste() {
    setError(null);
    const text = await Clipboard.getStringAsync().catch(() => '');
    const found = text.match(/(?:^|\D)(\d{6})(?:\D|$)/)?.[1] ?? text.replace(/\D/g, '').slice(0, 6);
    if (found.length !== 6) { setError('Copy the code in WhatsApp first (tap “Copy code”), then paste.'); return; }
    setCode(found);
    void verify(found);
  }

  async function resend() {
    setWait(30); setError(null);
    const { error: e } = await supabase.auth.signInWithOtp({ phone: `+91${phone}` });
    if (e) setError(friendlyError(e));
  }

  return (
    <Screen footer={<Button label="Verify" onPress={() => verify()} loading={busy} disabled={code.length !== 6} />}>
      <T v="h1">Enter code</T>
      <T>Sent on WhatsApp to <T v="bodyStrong">+91 {phone?.replace(/(\d{5})(\d{5})/, '$1 $2')}</T> · <T v="bodyStrong" color={C.tint} onPress={() => router.back()}>Change</T></T>
      <T v="small" color={C.muted}>
        <T v="small" color={C.tint} style={{ fontFamily: F.bodyBold }} accessibilityRole="link"
          onPress={() => { Linking.openURL('whatsapp://').catch(() => setError('WhatsApp isn’t installed on this phone.')); }}>Open WhatsApp</T>
        , find the message from HomeBite and tap “Copy code”. Then come back and paste it.
      </T>
      <Button label="Paste code" variant="tinted" onPress={paste} />
      <Pressable onPress={() => input.current?.focus()} accessibilityLabel="One-time code" style={{ flexDirection: 'row', gap: S.sm, justifyContent: 'center' }}>
        {Array.from({ length: 6 }).map((_, n) => (
          <View key={n} style={{ width: 46, height: 56, borderRadius: R.sm + 2, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center',
            borderWidth: n === code.length ? 2 : 1.5, borderColor: error ? C.bad : n === code.length ? C.tint : C.line }}>
            <T style={{ fontFamily: F.display, fontSize: 24, color: C.ink }}>{code[n] ?? ''}</T>
          </View>
        ))}
      </Pressable>
      <TextInput
        ref={input} value={code} autoFocus keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="sms-otp" maxLength={6}
        onChangeText={(t) => { const c = t.replace(/\D/g, ''); setCode(c); setError(null); if (c.length === 6) void verify(c); }}
        style={{ position: 'absolute', opacity: 0, height: 1, width: 1 }}
      />
      {error ? <T v="small" color={C.bad} center style={{ fontFamily: F.bodyBold }}>{error}</T> : null}
      {wait > 0
        ? <T v="small" center>Resend code in 0:{String(wait).padStart(2, '0')}</T>
        : <Button label="Resend code" variant="text" onPress={resend} />}
    </Screen>
  );
}
