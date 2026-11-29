// Order status chips, refund lines and the compact order card used on Home and My orders.
import { View } from 'react-native';
import type { Order } from '@/lib/api';
import { rupees, shortDate } from '@/lib/format';
import { C, CONT, F, R, S, SHADOW } from '@/theme/tokens';
import { Icon } from './Icon';
import { Press } from './Press';
import { Chip, T } from './ui';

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

/** Wallet-style order card: date tile, what's in it, status, amount, refund line. */
export function OrderCard({ order, onPress, highlight }: { order: Order; onPress: () => void; highlight?: boolean }) {
  const st = statusOf(order);
  const meals = order.order_items.reduce((a, i) => a + i.quantity, 0);
  const refund = order.refunds.find((r) => r.status !== 'declined') ?? order.refunds[0];
  const [y, mo, d] = order.date.split('-').map(Number);
  const wd = WD[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()];
  const past = ['cancelled', 'expired', 'skipped', 'unconfirmed'].includes(order.status);
  const tile = highlight ? C.tur : past ? C.fill : C.tint;
  const tileInk = highlight ? C.ink : past ? C.muted : C.white;
  return (
    <Press onPress={onPress} scaleTo={0.985} accessibilityRole="button" accessibilityLabel={`Order ${order.number}, ${shortDate(order.date)}, ${st.label}`}
      style={[{ backgroundColor: C.surface, borderRadius: R.lg, padding: S.md, flexDirection: 'row', gap: S.md }, CONT, highlight ? SHADOW.e2 : SHADOW.e1,
        highlight ? { borderWidth: 2, borderColor: C.tur } : null]}>
      <View style={[{ width: 58, borderRadius: 14, backgroundColor: tile, alignItems: 'center', justifyContent: 'center', paddingVertical: S.sm }, CONT]}>
        <T style={{ fontFamily: F.bodyXBold, fontSize: 11, letterSpacing: 1, color: tileInk, opacity: 0.85 }}>{wd}</T>
        <T style={{ fontFamily: F.display, fontSize: 26, lineHeight: 30, color: tileInk }}>{d}</T>
      </View>
      <View style={{ flex: 1, gap: 4, paddingVertical: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
          <T v="title" numberOfLines={2} style={{ flex: 1 }} color={past ? C.muted : C.ink}>{itemsLine(order)}</T>
          <T v="title" color={past ? C.muted : C.tint}>{order.order_type === 'package' ? (order.addons_total ? `+${rupees(order.addons_total)}` : 'Package') : order.amount ? rupees(order.amount) : 'Free'}</T>
        </View>
        <T v="caption" numberOfLines={1}>{order.chef?.kitchen_name ? `${order.chef.kitchen_name} · ` : ''}{meals} {meals === 1 ? 'meal' : 'meals'}{order.slot_label ? ` · ${order.slot_label}` : ''}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, marginTop: 2 }}>
          <Chip label={st.label} tone={st.tone} />
          <View style={{ marginLeft: 'auto' }}><Icon name="chevronRight" size={15} color={C.dis} stroke={2.4} /></View>
        </View>
        {refund ? <T v="caption" color={refundLine(refund).tone === 'ok' ? C.ok : refundLine(refund).tone === 'warn' ? C.warn : C.muted}>{refundLine(refund).text}</T> : null}
      </View>
    </Press>
  );
}
