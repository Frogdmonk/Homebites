// Subscribe to a chef's package (spec §22.4): choose how many non-veg days a week (each option is one of the chef's
// plans, with the chef's price) and how many weeks (1–4). Weekly price × weeks; lunches, a shared non-veg pool and
// skips (2 a week) scale with the weeks. One UPI payment; the server prices it again (buy_package) and it starts
// the next weekday after payment.
// One package at a time (any chef): if you already have one, Kutti explains and offers to cancel it first (the
// server enforces it too: one_package_at_a_time).
import { router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '@/components/Chef';
import { Icon } from '@/components/Icon';
import { KuttiBubble } from '@/components/Kutti';
import { ListRow, ListSection } from '@/components/List';
import { Press } from '@/components/Press';
import { Screen, TopBar } from '@/components/Screen';
import { Banner, Button, FoodMark, Segmented, T } from '@/components/ui';
import { getAddresses, getSettings, myPackages, packageChefs, type Address, type PackageChef, type Plan, type PublicSettings, type Subscription } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useCurtain } from '@/lib/curtain';
import { friendlyError } from '@/lib/errors';
import { clock12, dayName, rupees, shortDate, placeName } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { C, CONT, F, R, S, SHADOW } from '@/theme/tokens';

const SKIPS_PER_WEEK = 2;   // the platform default (spec §22.1); the server applies it per week
const optTitle = (p: Plan) => (p.nonveg_meals === 0 ? 'Pure veg' : p.nonveg_meals >= p.meals ? 'Non-veg every day' : `${p.nonveg_meals} non-veg ${p.nonveg_meals === 1 ? 'day' : 'days'} a week`);
const optSub = (p: Plan) => (p.nonveg_meals === 0 ? `${p.meals} veg lunches a week` : p.nonveg_meals >= p.meals ? 'veg any day you like' : `${p.meals - p.nonveg_meals} veg + ${p.nonveg_meals} non-veg${p.veg_flexible ? ' · swap to veg any day' : ''}`);

