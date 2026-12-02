// Customer Home (spec §22): Kutti hosts it. He stands on top of the Today card and talks about your lunch live
// (menu ready → his pick, booked, cooking, on the way, delivered, skipped); tap him for tips and stats.
// When nothing urgent is happening and a lunch isn't rated yet, his card becomes "How was the food?" (tap a star).
// With a package, Home stays about today: other chefs are one quiet link (they live on the Kutti tab). Below:
// your package as a week (Kutti on today), and home chefs near you with their weekly plans.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '@/components/Chef';
import { ChefOffer } from '@/components/ChefOffer';
import { Icon } from '@/components/Icon';
import { KuttiHost } from '@/components/KuttiHost';
import type { KuttiMood } from '@/components/KuttiLive';
import { Stagger, TabScene } from '@/components/Motion';
import { PackageCard, TodayHero, type DayDot } from '@/components/Package';
import { Press } from '@/components/Press';
import { ReviewAsk } from '@/components/ReviewAsk';
import { RowsSkeleton } from '@/components/Skeleton';
import { Banner, Button, T } from '@/components/ui';
import { getAddresses, getOrders, getSettings, myPackages, myWallet, packageChefs, packageDay, type Address, type Order, type PackageChef, type PackageDay, type PublicSettings, type Subscription } from '@/lib/api';
import { useAuth, type Profile } from '@/lib/auth';
import { ask } from '@/lib/confirm';
import { useCurtain } from '@/lib/curtain';
import { friendlyError } from '@/lib/errors';
import { greeting, rupees, placeName } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { onboarding } from '@/lib/onboarding';
import { reviewQueue } from '@/lib/reviews';
import { supabase } from '@/lib/supabase';
import { C, CONT, F, R, S, SHADOW } from '@/theme/tokens';

const LABEL = { home: 'Home', work: 'Work', other: 'Other' } as const;
type HomeData = { settings: PublicSettings; addresses: Address[]; subs: Subscription[]; chefs: PackageChef[]; wallet: number; offset: number; addressId: string | null;
  days: Record<string, PackageDay>;     // today's menu per open package day (dish photos on the Today card)
  week: Record<string, DayDot[]>;      // every day of each active package (the week strip)
  recent: Order[] };                     // the last week's orders (Kutti asks how the food was)

async function fetchHome(preferred: string | null | undefined): Promise<HomeData> {
  const t0 = Date.now();
  const [settings, addresses, subs, w] = await Promise.all([getSettings(), getAddresses(), myPackages(), myWallet()]);
  const offset = new Date(settings.server_now).getTime() - (t0 + Date.now()) / 2;
  const address = addresses.find((a) => a.id === preferred) ?? addresses.find((a) => a.in_range) ?? addresses[0];
  const activeIds = subs.filter((s) => s.status === 'active').map((s) => s.id);
  const todays = subs.filter((s) => s.status === 'active' && s.today).map((s) => s.today!.order_id);
  const weekAgo = new Date(Date.parse(settings.today + 'T00:00:00Z') - 7 * 86_400_000).toISOString().slice(0, 10);
  const [chefs, dayList, weekRows, recent] = await Promise.all([
    address ? packageChefs(address.id) : Promise.resolve([]),
    Promise.all(todays.map((id) => packageDay(id).catch(() => null))),
    activeIds.length ? supabase.from('orders').select('date, status, subscription_id').in('subscription_id', activeIds) : Promise.resolve({ data: [] }),
    getOrders({ from: weekAgo, limit: 20 }).catch(() => [] as Order[]),   // optional: Home still works without it
  ]);
  const days: Record<string, PackageDay> = {};
  dayList.forEach((d) => { if (d) days[d.order.id] = d; });
  const week: Record<string, DayDot[]> = {};
  for (const r of ((weekRows as { data: { date: string; status: string; subscription_id: string }[] | null }).data ?? [])) (week[r.subscription_id] ??= []).push({ date: r.date, status: r.status });
  return { settings, addresses, subs, chefs, wallet: w.balance, offset, addressId: address?.id ?? null, days, week, recent };
}

/** Kutti's pick: your usual meal if your package allows it, the chef's special first, then the best rated. */
function pickFor(day: PackageDay | null, profile: Profile | null): string | null {
  if (!day) return null;
  const ok = day.items.filter((i) => !i.sold_out && i.left !== 0
    && (i.dish.category === 'veg' ? day.usage.veg_flexible || day.usage.veg_remaining > 0 : day.usage.nv_remaining > 0));
  const mine = ok.filter((i) => i.dish.category === (profile?.usual_meal ?? 'veg'));
  const pool = mine.length ? mine : ok;
  return [...pool].sort((a, b) => Number(b.is_special) - Number(a.is_special) || Number(b.rating ?? 0) - Number(a.rating ?? 0))[0]?.id ?? null;
}

