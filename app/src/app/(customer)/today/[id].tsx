// Today's lunch (spec §22): one job — pick a dish and confirm. Large title + live countdown, compact allowance pills,
// an All / Veg / Non-veg filter, big photo cards (tap anywhere to select; locked cards say why), add-ons only once a
// dish is picked, and a sticky bottom bar in the thumb zone with the choice + Confirm. Skip is a quiet secondary
// action. After the cutoff the screen shows the confirmed meal with its progress. Every rule runs on the server.
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, View, type GestureResponderEvent } from 'react-native';
import { DishImage, QtyStepper } from '@/components/Dish';
import { Icon } from '@/components/Icon';
import { KuttiFace } from '@/components/Kutti';
import { StageTracker, timeLeft } from '@/components/Package';
import { Press } from '@/components/Press';
import { Screen, TopBar } from '@/components/Screen';
import { Banner, Button, Chip, FoodMark, Segmented, T } from '@/components/ui';
import { packageDay, type DayItem, type PackageDay } from '@/lib/api';
import { ask } from '@/lib/confirm';
import { useCurtain } from '@/lib/curtain';
import { friendlyError } from '@/lib/errors';
import { dayName, rupees, shortDate } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { C, CONT, F, R, S, SHADOW } from '@/theme/tokens';

const ist = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
type Filter = 'all' | 'veg' | 'non_veg';

