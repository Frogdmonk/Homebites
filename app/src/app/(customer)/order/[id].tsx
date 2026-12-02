// Order receipt (spec §15.1 #10–12): "Order confirmed" moment, timeline, items, bill, delivery, payment,
// refund status, and the actions that apply right now: pay, cancel before 9 PM (full refund), "Not received?", rate.
// A package lunch has its own page (PackageDayView, below): dish first, Kutti, kitchen progress, your package.
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { CookedBy } from '@/components/Chef';
import { Kutti, KuttiFace } from '@/components/Kutti';
import { ListRow, ListSection } from '@/components/List';
import { DishImage } from '@/components/Dish';
import { KuttiHost } from '@/components/KuttiHost';
import type { KuttiMood } from '@/components/KuttiLive';
import { refundLine, statusOf } from '@/components/OrderBits';
import { mealSplit, StageTracker } from '@/components/Package';
import { ReviewAsk } from '@/components/ReviewAsk';
import { Screen, TopBar } from '@/components/Screen';
import { Banner, Button, Chip, FoodMark, T } from '@/components/ui';
import { getOrder, getSettings, kickRefunds, myPackages, type Order, type PublicSettings, type Subscription } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { ask } from '@/lib/confirm';
import { haptic } from '@/lib/haptics';
import { friendlyError } from '@/lib/errors';
import { clock12, dayName, rupees, shortDate, placeName } from '@/lib/format';
import { reviewQueue } from '@/lib/reviews';
import { supabase } from '@/lib/supabase';
import { C, CONT, F, R, S, SHADOW, GRAD, HERO_EDGE } from '@/theme/tokens';

const istTime = (iso: string | null) => iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : '';
const istHHMM = (iso: string) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' }).format(new Date(iso));
const UPI = { gpay: 'Google Pay', phonepe: 'PhonePe', paytm: 'Paytm', other: 'UPI', test: 'Test UPI' } as Record<string, string>;

