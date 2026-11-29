// Payment (spec §7.2, §15.1 #9): create-payment → Razorpay checkout (UPI, Google Pay / PhonePe first)
// → "Confirming…" until the server has the signed webhook → Order confirmed.
// In development without Razorpay keys (PAYMENTS_MODE=test) a test-payment card stands in for Razorpay.
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Checkout, type CheckoutEvent, type CheckoutInfo } from '@/components/Checkout';
import { Kutti } from '@/components/Kutti';
import { TopBar } from '@/components/Screen';
import { Banner, Button, Card, T } from '@/components/ui';
import { callFn, getCheckoutOrders } from '@/lib/api';
import { friendlyError } from '@/lib/errors';
import { rupees, shortDate } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { useCurtain } from '@/lib/curtain';
import { C, S } from '@/theme/tokens';

type Created = CheckoutInfo & { mode: 'razorpay' | 'test'; checkout_id: string; expires_at: string };
type CheckoutRow = { id: string; status: string; amount: number; date: string; expires_at: string | null; kind: 'order' | 'subscription' | 'addons'; order_id: string | null };
// The route id is the checkout (one payment for every chef in the cart).
const getCheckout = async (id: string) => (await supabase.from('checkouts').select('id, status, amount, date, expires_at, kind, order_id').eq('id', id).maybeSingle()).data as CheckoutRow | null;
type Phase = 'loading' | 'checkout' | 'test' | 'confirming' | 'slow' | 'not_finished' | 'failed' | 'error';

const PAY_ERRORS: Record<string, string> = {
  order_not_payable: 'This order closed before it was paid (the payment window or the 9 PM cutoff passed). Nothing was charged. Please order again.',
  payments_not_configured: 'Payments aren’t switched on yet. (Owner: add the Razorpay keys, or PAYMENTS_MODE=test for development. See README → Payments.)',
  provider_error: 'The payment service didn’t answer. Please try again in a minute.',
  order_not_found: 'We couldn’t find that order.',
};

