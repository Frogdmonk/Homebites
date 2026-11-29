// Chef · Subscribers (spec §22.6): everyone on a weekly plan with you — meals left, the non-veg allowance
// (used + held for today vs the plan), skips, and dates. Active first. Call / WhatsApp from each row.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, View } from 'react-native';
import { Avatar } from '@/components/Chef';
import { Icon } from '@/components/Icon';
import { KuttiBubble } from '@/components/Kutti';
import { Press } from '@/components/Press';
import { Screen, TopBar } from '@/components/Screen';
import { RowsSkeleton } from '@/components/Skeleton';
import { Banner, Chip, T } from '@/components/ui';
import { chefSubscribers, type SubscriberRow } from '@/lib/chef';
import { friendlyError } from '@/lib/errors';
import { shortDate } from '@/lib/format';
import { C, CONT, F, R, S, SHADOW } from '@/theme/tokens';

export default function Subscribers() {
  const [rows, setRows] = useState<SubscriberRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    let live = true;
    chefSubscribers().then((r) => { if (live) { setRows(r); setError(null); } }).catch((e) => { if (live) setError(friendlyError(e)); });
    return () => { live = false; };
  }, []));

  const active = (rows ?? []).filter((r) => r.status === 'active');
  const nvUsed = active.reduce((a, r) => a + r.nv_used + r.nv_reserved, 0);
  const nvMax = active.reduce((a, r) => a + r.nonveg_meals, 0);
  const left = active.reduce((a, r) => a + r.remaining, 0);

  return (
    <Screen header={<TopBar title="Subscribers" />}>
      {error ? <Banner tone="bad" title={error} /> : null}
      {!rows && !error ? <RowsSkeleton rows={4} /> : null}

      {rows && active.length > 0 ? (
        <View style={{ flexDirection: 'row', gap: S.sm }}>
          <Stat value={String(active.length)} label="active" />
          <Stat value={String(left)} label="meals still to cook" />
          <Stat value={`${nvUsed}/${nvMax}`} label="non-veg used" />
        </View>
      ) : null}

      {rows && rows.length === 0 ? (
        <KuttiBubble state="thinking" title="No subscribers yet" body="When someone buys one of your weekly plans, they show up here with their meals and non-veg left." />
      ) : null}

      {rows?.map((r) => {
        const nv = r.nv_used + r.nv_reserved;
        return (
          <Press key={r.subscription_id} onPress={() => router.push({ pathname: '/subscriber/[id]', params: { id: r.subscription_id } })} scaleTo={0.985} accessibilityRole="button" accessibilityLabel={`${r.customer.name}, open record`}
            style={[{ backgroundColor: C.surface, borderRadius: R.lg, padding: S.lg, gap: S.md, opacity: r.status === 'active' ? 1 : 0.7 }, CONT, SHADOW.e1]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
              <Avatar name={r.customer.name} photo={r.customer.photo_url} size={44} />
              <View style={{ flex: 1 }}>
                <T v="title" numberOfLines={1}>{r.customer.name}</T>
                <T v="caption" numberOfLines={1}>{r.name} · {shortDate(r.start_date)} – {shortDate(r.end_date)}</T>
              </View>
              <Chip label={r.status === 'active' ? 'Active' : 'Finished'} tone={r.status === 'active' ? 'ok' : 'muted'} />
            </View>
            <Meter label="Meals" used={r.used + r.reserved} max={r.meals} note={`${r.remaining} left`} />
            {r.nonveg_meals > 0 ? <Meter label="Non-veg" used={nv} max={r.nonveg_meals} note={`${r.nv_remaining} left`} brown /> : <T v="caption">Veg-only plan</T>}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
              <T v="caption" style={{ flex: 1 }}>{r.skips_used ? `${r.skips_used} ${r.skips_used === 1 ? 'skip' : 'skips'} used` : 'No skips'}</T>
              <Round icon="phone" label={`Call ${r.customer.name}`} onPress={() => Linking.openURL(`tel:+${r.customer.phone}`)} />
              <Round icon="chat" label={`WhatsApp ${r.customer.name}`} onPress={() => Linking.openURL(`https://wa.me/${r.customer.phone}`)} />
            </View>
          </Press>
        );
      })}
    </Screen>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={[{ flex: 1, backgroundColor: C.surface, borderRadius: R.md, padding: S.md, gap: 2 }, CONT, SHADOW.e1]}>
      <T style={{ fontFamily: F.display, fontSize: 24, lineHeight: 29, color: C.ink }}>{value}</T>
      <T v="caption" style={{ fontSize: 12 }} numberOfLines={2}>{label}</T>
    </View>
  );
}

function Meter({ label, used, max, note, brown }: { label: string; used: number; max: number; note: string; brown?: boolean }) {
  const pct = max ? Math.min(100, (used / max) * 100) : 0;
  return (
    <View style={{ gap: 4 }} accessible accessibilityLabel={`${label}: ${used} of ${max} used, ${note}`}>
      <View style={{ flexDirection: 'row' }}>
        <T v="caption" style={{ flex: 1, fontFamily: F.bodyBold, color: C.ink }}>{label} · {used}/{max}</T>
        <T v="caption">{note}</T>
      </View>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: C.fill, overflow: 'hidden' }}>
        <View style={{ width: `${pct}%`, height: '100%', borderRadius: 4, backgroundColor: brown ? C.nv : C.tint }} />
      </View>
    </View>
  );
}

function Round({ icon, label, onPress }: { icon: 'phone' | 'chat'; label: string; onPress: () => void }) {
  return (
    <Press onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      style={[{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.aub100, alignItems: 'center', justifyContent: 'center' }, CONT]}>
      <Icon name={icon} size={18} color={C.tint} stroke={2.2} />
    </Press>
  );
}