export default function OrderReceipt() {
  const { id, fresh } = useLocalSearchParams<{ id: string; fresh?: string }>();
  const { profile } = useAuth();
  const [order, setOrder] = useState<Order | null>(null);
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [party, setParty] = useState(fresh === '1');
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    let live = true;
    Promise.all([getOrder(id), getSettings()])
      .then(([o, s]) => { if (live) { setOrder(o); setSettings(s); } })
      .catch((e) => { if (live) setError(friendlyError(e)); });
    return () => { live = false; };
  }, [id]);
  useFocusEffect(load);
  // the big moment: confetti + a success buzz, then Kutti settles into his "confirmed" pose
  useEffect(() => {
    if (fresh !== '1') return;
    haptic.success();
    const t = setTimeout(() => setParty(false), 2800);
    return () => clearTimeout(t);
  }, [fresh]);

  if (!order || !settings) {
    return <Screen header={<TopBar title="Order" />}>{error ? <Banner tone="bad" title={error} /> : <ActivityIndicator color={C.tint} style={{ marginTop: S.xxl }} />}</Screen>;
  }

  if (order.order_type === 'package') return <PackageDayView order={order} settings={settings} onChange={load} />;

  const st = statusOf(order);
  const beforeCutoff = order.date === settings.order_date && new Date(settings.server_now) < new Date(settings.cutoff_at);
  const canCancel = (order.status === 'confirmed' && beforeCutoff && order.order_type === 'paid') || order.status === 'awaiting_payment';
  const canPay = order.status === 'awaiting_payment' && !!order.expires_at && new Date(order.expires_at) > new Date(settings.server_now);
  const canReport = order.status === 'delivered' && order.date === settings.today && istHHMM(settings.server_now) < settings.feedback_time.slice(0, 5);
  const canRate = (order.status === 'delivered' || order.status === 'resolved') && (order.reviewed?.length ?? 0) < order.order_items.length;
  const paid = order.checkouts?.payments.find((p) => p.status === 'paid');
  const celebrate = fresh === '1' && order.status === 'confirmed';
  const a = order.address_snapshot;

  async function cancel() {
    const paidOrder = order!.status === 'confirmed';
    const ok = await ask('Cancel this order?', paidOrder ? `You’ll get ${rupees(order!.amount)} back to your UPI, usually within minutes.` : 'Nothing has been charged.', 'Cancel order', 'Keep it', true);
    if (!ok) return;
    setBusy('cancel'); setError(null);
    const { error: e } = await supabase.rpc('cancel_order', { p_order_id: order!.id });
    setBusy(null);
    if (e) { setError(friendlyError(e)); return; }
    if (paidOrder) kickRefunds();
    load();
  }
  async function notReceived() {
    const ok = await ask('Lunch didn’t arrive?', 'We’ll check with the delivery and sort it out today. If it’s our mistake you get a refund.', 'Report it', 'Not now');
    if (!ok) return;
    setBusy('report'); setError(null);
    const { error: e } = await supabase.rpc('report_not_received', { p_order_id: order!.id, p_note: null });
    setBusy(null);
    if (e) { setError(friendlyError(e)); return; }
    load();
  }

  const meals = order.order_items.reduce((x, i) => x + i.quantity, 0);
  const label = a.label === 'work' ? 'Work' : a.label === 'home' ? 'Home' : a.label ? 'Other' : '';
  const past = order.status === 'cancelled' || order.status === 'expired';

  return (
    <Screen header={<TopBar title={`Order ${order.number}`} sub={`Lunch for ${shortDate(order.date)}`} />}
      footer={canPay && order.checkout_id ? <Button label={`Pay ${rupees(order.checkouts?.amount ?? order.amount)} to confirm`} onPress={() => router.push({ pathname: '/pay/[id]', params: { id: order.checkout_id! } })} /> : undefined}>
      {celebrate ? (
        <View style={{ alignItems: 'center', gap: S.sm }}>
          <Kutti state={party ? 'celebration' : 'order-confirmed'} height={210} />
          <T v="display" center>Order confirmed!</T>
          <T center color={C.muted}>Hi {profile?.nickname || profile?.name?.split(' ')[0]}, your homemade meal is booked. Eat well. Stay happy ❤️</T>
        </View>
      ) : null}

      {/* Wallet-style pass */}
      <LinearGradient colors={past ? GRAD.past : GRAD.hero} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }}
        style={[HERO_EDGE, { borderRadius: R.xl, overflow: 'hidden' }, CONT, SHADOW.e3]}>
        <View style={{ padding: S.xl, gap: S.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: S.md }}>
            <View style={{ flex: 1 }}>
              <T v="caption" color={C.creamOnAub} style={{ fontFamily: F.bodyBold }} numberOfLines={1}>{order.chef?.kitchen_name ?? 'HomeBite'} · {order.number}</T>
              <T style={{ fontFamily: F.display, fontSize: 30, lineHeight: 36, color: C.white }}>{dayName(order.date)}</T>
              <T v="callout" color={C.creamOnAub}>{shortDate(order.date)}{order.slot_label ? ` · ${order.slot_label}` : ''}</T>
            </View>
            <KuttiFace state={past ? 'sad' : order.status === 'delivered' ? 'happy' : order.status === 'awaiting_payment' ? 'surprised' : 'winking'} size={56} />
          </View>
          <View style={{ flexDirection: 'row', gap: S.lg }}>
            <PassField label="Meals" value={String(meals)} />
            <PassField label={order.status === 'awaiting_payment' ? 'To pay' : 'Total'} value={order.amount ? rupees(order.amount) : 'Free'} />
            {label ? <PassField label="To" value={label} /> : null}
          </View>
        </View>
        <View style={{ backgroundColor: 'rgba(255,248,236,0.1)', paddingHorizontal: S.xl, paddingVertical: S.md, flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
          <Chip label={st.label} tone={past ? 'muted' : 'glass'} />
          {order.order_type === 'free_meal' ? <Chip label="🎁 Free first meal" tone="free" /> : null}
        </View>
      </LinearGradient>

      {order.refunds.map((r) => {
        const l = refundLine(r);
        return <Banner key={r.id} tone={l.tone === 'ok' ? 'ok' : 'warn'} title={r.status === 'processed' ? 'Refunded' : r.status === 'pending_review' ? 'We’re checking' : 'Refund'} body={l.text} />;
      })}
      {order.status === 'awaiting_payment' ? <Banner tone="warn" title="Not paid yet" body={order.expires_at ? `Pay before ${istTime(order.expires_at)} to confirm it, or it closes and nothing is charged.` : undefined} /> : null}

      {order.chef ? <CookedBy chef={order.chef} /> : null}

      <ListSection header="Progress">
        <View style={{ padding: S.lg, backgroundColor: C.surface }}><Timeline order={order} /></View>
      </ListSection>

      <ListSection header="Your lunch">
        {order.order_items.map((i) => (
          <View key={i.id} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingHorizontal: S.lg, paddingVertical: S.md, backgroundColor: C.surface }}>
            <FoodMark kind={i.category} />
            <T v="callout" style={{ flex: 1, fontFamily: F.bodySemi, fontSize: 17 }}>{i.quantity} × {i.dish_name}</T>
            <T v="callout" color={C.muted}>{i.unit_price ? rupees(i.unit_price * i.quantity) : 'Free'}</T>
          </View>
        ))}
        {(order.order_addons ?? []).map((a) => <ListRow key={a.id} title={`${a.quantity} × ${a.name}`} subtitle={order.addons_status === 'pending_payment' ? 'Waiting for payment' : 'Add-on'} value={rupees(a.unit_price * a.quantity)} />)}
        <ListRow title="Delivery" value={order.delivery_fee ? rupees(order.delivery_fee) : 'Free'} />
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: S.lg, paddingVertical: S.md, backgroundColor: C.surface }}>
          <T v="title" style={{ flex: 1 }}>{order.status === 'awaiting_payment' ? 'To pay' : 'Total'}</T>
          <T style={{ fontFamily: F.display, fontSize: 22, lineHeight: 27, color: C.ink }}>{order.amount ? rupees(order.amount) : 'Free'}</T>
        </View>
      </ListSection>

      <ListSection header="Delivery">
        <ListRow icon="pin" title={label || 'Address'} subtitle={[a.flat_floor, a.building, placeName(a.formatted_address)].filter(Boolean).join(', ')} />
        {a.landmark ? <ListRow icon="info" title="Landmark" subtitle={a.landmark} /> : null}
        {a.instructions ? <ListRow icon="chat" title="Note for the chef" subtitle={a.instructions} /> : null}
        <ListRow icon="clock" title={dayName(order.date)} value={order.slot_label ?? ''} />
      </ListSection>

      {paid ? (
        <ListSection header="Payment">
          <ListRow icon="check" iconBg={C.ok100} iconTint={C.ok} title={`Paid by ${UPI[paid.upi_app ?? ''] ?? 'UPI'}`} value={rupees(paid.amount)}
            subtitle={`${paid.paid_at ? `${shortDate(paid.paid_at.slice(0, 10))}, ${istTime(paid.paid_at)}` : ''}${paid.rzp_payment_id ? ` · ${paid.rzp_payment_id}` : ''}`} />
        </ListSection>
      ) : null}

      {error ? <Banner tone="bad" title={error} /> : null}
      {canRate ? <Button label={order.order_items.length > 1 ? 'Rate these dishes ⭐' : 'Rate this dish ⭐'} variant="accent" onPress={() => router.push({ pathname: '/feedback/[id]', params: { id: order.id } })} /> : null}
      {canReport ? <Button label="Lunch not received?" variant="secondary" onPress={notReceived} loading={busy === 'report'} /> : null}
      {canCancel ? (
        <ListSection footer={order.status === 'confirmed' ? `You can cancel until ${clock12(settings.cutoff_time)} tonight for a full refund.` : undefined}>
          <ListRow title={busy === 'cancel' ? 'Cancelling…' : order.status === 'confirmed' ? 'Cancel order' : 'Cancel this order'} destructive chevron={false} onPress={cancel} />
        </ListSection>
      ) : null}
      {order.status === 'confirmed' && !beforeCutoff ? <T v="caption" center>The chef is cooking to exact numbers, so orders are locked after {clock12(settings.cutoff_time)}.</T> : null}
    </Screen>
  );
}

