// Chef · Today's menu (spec §22.3): one job — post today's menu in seconds. A status card (who's waiting, the
// cutoff, or how many chose), "Same as last time" in one tap, dishes grouped Veg / Non-veg as big tap-to-select
// rows, smart hints, and Post in the navigation bar and at the end. Once posted: per dish "N chose", sold out and
// a daily limit, inline. Dishes, plans and add-ons are managed in the Library.
import { router, useFocusEffect } from 'expo-router';
import { Fragment, useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { DishImage } from '@/components/Dish';
import { Icon } from '@/components/Icon';
import { KuttiBubble, KuttiFace } from '@/components/Kutti';
import { ListRow, ListSection } from '@/components/List';
import { TabScene } from '@/components/Motion';
import { timeLeft } from '@/components/Package';
import { Press } from '@/components/Press';
import { TopBar } from '@/components/Screen';
import { RowsSkeleton } from '@/components/Skeleton';
import { Banner, Button, Chip, FoodMark, T } from '@/components/ui';
import { getSettings, type PublicSettings } from '@/lib/api';
import { chefDishes, chefMe, chefMenu, chefSubscribers, isWeekday, lastMenu, nextWeekday, packageBoard, type Board, type ChefDish, type ChefMenuDay } from '@/lib/chef';
import { ask } from '@/lib/confirm';
import { useCurtain } from '@/lib/curtain';
import { friendlyError } from '@/lib/errors';
import { dayName } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { C, CONT, F, R, S, SHADOW } from '@/theme/tokens';

type Pick = Record<string, { special: boolean }>;   // dish id → on today's menu
type Data = { s: PublicSettings; dishes: ChefDish[]; menu: ChefMenuDay | null; board: Board | null; waiting: number; nvWanted: number;
  last: { date: string; items: { dish_id: string; is_special: boolean }[] } | null };
const ist = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

export default function TodaysMenu() {
  const curtain = useCurtain();
  const [data, setData] = useState<Data | null>(null);
  const [pick, setPick] = useState<Pick>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    let live = true;
    (async () => {
      const [s, me, dishes, subs] = await Promise.all([getSettings(), chefMe(), chefDishes(), chefSubscribers()]);
      const weekday = isWeekday(s.today);
      const [menu, board, last] = await Promise.all([
        weekday ? chefMenu(s.today) : Promise.resolve(null), weekday ? packageBoard(s.today) : Promise.resolve(null), lastMenu(me.id, s.today),
      ]);
      const active = subs.filter((x) => x.status === 'active' && x.start_date <= s.today && x.remaining > 0);
      if (!live) return;
      setData({ s, dishes, menu, board, last, waiting: active.length, nvWanted: active.filter((x) => x.nv_remaining > 0).length });
      setPick(Object.fromEntries((menu?.items ?? []).map((i) => [i.dish_id, { special: i.is_special }])));
      setError(null);
    })().catch((e) => { if (live) setError(friendlyError(e)); }).finally(() => { if (live) setRefreshing(false); });
    return () => { live = false; };
  }, []);
  useFocusEffect(load);

  const s = data?.s;
  const menu = data?.menu ?? null;
  const active = (data?.dishes ?? []).filter((d) => d.is_active);
  const chosen = active.filter((d) => pick[d.id]);
  const nowMs = s ? new Date(s.server_now).getTime() : 0;
  const closed = !!menu && new Date(menu.cutoff_at).getTime() <= nowMs;
  const posted = !!menu?.published;
  const sameAsPosted = posted && chosen.length === menu!.items.length && menu!.items.every((i) => pick[i.dish_id] && pick[i.dish_id].special === i.is_special);
  const canPost = !!menu && !menu.closed && !closed && chosen.length > 0 && !sameAsPosted;
  const veg = active.filter((d) => d.category === 'veg'), nonVeg = active.filter((d) => d.category === 'non_veg');
  const nVeg = chosen.filter((d) => d.category === 'veg').length, nNv = chosen.length - nVeg;

  const toggle = (id: string) => { haptic.select(); setPick((p) => { const n = { ...p }; if (n[id]) delete n[id]; else n[id] = { special: false }; return n; }); };
  const special = (id: string) => { haptic.select(); setPick((p) => ({ ...p, [id]: { special: !p[id]?.special } })); };
  function sameAsLast() {
    if (!data?.last) return;
    haptic.success();
    setPick(Object.fromEntries(data.last.items.filter((i) => active.some((d) => d.id === i.dish_id)).map((i) => [i.dish_id, { special: i.is_special }])));
  }

  async function post() {
    if (!s || !canPost) return;
    const ok = await ask(posted ? 'Update today’s menu?' : 'Post today’s menu?',
      posted ? 'Anyone whose dish you took off is asked to choose again. No meal is used.'
        : `${data!.waiting} ${data!.waiting === 1 ? 'subscriber gets' : 'subscribers get'} a message now and choose by ${ist(menu!.cutoff_at)}.`,
      posted ? 'Update' : 'Post menu', 'Not yet');
    if (!ok) return;
    setBusy(true); setError(null);
    const { data: r, error: e } = await supabase.rpc('chef_publish_menu', { p_date: s.today, p_items: chosen.map((d) => ({ dish_id: d.id, is_special: pick[d.id].special })) });
    setBusy(false);
    if (e) { setError(friendlyError(e)); haptic.error(); return; }
    const res = r as { first_publish: boolean; orders_reset: number };
    curtain.go(() => load(), {
      mood: 'celebration', success: true,
      line: res.first_publish ? 'Menu posted! Your subscribers were told 🎉' : `Menu updated${res.orders_reset ? ` · ${res.orders_reset} asked to choose again` : ''}`,
    });
  }

  async function setItem(itemId: string, patch: { p_sold_out?: boolean; p_capacity?: number; p_clear_capacity?: boolean }, taken = 0) {
    if (patch.p_sold_out && taken > 0 && !(await ask('Mark as sold out?', `${taken} ${taken === 1 ? 'customer chose' : 'customers chose'} this. They’ll be asked to choose again; no meal is used.`, 'Sold out', 'Cancel', true))) return;
    haptic.select();
    const { error: e } = await supabase.rpc('chef_set_menu_item', { p_menu_item_id: itemId, ...patch });
    if (e) { setError(friendlyError(e)); haptic.error(); return; }
    load();
  }

  return (
    <TabScene>
    <TopBar title="Today’s menu" large right={canPost ? (
      <Press onPress={post} disabled={busy} accessibilityRole="button" accessibilityLabel={posted ? 'Update menu' : 'Post menu'}
        style={[{ minHeight: 34, paddingHorizontal: 14, borderRadius: R.pill, backgroundColor: C.aub, justifyContent: 'center' }, CONT]}>
        <T style={{ fontFamily: F.bodyBold, fontSize: 15, color: C.white }}>{busy ? '…' : posted ? 'Update' : 'Post'}</T>
      </Press>
    ) : undefined} />
    <ScrollView style={{ flex: 1, backgroundColor: C.cream }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingTop: S.sm, paddingHorizontal: S.lg, paddingBottom: S.xxxl, gap: S.lg }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={C.tint} />}>
      {!data && !error ? <RowsSkeleton rows={3} /> : null}
      {error ? <Banner tone="bad" title={error} /> : null}

      {data && active.length === 0 ? (
        <KuttiBubble state="cooking" title="Let’s add your first dish!" body="A good photo, a clear name and what’s in the box. Add a few once, then post them any day in two taps.">
          <Button label="Add a dish" icon={<Icon name="plus" color={C.white} />} onPress={() => router.push('/dish-edit')} style={{ marginTop: S.md }} />
        </KuttiBubble>
      ) : null}

      {data && s && active.length > 0 && !isWeekday(s.today) ? (
        <KuttiBubble state="winking" title="No lunches today" body={`Enjoy your weekend! On ${dayName(nextWeekday(s.today))} morning, post that day’s menu here; subscribers are told the moment you post.`} />
      ) : null}
      {menu?.closed ? <Banner tone="warn" title="Your kitchen is closed today" body="Nothing to post. Subscribers keep their meals." /> : null}

      {/* status */}
      {data && menu && !menu.closed && active.length > 0 ? <Status menu={menu} board={data.board} waiting={data.waiting} nowMs={nowMs} closed={closed} /> : null}

      {data && menu && !menu.closed && !closed && active.length > 0 ? (
        <>
          {/* quick start */}
          {!posted && data.last && !sameAsLastNow(pick, data.last) ? (
            <Press onPress={sameAsLast} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={`Same menu as ${dayName(data.last.date)}`}
              style={[{ flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.surface, borderRadius: R.lg, padding: S.md, paddingRight: S.lg }, CONT, SHADOW.e1]}>
              <View style={[{ width: 44, height: 44, borderRadius: 12, backgroundColor: C.tur100, alignItems: 'center', justifyContent: 'center' }, CONT]}><Icon name="refresh" size={20} color={C.ink} stroke={2.4} /></View>
              <View style={{ flex: 1 }}>
                <T v="title" style={{ fontSize: 16 }}>Same as {dayName(data.last.date)}</T>
                <T v="caption" numberOfLines={1}>{data.last.items.map((i) => data.dishes.find((d) => d.id === i.dish_id)?.name).filter(Boolean).join(' · ')}</T>
              </View>
              <Icon name="chevronRight" size={16} color={C.dis} stroke={2.4} />
            </Press>
          ) : null}

          {/* hints */}
          {chosen.length > 0 && nVeg === 0 ? <Banner tone="warn" title="Add a veg dish" body="Everyone can choose veg, and veg-only subscribers need one." /> : null}
          {chosen.length > 0 && nNv === 0 && data.nvWanted > 0 && nonVeg.length > 0
            ? <Banner tone="warn" title="No non-veg today?" body={`${data.nvWanted} ${data.nvWanted === 1 ? 'subscriber has' : 'subscribers have'} non-veg left this week. That’s fine if planned.`} /> : null}

          <Section title="Veg" mark="veg" dishes={veg} pick={pick} menu={menu} onToggle={toggle} onSpecial={special} onItem={setItem} />
          <Section title="Non-veg" mark="non_veg" dishes={nonVeg} pick={pick} menu={menu} onToggle={toggle} onSpecial={special} onItem={setItem} />

          <Button label={sameAsPosted ? 'Posted ✓' : posted ? `Update menu · ${nVeg} veg · ${nNv} non-veg` : chosen.length ? `Post menu · ${nVeg} veg · ${nNv} non-veg` : 'Pick dishes to post'}
            onPress={post} loading={busy} disabled={!canPost} />
          <T v="caption" center>{posted ? 'Taking a dish off asks anyone who chose it to choose again.' : `Subscribers are told the moment you post, and choose by ${ist(menu.cutoff_at)}.`}</T>
        </>
      ) : null}

      {data ? (
        <ListSection>
          <ListRow icon="receipt" title="Package prices" subtitle="Pure veg to 5 non-veg days: what each costs a week" onPress={() => router.push('/pricing')} />
          <ListRow icon="star" title="Library" subtitle="Dishes, weekly plans and add-ons" onPress={() => router.push('/library')} />
          <ListRow icon="plus" title="Add a new dish" onPress={() => router.push('/dish-edit')} />
        </ListSection>
      ) : null}
    </ScrollView>
    </TabScene>
  );
}

