// Chef · Today (spec §22.6): the package board for a day. Hero (subscribers, cutoff), count tiles, what to cook
// (dishes + paid add-ons), "Needs a call" (no choice after the reminder → call / WhatsApp, record what they said),
// every subscriber's choice with filters, and the delivery run: per slot the best stop order (nearest first from
// your kitchen) with one-tap multi-stop Google Maps navigation, then Call, Delivered, Problem per stop.
import * as Location from 'expo-location';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { Fragment, useCallback, useState } from 'react';
import { Linking, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Avatar } from '@/components/Chef';
import { Icon } from '@/components/Icon';
import { KuttiFace } from '@/components/Kutti';
import { ListRow, ListSection } from '@/components/List';
import { TabScene } from '@/components/Motion';
import { Press } from '@/components/Press';
import { RowsSkeleton } from '@/components/Skeleton';
import { Banner, Chip, FoodMark, T } from '@/components/ui';
import { getSettings, type PublicSettings } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { chefMe, chefMenu, deliveryRun, isWeekday, packageBoard, type Board, type BoardCustomer, type ChefMe, type Run } from '@/lib/chef';
import { ask } from '@/lib/confirm';
import { friendlyError } from '@/lib/errors';
import { greeting, km, rupees, shortDate } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { mapsRouteUrls, mapsStopUrl, metres, orderStops, routeLength, type Pt } from '@/lib/route';
import { supabase } from '@/lib/supabase';
import { C, CONT, F, R, S, SHADOW, GRAD, HERO_EDGE } from '@/theme/tokens';