function PassField({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 2 }}>
      <T style={{ fontFamily: F.bodyBold, fontSize: 11, letterSpacing: 0.8, color: C.creamOnAub }}>{label.toUpperCase()}</T>
      <T style={{ fontFamily: F.display, fontSize: 20, lineHeight: 25, color: C.white }}>{value}</T>
    </View>
  );
}

function Timeline({ order }: { order: Order }) {
  const paid = order.checkouts?.payments.find((p) => p.status === 'paid');
  const steps: { label: string; at: string | null; done: boolean; bad?: boolean }[] = [
    { label: 'Order placed', at: order.created_at, done: true },
    order.order_type === 'free_meal'
      ? { label: 'Free meal confirmed', at: order.confirmed_at, done: !!order.confirmed_at }
      : { label: 'Paid & confirmed', at: paid?.paid_at ?? order.confirmed_at, done: !!order.confirmed_at },
  ];
  if (order.status === 'cancelled') steps.push({ label: 'Cancelled', at: order.cancelled_at, done: true, bad: true });
  else if (order.status === 'expired') steps.push({ label: 'Closed without payment', at: null, done: true, bad: true });
  else {
    steps.push({ label: 'Cooking (from 7 AM)', at: null, done: !!order.delivered_at });
    steps.push({ label: order.status === 'delivery_issue' ? 'Delivery problem reported' : 'Delivered', at: order.delivered_at ?? order.issue_reported_at, done: !!order.delivered_at || !!order.issue_reported_at, bad: order.status === 'delivery_issue' });
  }
  return (
    <View>
      {steps.map((s, i) => (
        <View key={s.label} style={{ flexDirection: 'row', gap: S.md }}>
          <View style={{ alignItems: 'center', width: 24 }}>
            <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: s.done ? (s.bad ? C.bad : C.ok) : C.fill }}>
              {s.done ? <Icon name={s.bad ? 'close' : 'check'} size={13} color={C.white} stroke={3} /> : null}
            </View>
            {i < steps.length - 1 ? <View style={{ width: 2, flex: 1, minHeight: 18, backgroundColor: steps[i + 1].done ? C.ok : C.fill }} /> : null}
          </View>
          <View style={{ flex: 1, paddingBottom: i < steps.length - 1 ? S.md : 0 }}>
            <T v="title" color={s.done ? C.ink : C.muted}>{s.label}</T>
            {s.at ? <T v="caption">{shortDate(new Date(s.at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }))}, {istTime(s.at)}</T> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// A package lunch (one weekday of a weekly package). Not a receipt: there's nothing to pay per day. The dish photo leads,
// Kutti tells you what's happening (or asks how it was), then the kitchen's progress, what was in it, and how much of
// your package is left.
const KUTTI_FOR: Record<string, (o: Order, chef: string, dish: string) => { mood: KuttiMood; line: string }> = {
  awaiting_selection: (_o, chef) => ({ mood: 'excited', line: `${chef}’s menu is here! Choose your lunch before the cutoff 🍱` }),
  pending_chef: (_o, chef) => ({ mood: 'surprised', line: `${chef} is waiting for your pick. Choose now and save the call 📞` }),
  confirmed: (o, chef, dish) => o.kitchen_stage === 'out_for_delivery' ? { mood: 'excited', line: `Your ${dish} is on its way! 🛵` }
    : o.kitchen_stage === 'prepared' ? { mood: 'happy', line: 'Packed and nearly out the door 📦' }
    : o.kitchen_stage === 'preparing' ? { mood: 'cooking', line: `Smell that? ${chef} is cooking your ${dish} 🍳` }
    : { mood: 'order-confirmed', line: `${dish} it is! ${chef} has you on the list 💛` },
  delivered: (_o, _c, dish) => ({ mood: 'thank-you', line: `Delivered! I hope the ${dish} tasted like home 😋` }),
  resolved: () => ({ mood: 'thank-you', line: 'All sorted. Thank you for your patience 🙏' }),
  delivery_issue: () => ({ mood: 'oops', line: 'We’re checking what happened with this delivery. You’ll hear from us today.' }),
  skipped: () => ({ mood: 'winking', line: 'You skipped this day. The meal is saved in your package 💛' }),
  unconfirmed: () => ({ mood: 'sad', line: 'Nobody chose a lunch this day, so no meal was used.' }),
  cancelled: (o) => o.cancel_reason === 'package_cancelled' ? { mood: 'sad', line: 'Your package was cancelled before this lunch.' }
    : o.cancel_reason === 'kitchen_closed' ? { mood: 'sad', line: 'The kitchen was closed this day. The meal’s value went to your Kutti Wallet 💛' }
    : { mood: 'sad', line: 'This lunch was cancelled.' },
};
const EMPTY_DAY: Partial<Record<Order['status'], string>> = {
  awaiting_selection: 'Time to choose!', pending_chef: 'Your chef will call', skipped: 'Skipped · meal saved', unconfirmed: 'Not chosen', cancelled: 'No lunch this day',
};

function PackageDayView({ order, settings, onChange }: { order: Order; settings: PublicSettings; onChange: () => void }) {
  const { profile } = useAuth();
  const [sub, setSub] = useState<Subscription | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    if (order.subscription_id) myPackages().then((l) => { if (live) setSub(l.find((x) => x.id === order.subscription_id) ?? null); }).catch(() => undefined);
    return () => { live = false; };
  }, [order.subscription_id]);

  const first = profile?.nickname || profile?.name?.split(' ')[0] || '';
  const chef = order.chef?.name?.split(' ')[0] ?? 'Your chef';
  const food = order.order_items[0];
  const photo = order.order_items.find((i) => i.dishes?.photo_url)?.dishes?.photo_url ?? null;
  const dish = food?.dish_name ?? 'lunch';
  const k = (KUTTI_FOR[order.status] ?? (() => ({ mood: 'happy' as KuttiMood, line: `Hi ${first}!` })))(order, chef, dish);
  const asks = reviewQueue([order], settings.today, { maxDays: 60 });
  const isToday = order.date === settings.today;
  const canChange = isToday && ['awaiting_selection', 'pending_chef', 'confirmed', 'skipped'].includes(order.status) && !order.kitchen_stage;
  // (a lunch auto-marked delivered at 4 PM can be reported until 9 PM)
  const canReport = order.status === 'delivered' && isToday && istHHMM(settings.server_now) < (order.delivered_auto ? '21:00' : settings.feedback_time.slice(0, 5));
  const tracked = ['confirmed', 'delivered', 'resolved', 'delivery_issue'].includes(order.status);
  const st = statusOf(order);
  const a = order.address_snapshot;
  const label = a.label === 'work' ? 'Work' : a.label === 'home' ? 'Home' : a.label ? 'Other' : 'Address';
  const m = sub ? mealSplit(sub) : null;

  async function notReceived() {
    if (!(await ask('Lunch didn’t arrive?', 'We’ll check with the delivery and sort it out today.', 'Report it', 'Not now'))) return;
    setBusy(true); setError(null);
    const { error: e } = await supabase.rpc('report_not_received', { p_order_id: order.id, p_note: null });
    setBusy(false);
    if (e) { setError(friendlyError(e)); return; }
    onChange();
  }

  return (
    <Screen header={<TopBar title={dayName(order.date)} sub={`${shortDate(order.date)} · ${order.number}`} />}>
      {/* the dish leads */}
      <View style={[{ borderRadius: R.xl, overflow: 'hidden', backgroundColor: C.surface }, CONT, SHADOW.e2]}>
        {food ? (
          <View>
            <DishImage photo={photo} category={food.category} height={210} />
            <LinearGradient colors={['rgba(20,12,20,0)', 'rgba(20,12,20,0.78)']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 120 }} />
            <View style={{ position: 'absolute', left: S.lg, right: S.lg, bottom: S.md, gap: 2 }}>
              <T style={{ fontFamily: F.bodyBold, fontSize: 12, letterSpacing: 1, color: 'rgba(255,255,255,0.85)' }} numberOfLines={1}>
                {dayName(order.date).toUpperCase()} · {order.chef?.kitchen_name?.toUpperCase() ?? 'HOMEBITE'}
              </T>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ backgroundColor: '#FFFFFF', borderRadius: 4, padding: 2 }}><FoodMark kind={food.category} size={14} /></View>
                <T style={{ fontFamily: F.display, fontSize: 26, lineHeight: 31, color: '#FFFFFF', flex: 1 }} numberOfLines={2}>{food.dish_name}</T>
              </View>
            </View>
          </View>
        ) : (
          <View style={{ padding: S.xl, alignItems: 'center', gap: S.sm, backgroundColor: C.tur100 }}>
            <Kutti state={k.mood} height={150} />
            <T v="h2" center>{EMPTY_DAY[order.status] ?? 'Your lunch'}</T>
          </View>
        )}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.sm, paddingVertical: S.md, paddingHorizontal: S.lg }}>
          <Chip label={st.label} tone={st.tone} />
          {order.selected_by === 'chef' ? <Chip label="Chosen with your chef" tone="calm" /> : null}
        </View>
      </View>

      {/* Kutti: how was it? (delivered, not rated) · otherwise what's happening */}
      {asks.length ? <ReviewAsk items={asks} first={first} today={settings.today} onChange={onChange} />
        : food ? <KuttiHost key={k.line} mood={k.mood} line={k.line} /> : <T center color={C.muted}>{k.line}</T>}

      {tracked ? (
        <View style={[{ backgroundColor: C.surface, borderRadius: R.xl, padding: S.lg, gap: S.md }, CONT, SHADOW.e1]}>
          <T v="caption" style={{ fontFamily: F.bodyBold }} numberOfLines={1}>FROM {order.chef?.kitchen_name?.toUpperCase() ?? 'THE KITCHEN'} TO YOU</T>
          <StageTracker status={order.status} stage={order.kitchen_stage ?? null} />
          {order.delivered_at ? <T v="caption">{order.delivered_auto ? `Marked delivered automatically at ${istTime(order.delivered_at)}. Didn’t get it? Tell us by 9 PM.` : `Delivered at ${istTime(order.delivered_at)}`}</T> : null}
        </View>
      ) : null}

      {order.refunds.map((r) => {
        const l = refundLine(r);
        return <Banner key={r.id} tone={l.tone === 'ok' ? 'ok' : 'warn'} title={r.status === 'processed' ? 'Refunded' : 'Refund'} body={l.text} />;
      })}

      {food || order.order_addons.length ? (
        <ListSection header="In this lunch">
          {order.order_items.map((i) => (
            <View key={i.id} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingHorizontal: S.lg, paddingVertical: S.md, backgroundColor: C.surface }}>
              <DishImage photo={i.dishes?.photo_url} category={i.category} height={44} radius={10} style={{ width: 44 }} />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <FoodMark kind={i.category} size={13} />
                  <T v="title" style={{ flex: 1 }} numberOfLines={1}>{i.dish_name}</T>
                </View>
                <T v="caption">{i.quantity > 1 ? `${i.quantity} × ` : ''}From your package{order.ratings?.[i.id] ? ` · you gave it ${'★'.repeat(order.ratings[i.id])}` : ''}</T>
              </View>
            </View>
          ))}
          {order.order_addons.map((x) => (
            <ListRow key={x.id} icon="plus" title={`${x.quantity} × ${x.name}`} subtitle={order.addons_status === 'pending_payment' ? 'Waiting for payment' : 'Add-on'} value={rupees(x.unit_price * x.quantity)} />
          ))}
        </ListSection>
      ) : null}

      {/* the package this day belongs to */}
      {sub && m ? (
        <ListSection header="Your package" footer={sub.status === 'active' ? 'Tap to see your whole package in the Kutti tab.' : undefined}>
          <ListRow icon="bag" title={sub.name} onPress={() => router.navigate('/kutti' as never)}
            subtitle={sub.status === 'active'
              ? `${m.left} of ${sub.meals} meals left${m.nvSlots ? ` · ${m.nvLeft} non-veg` : ''} · ${Math.max(0, sub.max_skips - sub.skips_used)} skips left`
              : sub.status === 'cancelled' ? 'Cancelled' : sub.status === 'completed' ? 'Completed 🎉' : 'Ended'} />
        </ListSection>
      ) : null}

      <ListSection header="Delivery">
        <ListRow icon="pin" title={label} subtitle={[a.flat_floor, a.building, placeName(a.formatted_address)].filter(Boolean).join(', ')} />
        {a.instructions ? <ListRow icon="chat" title="Note for the chef" subtitle={a.instructions} /> : null}
        {order.slot_label ? <ListRow icon="clock" title="Delivery time" value={order.slot_label} /> : null}
      </ListSection>

      {order.chef ? <CookedBy chef={order.chef} /> : null}

      {error ? <Banner tone="bad" title={error} /> : null}
      {canChange ? (
        <Button label={order.status === 'confirmed' ? 'Change my lunch' : order.status === 'skipped' ? 'Choose a lunch instead' : 'Choose my lunch'}
          variant={order.status === 'confirmed' ? 'tinted' : 'primary'} onPress={() => router.push({ pathname: '/today/[id]', params: { id: order.id } })} />
      ) : null}
      {canReport ? <Button label="Lunch not received?" variant="secondary" onPress={notReceived} loading={busy} /> : null}
    </Screen>
  );
}
