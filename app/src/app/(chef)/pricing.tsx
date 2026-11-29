// Chef · Package prices (spec §22.4): the chef decides which options to offer and what each costs a week —
// Pure veg, 1, 2, 3, 4 or 5 non-veg days a week (5 weekday lunches). Each option is one of the chef's plans
// (chef_save_plan), so customers see exactly these options and prices when they subscribe (price × weeks).
// Already-paid packages keep the price they were bought at.
import { router, useFocusEffect } from 'expo-router';
import { Fragment, useCallback, useState } from 'react';
import { StyleSheet, Switch, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KuttiFace } from '@/components/Kutti';
import { Screen, TopBar } from '@/components/Screen';
import { RowsSkeleton } from '@/components/Skeleton';
import { Banner, Button, FoodMark, T } from '@/components/ui';
import { chefPlans, type ChefPlan } from '@/lib/chef';
import { friendlyError } from '@/lib/errors';
import { rupees } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { C, CONT, F, R, S, SHADOW } from '@/theme/tokens';

const COUNTS = [0, 1, 2, 3, 4, 5];
const TITLE = (n: number) => (n === 0 ? 'Pure veg' : n === 5 ? 'Non-veg every day' : `${n} non-veg ${n === 1 ? 'day' : 'days'} a week`);
const NAME = (n: number) => (n === 0 ? 'Pure Veg' : n === 5 ? 'Full Non-Veg' : `${n}-Day Non-Veg`);
const SUB = (n: number) => (n === 0 ? '5 veg lunches' : n === 5 ? '5 non-veg lunches (veg any day)' : `${n} non-veg + ${5 - n} veg lunches`);
type Row = { n: number; plan: ChefPlan | null; on: boolean; price: string };

