// Cancel a weekly package. Before anything happens Kutti shows exactly what will: today's lunch (cancelled, or still
// coming if the chef has started), the refund for unused meals (to the UPI it was paid with), and that the package
// stops. An optional reason goes to the chef. A gentle "skip a day instead" for people who are only away briefly.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Icon, type IconName } from '@/components/Icon';
import { Kutti } from '@/components/Kutti';
import { Press } from '@/components/Press';
import { Screen, TopBar } from '@/components/Screen';
import { Banner, Button, T } from '@/components/ui';
import { cancelPackage, cancelPackageQuote, kickRefunds, myPackages, type CancelQuote, type Subscription } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { ask } from '@/lib/confirm';
import { friendlyError } from '@/lib/errors';
import { rupees } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { C, CONT, F, R, S, SHADOW } from '@/theme/tokens';

// One header for the whole life of this sheet. Adding or removing a custom (two-line) title on a native modal while it's
// open can crash iOS's navigation bar (the app closed on the thank-you step), so the header never changes shape here.
const HEADER = <TopBar title="Cancel package" />;

const REASONS = ['Moving away', 'Didn’t enjoy the food', 'Too expensive', 'Taking a break', 'Delivery timing', 'Other'];

export default function CancelPackage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useAuth();
  const [sub, setSub] = useState<Subscription | null>(null);
  const [quote, setQuote] = useState<CancelQuote | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ refund: number; today: CancelQuote['today'] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    Promise.all([myPackages(), cancelPackageQuote(id)])
      .then(([l, q]) => { if (live) { setSub(l.find((x) => x.id === id) ?? null); setQuote(q); } })
      .catch((e) => { if (live) setError(friendlyError(e)); });
    return () => { live = false; };
  }, [id]);

  const first = profile?.nickname || profile?.name?.split(' ')[0] || '';
  const chef = sub?.chef.name.split(' ')[0] ?? 'your chef';
  const skipsLeft = sub ? Math.max(0, sub.max_skips - sub.skips_used) : 0;

  async function confirm() {
    if (!quote) return;
    const money = quote.refund > 0 ? ` ${rupees(quote.refund)} goes back to your UPI.` : '';
    if (!(await ask('Cancel your package?', `This can’t be undone.${money}`, 'Cancel package', 'Keep it', true))) return;
    setBusy(true); setError(null);
    try {
      const r = await cancelPackage(id, reason);
      if (r.refund > 0) kickRefunds();
      haptic.success();
      setDone({ refund: r.refund, today: r.today });
    } catch (e) { setError(friendlyError(e)); haptic.error(); }
    setBusy(false);
  }

  if (done) {
    return (
      <Screen header={HEADER} footer={<Button label="Done" onPress={() => router.back()} />}>
        <View style={{ alignItems: 'center', gap: S.md, marginTop: S.xl }}>
          <Kutti state="thank-you" height={200} />
          <T v="display" center>Thank you, {first || 'friend'} 🙏</T>
          <T center color={C.muted}>
            {done.refund > 0 ? `${rupees(done.refund)} is on its way to your UPI. It usually shows within minutes, at most 5–7 working days.` : 'Your package is cancelled.'}
            {done.today === 'kept' ? ' Today’s lunch is already being made, so it still comes 🍱' : ''}
          </T>
          <T v="kutti" center style={{ marginTop: S.sm }}>Come back any time. I’ll keep the plates warm! 💛</T>
        </View>
      </Screen>
    );
  }

  return (
    <Screen header={HEADER}
      footer={
        <View style={{ gap: S.sm }}>
          <Button label="Keep my package" onPress={() => router.back()} />
          <Button label="Cancel package" variant="danger" onPress={confirm} loading={busy} disabled={!quote} />
        </View>
      }>
      <View style={{ alignItems: 'center', gap: S.sm }}>
        <Kutti state="sad" height={160} />
        <T v="h1" center>Leaving already{first ? `, ${first}` : ''}? 🥺</T>
        <T center color={C.muted}>Here’s exactly what happens if you cancel {sub ? `your ${sub.name} from ${sub.chef.kitchen_name}` : 'your package'}.</T>
      </View>

      {!quote && !error ? <ActivityIndicator color={C.tint} style={{ marginTop: S.lg }} /> : null}
      {error ? <Banner tone="bad" title={error} /> : null}

      {quote ? (
        <View style={[{ backgroundColor: C.surface, borderRadius: R.xl, padding: S.lg, gap: S.lg }, CONT, SHADOW.e1]}>
          <Fact icon="clock" title={quote.today === 'kept' ? 'Today’s lunch still comes' : quote.today === 'cancelled' ? 'Today’s lunch is cancelled' : 'No more lunches'}
            body={quote.today === 'kept' ? `${chef} has already started your ${quote.today_dish ?? 'lunch'}, so it’s delivered as usual.`
              : quote.today === 'cancelled' ? `${chef} hasn’t started cooking yet, so today is cancelled too${quote.today_dish ? ` (${quote.today_dish})` : ''}.`
              : `${chef} won’t send you menus any more.`} />
          <Fact icon="refresh" tone={quote.refund > 0 ? 'ok' : 'muted'}
            title={quote.refund > 0 ? `${rupees(quote.refund)} back to your UPI` : quote.paid ? 'Nothing to refund' : 'Free test package'}
            body={quote.refund > 0 ? `${quote.meals_left} unused ${quote.meals_left === 1 ? 'meal' : 'meals'} × ${rupees(quote.meal_value)}. Refunded to the UPI you paid with: usually within minutes, at most 5–7 working days.`
              : quote.paid ? 'Every meal in this package is already eaten or booked.' : 'This package was free, so there’s no money to return.'} />
          <Fact icon="info" title="Your package ends now" body="You can buy a new package from any chef whenever you like." />
        </View>
      ) : null}

      {quote && skipsLeft > 0 && sub?.status === 'active' ? (
        <Banner tone="ok" title="Only away for a day or two?" body={`Skip those days instead: the meal is saved and your package runs longer. ${skipsLeft} ${skipsLeft === 1 ? 'skip' : 'skips'} left.`} />
      ) : null}

      {quote ? (
        <View style={{ gap: S.sm }}>
          <T v="title">Tell {chef} why? <T v="caption">(optional)</T></T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
            {REASONS.map((r) => {
              const on = reason === r;
              return (
                <Press key={r} onPress={() => { haptic.select(); setReason(on ? null : r); }} scaleTo={0.95} accessibilityRole="button" accessibilityState={{ selected: on }}
                  style={[{ minHeight: 40, paddingHorizontal: 14, borderRadius: R.pill, justifyContent: 'center', backgroundColor: on ? C.aub : C.surface, borderWidth: 1, borderColor: on ? C.aub : C.line }, CONT]}>
                  <T style={{ fontFamily: F.bodySemi, fontSize: 15, color: on ? C.white : C.ink }}>{r}</T>
                </Press>
              );
            })}
          </View>
        </View>
      ) : null}
    </Screen>
  );
}

function Fact({ icon, title, body, tone = 'calm' }: { icon: IconName; title: string; body: string; tone?: 'calm' | 'ok' | 'muted' }) {
  const [bg, fg] = tone === 'ok' ? [C.ok100, C.ok] : tone === 'muted' ? [C.fill, C.muted] : [C.aub100, C.tint];
  return (
    <View style={{ flexDirection: 'row', gap: S.md }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={19} color={fg} stroke={2.4} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="title">{title}</T>
        <T v="caption" style={{ fontSize: 14, lineHeight: 19 }}>{body}</T>
      </View>
    </View>
  );
}