export default function PackageBuy() {
  const { plan: planId, chef: chefId } = useLocalSearchParams<{ plan: string; chef: string }>();
  const { profile } = useAuth();
  const curtain = useCurtain();
  const [s, setS] = useState<PublicSettings | null>(null);
  const [address, setAddress] = useState<Address | null>(null);
  const [c, setC] = useState<PackageChef | null>(null);
  const [planSel, setPlanSel] = useState<string | null>(planId ?? null);
  const [weeks, setWeeks] = useState(1);
  const [sheet, setSheet] = useState(false);
  const [win, setWin] = useState<string | null>(profile?.preferred_window_start ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [current, setCurrent] = useState<Subscription | null>(null);   // the package you already have (any chef)

  // (re)loads on focus: coming back from cancelling your current package unlocks buying here
  useFocusEffect(useCallback(() => {
    let live = true;
    (async () => {
      const [st, addrs, mine] = await Promise.all([getSettings(), getAddresses(), myPackages().catch(() => [] as Subscription[])]);
      const a = addrs.find((x) => x.id === profile?.default_address_id && x.in_range) ?? addrs.find((x) => x.in_range) ?? null;
      const chefs = a ? await packageChefs(a.id) : [];
      const ch = chefs.find((x) => x.chef.id === chefId) ?? null;
      if (!live) return;
      setS(st); setAddress(a); setC(ch); setCurrent(mine.find((x) => x.status === 'active') ?? null);
      setWin((w) => w ?? st.lunch_windows[0]?.start ?? null);
    })().catch((e) => { if (live) setError(friendlyError(e)); });
    return () => { live = false; };
  }, [chefId, profile?.default_address_id]));

  const options = [...(c?.plans ?? [])].sort((a, b) => a.nonveg_meals - b.nonveg_meals || a.price - b.price);
  const plan = options.find((p) => p.id === planSel) ?? options[0] ?? null;

  async function buy(ev?: GestureResponderEvent) {
    if (!plan || !address) return;
    const from = ev ? { x: ev.nativeEvent.pageX, y: ev.nativeEvent.pageY } : undefined;
    setBusy(true); setError(null);
    const { data, error: e } = await supabase.rpc('buy_package', { p_plan_id: plan.id, p_address_id: address.id, p_window_start: win, p_weeks: weeks });
    setBusy(false);
    if (e) { setError(friendlyError(e)); return; }
    const r = data as { checkout_id: string };
    curtain.go(() => router.replace({ pathname: '/pay/[id]', params: { id: r.checkout_id } }), { mood: 'cooking', line: `Packing your ${weeks === 1 ? 'week' : `${weeks} weeks`}… opening UPI`, from });
  }

  // DEVELOPMENT ONLY: activate without paying (needs supabase/dev-tools.sql); starts today if it's a weekday.
  async function freeTest() {
    if (!plan) return;
    setBusy(true); setError(null);
    const { data, error: e } = await supabase.rpc('dev_subscribe_free', { p_plan_id: plan.id, p_weeks: weeks });
    setBusy(false);
    if (e) { setError(/Could not find the function|PGRST202/i.test(e.message) ? 'Run the latest supabase/dev-tools.sql in Supabase first.' : friendlyError(e)); return; }
    const r = data as { start_date: string };
    curtain.go(() => router.replace('/home' as Href), { mood: 'celebration', line: `Test package active from ${shortDate(r.start_date)} 🧪`, success: true });
  }

  if (!s || (!c && !error)) return <Screen header={<TopBar title="Choose your package" />}><ActivityIndicator color={C.tint} style={{ marginTop: S.xxl }} /></Screen>;
  if (!c || !plan) return <Screen header={<TopBar title="Choose your package" />}><Banner tone="bad" title={error ?? 'This package isn’t available for your address.'} /></Screen>;
  const start = s.order_date;   // the next weekday
  const cutoff = clock12(c.selection_cutoff);
  const total = plan.price * weeks, lunches = plan.meals * weeks, nv = plan.nonveg_meals * weeks, skips = SKIPS_PER_WEEK * weeks;
  const first = c.chef.name.split(' ')[0];

  return (
    <Screen header={<TopBar title="Choose your package" sub={c.chef.kitchen_name} />}
      footer={
        <View style={{ gap: S.xs }}>
          {current ? (
            current.chef.id === c.chef.id
              ? <Button label="Back to my package" onPress={() => router.navigate('/home' as Href)} />
              : <Button label={`Cancel my ${current.chef.kitchen_name} package`} variant="secondary" onPress={() => router.push({ pathname: '/package-cancel', params: { id: current.id } })} />
          ) : (
            <>
              <Button label={c.full ? 'This kitchen is full right now' : `Pay ${rupees(total)} · ${weeks} ${weeks === 1 ? 'week' : 'weeks'}`} onPress={buy} loading={busy} disabled={!address || c.full} />
              {__DEV__ ? <Button label="🧪 Subscribe free (test only)" variant="text" onPress={freeTest} loading={busy} disabled={!address || c.full} /> : null}
            </>
          )}
        </View>
      }>
      {/* one package at a time: Kutti explains before anything else */}
      {current ? (
        <KuttiBubble state="thinking" title="One package at a time 🍱"
          body={current.chef.id === c.chef.id
            ? `You already have a package with ${first}, until ${shortDate(current.end_date)}. You can buy the next one when it ends.`
            : `You have a package with ${current.chef.kitchen_name} until ${shortDate(current.end_date)}. To switch to ${first}, cancel that one first: unused meals go back to your UPI.`} />
      ) : null}

      {/* summary: everything you're buying, updated live */}
      <View style={[{ backgroundColor: C.surface, borderRadius: R.xl, padding: S.xl, gap: S.sm, alignItems: 'center' }, CONT, SHADOW.e2]}>
        <Avatar name={c.chef.name} photo={c.chef.photo_url} size={64} ring />
        <T v="caption" style={{ fontFamily: F.bodyBold }}>{c.chef.kitchen_name}</T>
        <T style={{ fontFamily: F.display, fontSize: 40, lineHeight: 46, color: C.ink }}>{rupees(total)}</T>
        <T v="callout" center color={C.muted}>{weeks > 1 ? `${rupees(plan.price)} a week × ${weeks} weeks · ` : ''}{rupees(Math.round(plan.price / plan.meals))} a lunch · delivery included</T>
        <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.surface2, borderRadius: R.pill, paddingHorizontal: S.md, paddingVertical: 8, marginTop: S.xs }, CONT]}
          accessible accessibilityLabel={`${lunches} lunches, ${nv ? `${nv} non-veg` : 'all veg'}, ${skips} skips`}>
          <T style={{ fontFamily: F.bodyBold, fontSize: 14, color: C.ink }}>🍱 {lunches} lunches</T>
          <T v="caption">·</T>
          <T style={{ fontFamily: F.bodyBold, fontSize: 14, color: nv ? C.nv : C.vegText }}>{nv ? `🍗 ${nv} non-veg` : '🌱 all veg'}</T>
          <T v="caption">·</T>
          <T style={{ fontFamily: F.bodyBold, fontSize: 14, color: C.ink }}>⏭ {skips} skips</T>
        </View>
      </View>

      {/* 1 · your package (a dropdown; Pure veg first) */}
      <View style={{ gap: S.sm }}>
        <T v="caption" style={{ marginLeft: S.lg, fontFamily: F.bodyBold }} accessibilityRole="header">1 · Your package</T>
        <Press onPress={() => { haptic.tap(); setSheet(true); }} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={`Package: ${optTitle(plan)}, ${rupees(plan.price)} a week. Tap to change.`}
          style={[{ flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.surface, borderRadius: R.lg, paddingHorizontal: S.lg, minHeight: 72, borderWidth: 2, borderColor: C.tint }, CONT, SHADOW.e1]}>
          <FoodMark kind={plan.nonveg_meals ? 'non_veg' : 'veg'} size={18} />
          <View style={{ flex: 1 }}>
            <T v="title" numberOfLines={1}>{plan.name}</T>
            <T v="caption" numberOfLines={1}>{optTitle(plan)} · {rupees(plan.price)}/week</T>
          </View>
          {options.length > 1 ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><T style={{ fontFamily: F.bodyBold, fontSize: 14, color: C.tint }}>Change</T><Icon name="chevronDown" size={16} color={C.tint} stroke={2.6} /></View> : null}
        </Press>
      </View>

      {/* 2 · weeks */}
      <View style={{ gap: S.sm }}>
        <T v="caption" style={{ marginLeft: S.lg, fontFamily: F.bodyBold }} accessibilityRole="header">2 · For how many weeks?</T>
        <Segmented options={[1, 2, 3, 4].map((w) => ({ value: String(w), label: w === 1 ? '1 week' : `${w} weeks` }))} value={String(weeks)} onChange={(v) => { haptic.select(); setWeeks(Number(v)); }} />
      </View>

      <ListSection header="What you get">
        <ListRow icon="clock" title={`Starts ${dayName(start)}, ${shortDate(start)}`} subtitle={`${lunches} weekday lunches from ${first} (${weeks === 1 ? '1 week' : `${weeks} weeks`})`} />
        <ListRow icon="star" title={nv === 0 ? 'Pure veg' : `${nv} non-veg ${weeks > 1 ? `across ${weeks} weeks` : 'this week'}`}
          subtitle={nv === 0 ? 'Veg every day.' : `${plan.veg_flexible ? 'Use them on any days you like; veg any other day.' : `Up to ${(plan.meals - plan.nonveg_meals) * weeks} veg and ${nv} non-veg days.`}`} />
        <ListRow icon="bell" title="Today’s menu, every weekday morning" subtitle={`You get a message when ${first} posts it. Choose by ${cutoff}; reminders at 8:00 and 9:30.`} />
        <ListRow icon="refresh" title={`Skip up to ${skips} days`} subtitle="Your meal stays in the package and it runs a day longer." />
        <ListRow icon="gift" title="Add-ons any day" subtitle={c.addons.length ? c.addons.map((a) => `${a.name} ${rupees(a.price)}`).join(' · ') : 'If your chef offers them.'} />
      </ListSection>

      <ListSection header="Lunch time">
        <View style={{ padding: S.md, backgroundColor: C.surface }}>
          <Segmented options={s.lunch_windows.map((w) => ({ value: w.start, label: w.label }))} value={win} onChange={setWin} />
        </View>
      </ListSection>
      <ListSection header="Deliver to">
        <ListRow icon="pin" title={address ? [address.building, placeName(address.formatted_address)].filter(Boolean).join(', ') : 'Add an address'} onPress={() => router.push('/addresses')} />
      </ListSection>

      <KuttiBubble state="winking" title="Good to know" body="Packages can’t be cancelled, but meals you don’t use stay yours for 2 weeks after the package ends. If your chef can’t deliver, the meal’s value goes to your Kutti Wallet." />
      {error ? <Banner tone="bad" title={error} /> : null}
      <PackageSheet open={sheet} options={options} selected={plan.id} onClose={() => setSheet(false)} onPick={(id) => { haptic.select(); setPlanSel(id); setSheet(false); }} />
    </Screen>
  );
}