const sameAsLastNow = (pick: Pick, last: { items: { dish_id: string }[] }) =>
  Object.keys(pick).length === last.items.length && last.items.every((i) => pick[i.dish_id]);

/** Who's waiting before posting; how many chose after; a calm line after the cutoff. */
function Status({ menu, board, waiting, nowMs, closed }: { menu: ChefMenuDay; board: Board | null; waiting: number; nowMs: number; closed: boolean }) {
  const left = new Date(menu.cutoff_at).getTime() - nowMs;
  if (!menu.published) {
    return (
      <View style={[{ backgroundColor: C.surface, borderRadius: R.xl, padding: S.lg, flexDirection: 'row', gap: S.md, alignItems: 'center' }, CONT, SHADOW.e2]}>
        <KuttiFace state={closed ? 'sad' : 'cooking'} size={60} live />
        <View style={{ flex: 1, gap: 2 }}>
          <T style={{ fontFamily: F.display, fontSize: 21, lineHeight: 26, color: C.ink }}>{closed ? 'Too late for today' : 'What’s cooking today?'}</T>
          <T v="caption">{closed ? `Choices closed at ${ist(menu.cutoff_at)}. Post the next menu on the next weekday morning.` : `${waiting} ${waiting === 1 ? 'subscriber is' : 'subscribers are'} waiting · choices close ${ist(menu.cutoff_at)} (${timeLeft(left)})`}</T>
        </View>
      </View>
    );
  }
  const c = board?.counts;
  const total = board?.customers.length ?? 0;
  const done = (c?.confirmed ?? 0) + (c?.skipped ?? 0);
  return (
    <View style={[{ backgroundColor: C.surface, borderRadius: R.xl, padding: S.lg, gap: S.md }, CONT, SHADOW.e2]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
        <Chip label={closed ? 'Choices closed' : 'Posted ✓'} tone={closed ? 'muted' : 'ok'} />
        <T v="caption" style={{ marginLeft: 'auto' }}>{closed ? `Closed at ${ist(menu.cutoff_at)}` : `Closes ${ist(menu.cutoff_at)} · ${timeLeft(left)}`}</T>
      </View>
      <T style={{ fontFamily: F.display, fontSize: 22, lineHeight: 27, color: C.ink }}>{c?.confirmed ?? 0} of {total} chose</T>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: C.fill, overflow: 'hidden', flexDirection: 'row' }}>
        <View style={{ width: `${total ? ((c?.veg ?? 0) / total) * 100 : 0}%`, backgroundColor: C.veg }} />
        <View style={{ width: `${total ? ((c?.non_veg ?? 0) / total) * 100 : 0}%`, backgroundColor: C.nv }} />
        <View style={{ width: `${total ? ((c?.skipped ?? 0) / total) * 100 : 0}%`, backgroundColor: C.fillStrong }} />
      </View>
      <T v="caption">{c?.veg ?? 0} veg · {c?.non_veg ?? 0} non-veg · {c?.skipped ?? 0} skipped · {Math.max(0, total - done)} not chosen{c?.needs_you ? ` · ${c.needs_you} need a call (Today tab)` : ''}</T>
    </View>
  );
}