/** What Kutti says (and how he looks) for the most important thing right now. */
function hostFor(o: { first: string; sub: Subscription | null; day: PackageDay | null; pick: string | null; weekend: boolean; hasAddress: boolean; anyChefs: boolean; enjoyed: number; loading: boolean }):
  { mood: KuttiMood; line: string; extras: string[] } {
  const tips = [
    o.enjoyed ? `You’ve enjoyed ${o.enjoyed} home-cooked ${o.enjoyed === 1 ? 'lunch' : 'lunches'} with me so far 🎉` : '',
    'Tip: tap a dish photo on the Today card to pick it straight away 👆',
    'Skip a day and your meal waits for you. Up to 2 per package 💛',
    'Every dish is cooked in a real home kitchen near you 🏠',
  ];
  if (o.loading) return { mood: 'thinking', line: 'Checking your lunch…', extras: [] };
  if (!o.sub) {
    if (!o.hasAddress) return { mood: 'welcome', line: `Hi ${o.first}! Pin where I should bring your lunch and I’ll find home chefs near you 📍`, extras: tips.slice(3) };
    if (o.anyChefs) return { mood: 'excited', line: 'Pick a weekly package below. You choose each day’s dish every morning! 🍱', extras: tips.slice(2) };
    return { mood: 'sad', line: 'No home chef near you offers packages yet. I’m on it! 💛', extras: [] };
  }
  const chef = o.sub.chef.name.split(' ')[0];
  const t = o.sub.today;
  const dish = t?.dish?.name;
  const pickName = o.day?.items.find((i) => i.id === o.pick)?.dish.name;
  if (o.weekend) return { mood: 'winking', line: `It’s the weekend, ${o.first}! See you Monday for more home food 🌴`, extras: tips };
  if (!t && o.sub.closed_today) return { mood: 'sad', line: `${chef}’s kitchen is closed today (${o.sub.closed_today.toLowerCase()}). Your meal is saved 💛`, extras: tips };
  if (!t) return o.sub.remaining > 0
    ? { mood: 'thinking', line: `${chef} is planning today’s menu… I’ll shout the moment it’s ready 👀`, extras: tips }
    : { mood: 'celebration', line: `All ${o.sub.meals} meals booked or enjoyed. What a week, ${o.first}! 🎉`, extras: tips };
  switch (t.status) {
    case 'awaiting_selection': return { mood: 'excited', line: pickName ? `Menu’s here, ${o.first}! I’d go for the ${pickName} 😋` : `Menu’s here, ${o.first}! What are we eating today? 🍱`, extras: tips };
    case 'pending_chef': return { mood: 'surprised', line: `Psst… ${chef} is waiting for your pick! Choose now and save the call 📞`, extras: tips };
    case 'confirmed':
      if (t.kitchen_stage === 'out_for_delivery') return { mood: 'excited', line: `Your ${dish ?? 'lunch'} is on its way! 🛵`, extras: tips };
      if (t.kitchen_stage === 'prepared') return { mood: 'happy', line: 'Packed and nearly out the door 📦', extras: tips };
      if (t.kitchen_stage === 'preparing') return { mood: 'cooking', line: `Smell that? ${chef} is cooking your ${dish ?? 'lunch'} 🍳`, extras: tips };
      return { mood: 'order-confirmed', line: `${dish ?? 'Lunch'} it is! Great choice, ${o.first} 💛`, extras: tips };
    case 'delivered': case 'resolved': return { mood: 'thank-you', line: 'Enjoy your lunch! Tell me how it was later ⭐', extras: tips };
    case 'skipped': return { mood: 'winking', line: 'Day off? No worries, your meal is saved for later 💛', extras: tips };
    case 'unconfirmed': return { mood: 'sad', line: 'We missed today’s pick. No meal was used. See you at the next lunch!', extras: tips };
    case 'cancelled': return { mood: 'sad', line: `${chef}’s kitchen is closed today. The meal’s value is in your Kutti Wallet 💛`, extras: tips };
    default: return { mood: 'happy', line: `Hi ${o.first}!`, extras: tips };
  }
}

