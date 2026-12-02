// Chef · Earnings (spec §21.5): this week's money (food + delivery − refunds − commission) and weekly payouts
// that HomeBite sends to your UPI. Same maths as the payout the owner creates.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ListRow, ListSection } from '@/components/List';
import { TabScene } from '@/components/Motion';
import { RowsSkeleton } from '@/components/Skeleton';
import { Banner, Segmented, T } from '@/components/ui';
import { getSettings } from '@/lib/api';
import { chefMe, chefMoney, weekOf, type ChefMe, type Money } from '@/lib/chef';
import { friendlyError } from '@/lib/errors';
import { rupees, shortDate } from '@/lib/format';
import { C, CONT, F, R, S, SHADOW, GRAD, HERO_EDGE } from '@/theme/tokens';

export default function Earnings() {
  const [which, setWhich] = useState<'this' | 'last'>('this');
  const [money, setMoney] = useState<Money | null>(null);
  const [me, setMe] = useState<ChefMe | null>(null);
  const [period, setPeriod] = useState<{ from: string; to: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    let live = true;
    (async () => {
      const s = await getSettings();
      const wk = weekOf(s.today);
      const p = which === 'this' ? wk : weekOf(new Date(new Date(wk.from).getTime() - 864e5).toISOString().slice(0, 10));
      const [m, c] = await Promise.all([chefMoney(p.from, p.to), chefMe()]);
      if (live) { setMoney(m); setMe(c); setPeriod(p); setError(null); }
    })().catch((e) => { if (live) setError(friendlyError(e)); }).finally(() => { if (live) setRefreshing(false); });
    return () => { live = false; };
  }, [which]);
  useFocusEffect(load);

  return (
    <TabScene>
    <ScrollView style={{ flex: 1, backgroundColor: C.cream }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingTop: S.sm, paddingHorizontal: S.lg, paddingBottom: S.xxxl, gap: S.lg }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={C.tint} />}>
      <Segmented options={[{ value: 'this', label: 'This week' }, { value: 'last', label: 'Last week' }]} value={which} onChange={(v) => setWhich(v as 'this' | 'last')} />
      {error ? <Banner tone="bad" title={error} /> : null}
      {!money && !error ? <RowsSkeleton rows={2} /> : null}
      {money && period ? (
        <>
          <LinearGradient colors={GRAD.hero} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={[HERO_EDGE, { borderRadius: R.xl, padding: S.xl, gap: 4 }, CONT, SHADOW.e3]}>
            <T v="caption" color={C.creamOnAub} style={{ fontFamily: F.bodyBold }}>{shortDate(period.from)} – {shortDate(period.to)}</T>
            <T style={{ fontFamily: F.display, fontSize: 44, lineHeight: 50, color: C.white }}>{rupees(money.amount)}</T>
            <T v="callout" color={C.creamOnAub}>{money.orders} {money.orders === 1 ? 'lunch' : 'lunches'} delivered{money.free_meals ? ` · ${money.free_meals} free meals given` : ''}</T>
          </LinearGradient>
          <ListSection header="How it adds up" footer="Delivery charges are all yours. Commission applies to food only.">
            <ListRow title="Food" value={rupees(money.food_total)} />
            <ListRow title="Delivery charges" value={rupees(money.delivery_total)} />
            <ListRow title="Refunds" value={money.refunds_total ? `− ${rupees(money.refunds_total)}` : rupees(0)} />
            <ListRow title="HomeBite commission" value={money.commission ? `− ${rupees(money.commission)}` : 'None'} />
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: S.lg, paddingVertical: S.md, backgroundColor: C.surface }}>
              <T v="title" style={{ flex: 1 }}>Your payout</T>
              <T style={{ fontFamily: F.display, fontSize: 22, lineHeight: 27, color: C.ink }}>{rupees(money.amount)}</T>
            </View>
          </ListSection>
          {money.to_verify ? <Banner tone="warn" title={`${money.to_verify} delivery ${money.to_verify === 1 ? 'problem' : 'problems'} to verify`} body="Open Today to decide the refund." /> : null}
          <ListSection header="Payouts" footer={me?.upi_id ? `Paid weekly to ${me.upi_id}.` : 'Add your UPI ID in Kitchen to receive payouts.'}>
            {money.payouts.length === 0 ? <ListRow title="No payouts yet" subtitle="Your first payout is created after your first full week." /> : null}
            {money.payouts.map((p) => (
              <ListRow key={p.id} icon={p.status === 'paid' ? 'check' : 'clock'} iconBg={p.status === 'paid' ? C.ok100 : C.tur100} iconTint={p.status === 'paid' ? C.ok : C.ink}
                title={`${shortDate(p.period_start)} – ${shortDate(p.period_end)}`}
                subtitle={p.status === 'paid' ? `Paid${p.method ? ` by ${p.method}` : ''}${p.reference ? ` · ${p.reference}` : ''}` : 'On its way'} value={rupees(p.amount)} />
            ))}
          </ListSection>
        </>
      ) : null}
    </ScrollView>
    </TabScene>
  );
}