/** A Veg or Non-veg group: tap a row to put the dish on today's menu; posted dishes get sold out + limit inline. */
function Section({ title, mark, dishes, pick, menu, onToggle, onSpecial, onItem }: {
  title: string; mark: 'veg' | 'non_veg'; dishes: ChefDish[]; pick: Pick; menu: ChefMenuDay;
  onToggle: (id: string) => void; onSpecial: (id: string) => void;
  onItem: (itemId: string, patch: { p_sold_out?: boolean; p_capacity?: number; p_clear_capacity?: boolean }, taken?: number) => void;
}) {
  if (!dishes.length) return null;
  const on = dishes.filter((d) => pick[d.id]).length;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: S.lg }}>
        <FoodMark kind={mark} size={13} />
        <T v="caption" style={{ fontFamily: F.bodyBold }} accessibilityRole="header">{title}</T>
        <T v="caption">· {on} of {dishes.length} on today’s menu</T>
      </View>
      <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, overflow: 'hidden' }, CONT, SHADOW.e1]}>
        {dishes.map((d, i) => {
          const sel = !!pick[d.id];
          const mi = menu.items.find((x) => x.dish_id === d.id);
          return (
            <Fragment key={d.id}>
              {i > 0 ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: C.separator, marginLeft: 84 }} /> : null}
              <View style={{ backgroundColor: sel ? C.aub100 : C.surface }}>
                <Press onPress={() => onToggle(d.id)} accessibilityRole="checkbox" accessibilityState={{ checked: sel }} accessibilityLabel={`${d.name} on today’s menu`}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingHorizontal: S.lg, paddingVertical: S.md, minHeight: 72 }}>
                  <DishImage photo={d.photo_url} category={d.category} height={56} radius={14} style={{ width: 56 }} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <T v="title" numberOfLines={2} style={{ fontSize: 16 }}>{d.name}</T>
                    <T v="caption" numberOfLines={1}>
                      {mi ? `${mi.taken} chose${mi.capacity != null ? ` · ${Math.max(mi.capacity - mi.taken, 0)} of ${mi.capacity} left` : ''}${mi.sold_out ? ' · sold out' : ''}`
                        : d.daily_limit ? `Up to ${d.daily_limit} a day` : d.sides ?? ''}
                    </T>
                  </View>
                  <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: sel ? C.aub : 'transparent', borderWidth: sel ? 0 : 2, borderColor: C.fillStrong }}>
                    {sel ? <Icon name="check" size={16} color={C.white} stroke={3} /> : null}
                  </View>
                </Press>
                {sel ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, paddingLeft: 84, paddingRight: S.lg, paddingBottom: S.md, marginTop: -4 }}>
                    <Toggle on={pick[d.id].special} label="⭐ Chef’s special" onPress={() => onSpecial(d.id)} />
                    {mi ? <Toggle on={mi.sold_out} label={mi.sold_out ? 'Sold out' : 'Mark sold out'} warn onPress={() => onItem(mi.menu_item_id, { p_sold_out: !mi.sold_out }, mi.taken)} /> : null}
                    {mi ? <Limit value={mi.capacity} min={mi.taken} onChange={(n) => onItem(mi.menu_item_id, n == null ? { p_clear_capacity: true } : { p_capacity: n })} /> : null}
                  </View>
                ) : null}
              </View>
            </Fragment>
          );
        })}
      </View>
    </View>
  );
}

