// My orders (spec §15.1 #11, §22): every package day as a card — Upcoming · Past — with status, add-ons and refunds.
// Kutti hosts the page: he asks "how was the food?" about lunches you haven't rated (tap a star right in his card),
// otherwise he talks about today's order and your lunches so far. He also explains the empty states and a load error.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { Kutti } from '@/components/Kutti';
import { KuttiHost } from '@/components/KuttiHost';
import type { KuttiMood } from '@/components/KuttiLive';
import { Stagger, TabScene } from '@/components/Motion';
import { OrderCard } from '@/components/OrderBits';
import { ReviewAsk } from '@/components/ReviewAsk';
import { RowsSkeleton } from '@/components/Skeleton';
import { Button, Segmented, T } from '@/components/ui';
import { getOrders, getSettings, type Order } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { reviewQueue } from '@/lib/reviews';
import { C, CONT, F, R, S, SHADOW } from '@/theme/tokens';

const MILESTONES = [5, 10, 25, 50, 75, 100, 150, 200];

/** What Kutti says at the top of My orders when there's nothing to rate. */
function hostFor(o: { first: string; orders: Order[]; today: string; lunches: number; rated: number }): { mood: KuttiMood; line: string; extras: string[] } {
  const extras = [
    o.rated ? `You’ve rated ${o.rated} ${o.rated === 1 ? 'dish' : 'dishes'}. Thank you for helping others choose ⭐` : 'After each lunch I’ll ask how it was. Your stars help other people choose ⭐',
    'Skipped a day? Your meal is saved in your package for later 💛',
    'Tap any order to see what was in it, the delivery and payments 🧾',
  ];
  const unpaid = o.orders.find((x) => x.status === 'awaiting_payment');
  if (unpaid) return { mood: 'surprised', line: 'One order isn’t paid yet. Finish the payment to keep it 💳', extras };
  const t = o.orders.find((x) => x.date === o.today && !['cancelled', 'expired'].includes(x.status));
  const dish = t?.order_items[0]?.dish_name;
  const chef = t?.chef?.name?.split(' ')[0] ?? 'Your chef';
  if (t?.status === 'confirmed') return { mood: 'order-confirmed', line: `Today it’s ${dish ?? 'your lunch'}! ${chef} has it on the list 💛`, extras };
  if (t?.status === 'awaiting_selection' || t?.status === 'pending_chef') return { mood: 'excited', line: 'Today’s menu is up! Choose your lunch on Home 🍱', extras };
  if (o.lunches && MILESTONES.includes(o.lunches)) return { mood: 'celebration', line: `${o.lunches} home-cooked lunches, ${o.first || 'friend'}! You’re family now 🎉`, extras };
  if (o.lunches) return { mood: 'happy', line: `You’ve enjoyed ${o.lunches} home-cooked ${o.lunches === 1 ? 'lunch' : 'lunches'} so far 🍱`, extras };
  return { mood: 'welcome', line: `Your lunches will line up here, ${o.first || 'friend'}. I’ll keep count! 📋`, extras };
}