type Data = { s: PublicSettings; me: ChefMe; date: string; board: Board; run: Run[]; published: boolean };
type Filter = 'all' | 'veg' | 'non_veg' | 'skipped' | 'pending' | 'done';
const DONE = ['delivered', 'delivery_issue', 'resolved'];
const ist = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const wa = (phone: string, text: string) => Linking.openURL(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`);

export default function ChefToday() {
  const { profile } = useAuth();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [unread, setUnread] = useState(0);

  const load = useCallback(() => {
    let live = true;
    (async () => {
      const [s, me] = await Promise.all([getSettings(), chefMe()]);
      const date = s.today;   // same-day menus: the board is always today
      const [board, run, menu, inbox] = await Promise.all([packageBoard(date), deliveryRun(date), chefMenu(date),
        supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null)]);
      if (live) { setData({ s, me, date, board, run, published: menu.published }); setUnread(inbox.count ?? 0); setError(null); }
    })().catch((e) => { if (live) setError(friendlyError(e)); }).finally(() => { if (live) setRefreshing(false); });
    return () => { live = false; };
  }, []);
  useFocusEffect(load);

  const b = data?.board;
  const open = !!b && new Date(b.cutoff_at).getTime() > new Date(b.server_now).getTime();   // server clock; the server decides
  const needs = (b?.customers ?? []).filter((c) => c.status === 'pending_chef' || c.status === 'unconfirmed');
  const shown = (b?.customers ?? []).filter((c) =>
    filter === 'all' ? true
    : filter === 'veg' || filter === 'non_veg' ? c.dish?.category === filter && c.status !== 'skipped'
    : filter === 'skipped' ? c.status === 'skipped'
    : filter === 'pending' ? ['awaiting_selection', 'pending_chef', 'unconfirmed'].includes(c.status)
    : DONE.includes(c.status));
  const bySlot = new Map<string, Run[]>();
  for (const r of data?.run ?? []) { const k = r.slot_label ?? ''; bySlot.set(k, [...(bySlot.get(k) ?? []), r]); }

  async function act(r: Run, kind: 'delivered' | 'problem' | 'refund' | 'norefund') {
    const pkg = r.order_type === 'package';
    if (kind === 'problem' && !(await ask('Report a problem?', `Order ${r.number} goes to “to verify”. You then decide what to give back.`, 'Report', 'Cancel', true))) return;
    if (kind === 'refund' && !(await ask(pkg ? `Give back ${rupees(r.amount)}?` : `Refund ${rupees(r.amount)}?`,
      pkg ? 'The meal’s value goes to the customer’s Kutti Wallet.' : 'The full amount goes back to the customer’s UPI.', pkg ? 'Give back' : 'Refund', 'Cancel'))) return;
    setBusy(r.order_id + kind);
    const call = kind === 'delivered' ? supabase.rpc('chef_mark_delivered', { p_order_id: r.order_id })
      : kind === 'problem' ? supabase.rpc('chef_report_issue', { p_order_id: r.order_id, p_note: null })
      : supabase.rpc('chef_decide_refund', { p_order_id: r.order_id, p_amount: kind === 'refund' ? r.amount : 0, p_note: kind === 'refund' ? 'Given back by the chef' : 'Delivered — checked with the customer' });
    const { error: e } = await call;
    setBusy(null);
    if (e) { setError(friendlyError(e)); haptic.error(); return; }
    haptic.success();
    if (kind === 'refund' && !pkg) supabase.functions.invoke('process-refunds', { body: {} }).catch(() => undefined);
    load();
  }

  async function stage(st: 'preparing' | 'prepared' | 'out_for_delivery', n: number) {
    if (!data) return;
    if (st === 'out_for_delivery' && !(await ask(`Send out ${n} ${n === 1 ? 'lunch' : 'lunches'}?`, 'Each customer gets “Your lunch is on its way 🛵”.', 'Send out', 'Not yet'))) return;
    setBusy('stage-' + st);
    const { error: e } = await supabase.rpc('chef_set_stage', { p_date: data.date, p_stage: st, p_order_ids: null });
    setBusy(null);
    if (e) { setError(friendlyError(e)); haptic.error(); return; }
    haptic.success();
    load();
  }

  // Start navigation in Google Maps from where the chef is now (falls back to the kitchen), through every stop in order.
  async function startRoute(stops: Pt[], part: number, kitchen: Pt) {
    haptic.tap();
    setBusy('route' + part);
    let here: Pt | null = null;
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status === 'granted') {
        const last = await Location.getLastKnownPositionAsync({ maxAge: 120_000 });
        const pos = last ?? await Promise.race([
          Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
          new Promise<null>((r) => setTimeout(() => r(null), 5000)),
        ]);
        if (pos) here = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      }
    } catch { /* no location: start from the kitchen */ }
    setBusy(null);
    Linking.openURL(mapsRouteUrls(stops, here ?? kitchen)[part]);
  }

  const record = (c: BoardCustomer) => router.push({ pathname: '/record/[id]', params: { id: c.order_id, name: c.customer.name } });

  return (
    <TabScene>
    <ScrollView style={{ flex: 1, backgroundColor: C.cream }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingTop: S.sm, paddingHorizontal: S.lg, paddingBottom: S.xxxl, gap: S.lg }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={C.tint} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
        <Avatar name={profile?.name ?? ''} photo={data?.me.photo_url ?? profile?.photo_url} size={48} ring />
        <View style={{ flex: 1 }}>
          <T v="caption" style={{ fontFamily: F.bodyBold }}>{greeting().replace(',', '')}, Chef</T>
          <T style={{ fontFamily: F.display, fontSize: 22, lineHeight: 27, color: C.ink }} numberOfLines={1}>{data?.me.kitchen_name ?? profile?.chef?.kitchen_name}</T>
        </View>
        {data ? <Chip label={data.me.status === 'live' ? '● Open' : data.me.status === 'paused' ? 'Paused' : 'Suspended'} tone={data.me.status === 'live' ? 'ok' : 'warn'} /> : null}
      </View>


      {error ? <Banner tone="bad" title={error} /> : null}
      {data?.me.status === 'suspended' ? <Banner tone="bad" title="Your kitchen is paused by HomeBite" body={data.me.status_note ?? 'Message HomeBite to reopen.'} /> : null}

      {/* hero */}
      <LinearGradient colors={GRAD.hero} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={[HERO_EDGE, { borderRadius: R.xl, padding: S.xl, gap: S.md }, CONT, SHADOW.e3]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
          <View style={{ flex: 1, gap: 2 }}>
            <T v="caption" color={C.creamOnAub} style={{ fontFamily: F.bodyBold }}>{data ? shortDate(data.date) : '…'}</T>
            {b && b.counts.confirmed > 0 && b.counts.to_start + b.counts.preparing + b.counts.prepared + b.counts.out_for_delivery === 0 ? (
              <T style={{ fontFamily: F.display, fontSize: 28, lineHeight: 34, color: C.white }}>All {b.counts.confirmed} delivered 🎉</T>
            ) : (
              <T style={{ fontFamily: F.display, fontSize: 40, lineHeight: 46, color: C.white }}>{b?.counts.confirmed ?? 0} <T style={{ fontFamily: F.display, fontSize: 20, color: C.creamOnAub }}>{b?.counts.confirmed === 1 ? 'lunch today' : 'lunches today'}</T></T>
            )}
            <T v="callout" color={C.creamOnAub}>{b?.active_subscribers ?? 0} active {b?.active_subscribers === 1 ? 'subscriber' : 'subscribers'}{b ? (open ? ` · choices close ${ist(b.cutoff_at)}` : ' · choices closed') : ''}</T>
          </View>
          <KuttiFace state={needs.length ? 'thinking' : b?.counts.confirmed ? 'cooking' : 'happy'} size={64} live />
        </View>
      </LinearGradient>

      {!data && !error ? <RowsSkeleton rows={3} /> : null}

      {b ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
          <Tile label="Veg" value={b.counts.veg} mark="veg" />
          <Tile label="Non-veg" value={b.counts.non_veg} mark="non_veg" />
          <Tile label="Skipped" value={b.counts.skipped} />
          <Tile label="Not chosen" value={b.counts.pending + b.counts.unconfirmed} warn={b.counts.pending + b.counts.unconfirmed > 0} />
          <Tile label="Needs a call" value={needs.length} warn={needs.length > 0} />
          <Tile label="Add-ons" value={b.counts.addon_orders} />
        </View>
      ) : null}

      {b && b.counts.confirmed > 0 ? <Progress b={b} busy={busy} onStage={stage} /> : null}

      <ListSection>
        <ListRow icon="bell" title="Messages" subtitle={unread ? `${unread} new: subscribers, reviews, reminders` : 'Subscribers, cancellations, reviews, reminders'}
          value={unread ? String(unread) : undefined} onPress={() => router.push('/messages')} />
        <ListRow icon="user" title="Subscribers & non-veg this week" subtitle="Meals left, non-veg used, skips" onPress={() => router.push('/subscribers')} />
        <ListRow icon="close" title="Not cooking today?" subtitle="Sick, festival, family function: close for a day" onPress={() => router.push('/closures')} />
      </ListSection>

      {/* empty day */}
      {b && b.customers.length === 0 ? (
        <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, padding: S.xl, alignItems: 'center', gap: S.sm }, CONT, SHADOW.e1]}>
          <KuttiFace state="thinking" size={56} />
          <T v="title" center>{!isWeekday(data!.date) ? 'No lunches on weekends' : !data!.published ? 'Today’s menu isn’t posted yet' : 'Nothing here yet'}</T>
          <T v="caption" center>
            {!isWeekday(data!.date) ? 'Enjoy your day off!'
              : !data!.published ? 'Post today’s menu in the Menu tab. Your subscribers are told the moment you publish.'
              : b.active_subscribers ? 'Your subscribers were told and choose by your cutoff. Their choices appear here live.'
              : 'When customers buy your weekly plan, they appear here every day.'}
          </T>
        </View>
      ) : null}

      {/* what to cook */}
      {b && b.prep.length > 0 ? (
        <View style={{ gap: 6 }}>
          <T v="caption" style={{ marginLeft: S.lg, fontFamily: F.bodyBold }} accessibilityRole="header">What to cook{open ? ' · so far' : ''}</T>
          <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, overflow: 'hidden' }, CONT, SHADOW.e1]}>
            {b.prep.map((p, i) => (
              <Fragment key={p.kind + p.name}>
                {i > 0 ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: C.separator, marginLeft: S.lg }} /> : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingHorizontal: S.lg, minHeight: 56 }}>
                  {p.category ? <FoodMark kind={p.category} /> : <View style={{ width: 16, alignItems: 'center' }}><Icon name="plus" size={14} color={C.muted} stroke={2.6} /></View>}
                  <View style={{ flex: 1 }}>
                    <T v="title" numberOfLines={2}>{p.name}</T>
                    {p.kind === 'addon' ? <T v="caption">Add-on</T> : null}
                  </View>
                  <T style={{ fontFamily: F.display, fontSize: 26, lineHeight: 31, color: C.ink }}>×{p.quantity}</T>
                </View>
              </Fragment>
            ))}
          </View>
        </View>
      ) : null}

      {/* needs a call */}
      {needs.length > 0 ? (
        <View style={{ gap: 6 }}>
          <T v="caption" style={{ marginLeft: S.lg, fontFamily: F.bodyBold }} accessibilityRole="header">Needs a call · {needs.length}</T>
          <T v="caption" style={{ marginHorizontal: S.lg }}>They haven’t chosen yet. Call or WhatsApp them, then record what they tell you. No meal is used until they choose.</T>
          {needs.map((c) => (
            <View key={c.order_id} style={[{ backgroundColor: C.surface, borderRadius: R.lg, padding: S.lg, gap: S.sm }, CONT, SHADOW.e1]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
                <Avatar name={c.customer.name} photo={c.customer.photo_url} size={40} />
                <View style={{ flex: 1 }}>
                  <T v="title" numberOfLines={1}>{c.customer.name}</T>
                  <T v="caption">{c.status === 'unconfirmed' ? 'Not scheduled · missed the cutoff' : c.reminded_at ? `Reminded at ${ist(c.reminded_at)}` : 'No choice yet'}</T>
                </View>
                <Chip label={c.status === 'unconfirmed' ? 'Not scheduled' : 'Waiting'} tone="warn" />
              </View>
              <View style={{ flexDirection: 'row', gap: S.sm, flexWrap: 'wrap' }}>
                <Action icon="phone" label="Call" onPress={() => Linking.openURL(`tel:+${c.customer.phone}`)} />
                <Action icon="chat" label="WhatsApp" onPress={() => wa(c.customer.phone, `Hi ${c.customer.name.split(' ')[0]}! What would you like for lunch today, veg or non-veg? 🍱`)} />
                <Action icon="edit" label="Record choice" primary onPress={() => record(c)} />
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {/* everyone */}
      {b && b.customers.length > 0 ? (
        <View style={{ gap: S.sm }}>
          <T v="caption" style={{ marginLeft: S.lg, fontFamily: F.bodyBold }} accessibilityRole="header">Subscribers · {b.customers.length}</T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: S.sm, paddingHorizontal: 2 }}>
            {([['all', 'All'], ['veg', 'Veg'], ['non_veg', 'Non-veg'], ['pending', 'Not chosen'], ['skipped', 'Skipped'], ['done', 'Delivered']] as [Filter, string][]).map(([k, l]) => (
              <Press key={k} onPress={() => { haptic.select(); setFilter(k); }} accessibilityRole="button" accessibilityState={{ selected: filter === k }}
                style={[{ minHeight: 36, paddingHorizontal: 14, borderRadius: R.pill, justifyContent: 'center', backgroundColor: filter === k ? C.aub : C.surface }, CONT, filter === k ? null : SHADOW.e1]}>
                <T style={{ fontFamily: F.bodyBold, fontSize: 14, color: filter === k ? C.white : C.ink }}>{l}</T>
              </Press>
            ))}
          </ScrollView>
          <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, overflow: 'hidden' }, CONT, SHADOW.e1]}>
            {shown.length === 0 ? <T v="caption" style={{ padding: S.lg }}>No one here.</T> : null}
            {shown.map((c, i) => (
              <Fragment key={c.order_id}>
                {i > 0 ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: C.separator, marginLeft: 68 }} /> : null}
                <Press onPress={() => router.push({ pathname: '/subscriber/[id]', params: { id: c.subscription_id } })} accessibilityRole="button"
                  accessibilityLabel={`${c.customer.name}, ${label(c)}`} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingHorizontal: S.lg, paddingVertical: S.md, minHeight: 64 }}>
                  <Avatar name={c.customer.name} photo={c.customer.photo_url} size={40} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <T v="title" numberOfLines={1} style={{ fontSize: 16 }}>{c.customer.name}</T>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      {c.dish && c.status !== 'skipped' ? <FoodMark kind={c.dish.category} size={11} /> : null}
                      <T v="caption" numberOfLines={1} style={{ flex: 1 }}>
                        {c.dish && c.status !== 'skipped' ? c.dish.name : label(c)}
                        {c.addons.length ? ` + ${c.addons.map((a) => `${a.quantity}× ${a.name}`).join(', ')}` : ''}
                      </T>
                    </View>
                    <T v="caption" style={{ fontSize: 12 }}>{c.usage.remaining} of {c.meals} left{c.nonveg_meals ? ` · non-veg ${c.usage.nv_used + c.usage.nv_reserved}/${c.nonveg_meals}` : ' · veg'}{c.selected_by === 'chef' ? ' · recorded by you' : ''}</T>
                  </View>
                  <Chip label={label(c)} tone={tone(c)} />
                </Press>
              </Fragment>
            ))}
          </View>
        </View>
      ) : null}

      {/* deliveries: per slot, the best order (nearest first from your kitchen) + one-tap multi-stop route */}
      {[...bySlot.entries()].map(([slot, rows]) => {
        const kitchen = data ? { lat: data.me.kitchen_lat, lng: data.me.kitchen_lng } : null;
        const pending = kitchen ? orderStops(kitchen, rows.filter((r) => r.status === 'confirmed').map((r) => ({ ...r, id: r.order_id }))) : [];
        const done = rows.filter((r) => r.status !== 'confirmed');
        const urls = mapsRouteUrls(pending);
        const total = kitchen && pending.length ? routeLength(kitchen, pending) : 0;
        return (
          <View key={slot} style={{ gap: 6 }}>
            <T v="caption" style={{ marginLeft: S.lg, fontFamily: F.bodyBold }}>{slot ? `Deliver ${slot}` : 'Deliveries'} · {rows.length} {rows.length === 1 ? 'order' : 'orders'}</T>
            {pending.length > 0 ? (
              <View style={[{ backgroundColor: C.aub, borderRadius: R.lg, padding: S.lg, gap: S.md }, CONT, SHADOW.e2]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
                  <View style={[{ width: 44, height: 44, borderRadius: 14, backgroundColor: 'rgba(255,248,236,0.14)', alignItems: 'center', justifyContent: 'center' }, CONT]}>
                    <Icon name="pin" size={22} color={C.tur} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <T style={{ fontFamily: F.display, fontSize: 19, lineHeight: 24, color: C.white }}>{pending.length} {pending.length === 1 ? 'stop' : 'stops'} · about {km(total)}</T>
                    <T v="caption" color={C.creamOnAub}>Nearest first from your kitchen, then the next nearest</T>
                  </View>
                </View>
                {urls.map((u, i) => (
                  <Press key={u} onPress={() => kitchen && startRoute(pending, i, kitchen)} disabled={busy === 'route' + i} scaleTo={0.98} accessibilityRole="button"
                    accessibilityLabel={urls.length > 1 ? `Navigate route ${i + 1} of ${urls.length}` : 'Navigate all stops in Google Maps'}
                    style={[{ minHeight: 48, borderRadius: R.pill, backgroundColor: C.tur, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 }, CONT]}>
                    <Icon name="pin" size={16} color={C.onTur} />
                    <T style={{ fontFamily: F.bodyBold, fontSize: 16, color: C.onTur }}>
                      {busy === 'route' + i ? 'Finding you…' : urls.length > 1 ? `Start route ${i + 1} of ${urls.length} · stops ${i * 10 + 1}–${Math.min((i + 1) * 10, pending.length)}` : 'Start navigation · all stops'}
                    </T>
                  </Press>
                ))}
              </View>
            ) : null}
            {[...pending, ...done].map((r, idx) => {
              const n = idx < pending.length ? idx + 1 : null;
              const prev = n && kitchen ? (n === 1 ? kitchen : pending[n - 2]) : null;
              return (
                <View key={r.order_id} style={[{ backgroundColor: C.surface, borderRadius: R.lg, padding: S.lg, gap: S.sm, opacity: n ? 1 : 0.75 }, CONT, SHADOW.e1]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
                    {n ? (
                      <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: C.aub, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={`Stop ${n}`}>
                        <T style={{ fontFamily: F.bodyBold, fontSize: 14, color: C.white }}>{n}</T>
                      </View>
                    ) : null}
                    <T v="title" style={{ flex: 1 }} numberOfLines={1}>{r.customer_name}</T>
                    <Chip label={r.status === 'delivered' ? 'Delivered' : r.status === 'delivery_issue' ? 'To verify' : r.status === 'resolved' ? 'Sorted' : 'Confirmed'}
                      tone={r.status === 'delivered' ? 'ok' : r.status === 'delivery_issue' ? 'warn' : 'calm'} />
                  </View>
                  <T v="callout">{r.items}</T>
                  <T v="caption" numberOfLines={2}>{[r.address.flat_floor, r.address.building, /^Pinned location \(/.test(r.address.formatted_address ?? '') ? 'Pinned on the map · tap Navigate' : r.address.formatted_address].filter(Boolean).join(', ')}</T>
                  {prev ? <T v="caption" style={{ fontFamily: F.bodyBold }}>{n === 1 ? 'From your kitchen' : `From stop ${(n ?? 1) - 1}`}: {km(metres(prev, r))}</T> : null}
                  {r.address.instructions ? <T v="caption" color={C.tint}>“{r.address.instructions}”</T> : null}
                  <View style={{ flexDirection: 'row', gap: S.sm, flexWrap: 'wrap', marginTop: 2 }}>
                    <Action icon="pin" label="Navigate" onPress={() => Linking.openURL(mapsStopUrl(r))} />
                    <Action icon="phone" label="Call" onPress={() => Linking.openURL(`tel:+${r.phone}`)} />
                    {r.status === 'confirmed' ? <Action icon="check" label="Delivered" primary busy={busy === r.order_id + 'delivered'} onPress={() => act(r, 'delivered')} /> : null}
                    {r.status === 'confirmed' || r.status === 'delivered' ? <Action icon="info" label="Problem" onPress={() => act(r, 'problem')} /> : null}
                    {r.status === 'delivery_issue' && r.amount > 0 ? <Action icon="refresh" label={`${r.order_type === 'package' ? 'Give back' : 'Refund'} ${rupees(r.amount)}`} primary onPress={() => act(r, 'refund')} /> : null}
                    {r.status === 'delivery_issue' ? <Action icon="close" label="Nothing to give back" onPress={() => act(r, 'norefund')} /> : null}
                  </View>
                </View>
              );
            })}
          </View>
        );
      })}
    </ScrollView>
    </TabScene>
  );
}

function label(c: BoardCustomer): string {
  switch (c.status) {
    case 'confirmed': return c.kitchen_stage === 'out_for_delivery' ? 'On the way' : c.kitchen_stage === 'prepared' ? 'Packed' : c.kitchen_stage === 'preparing' ? 'Cooking' : 'Chosen';
    case 'delivered': return 'Delivered';
    case 'delivery_issue': return 'To verify';
    case 'resolved': return 'Sorted';
    case 'skipped': return 'Skipped';
    case 'pending_chef': return 'Needs a call';
    case 'unconfirmed': return 'Not scheduled';
    case 'cancelled': return 'Cancelled';
    default: return 'Not chosen';
  }
}
function tone(c: BoardCustomer): 'ok' | 'warn' | 'muted' | 'calm' {
  if (c.status === 'delivered' || c.status === 'resolved') return 'ok';
  if (c.status === 'confirmed') return 'calm';
  if (c.status === 'skipped') return 'muted';
  return 'warn';
}

/** Kitchen progress for everyone at once: Start cooking → Packed → Send out (then Delivered per order below). */
function Progress({ b, busy, onStage }: { b: Board; busy: string | null; onStage: (s: 'preparing' | 'prepared' | 'out_for_delivery', n: number) => void }) {
  const c = b.counts;
  const steps: { key: 'preparing' | 'prepared' | 'out_for_delivery'; label: string; done: string; n: number; todo: number }[] = [
    { key: 'preparing', label: 'Start cooking', done: 'Cooking', n: c.to_start, todo: c.to_start },
    { key: 'prepared', label: 'All packed', done: 'Packed', n: c.to_start + c.preparing, todo: c.to_start + c.preparing },
    { key: 'out_for_delivery', label: 'Send out', done: 'On the way', n: c.to_start + c.preparing + c.prepared, todo: c.to_start + c.preparing + c.prepared },
  ];
  const next = steps.find((s) => s.todo > 0);
  return (
    <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, padding: S.lg, gap: S.md }, CONT, SHADOW.e1]}>
      <T v="caption" style={{ fontFamily: F.bodyBold }} accessibilityRole="header">Kitchen progress</T>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {[['To start', c.to_start], ['Cooking', c.preparing], ['Packed', c.prepared], ['On the way', c.out_for_delivery], ['Delivered', c.delivered]].map(([l, n]) => (
          <View key={l as string} style={{ flex: 1, alignItems: 'center', gap: 2 }} accessible accessibilityLabel={`${l}: ${n}`}>
            <T style={{ fontFamily: F.display, fontSize: 20, lineHeight: 25, color: (n as number) ? C.ink : C.dis }}>{n as number}</T>
            <T v="caption" numberOfLines={2} center style={{ fontSize: 11, lineHeight: 13 }}>{l as string}</T>
          </View>
        ))}
      </View>
      {next ? (
        <Press onPress={() => onStage(next.key, next.n)} disabled={!!busy} accessibilityRole="button" accessibilityLabel={`${next.label} for ${next.n}`}
          style={[{ minHeight: 48, borderRadius: R.pill, backgroundColor: C.aub, alignItems: 'center', justifyContent: 'center' }, CONT]}>
          <T style={{ fontFamily: F.bodyBold, fontSize: 16, color: C.white }}>{busy === 'stage-' + next.key ? '…' : `${next.label} · ${next.n} ${next.n === 1 ? 'meal' : 'meals'}`}</T>
        </Press>
      ) : c.out_for_delivery > 0
        ? <T v="caption">All lunches are out. Mark each one Delivered below. 🛵</T>
        : <T v="caption">Every lunch is delivered. Great work today! 🎉</T>}
    </View>
  );
}

function Tile({ label: l, value, mark, warn }: { label: string; value: number; mark?: 'veg' | 'non_veg'; warn?: boolean }) {
  return (
    <View style={[{ width: '31.6%', flexGrow: 1, backgroundColor: warn ? C.warn100 : C.surface, borderRadius: R.md, padding: S.md, gap: 2 }, CONT, warn ? null : SHADOW.e1]}
      accessible accessibilityLabel={`${l}: ${value}`}>
      <T style={{ fontFamily: F.display, fontSize: 26, lineHeight: 31, color: warn ? C.warn : C.ink }}>{value}</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        {mark ? <FoodMark kind={mark} size={10} /> : null}
        <T v="caption" numberOfLines={1} style={{ fontSize: 12, flexShrink: 1 }}>{l}</T>
      </View>
    </View>
  );
}

function Action({ icon, label: l, onPress, primary, busy }: { icon: 'pin' | 'phone' | 'check' | 'info' | 'refresh' | 'close' | 'chat' | 'edit'; label: string; onPress: () => void; primary?: boolean; busy?: boolean }) {
  return (
    <Press onPress={onPress} disabled={busy} accessibilityRole="button" accessibilityLabel={l}
      style={[{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: R.pill, backgroundColor: primary ? C.aub : C.aub100 }, CONT]}>
      <Icon name={icon} size={15} color={primary ? C.white : C.tint} stroke={2.4} />
      <T style={{ fontFamily: F.bodyBold, fontSize: 14, color: primary ? C.white : C.tint }}>{busy ? '…' : l}</T>
    </Press>
  );
}