function Toggle({ on, label, onPress, warn }: { on: boolean; label: string; onPress: () => void; warn?: boolean }) {
  return (
    <Press onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
      style={[{ minHeight: 34, paddingHorizontal: 12, borderRadius: R.pill, justifyContent: 'center', backgroundColor: on ? (warn ? C.bad100 : C.tur) : C.surface }, CONT]}>
      <T style={{ fontFamily: F.bodyBold, fontSize: 13, color: on ? (warn ? C.bad : C.onTur) : C.ink }}>{label}</T>
    </Press>
  );
}

/** "No limit" chip, or a − N + stepper (never below what customers already chose). */
function Limit({ value, min, onChange }: { value: number | null; min: number; onChange: (n: number | null) => void }) {
  if (value == null) {
    return (
      <Press onPress={() => onChange(Math.max(min, 10))} accessibilityRole="button" accessibilityLabel="Set a limit for today"
        style={[{ minHeight: 34, paddingHorizontal: 12, borderRadius: R.pill, justifyContent: 'center', backgroundColor: C.surface }, CONT]}>
        <T style={{ fontFamily: F.bodyBold, fontSize: 13, color: C.ink }}>No limit</T>
      </Press>
    );
  }
  const btn = (icon: 'minus' | 'plus' | 'close', next: number | null, a11y: string, off = false) => (
    <Press onPress={() => onChange(next)} disabled={off} accessibilityRole="button" accessibilityLabel={a11y} hitSlop={6}
      style={{ width: 34, height: 34, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.35 : 1 }}>
      <Icon name={icon} size={14} color={C.tint} stroke={2.6} />
    </Press>
  );
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', borderRadius: R.pill, backgroundColor: C.surface }, CONT]}>
      {btn('minus', value - 1, 'One less', value - 1 < Math.max(min, 1))}
      <T style={{ fontFamily: F.bodyBold, fontSize: 13, color: C.tint, minWidth: 54, textAlign: 'center' }}>Limit {value}</T>
      {btn('plus', value + 1, 'One more')}
      {btn('close', null, 'Remove the limit')}
    </View>
  );
}