export default function MyOrders() {
  const { profile } = useAuth();
  const first = profile?.nickname || profile?.name?.split(' ')[0] || '';
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [today, setToday] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');

  const load = useCallback(() => {
    let live = true;
    Promise.all([getOrders({ limit: 80 }), getSettings()])
      .then(([o, s]) => { if (live) { setOrders(o); setToday(s.today); setError(null); } })
      .catch((e) => { if (live) setError(friendlyError(e)); })
      .finally(() => { if (live) setRefreshing(false); });
    return () => { live = false; };
  }, []);
  useFocusEffect(load);

  // coming up = a later day, or today while it's still being chosen / cooked / paid (not today's delivered or skipped lunch)
  const LIVE = ['awaiting_selection', 'pending_chef', 'confirmed', 'awaiting_payment'];
  const upcoming = (orders ?? []).filter((o) => today && (o.date > today ? !['expired', 'cancelled'].includes(o.status) : o.date === today && LIVE.includes(o.status)));
  const past = (orders ?? []).filter((o) => !upcoming.includes(o));
  const list = tab === 'upcoming' ? upcoming : past;
  const lunches = (orders ?? []).filter((o) => o.status === 'delivered' || o.status === 'resolved').reduce((a, o) => a + o.order_items.reduce((b, i) => b + i.quantity, 0), 0);
  const skipped = (orders ?? []).filter((o) => o.status === 'skipped').length;
  const asks = orders && today ? reviewQueue(orders, today) : [];
  const rated = (orders ?? []).reduce((a, o) => a + (o.reviewed?.length ?? 0), 0);
  const host = orders && today ? hostFor({ first, orders, today, lunches, rated }) : null;

  return (
    <TabScene>
    <ScrollView style={{ flex: 1, backgroundColor: C.cream }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingTop: S.sm, paddingHorizontal: S.lg, paddingBottom: S.xxxl, gap: S.md }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={C.tint} />}>
      {/* Kutti: "how was the food?" first; otherwise today's order and your lunches */}
      {orders && orders.length > 0 && today ? (
        asks.length ? <ReviewAsk items={asks} first={first} today={today} onChange={load} />
          : host ? <KuttiHost key={host.line} mood={host.mood} line={host.line} extras={host.extras} /> : null
      ) : null}
      {orders && orders.length > 0 ? (
        <View style={{ flexDirection: 'row', gap: S.sm }}>
          <Stat label="Coming up" value={String(upcoming.length)} />
          <Stat label="Enjoyed" value={String(lunches)} />
          <Stat label="Skipped" value={String(skipped)} />
        </View>
      ) : null}
      {orders && orders.length > 0 ? (
        <Segmented options={[{ value: 'upcoming', label: `Upcoming${upcoming.length ? ` · ${upcoming.length}` : ''}` }, { value: 'past', label: 'Past' }]}
          value={tab} onChange={(v) => setTab(v as 'upcoming' | 'past')} />
      ) : null}

      {error ? (
        <View style={{ alignItems: 'center', gap: S.sm, marginTop: S.xl }}>
          <Kutti state="oops" height={170} />
          <T v="h2" center>Oops, I couldn’t load your orders</T>
          <T v="caption" center>{error}</T>
          <Button label="Try again" variant="tinted" full={false} onPress={() => { setError(null); load(); }} style={{ marginTop: S.sm }} />
        </View>
      ) : null}
      {!orders && !error ? <RowsSkeleton rows={3} /> : null}

      {orders && orders.length === 0 ? (
        <View style={{ alignItems: 'center', gap: S.md, marginTop: S.xl }}>
          <Kutti state="cooking" height={200} />
          <T v="h1" center>No orders yet</T>
          <T center color={C.muted}>Once you have a weekly package, every lunch you choose shows up here, with what’s coming and what you’ve enjoyed.</T>
          <Button label="Go to Home" onPress={() => router.navigate('/home')} style={{ marginTop: S.sm }} />
        </View>
      ) : null}

      {orders && orders.length > 0 && list.length === 0 ? (
        <View style={{ alignItems: 'center', gap: S.sm, marginTop: S.lg }}>
          <Kutti state={tab === 'upcoming' ? 'thinking' : 'happy'} height={160} />
          <T v="h2" center>{tab === 'upcoming' ? 'Nothing coming up' : 'No past orders yet'}</T>
          <T v="caption" center>{tab === 'upcoming' ? 'Today’s lunch appears here as soon as your chef posts the menu.' : 'Your lunch history will show up here.'}</T>
          {tab === 'upcoming' ? <Button label="Go to Home" variant="tinted" full={false} onPress={() => router.navigate('/home')} style={{ marginTop: S.sm }} /> : null}
        </View>
      ) : null}

      {/* keyed by tab so switching re-runs the rise */}
      <View key={tab} style={{ gap: S.md }}>
        <Stagger>
          {list.map((o) => (
            <View key={o.id} style={{ gap: S.sm }}>
              <OrderCard order={o} highlight={o.status === 'awaiting_payment'} onPress={() => router.push({ pathname: '/order/[id]', params: { id: o.id } })} />
              {o.status === 'awaiting_payment' && o.checkout_id ? <Button label="Finish payment" onPress={() => router.push({ pathname: '/pay/[id]', params: { id: o.checkout_id! } })} /> : null}
            </View>
          ))}
        </Stagger>
      </View>
    </ScrollView>
    </TabScene>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={[{ flex: 1, backgroundColor: C.surface, borderRadius: R.lg, paddingVertical: S.md, paddingHorizontal: S.md, gap: 2 }, CONT, SHADOW.e1]}>
      <T v="caption" numberOfLines={1} style={{ fontSize: 12 }}>{label}</T>
      <T style={{ fontFamily: F.display, fontSize: 20, lineHeight: 25, color: C.ink }} numberOfLines={1} adjustsFontSizeToFit>{value}</T>
    </View>
  );
}
