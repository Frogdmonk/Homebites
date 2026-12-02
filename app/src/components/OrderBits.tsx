// Order status chips, refund lines and the compact order card used on Home and My orders.
import { router } from 'expo-router';
import { View } from 'react-native';
import type { Order } from '@/lib/api';
import { rupees, shortDate } from '@/lib/format';
import { C, CONT, F, R, S, SHADOW } from '@/theme/tokens';
import { Icon } from './Icon';
import { KuttiFace } from './Kutti';
import { Press } from './Press';
import { DishImage } from './Dish';
import { Chip, FoodMark, T } from './ui';

type Tone = 'calm' | 'ok' | 'warn' | 'bad' | 'free' | 'muted';
export function statusOf(o: Pick<Order, 'status' | 'order_type'>): { label: string; tone: Tone } {
  switch (o.status) {
    case 'awaiting_payment': return { label: 'Payment not finished', tone: 'warn' };
    case 'confirmed': return { label: o.order_type === 'free_meal' ? 'Free meal · confirmed' : 'Confirmed', tone: o.order_type === 'free_meal' ? 'free' : 'ok' };
    case 'delivered': return { label: 'Delivered', tone: 'ok' };
    case 'delivery_issue': return { label: 'We’re checking', tone: 'warn' };
    case 'resolved': return { label: 'Sorted', tone: 'calm' };
    case 'cancelled': return { label: 'Cancelled', tone: 'muted' };
    case 'expired': return { label: 'Not paid · closed', tone: 'muted' };
    case 'awaiting_selection': return { label: 'Choose today’s meal', tone: 'warn' };
    case 'pending_chef': return { label: 'Chef will call', tone: 'warn' };
    case 'skipped': return { label: 'Skipped · meal kept', tone: 'muted' };
    case 'unconfirmed': return { label: 'Not chosen · meal kept', tone: 'muted' };
  }
}

export function refundLine(r: Order['refunds'][number]): { text: string; tone: Tone } {
  switch (r.status) {
    case 'pending_review': return { text: 'We’re checking what happened. You’ll hear from us today.', tone: 'warn' };
    case 'requested': return { text: `Refund of ${rupees(r.amount)} is on the way to your UPI.`, tone: 'calm' };
    case 'processed': return { text: `${rupees(r.amount)} refunded to your UPI. It usually shows within minutes, at most 5–7 working days.`, tone: 'ok' };
    case 'failed': return { text: `Refund of ${rupees(r.amount)} is being retried.`, tone: 'warn' };
    case 'declined': return { text: r.decision_note ? `No refund: ${r.decision_note}` : 'No refund for this order.', tone: 'muted' };
  }
}

export function itemsLine(o: Pick<Order, 'order_items'>) {
  return o.order_items.map((i) => `${i.quantity} × ${i.dish_name}`).join(', ');
}

const WD = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