export default function TodayChoice() {
  const { id, pick: pre } = useLocalSearchParams<{ id: string; pick?: string }>();
  const curtain = useCurtain();
  const [d, setD] = useState<PackageDay | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [filter, setFilter] = useState<Filter>('all');
  const [contact, setContact] = useState<{ chef_phone: string; chef_name: string } | null>(null);
  const [busy, setBusy] = useState<'confirm' | 'skip' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState<number | null>(null);

  const load = useCallback(() => {
    let live = true;
    Promise.all([packageDay(id), supabase.rpc('package_day_contact', { p_order_id: id })]).then(([x, c]) => {
      if (!live) return;
      setD(x); setContact((c.data as { chef_phone: string; chef_name: string } | null) ?? null);
      const wanted = pre && x.items.some((i) => i.id === pre && !i.sold_out && i.left !== 0) ? pre : null;
      setPick((p) => p ?? wanted ?? x.order.menu_item_id);
      setQty(Object.fromEntries(x.order.addons.map((a) => [a.addon_id, a.quantity])));
      setNow(new Date(x.server_now).getTime());
    }).catch((e) => { if (live) setError(friendlyError(e)); });
    return () => { live = false; };
  }, [id, pre]);
  useFocusEffect(load);
  useEffect(() => {   // countdown on the server's clock
    if (!d) return;
    const offset = new Date(d.server_now).getTime() - Date.now();
    const t = setInterval(() => setNow(Date.now() + offset), 15_000);
    return () => clearInterval(t);
  }, [d]);

  if (!d) return <Screen header={<TopBar title="Today’s lunch" />}>{error ? <Banner tone="bad" title={error} /> : <ActivityIndicator color={C.tint} style={{ marginTop: S.xxl }} />}</Screen>;

  const msLeft = now != null ? new Date(d.cutoff_at).getTime() - now : 0;
  const editable = msLeft > 0 && ['awaiting_selection', 'pending_chef', 'confirmed', 'skipped'].includes(d.order.status);
  const current = d.items.find((i) => i.id === d.order.menu_item_id) ?? null;
  const held = d.order.status === 'confirmed';
  const nvLeft = d.usage.nv_remaining + (held && current?.dish.category === 'non_veg' ? 1 : 0);
  const vegLeft = d.usage.veg_flexible ? Infinity : d.usage.veg_remaining + (held && current?.dish.category === 'veg' ? 1 : 0);
  const chosen = d.items.find((i) => i.id === pick) ?? null;
  const addonTotal = d.addon_menu.reduce((a, x) => a + (qty[x.id] ?? 0) * x.price, 0);
  const walletAvail = d.wallet + (d.order.addons_status === 'paid' ? d.order.addons_total - d.order.addons_upi_due : 0);
  const fromWallet = Math.min(walletAvail, addonTotal), upi = addonTotal - fromWallet;
  const skipsLeft = d.subscription.max_skips - d.subscription.skips_used + (d.order.status === 'skipped' ? 1 : 0);
  const sameAddons = d.order.addons.length === Object.values(qty).filter((n) => n > 0).length && d.order.addons.every((a) => qty[a.addon_id] === a.quantity);
  const unchanged = held && pick === d.order.menu_item_id && sameAddons;
  const counts = { veg: d.items.filter((i) => i.dish.category === 'veg').length, non_veg: d.items.filter((i) => i.dish.category === 'non_veg').length };
  const shown = d.items.filter((i) => filter === 'all' || i.dish.category === filter);
  const lockReason = (it: DayItem): string | null =>
    it.sold_out || it.left === 0 ? 'Sold out'
    : it.id !== d.order.menu_item_id && it.dish.category === 'non_veg' && nvLeft <= 0 ? 'Non-veg used up this package'
    : it.id !== d.order.menu_item_id && it.dish.category === 'veg' && vegLeft <= 0 ? 'Veg days used up'
    : null;

  async function confirm(ev?: GestureResponderEvent) {
    if (!pick) return;
    const from = ev ? { x: ev.nativeEvent.pageX, y: ev.nativeEvent.pageY } : undefined;
    setBusy('confirm'); setError(null);
    const addons = d!.addon_menu.filter((a) => (qty[a.id] ?? 0) > 0).map((a) => ({ addon_id: a.id, quantity: qty[a.id] }));
    const { data, error: e } = await supabase.rpc('package_choose', { p_order_id: id, p_menu_item_id: pick, p_addons: addons });
    setBusy(null);
    if (e) { setError(friendlyError(e)); haptic.error(); load(); return; }
    const r = data as { upi_due: number; checkout_id: string | null };
    if (r.upi_due > 0 && r.checkout_id) {
      curtain.go(() => router.replace({ pathname: '/pay/[id]', params: { id: r.checkout_id! } }), { mood: 'happy', line: `Lunch confirmed! Paying ${rupees(r.upi_due)} for add-ons`, from });
    } else {
      curtain.go(() => router.back(), { mood: 'order-confirmed', line: `${chosen?.dish.name ?? 'Lunch'} it is! 🍱`, from, success: true });
    }
  }
  async function skip() {
    if (!(await ask('Skip today’s lunch?', `Your meal stays in your package and it runs one weekday longer. ${skipsLeft - 1} ${skipsLeft - 1 === 1 ? 'skip' : 'skips'} left after this.`, 'Skip today', 'Keep my lunch'))) return;
    setBusy('skip'); setError(null);
    const { error: e } = await supabase.rpc('package_skip', { p_order_id: id });
    setBusy(null);
    if (e) { setError(friendlyError(e)); haptic.error(); return; }
    curtain.go(() => router.back(), { mood: 'winking', line: 'Skipped! Your meal is saved for later 💛' });
  }

  const sub = `${dayName(d.order.date)}, ${shortDate(d.order.date)} · ${d.subscription.chef.kitchen_name}`;

  // ---------- after the cutoff (or nothing left to change): the day's outcome ----------
  if (!editable) {
    const st = d.order.status;
    return (
      <Screen header={<TopBar title="Today’s lunch" sub={sub} />}>
        {st === 'confirmed' || st === 'delivered' || st === 'resolved' || st === 'delivery_issue' ? (
          <View style={[{ backgroundColor: C.surface, borderRadius: R.xl, overflow: 'hidden' }, CONT, SHADOW.e2]}>
            <DishImage photo={current?.dish.photo_url} category={current?.dish.category ?? 'veg'} height={200} />
            <View style={{ padding: S.lg, gap: S.md }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {current ? <FoodMark kind={current.dish.category} size={15} /> : null}
                <T style={{ fontFamily: F.display, fontSize: 24, lineHeight: 29, color: C.ink, flex: 1 }}>{current?.dish.name ?? 'Your lunch'}</T>
              </View>
              {current?.dish.sides ? <T v="caption">{current.dish.sides}</T> : null}
              <StageTracker status={st} stage={null} />
            </View>
          </View>
        ) : (
          <View style={[{ backgroundColor: C.surface, borderRadius: R.xl, padding: S.xl, alignItems: 'center', gap: S.sm }, CONT, SHADOW.e1]}>
            <KuttiFace state={st === 'skipped' ? 'winking' : 'thinking'} size={72} live />
            <T v="title" center>{st === 'skipped' ? 'Skipped today' : st === 'unconfirmed' ? 'Not chosen today' : 'Choices are closed'}</T>
            <T v="caption" center>{st === 'skipped' ? 'Your meal stays in your package.' : 'No meal was used. Call your chef if you still need lunch today.'}</T>
          </View>
        )}
        {contact ? (
          <View style={{ flexDirection: 'row', gap: S.sm }}>
            <Button label={`Call ${contact.chef_name.split(' ')[0]}`} variant="secondary" full={false} style={{ flex: 1 }} icon={<Icon name="phone" size={18} color={C.tint} />} onPress={() => Linking.openURL(`tel:+${contact.chef_phone}`)} />
            <Button label="WhatsApp" variant="secondary" full={false} style={{ flex: 1 }} icon={<Icon name="chat" size={18} color={C.tint} />}
              onPress={() => Linking.openURL(`https://wa.me/${contact.chef_phone}?text=${encodeURIComponent('Hi! About today’s lunch from HomeBite: ')}`)} />
          </View>
        ) : null}
      </Screen>
    );
  }

  // ---------- choosing ----------
  return (
    <Screen header={<TopBar title="What’s for lunch?" large />}
      footer={
        <View style={{ gap: S.sm }}>
          {chosen ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
              <DishImage photo={chosen.dish.photo_url} category={chosen.dish.category} height={44} radius={12} style={{ width: 44 }} />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <FoodMark kind={chosen.dish.category} size={12} />
                  <T v="title" numberOfLines={1} style={{ flex: 1, fontSize: 16 }}>{chosen.dish.name}</T>
                </View>
                <T v="caption" numberOfLines={1}>{addonTotal ? `+ add-ons ${rupees(addonTotal)}${upi ? ` (${rupees(upi)} by UPI)` : ' from Kutti Wallet'}` : 'Included in your package'}</T>
              </View>
            </View>
          ) : <T v="caption" center>Tap a dish to choose it</T>}
          <Button label={unchanged ? 'Confirmed ✓' : held ? 'Update my lunch' : 'Confirm lunch'} onPress={confirm} loading={busy === 'confirm'} disabled={!pick || unchanged} />
          {skipsLeft > 0 && d.order.status !== 'skipped'
            ? <Button label={`Skip today · meal saved (${skipsLeft} left)`} variant="text" onPress={skip} loading={busy === 'skip'} />
            : null}
        </View>
      }>
      {/* when + what's left */}
      <View style={{ gap: S.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
          <KuttiFace state={chosen ? (chosen.dish.category === 'non_veg' ? 'excited' : 'happy') : 'thinking'} size={36} />
          <T v="caption" style={{ flex: 1 }} numberOfLines={2}>{sub}</T>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Chip label={`Choose by ${ist(d.cutoff_at)} · ${timeLeft(msLeft)}`} tone={msLeft > 3_600_000 ? 'calm' : 'warn'} icon={<Icon name="clock" size={13} color={msLeft > 3_600_000 ? C.tint : C.warn} />} />
          <Chip label={`${d.usage.remaining + (held ? 1 : 0)} meals left`} tone="muted" />
          {d.subscription.nonveg_meals > 0 ? <Chip label={`Non-veg ${Math.max(0, nvLeft)} left`} tone="muted" /> : null}
          {!d.usage.veg_flexible ? <Chip label={`Veg ${Math.max(0, vegLeft)} left`} tone="muted" /> : null}
        </View>
      </View>

      {d.items.length === 0 ? <Banner tone="warn" title="Your chef hasn’t posted today’s menu yet" body="You’ll get a message the moment it’s ready." /> : null}
      {counts.veg > 0 && counts.non_veg > 0 ? (
        <Segmented options={[{ value: 'all', label: `All ${d.items.length}` }, { value: 'veg', label: `🟢 Veg ${counts.veg}` }, { value: 'non_veg', label: `🟤 Non-veg ${counts.non_veg}` }]}
          value={filter} onChange={(v) => { haptic.select(); setFilter(v as Filter); }} />
      ) : null}

      {shown.map((it) => <DishCard key={it.id} it={it} on={it.id === pick} lock={lockReason(it)} onPick={() => { haptic.select(); setPick(it.id); }} />)}

      {chosen && d.addon_menu.length > 0 ? (
        <View style={{ gap: 6 }}>
          <T v="caption" style={{ marginLeft: S.lg, fontFamily: F.bodyBold }} accessibilityRole="header">Add to your lunch · extra</T>
          <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, overflow: 'hidden' }, CONT, SHADOW.e1]}>
            {d.addon_menu.map((a, i) => (
              <View key={a.id} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingHorizontal: S.lg, paddingVertical: S.md, borderTopWidth: i ? 0.5 : 0, borderTopColor: C.separator }}>
                {a.photo_url ? <DishImage photo={a.photo_url} category="veg" height={44} radius={10} style={{ width: 44 }} /> : null}
                <View style={{ flex: 1 }}>
                  <T v="title" style={{ fontSize: 16 }}>{a.name}</T>
                  <T v="caption">{rupees(a.price)}{a.description ? ` · ${a.description}` : ''}</T>
                </View>
                <QtyStepper compact qty={qty[a.id] ?? 0} max={a.max_qty} label={a.name} onChange={(n) => setQty((q) => ({ ...q, [a.id]: Math.max(0, Math.min(n, a.max_qty)) }))} />
              </View>
            ))}
          </View>
          <T v="caption" style={{ marginHorizontal: S.lg }}>Paid from Kutti Wallet first ({rupees(d.wallet)}), then UPI. Your lunch itself is already paid.</T>
        </View>
      ) : null}
      {error ? <Banner tone="bad" title={error} /> : null}
    </Screen>
  );
}