export default function Pay() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [phase, setPhase] = useState<Phase>('loading');
  const [info, setInfo] = useState<Created | null>(null);
  const [order, setOrder] = useState<CheckoutRow | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const curtain = useCurtain();
  const done = useCallback(() => {
    getCheckout(id).then((co) => {
      if (co?.kind === 'subscription') { curtain.go(() => router.dismissTo('/home'), { mood: 'celebration', line: 'Your weekly package is active! 🎉', success: true }); return true; }
      if (co?.kind === 'addons') { curtain.go(() => router.dismissTo('/home'), { mood: 'happy', line: 'Add-ons added to today’s lunch ✅', success: true }); return true; }
      return false;
    }).then((handled) => { if (!handled) getCheckoutOrders(id).then((os) => {
      const first = os.find((o) => o.status === 'confirmed') ?? os[0];
      curtain.go(() => (first ? router.replace({ pathname: '/order/[id]', params: { id: first.id, fresh: '1' } }) : router.dismissTo('/orders' as Href)),
        { mood: 'excited', line: os.length > 1 ? `Paid! ${os.length} chefs are cooking for you` : 'Payment received!' });
    }).catch(() => router.dismissTo('/orders' as Href)); }).catch(() => router.dismissTo('/home'));
  }, [id, curtain]);

  // 1. ask the server for a payment (amount comes from the database order)
  useEffect(() => {
    let live = true;
    Promise.all([callFn<Created>('create-payment', { checkout_id: id }), getCheckout(id)])
      .then(([c, o]) => { if (!live) return; setInfo(c); setOrder(o); setPhase(c.mode === 'test' ? 'test' : 'checkout'); })
      .catch((e: Error) => {
        if (!live) return;
        if (e.message === 'already_paid') { done(); return; }
        setMessage(PAY_ERRORS[e.message] ?? friendlyError(e)); setPhase('error');
      });
    return () => { live = false; };
  }, [id, attempt, done]);

  // 2. after paying: wait for the webhook to confirm the order (Realtime + polling as a safety net)
  const waiting = phase === 'confirming' || phase === 'slow';
  const startedAt = useRef(0);
  useEffect(() => {
    if (!waiting) return;
    let live = true;
    startedAt.current = startedAt.current || Date.now();
    const check = () => getCheckout(id).then((o) => {
      if (!live || !o) return;
      setOrder(o);
      if (o.status === 'paid') { live = false; done(); }
      else if (o.status === 'expired' || o.status === 'cancelled') { setMessage('Your payment came in after the order closed, so it’s being refunded to your UPI automatically.'); setPhase('error'); }
    }).catch(() => undefined);
    const ch = supabase.channel(`order-${id}-${Math.random().toString(36).slice(2, 10)}`)   // unique per mount (see tabs layout)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'checkouts', filter: `id=eq.${id}` }, check).subscribe();
    const poll = setInterval(() => {
      check();
      if (Date.now() - startedAt.current > 45_000) setPhase('slow');
    }, 2500);
    check();
    return () => { live = false; clearInterval(poll); supabase.removeChannel(ch); };
  }, [waiting, id, done]);

  function onCheckout(e: CheckoutEvent) {
    if (e.type === 'paid') setPhase('confirming');
    else if (e.type === 'dismissed') setPhase('not_finished');
    else if (e.type === 'failed') { setMessage(e.message ?? 'The payment didn’t go through. No money was taken.'); setPhase('failed'); }
    else if (e.type === 'app_missing') setMessage(e.message ?? null);
  }

  async function testPay(action: 'test_pay' | 'test_fail') {
    setBusy(true);
    try {
      const r = await callFn<{ result: string }>('create-payment', { checkout_id: id, action });
      if (action === 'test_fail') { setMessage('Test payment failed (simulated). No money was taken.'); setPhase('failed'); }
      else setPhase(['confirmed', 'duplicate', 'partly_refunded'].includes(r.result) ? 'confirming' : 'error');
    } catch (e) { setMessage(friendlyError(e)); setPhase('error'); }
    finally { setBusy(false); }
  }

  const amount = info?.amount ?? order?.amount ?? 0;
  const retry = () => { setMessage(null); setPhase('loading'); setAttempt((n) => n + 1); };
  const later = () => router.dismissTo('/home');

  return (
    <View style={{ flex: 1, backgroundColor: C.cream }}>
      <TopBar title={amount ? `Pay ${rupees(amount)}` : 'Payment'} sub={order ? `Lunch for ${shortDate(order.date)}` : undefined} hideBack={waiting} backAction={later} />

      {phase === 'checkout' && info ? <Checkout key={attempt} info={info} onEvent={onCheckout} /> : null}

      {phase !== 'checkout' ? (
        <View style={{ flex: 1, padding: S.lg, paddingBottom: insets.bottom + S.lg, gap: S.lg, justifyContent: 'center' }}>
          {phase === 'loading' ? (
            <View style={{ alignItems: 'center', gap: S.md }}><ActivityIndicator color={C.tint} size="large" /><T>Opening secure UPI payment…</T></View>
          ) : null}

          {waiting ? (
            <View style={{ alignItems: 'center', gap: S.md }}>
              <Kutti state="thinking" height={190} />
              <T v="h1" center>Confirming your payment…</T>
              <T center>{phase === 'slow' ? 'This is taking longer than usual. You can close this screen. I’ll tell you as soon as it’s confirmed, and if anything goes wrong the money comes back automatically.' : 'This usually takes a few seconds. Please don’t pay again.'}</T>
              {phase === 'slow' ? <Button label="Go to My orders" variant="secondary" onPress={() => router.dismissTo('/orders' as Href)} /> : <ActivityIndicator color={C.tint} />}
            </View>
          ) : null}

          {phase === 'test' ? (
            <Card raised style={{ gap: S.md, alignItems: 'center' }}>
              <Kutti state="winking" height={150} />
              <T v="h2" center>Test payment</T>
              <T center>Development mode: no Razorpay keys yet, so no real money moves. Real customers see Google Pay / PhonePe here.</T>
              <Button label={`Pay ${rupees(amount)} (test UPI)`} onPress={() => testPay('test_pay')} loading={busy} />
              <Button label="Simulate a failed payment" variant="text" onPress={() => testPay('test_fail')} disabled={busy} />
            </Card>
          ) : null}

          {phase === 'not_finished' ? (
            <View style={{ alignItems: 'center', gap: S.md }}>
              <Kutti state="surprised" height={170} />
              <T v="h1" center>Payment not finished</T>
              <T center>Your order is saved. Pay {order?.expires_at ? `before ${new Date(order.expires_at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}` : 'soon'} to confirm it. Nothing was charged.</T>
              {message ? <Banner tone="warn" title={message} /> : null}
              <Button label={`Pay ${rupees(amount)}`} onPress={retry} />
              <Button label="Pay later" variant="text" onPress={later} />
            </View>
          ) : null}

          {phase === 'failed' ? (
            <View style={{ alignItems: 'center', gap: S.md }}>
              <Kutti state="oops" height={170} />
              <T v="h1" center>Payment didn’t go through</T>
              <T center>{message ?? 'No money was taken.'} You can try again or use a different UPI app.</T>
              <Button label="Try again" onPress={retry} />
              <Button label="Pay later" variant="text" onPress={later} />
            </View>
          ) : null}

          {phase === 'error' ? (
            <View style={{ alignItems: 'center', gap: S.md }}>
              <Kutti state="sad" height={170} />
              <T v="h1" center>Couldn’t take the payment</T>
              <T center>{message}</T>
              <Button label="Back to Home" onPress={later} />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