/** Order card: the date tile (day + date), what's in it, and the dish photo; status, your stars, amount below. */
export function OrderCard({ order, onPress, highlight }: { order: Order; onPress: () => void; highlight?: boolean }) {
  const st = statusOf(order);
  const refund = order.refunds.find((r) => r.status !== 'declined') ?? order.refunds[0];
  const [y, mo, d] = order.date.split('-').map(Number);
  const wd = WD[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()];
  const past = ['cancelled', 'expired', 'skipped', 'unconfirmed'].includes(order.status);
  const tile = highlight ? C.tur : past ? C.fill : C.tint;
  const tileInk = highlight ? C.ink : past ? C.muted : C.white;
  const food = order.order_items[0];
  const photo = order.order_items.find((i) => i.dishes?.photo_url)?.dishes?.photo_url ?? null;
  const title = itemsLine(order) || EMPTY_TITLE[order.status] || st.label;
  const amount = order.order_type === 'package' ? (order.addons_total ? `+${rupees(order.addons_total)}` : '') : order.amount ? rupees(order.amount) : 'Free';
  return (
    <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, padding: S.md, gap: S.md }, CONT, highlight ? SHADOW.e2 : SHADOW.e1,
      highlight ? { borderWidth: 2, borderColor: C.tur } : null]}>
      {/* (the card is not one big button: the Rate pill below is its own button, and buttons can't be nested) */}
      <Press onPress={onPress} scaleTo={0.985} accessibilityRole="button" accessibilityLabel={`${title}, ${shortDate(order.date)}, ${st.label}`}
        style={{ flexDirection: 'row', gap: S.md, alignItems: 'center' }}>
        <View style={[{ width: 54, height: 66, borderRadius: 14, backgroundColor: tile, alignItems: 'center', justifyContent: 'center' }, CONT]}>
          <T style={{ fontFamily: F.bodyXBold, fontSize: 11, letterSpacing: 1, color: tileInk, opacity: 0.85 }}>{wd}</T>
          <T style={{ fontFamily: F.display, fontSize: 26, lineHeight: 30, color: tileInk }}>{d}</T>
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
            {food ? <View style={{ paddingTop: 3 }}><FoodMark kind={food.category} size={13} /></View> : null}
            <T v="title" numberOfLines={2} style={{ flex: 1 }} color={past ? C.muted : C.ink}>{title}</T>
          </View>
          <T v="caption" numberOfLines={1}>{[order.chef?.kitchen_name, order.slot_label].filter(Boolean).join(' · ') || (order.order_type === 'package' ? 'From your package' : '')}</T>
        </View>
        {/* the dish itself (or Kutti, on a day without a dish) */}
        {food ? (
          <DishImage photo={photo} category={food.category} height={66} radius={14} style={[{ width: 66 }, past ? { opacity: 0.55 } : null]} />
        ) : (
          <View style={[{ width: 66, height: 66, borderRadius: 14, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' }, CONT]}>
            <KuttiFace state={EMPTY_MOOD[order.status] ?? 'thinking'} size={48} ring={false} bg={C.fill} />
          </View>
        )}
      </Press>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
        <Press onPress={onPress} scaleTo={0.97} accessible={false} importantForAccessibility="no-hide-descendants"><Chip label={st.label} tone={st.tone} /></Press>
        <RatedOrAsk order={order} />
        <Press onPress={onPress} scaleTo={0.97} accessible={false} importantForAccessibility="no-hide-descendants"
          style={{ flex: 1, minHeight: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>
          {amount ? <T style={{ fontFamily: F.bodyBold, fontSize: 15, color: past ? C.muted : C.tint }}>{amount}</T> : null}
          <Icon name="chevronRight" size={15} color={C.dis} stroke={2.4} />
        </Press>
      </View>
      {refund ? <T v="caption" color={refundLine(refund).tone === 'ok' ? C.ok : refundLine(refund).tone === 'warn' ? C.warn : C.muted}>{refundLine(refund).text}</T> : null}
    </View>
  );
}

// A package day with no dish yet / any more: say what happened instead
const EMPTY_TITLE: Partial<Record<Order['status'], string>> = {
  skipped: 'Skipped · meal saved', unconfirmed: 'Not chosen', awaiting_selection: 'Choose today’s lunch', pending_chef: 'Your chef will call',
  cancelled: 'No lunch this day', expired: 'Not paid',
};
const EMPTY_MOOD: Partial<Record<Order['status'], 'winking' | 'sad' | 'thinking' | 'excited' | 'surprised'>> = {
  skipped: 'winking', unconfirmed: 'sad', cancelled: 'sad', expired: 'sad', awaiting_selection: 'excited', pending_chef: 'surprised',
};

/** On a delivered lunch: your stars once you've rated it, otherwise Kutti's little "Rate" pill. */
function RatedOrAsk({ order }: { order: Order }) {
  if (order.status !== 'delivered' && order.status !== 'resolved') return null;
  const given = Object.values(order.ratings ?? {});
  const left = order.order_items.length - given.length;
  if (left > 0) {
    return (
      <Press onPress={() => router.push({ pathname: '/feedback/[id]', params: { id: order.id } })} scaleTo={0.94} hitSlop={6}
        accessibilityRole="button" accessibilityLabel="Kutti asks: how was it? Rate this lunch"
        style={[{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.tur100, borderRadius: R.pill, paddingLeft: 2, paddingRight: 10, minHeight: 28 }, CONT]}>
        <KuttiFace state="thinking" size={24} ring={false} bg={C.tur100} />
        <Icon name="star" size={13} color={C.tur} fill={C.tur} />
        <T style={{ fontFamily: F.bodyBold, fontSize: 13, lineHeight: 17, color: C.ink }}>Rate</T>
      </Press>
    );
  }
  const avg = Math.round(given.reduce((a, b) => a + b, 0) / Math.max(1, given.length));
  return (
    <View style={{ flexDirection: 'row', gap: 1 }} accessible accessibilityLabel={`You rated it ${avg} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => <Icon key={n} name="star" size={13} color={n <= avg ? C.tur : C.dis} fill={n <= avg ? C.tur : 'none'} stroke={1.8} />)}
    </View>
  );
}