/** iOS-style bottom sheet listing the chef's packages, Pure veg first. */
function PackageSheet({ open, options, selected, onClose, onPick }: { open: boolean; options: Plan[]; selected: string; onClose: () => void; onPick: (id: string) => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(42,26,43,0.35)' }]} onPress={onClose} accessibilityLabel="Close" />
      <View style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: C.cream, borderTopLeftRadius: R.xl, borderTopRightRadius: R.xl, paddingTop: S.sm, paddingHorizontal: S.lg, paddingBottom: insets.bottom + S.lg, gap: S.md }, CONT, SHADOW.e3]}>
        <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: C.fillStrong }} />
        <T v="h2" center>Choose your package</T>
        <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, overflow: 'hidden' }, CONT, SHADOW.e1]}>
          {options.map((p, i) => {
            const on = p.id === selected;
            return (
              <Press key={p.id} onPress={() => onPick(p.id)} scaleTo={0.99} accessibilityRole="radio" accessibilityState={{ selected: on }}
                accessibilityLabel={`${p.name}, ${optTitle(p)}, ${rupees(p.price)} a week`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingHorizontal: S.lg, minHeight: 68, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: C.separator, backgroundColor: on ? C.aub100 : C.surface }}>
                <FoodMark kind={p.nonveg_meals ? 'non_veg' : 'veg'} size={16} />
                <View style={{ flex: 1, paddingVertical: S.sm }}>
                  <T v="title" style={{ fontSize: 16 }} numberOfLines={1}>{p.name}</T>
                  <T v="caption" style={{ fontSize: 12 }} numberOfLines={1}>{optSub(p)}</T>
                </View>
                <T style={{ fontFamily: F.bodyBold, fontSize: 15, color: C.tint }}>{rupees(p.price)}<T v="caption" style={{ fontSize: 12 }}>/wk</T></T>
                <View style={{ width: 24, alignItems: 'center' }}>{on ? <Icon name="check" size={18} color={C.tint} stroke={3} /> : null}</View>
              </Press>
            );
          })}
        </View>
        <T v="caption" center>Prices are set by the chef, per week. Choose 1–4 weeks next.</T>
      </View>
    </Modal>
  );
}
