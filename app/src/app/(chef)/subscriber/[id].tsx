// Chef · one subscriber's record (spec §22.6): who they are, their plan and veg rule, meals / veg / non-veg left,
// skips, every day of the package (dish, status, kitchen stage), and actions: call, WhatsApp, change today's choice.
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Fragment, useCallback, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { Avatar } from '@/components/Chef';
import { Icon } from '@/components/Icon';
import { vegRule } from '@/components/Package';
import { Press } from '@/components/Press';
import { Screen, TopBar } from '@/components/Screen';
import { RowsSkeleton } from '@/components/Skeleton';
import { Banner, Button, Chip, FoodMark, T } from '@/components/ui';
import { getSettings } from '@/lib/api';
import { chefSubscribers, type SubscriberRow } from '@/lib/chef';
import { friendlyError } from '@/lib/errors';
import { dayName, shortDate } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { C, CONT, F, R, S, SHADOW } from '@/theme/tokens';

type Day = { id: string; date: string; status: string; kitchen_stage: string | null; selected_by: string | null; order_items: { dish_name: string; category: 'veg' | 'non_veg' }[] };
type Sub = SubscriberRow & { veg_flexible?: boolean; veg_remaining?: number; veg_max?: number; veg_used?: number; veg_reserved?: number };

const STATUS: Record<string, string> = {
  awaiting_selection: 'Not chosen yet', pending_chef: 'Needs a call', confirmed: 'Confirmed', skipped: 'Skipped', unconfirmed: 'Not scheduled',
  delivered: 'Delivered', delivery_issue: 'To verify', resolved: 'Sorted', cancelled: 'Kitchen closed',
};
const STAGE: Record<string, string> = { preparing: 'Cooking', prepared: 'Packed', out_for_delivery: 'On the way' };