/** One dish: big photo, clear veg/non-veg mark, tap anywhere to choose; locked dishes say why. */
function DishCard({ it, on, lock, onPick }: { it: DayItem; on: boolean; lock: string | null; onPick: () => void }) {
  const nv = it.dish.category === 'non_veg';
  return (
    <Press onPress={lock ? undefined : onPick} disabled={!!lock} scaleTo={0.985}
      accessibilityRole="radio" accessibilityState={{ selected: on, disabled: !!lock }} accessibilityLabel={`${it.dish.name}, ${nv ? 'non-veg' : 'veg'}${lock ? `, ${lock}` : ''}`}
      style={[{ backgroundColor: C.surface, borderRadius: R.xl, overflow: 'hidden', borderWidth: 2.5, borderColor: on ? C.tint : 'transparent' }, CONT, on ? SHADOW.e3 : SHADOW.e1]}>
      <View>
        <DishImage photo={it.dish.photo_url} category={it.dish.category} height={176} />
        {lock ? <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(255,248,236,0.62)' }} /> : null}
        <View style={{ position: 'absolute', top: S.md, left: S.md, right: S.md, flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
          {it.is_special ? <Chip label="⭐ Chef’s special" tone="glass" /> : null}
          {!lock && it.left != null && it.left <= 3 ? <Chip label={`Only ${it.left} left`} tone="warn" /> : null}
          <View style={{ marginLeft: 'auto', width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
            backgroundColor: on ? C.aub : 'rgba(255,255,255,0.92)', borderWidth: on ? 0 : 2, borderColor: C.fillStrong }}>
            {on ? <Icon name="check" size={17} color={C.white} stroke={3} /> : null}
          </View>
        </View>
        {lock ? (
          <View style={{ position: 'absolute', left: S.md, bottom: S.md }}><Chip label={lock} tone={lock === 'Sold out' ? 'bad' : 'muted'} /></View>
        ) : null}
      </View>
      <View style={{ padding: S.lg, gap: 4, opacity: lock ? 0.6 : 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
          <FoodMark kind={it.dish.category} size={15} />
          <T v="caption" style={{ fontFamily: F.bodyBold }} color={nv ? C.nv : C.vegText}>{nv ? `Non-veg · ${it.dish.dish_type === 'egg' ? 'Egg' : it.dish.dish_type === 'fish' ? 'Fish' : 'Chicken'}` : 'Veg'}</T>
          <T v="caption" style={{ marginLeft: 'auto' }}>{it.rating ? `★ ${Number(it.rating).toFixed(1)}` : ''}{it.dish.kcal_approx ? `${it.rating ? ' · ' : ''}~${it.dish.kcal_approx} kcal` : ''}</T>
        </View>
        <T style={{ fontFamily: F.display, fontSize: 21, lineHeight: 26, color: C.ink }}>{it.dish.name}</T>
        {it.dish.sides ? <T v="caption" style={{ fontSize: 14, lineHeight: 19 }}>{it.dish.sides}</T> : null}
        <Press onPress={() => router.push({ pathname: '/dish/[id]', params: { id: it.id } })} accessibilityRole="button" accessibilityLabel={`Details and reviews for ${it.dish.name}`}
          style={{ alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center', marginTop: 2 }}>
          <T style={{ fontFamily: F.bodyBold, fontSize: 14, color: C.tint }}>Details & reviews{it.reviews ? ` (${it.reviews})` : ''}</T>
        </Press>
      </View>
    </Press>
  );
}
