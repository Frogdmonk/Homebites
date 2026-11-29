// Enter the 6-digit code. On success the root layout routes to register / home / today automatically.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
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

  async function resend() {
    setWait(30); setError(null);
    const { error: e } = await supabase.auth.signInWithOtp({ phone: `+91${phone}` });
    if (e) setError(friendlyError(e));
  }

  return (
    <Screen footer={<Button label="Verify" onPress={() => verify()} loading={busy} disabled={code.length !== 6} />}>
      <T v="h1">Enter code</T>
      <T>Sent to <T v="bodyStrong">+91 {phone?.replace(/(\d{5})(\d{5})/, '$1 $2')}</T> · <T v="bodyStrong" color={C.tint} onPress={() => router.back()}>Change</T></T>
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