export default function Home() {
  const { profile } = useAuth();
  const curtain = useCurtain();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState<number | null>(null);

  const load = useCallback(() => {
    let live = true;
    fetchHome(profile?.default_address_id)
      .then((d) => { if (live) { setError(null); setData(d); setNow(Date.now() + d.offset); } })
      .catch((e) => { if (live) setError(friendlyError(e)); })
      .finally(() => { if (live) setRefreshing(false); });
    return () => { live = false; };
  }, [profile?.default_address_id]);
  useFocusEffect(load);

  useEffect(() => {
    if (onboarding.takeLocationNext()) router.push({ pathname: '/location', params: { ret: 'home', first: '1' } });
  }, []);
  useEffect(() => {   // countdowns tick on the server's clock
    if (!data) return;
    const id = setInterval(() => setNow(Date.now() + data.offset), 20_000);
    return () => clearInterval(id);
  }, [data]);

  const address = data?.addresses.find((a) => a.id === data.addressId);
  const active = (data?.subs ?? []).filter((s) => s.status === 'active');
  const others = (data?.chefs ?? []).filter((c) => !c.my_active);
  const first = profile?.nickname || profile?.name?.split(' ')[0] || '';
  const msLeft = (s: Subscription) => (s.today && now != null ? new Date(s.today.cutoff_at).getTime() - now : 0);
  const dayOf = (s: Subscription) => (s.today ? data?.days[s.today.order_id] ?? null : null);
  const lead = active.find((s) => s.today && ['awaiting_selection', 'pending_chef'].includes(s.today.status)) ?? active[0] ?? null;
  const pick = lead ? pickFor(dayOf(lead), profile) : null;
  const today = data?.settings.today ?? '';
  const weekend = !!today && [0, 6].includes(new Date(today + 'T00:00:00Z').getUTCDay());
  const enjoyed = Object.values(data?.week ?? {}).flat().filter((d) => d.status === 'delivered' || d.status === 'resolved').length;
  // Skip straight from the Today card (same rules as the choose screen: the server keeps the meal and extends the package)
  async function skipToday(orderId: string, s: Subscription) {
    const left = s.max_skips - s.skips_used;
    if (!(await ask('Skip today’s lunch?', `Your meal stays in your package and it runs one weekday longer. ${left - 1} ${left - 1 === 1 ? 'skip' : 'skips'} left after this.`, 'Skip today', 'Keep my lunch'))) return;
    const { error: e } = await supabase.rpc('package_skip', { p_order_id: orderId });
    if (e) { setError(friendlyError(e)); haptic.error(); return; }
    curtain.go(() => load(), { mood: 'winking', line: 'Skipped! Your meal is saved for later 💛' });
  }

  // "How was the food?": only when nothing urgent needs Kutti (choosing, cooking, on the way), and not in the first
  // 45 minutes after a lunch arrives (let them eat first).
  const t = lead?.today;
  const busyToday = !!t && (['awaiting_selection', 'pending_chef'].includes(t.status)
    || (t.status === 'confirmed' && ['preparing', 'prepared', 'out_for_delivery'].includes(t.kitchen_stage ?? '')));
  const asks = data && !busyToday ? reviewQueue(data.recent, today, { nowMs: now ?? undefined, graceMin: 45 }) : [];

  const host = hostFor({ first, sub: lead, day: lead ? dayOf(lead) : null, pick, weekend, hasAddress: !!address, anyChefs: others.length > 0, enjoyed, loading: !data && !error });

  return (
    <TabScene>
    <ScrollView style={{ flex: 1, backgroundColor: C.cream }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingTop: insets.top > 0 ? S.sm : S.lg, paddingBottom: S.xxxl }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={C.tint} />}>
      <View style={{ paddingHorizontal: S.xl, flexDirection: 'row', alignItems: 'flex-end', gap: S.md }}>
        <View style={{ flex: 1 }}>
          <T v="caption" style={{ fontFamily: F.bodyBold, letterSpacing: 0.4 }}>{greeting().replace(',', '')} · {profile?.code}</T>
          <T v="display" numberOfLines={1} accessibilityRole="header">{first}</T>
        </View>
        <Press onPress={() => router.navigate('/kutti' as never)} accessibilityRole="button" accessibilityLabel={`Kutti Wallet ${rupees(data?.wallet ?? 0)}`}
          style={[{ backgroundColor: C.surface, borderRadius: R.pill, paddingHorizontal: 12, minHeight: 40, justifyContent: 'center', alignItems: 'flex-end' }, CONT, SHADOW.e1]}>
          <T v="caption" style={{ fontSize: 10, lineHeight: 12 }}>Kutti Wallet</T>
          <T style={{ fontFamily: F.bodyBold, fontSize: 15, lineHeight: 19, color: C.ink }}>{rupees(data?.wallet ?? 0)}</T>
        </Press>
      </View>

      <Press onPress={() => router.push(data?.addresses.length ? '/addresses' : { pathname: '/location', params: { ret: 'home' } })} scaleTo={0.98} accessibilityRole="button"
        accessibilityLabel={address ? `Delivering to ${LABEL[address.label]}, change` : 'Set delivery location'}
        style={[{ marginHorizontal: S.lg, marginTop: S.md, flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.surface, borderRadius: R.pill, paddingLeft: 6, paddingRight: S.lg, minHeight: 56 }, CONT, SHADOW.e1]}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.aub100, alignItems: 'center', justifyContent: 'center' }}><Icon name="pin" color={C.tint} size={22} /></View>
        <View style={{ flex: 1 }}>
          {address ? (
            <>
              <T v="title" style={{ fontSize: 15 }} numberOfLines={1}>Deliver to {LABEL[address.label]}</T>
              <T v="caption" numberOfLines={1}>{[address.building, placeName(address.formatted_address)].filter(Boolean).join(', ')}</T>
            </>
          ) : <T v="title" color={C.tint}>Set your delivery location</T>}
        </View>
        <Icon name="chevronDown" color={C.muted} size={16} stroke={2.4} />
      </Press>

      <View style={{ paddingHorizontal: S.lg, gap: S.lg, marginTop: S.sm }}>
        {/* Kutti, host of Home: his own card, hat popping out of the top */}
        {asks.length ? <ReviewAsk items={asks} first={first} today={today} onChange={load} />
          : <KuttiHost key={host.line} mood={host.mood} line={host.line} extras={host.extras} />}
        {error ? <Banner tone="bad" title="Couldn’t load" body={error}><Button label="Try again" variant="secondary" onPress={load} style={{ marginTop: S.sm }} /></Banner> : null}
        {!data && !error ? <RowsSkeleton rows={2} /> : null}
        {data && !address ? (
          <View style={[{ backgroundColor: C.surface, borderRadius: R.xl, padding: S.lg, gap: S.md }, CONT, SHADOW.e2]}>
            <T v="title">Where should Kutti bring your lunch?</T>
            <T v="caption">Pin your office or home. You’ll see the home chefs who deliver there.</T>
            <Button label="Pin my delivery location" icon={<Icon name="pin" color={C.white} />} onPress={() => router.push({ pathname: '/location', params: { ret: 'home' } })} />
          </View>
        ) : null}

        <Stagger>
        {active.map((s) => (
          <View key={s.id} style={{ gap: S.md }}>
            {/* your package first (what you have), then today (what to do) */}
            <PackageCard sub={s} days={data?.week?.[s.id] ?? []} today={today} />
            <TodayHero sub={s} msLeft={msLeft(s)} day={dayOf(s)} kuttiPick={s.id === lead?.id ? pick : null} onSkip={(id) => skipToday(id, s)} />
          </View>
        ))}
        </Stagger>

        {/* with a package, Home stays about today: other chefs live on the Kutti tab (one quiet link here) */}
        {data && others.length > 0 && active.length ? (
          <Press onPress={() => router.navigate('/kutti' as never)} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={`${others.length} more home chefs near you, in the Kutti tab`}
            style={[{ flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.surface, borderRadius: R.xl, paddingVertical: S.md, paddingHorizontal: S.lg, marginTop: S.sm }, CONT, SHADOW.e1]}>
            <View style={{ flexDirection: 'row' }}>
              {others.slice(0, 3).map((c, i) => (
                <View key={c.chef.id} style={{ marginLeft: i ? -12 : 0, borderRadius: 22, borderWidth: 2, borderColor: C.surface }}>
                  <Avatar name={c.chef.name} photo={c.chef.photo_url} size={36} />
                </View>
              ))}
            </View>
            <View style={{ flex: 1 }}>
              <T v="title" style={{ fontSize: 16 }}>More home chefs near you</T>
              <T v="caption">{others.length} {others.length === 1 ? 'kitchen' : 'kitchens'} · in the Kutti tab</T>
            </View>
            <Icon name="chevronRight" size={16} color={C.dis} stroke={2.4} />
          </Press>
        ) : null}
        {data && others.length > 0 && !active.length ? (
          <View style={{ gap: S.md }}>
            <View style={[{ gap: 2, backgroundColor: C.surface, borderRadius: R.xl, padding: S.lg }, CONT, SHADOW.e1]}>
              <T style={{ fontFamily: F.display, fontSize: 24, lineHeight: 29, color: C.ink }} accessibilityRole="header">Weekly packages near you</T>
              <T v="caption">Pay once a week. Choose each day’s dish every morning by your chef’s cutoff.</T>
            </View>
            {others.map((c) => <ChefOffer key={c.chef.id} c={c} />)}
          </View>
        ) : null}
      </View>
    </ScrollView>
    </TabScene>
  );
}