export default function SubscriberRecord() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [sub, setSub] = useState<Sub | null>(null);
  const [days, setDays] = useState<Day[]>([]);
  const [today, setToday] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    let live = true;
    (async () => {
      const [rows, s, d] = await Promise.all([
        chefSubscribers(),
        getSettings(),
        supabase.from('orders').select('id, date, status, kitchen_stage, selected_by, order_items(dish_name, category)').eq('subscription_id', id).order('date'),
      ]);
      if (d.error) throw d.error;
      if (!live) return;
      setSub((rows.find((r) => r.subscription_id === id) as Sub) ?? null); setDays((d.data ?? []) as Day[]); setToday(s.today); setError(null);
    })().catch((e) => { if (live) setError(friendlyError(e)); });
    return () => { live = false; };
  }, [id]));

  if (!sub) return <Screen header={<TopBar title="Subscriber" />}>{error ? <Banner tone="bad" title={error} /> : <RowsSkeleton rows={3} />}</Screen>;
  const first = sub.customer.name.split(' ')[0];
  const todayOrder = days.find((d) => d.date === today);
  const canRecord = !!todayOrder && ['awaiting_selection', 'pending_chef', 'confirmed', 'skipped', 'unconfirmed'].includes(todayOrder.status) && !todayOrder.kitchen_stage;
  const nv = sub.nv_used + sub.nv_reserved;
  const strict = sub.veg_flexible === false;

  return (
    <Screen header={<TopBar title={first} />}>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <Avatar name={sub.customer.name} photo={sub.customer.photo_url} size={88} ring />
        <T v="h1" center>{sub.customer.name}</T>
        <T v="caption" center>{sub.name} · {vegRule({ meals: sub.meals, nonveg_meals: sub.nonveg_meals, veg_flexible: !strict })}</T>
        <Chip label={`${shortDate(sub.start_date)} → ${shortDate(sub.end_date)}`} tone={sub.status === 'active' ? 'calm' : 'muted'} />
      </View>

      <View style={{ flexDirection: 'row', gap: S.sm }}>
        <Round icon="phone" label="Call" onPress={() => Linking.openURL(`tel:+${sub.customer.phone}`)} />
        <Round icon="chat" label="WhatsApp" onPress={() => Linking.openURL(`https://wa.me/${sub.customer.phone}?text=${encodeURIComponent(`Hi ${first}! `)}`)} />
      </View>
      {canRecord ? <Button label="Change today’s choice" variant="secondary" icon={<Icon name="edit" size={18} color={C.tint} />}
        onPress={() => router.push({ pathname: '/record/[id]', params: { id: todayOrder!.id, name: sub.customer.name } })} /> : null}

      <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, padding: S.lg, gap: S.md }, CONT, SHADOW.e1]}>
        <Meter label="Meals" used={sub.used + sub.reserved} max={sub.meals} note={`${sub.remaining} left`} />
        {strict && sub.veg_max != null ? <Meter label="Veg" used={(sub.veg_used ?? 0) + (sub.veg_reserved ?? 0)} max={sub.veg_max} note={`${Math.max(0, sub.veg_remaining ?? 0)} left`} color={C.veg} /> : null}
        {sub.nonveg_meals > 0 ? <Meter label="Non-veg" used={nv} max={sub.nonveg_meals} note={`${Math.max(0, sub.nv_remaining)} left`} color={C.nv} /> : null}
        <T v="caption">{sub.skips_used ? `${sub.skips_used} ${sub.skips_used === 1 ? 'skip' : 'skips'} used` : 'No skips used'} · “used” counts delivered meals; booked meals are held until delivery.</T>
      </View>

      <View style={{ gap: 6 }}>
        <T v="caption" style={{ marginLeft: S.lg, fontFamily: F.bodyBold }} accessibilityRole="header">Days</T>
        <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, overflow: 'hidden' }, CONT, SHADOW.e1]}>
          {days.length === 0 ? <T v="caption" style={{ padding: S.lg }}>No days yet. They appear as you publish menus.</T> : null}
          {days.map((d, i) => {
            const it = d.order_items[0];
            const st = d.status === 'confirmed' && d.kitchen_stage ? STAGE[d.kitchen_stage] : STATUS[d.status] ?? d.status;
            return (
              <Fragment key={d.id}>
                {i > 0 ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: C.separator, marginLeft: S.lg }} /> : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingHorizontal: S.lg, paddingVertical: S.md, minHeight: 56 }}>
                  <View style={{ width: 52 }}>
                    <T v="caption" style={{ fontFamily: F.bodyBold, color: C.ink }}>{dayName(d.date).slice(0, 3)}</T>
                    <T v="caption" style={{ fontSize: 12 }}>{shortDate(d.date)}</T>
                  </View>
                  <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    {it && d.status !== 'skipped' ? <FoodMark kind={it.category} size={12} /> : null}
                    <T v="callout" numberOfLines={1} style={{ flex: 1 }}>{it && d.status !== 'skipped' ? it.dish_name : '—'}</T>
                  </View>
                  <Chip label={`${st}${d.selected_by === 'chef' ? ' · by you' : ''}`} tone={['delivered', 'resolved'].includes(d.status) ? 'ok' : d.status === 'confirmed' ? 'calm' : d.status === 'skipped' ? 'muted' : 'warn'} />
                </View>
              </Fragment>
            );
          })}
        </View>
      </View>
    </Screen>
  );
}

function Meter({ label, used, max, note, color = C.tint }: { label: string; used: number; max: number; note: string; color?: string }) {
  const pct = max ? Math.min(100, (used / max) * 100) : 0;
  return (
    <View style={{ gap: 4 }} accessible accessibilityLabel={`${label}: ${used} of ${max}, ${note}`}>
      <View style={{ flexDirection: 'row' }}>
        <T v="caption" style={{ flex: 1, fontFamily: F.bodyBold, color: C.ink }}>{label} · {used}/{max}</T>
        <T v="caption">{note}</T>
      </View>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: C.fill, overflow: 'hidden' }}>
        <View style={{ width: `${pct}%`, height: '100%', borderRadius: 4, backgroundColor: color }} />
      </View>
    </View>
  );
}

function Round({ icon, label, onPress }: { icon: 'phone' | 'chat'; label: string; onPress: () => void }) {
  return (
    <Press onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      style={[{ flex: 1, flexDirection: 'row', gap: 8, minHeight: 48, borderRadius: R.pill, backgroundColor: C.aub100, alignItems: 'center', justifyContent: 'center' }, CONT]}>
      <Icon name={icon} size={18} color={C.tint} stroke={2.2} />
      <T style={{ fontFamily: F.bodyBold, fontSize: 15, color: C.tint }}>{label}</T>
    </Press>
  );
}
