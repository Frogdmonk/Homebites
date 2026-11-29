// Chef · weekly plan editor (sheet, spec §22.1): name, price for the package, meals, how many may be non-veg,
// a short description, and on/off. Changes apply to new purchases only; paid packages keep what they bought.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ListRow, ListSection } from '@/components/List';
import { Banner, Button, Field, T } from '@/components/ui';
import { chefPlans } from '@/lib/chef';
import { friendlyError } from '@/lib/errors';
import { rupees } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { C, S } from '@/theme/tokens';

export default function PlanEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [meals, setMeals] = useState('5');
  const [nonveg, setNonveg] = useState('2');
  const [desc, setDesc] = useState('');
  const [active, setActive] = useState(true);
  const [flex, setFlex] = useState(true);   // customers may take veg on a non-veg day
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let live = true;
    chefPlans().then((ps) => {
      const p = ps.find((x) => x.id === id);
      if (!live || !p) return;
      setName(p.name); setPrice(String(p.price / 100)); setMeals(String(p.meals)); setNonveg(String(p.nonveg_meals)); setDesc(p.description ?? ''); setActive(p.is_active); setFlex(p.veg_flexible);
    }).catch(() => undefined);
    return () => { live = false; };
  }, [id]);

  const paise = Math.round(Number(price.replace(/[^\d.]/g, '')) * 100);
  const m = Number(meals), nv = Number(nonveg);
  const perMeal = paise && m > 0 ? Math.round(paise / m) : 0;

  const showError = (m: string) => { if (__DEV__) console.warn('[form]', m); setError(m); haptic.warn(); };
  async function save() {
    if (!name.trim()) { showError('Give your plan a name.'); return; }
    if (!paise) { showError('Add a price for the package.'); return; }
    if (!Number.isInteger(m) || m < 1) { showError('Meals must be 1 or more.'); return; }
    if (!Number.isInteger(nv) || nv < 0 || nv > m) { showError('Non-veg meals must be between 0 and the number of meals.'); return; }
    setBusy(true); setError(null);
    const { data: saved, error: e } = await supabase.rpc('chef_save_plan', { p_plan_id: id ?? null, p_name: name.trim(), p_price: paise, p_meals: m, p_nonveg: nv, p_description: desc.trim() || null, p_active: active });
    if (e) { setBusy(false); setError(friendlyError(e)); haptic.error(); return; }
    const { error: e2 } = await supabase.rpc('chef_set_plan_veg_rule', { p_plan_id: (saved as { id: string }).id, p_veg_flexible: flex });
    setBusy(false);
    if (e2) { setError(friendlyError(e2)); haptic.error(); return; }
    haptic.success();
    router.back();
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.cream }}>
      <ScrollView contentContainerStyle={{ padding: S.lg, gap: S.lg, paddingBottom: S.xxl }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive">
        <T v="h1">{id ? 'Edit plan' : 'New weekly plan'}</T>
        <Field label="Plan name" value={name} onChangeText={setName} placeholder="e.g. Weekly Lunch" maxLength={60} />
        <Field label="Price for the package (₹)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="e.g. 500" prefix="₹"
          hint={perMeal ? `About ${rupees(perMeal)} a meal · delivery included` : 'Delivery is included in this price.'} />
        <View style={{ flexDirection: 'row', gap: S.md }}>
          <View style={{ flex: 1 }}><Field label="Meals" value={meals} onChangeText={setMeals} keyboardType="number-pad" placeholder="5" /></View>
          <View style={{ flex: 1 }}><Field label="Non-veg (max)" value={nonveg} onChangeText={setNonveg} keyboardType="number-pad" placeholder="2" /></View>
        </View>
        {nv > 0 && nv < m ? (
          <ListSection footer={flex
            ? `Up to ${nv} non-veg; customers can pick veg on any day instead.`
            : `Exactly up to ${m - nv} veg and ${nv} non-veg days. Once the veg days are used, customers pick non-veg (or skip).`}>
            <ListRow title="Customers can take veg instead of non-veg" chevron={false}
              right={<Switch value={flex} onValueChange={(v) => { haptic.select(); setFlex(v); }} trackColor={{ true: C.aub, false: C.fillStrong }} thumbColor={C.white} accessibilityLabel="Customers can take veg instead of non-veg" />} />
          </ListSection>
        ) : <T v="caption">{nv === 0 ? 'A veg-only plan.' : 'Non-veg every day; customers can still pick veg if it’s on the menu.'} Customers choose each weekday.</T>}
        <Field label="Description (optional)" value={desc} onChangeText={setDesc} multiline placeholder="What makes your week special?" style={{ minHeight: 72, textAlignVertical: 'top' }} />
        <ListSection footer={active ? 'Customers near you can buy this plan.' : 'Hidden from new customers. Current packages carry on.'}>
          <ListRow title="Available to buy" chevron={false}
            right={<Switch value={active} onValueChange={(v) => { haptic.select(); setActive(v); }} trackColor={{ true: C.aub, false: C.fillStrong }} thumbColor={C.white} accessibilityLabel="Available to buy" />} />
        </ListSection>
        {id ? <T v="caption">Changes apply to new purchases. Customers who already paid keep the plan they bought.</T> : null}
      </ScrollView>
      <View style={{ padding: S.lg, paddingBottom: insets.bottom + S.md, borderTopWidth: 1, borderTopColor: C.separator, backgroundColor: C.cream, gap: S.md }}>
        {error ? <Banner tone="bad" title={error} /> : null}
        <View style={{ flexDirection: 'row', gap: S.md }}>
          <Button label="Cancel" variant="secondary" full={false} style={{ flex: 1 }} onPress={() => router.back()} />
          <Button label={id ? 'Save' : 'Add plan'} full={false} style={{ flex: 2 }} onPress={save} loading={busy} />
        </View>
      </View>
    </View>
  );
}