export default function PackagePrices() {
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    let live = true;
    chefPlans().then((plans) => {
      if (!live) return;
      setRows(COUNTS.map((n) => {
        const mine = plans.filter((p) => p.meals === 5 && p.nonveg_meals === n).sort((a, b) => Number(b.is_active) - Number(a.is_active));
        const plan = mine[0] ?? null;
        return { n, plan, on: !!plan?.is_active, price: plan ? String(plan.price / 100) : '' };
      }));
    }).catch((e) => { if (live) setError(friendlyError(e)); });
    return () => { live = false; };
  }, []));

  const set = (n: number, patch: Partial<Row>) => setRows((rs) => rs?.map((r) => (r.n === n ? { ...r, ...patch } : r)) ?? rs);
  const paise = (t: string) => Math.round(Number(t.replace(/[^\d.]/g, '')) * 100);
  const changed = (rows ?? []).filter((r) => r.on !== !!r.plan?.is_active || (r.on && paise(r.price) !== (r.plan?.price ?? 0)));
  const offered = (rows ?? []).filter((r) => r.on);

  async function save() {
    if (!rows) return;
    const bad = rows.find((r) => r.on && !(paise(r.price) > 0));
    if (bad) { setError(`Add a weekly price for “${TITLE(bad.n)}”.`); haptic.warn(); return; }
    if (!offered.length) { setError('Offer at least one option so customers can subscribe.'); haptic.warn(); return; }
    setBusy(true); setError(null);
    try {
      for (const r of changed) {
        if (!r.plan && !r.on) continue;
        const { error: e } = await supabase.rpc('chef_save_plan', {
          p_plan_id: r.plan?.id ?? null, p_name: r.plan?.name ?? NAME(r.n), p_price: r.on ? paise(r.price) : r.plan!.price,
          p_meals: 5, p_nonveg: r.n, p_description: r.plan?.description ?? SUB(r.n), p_active: r.on,
        });
        if (e) throw e;
      }
      haptic.success();
      router.back();
    } catch (e) { setError(friendlyError(e)); haptic.error(); } finally { setBusy(false); }
  }

  return (
    <Screen header={<TopBar title="Package prices" />}
      footer={<View style={{ paddingBottom: insets.bottom > 0 ? 0 : S.xs }}>
        <Button label={changed.length ? `Save prices (${changed.length} ${changed.length === 1 ? 'change' : 'changes'})` : 'No changes'} onPress={save} loading={busy} disabled={!changed.length} />
      </View>}>
      <View style={[{ backgroundColor: C.surface, borderRadius: R.xl, padding: S.lg, flexDirection: 'row', gap: S.md, alignItems: 'center' }, CONT, SHADOW.e1]}>
        <KuttiFace state="cooking" size={52} />
        <T v="callout" style={{ flex: 1 }}>Switch on the packages you offer and set each weekly price (5 weekday lunches, delivery included). Customers pick one and 1–4 weeks.</T>
      </View>

      {!rows && !error ? <RowsSkeleton rows={4} /> : null}
      {rows ? (
        <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, overflow: 'hidden' }, CONT, SHADOW.e1]}>
          {rows.map((r, i) => {
            const p = paise(r.price);
            return (
              <Fragment key={r.n}>
                {i > 0 ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: C.separator, marginLeft: S.lg }} /> : null}
                <View style={{ paddingHorizontal: S.lg, paddingVertical: S.md, gap: S.sm, backgroundColor: r.on ? C.surface : C.surface2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
                    <FoodMark kind={r.n ? 'non_veg' : 'veg'} size={16} />
                    <View style={{ flex: 1 }}>
                      <T v="title" style={{ fontSize: 16 }}>{TITLE(r.n)}</T>
                      <T v="caption" style={{ fontSize: 12 }}>{SUB(r.n)}</T>
                    </View>
                    <Switch value={r.on} onValueChange={(v) => { haptic.select(); set(r.n, { on: v }); }} trackColor={{ true: C.aub, false: C.fillStrong }} thumbColor={C.white}
                      accessibilityLabel={`Offer ${TITLE(r.n)}`} />
                  </View>
                  {r.on ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, marginLeft: 16 + S.md }}>
                      <View style={[{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface2, borderRadius: R.md, paddingHorizontal: S.md, minHeight: 44, borderWidth: 1.5, borderColor: p > 0 ? 'transparent' : C.warn }, CONT]}>
                        <T style={{ fontFamily: F.bodyBold, fontSize: 17, color: C.muted }}>₹</T>
                        <TextInput value={r.price} onChangeText={(t) => set(r.n, { price: t })} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={C.dis}
                          accessibilityLabel={`${TITLE(r.n)} weekly price in rupees`} selectionColor={C.tint} maxFontSizeMultiplier={1.4}
                          style={{ minWidth: 70, fontFamily: F.bodyBold, fontSize: 17, color: C.ink, paddingVertical: 8, paddingHorizontal: 4 }} />
                        <T v="caption">/ week</T>
                      </View>
                      <T v="caption" style={{ flex: 1 }}>{p > 0 ? `${rupees(Math.round(p / 5))} a lunch` : 'Set a price'}</T>
                    </View>
                  ) : null}
                </View>
              </Fragment>
            );
          })}
        </View>
      ) : null}

      {offered.length ? (
        <View style={{ gap: 6 }}>
          <T v="caption" style={{ marginLeft: S.lg, fontFamily: F.bodyBold }} accessibilityRole="header">Customers will see</T>
          <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, padding: S.lg, gap: S.sm }, CONT, SHADOW.e1]}>
            {offered.map((r) => (
              <View key={r.n} style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
                <FoodMark kind={r.n ? 'non_veg' : 'veg'} size={12} />
                <T v="callout" style={{ flex: 1 }}>{r.plan?.name ?? NAME(r.n)}</T>
                <T style={{ fontFamily: F.bodyBold, fontSize: 15, color: C.tint }}>{paise(r.price) > 0 ? `${rupees(paise(r.price))}/wk` : '—'}</T>
              </View>
            ))}
            <T v="caption" style={{ marginTop: 4 }}>2 weeks = 2 × the weekly price, and so on up to 4 weeks. Customers who already paid keep their price.</T>
          </View>
        </View>
      ) : null}
      {error ? <Banner tone="bad" title={error} /> : null}
    </Screen>
  );
}
