// Chef · Library: everything you set up once and reuse — dishes (photo, veg/non-veg, daily limit, available),
// weekly plans (price, meals, non-veg, veg rule) and add-ons. Posting today's menu lives on the Menu tab.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { DishImage } from '@/components/Dish';
import { Icon } from '@/components/Icon';
import { ListRow, ListSection } from '@/components/List';
import { vegRule } from '@/components/Package';
import { Press } from '@/components/Press';
import { Screen, TopBar } from '@/components/Screen';
import { RowsSkeleton } from '@/components/Skeleton';
import { Banner, FoodMark, Segmented, T } from '@/components/ui';
import { chefAddons, chefDishes, chefPlans, type ChefAddon, type ChefDish, type ChefPlan } from '@/lib/chef';
import { friendlyError } from '@/lib/errors';
import { rupees } from '@/lib/format';
import { C, CONT, F, R, S, SHADOW } from '@/theme/tokens';

type Tab = 'dishes' | 'plans' | 'addons';

export default function Library() {
  const [tab, setTab] = useState<Tab>('dishes');
  const [dishes, setDishes] = useState<ChefDish[] | null>(null);
  const [plans, setPlans] = useState<ChefPlan[]>([]);
  const [addons, setAddons] = useState<ChefAddon[]>([]);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    let live = true;
    Promise.all([chefDishes(), chefPlans(), chefAddons()])
      .then(([d, p, a]) => { if (live) { setDishes(d); setPlans(p); setAddons(a); setError(null); } })
      .catch((e) => { if (live) setError(friendlyError(e)); });
    return () => { live = false; };
  }, []));

  const add = () => router.push(tab === 'dishes' ? '/dish-edit' : tab === 'plans' ? '/plan-edit' : '/addon-edit');
  const sorted = [...(dishes ?? [])].sort((a, b) => Number(b.is_active) - Number(a.is_active) || a.category.localeCompare(b.category) || a.name.localeCompare(b.name));

  return (
    <Screen header={<TopBar title="Library" right={
      <Press onPress={add} accessibilityRole="button" accessibilityLabel={`Add ${tab === 'dishes' ? 'a dish' : tab === 'plans' ? 'a plan' : 'an add-on'}`} hitSlop={8}
        style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="plus" size={22} color={C.tint} stroke={2.6} />
      </Press>} />}>
      <Segmented options={[{ value: 'dishes', label: `Dishes ${dishes?.length ?? ''}` }, { value: 'plans', label: `Plans ${plans.length}` }, { value: 'addons', label: `Add-ons ${addons.length}` }]}
        value={tab} onChange={(v) => setTab(v as Tab)} />
      {error ? <Banner tone="bad" title={error} /> : null}
      {!dishes && !error ? <RowsSkeleton rows={3} /> : null}

      {dishes && tab === 'dishes' ? (
        <View style={{ gap: S.sm }}>
          <T v="caption" style={{ marginHorizontal: S.lg }}>Add each dish once with a good photo. Then post it on any day in two taps.</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md }}>
            {sorted.map((d) => (
              <Press key={d.id} onPress={() => router.push({ pathname: '/dish-edit', params: { id: d.id } })} scaleTo={0.97} accessibilityRole="button" accessibilityLabel={`Edit ${d.name}`}
                style={[{ width: '47.5%', backgroundColor: C.surface, borderRadius: R.lg, overflow: 'hidden', opacity: d.is_active ? 1 : 0.55 }, CONT, SHADOW.e1]}>
                <DishImage photo={d.photo_url} category={d.category} height={104} />
                <View style={{ padding: S.md, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><FoodMark kind={d.category} size={12} /><T v="title" style={{ fontSize: 15, flex: 1 }} numberOfLines={1}>{d.name}</T></View>
                  <T v="caption" numberOfLines={1}>{!d.is_active ? 'Unavailable' : d.daily_limit ? `Up to ${d.daily_limit} a day` : d.sides ?? 'No daily limit'}</T>
                </View>
              </Press>
            ))}
            <Press onPress={() => router.push('/dish-edit')} scaleTo={0.97} accessibilityRole="button" accessibilityLabel="Add a dish"
              style={[{ width: '47.5%', minHeight: 160, borderRadius: R.lg, borderWidth: 2, borderStyle: 'dashed', borderColor: C.fillStrong, alignItems: 'center', justifyContent: 'center', gap: 6 }, CONT]}>
              <Icon name="plus" size={24} color={C.tint} stroke={2.6} />
              <T style={{ fontFamily: F.bodyBold, fontSize: 15, color: C.tint }}>Add a dish</T>
            </Press>
          </View>
        </View>
      ) : null}

      {dishes && tab === 'plans' ? (
        <ListSection footer="Each plan is one option customers pick: make one per choice you offer (e.g. Pure veg, 2, 3, 4 or 5 non-veg days a week), each with your weekly price. Customers then choose 1–4 weeks; the price, lunches, non-veg and skips multiply by the weeks.">
          <ListRow icon="receipt" iconBg={C.tur100} iconTint={C.ink} title="Set package prices" subtitle="Pure veg, 1–5 non-veg days: on/off + weekly price" onPress={() => router.push('/pricing')} />
          {plans.map((p) => (
            <ListRow key={p.id} title={p.name} subtitle={`${p.meals} meals · ${vegRule(p)}${p.is_active ? '' : ' · hidden'}`} value={rupees(p.price)}
              onPress={() => router.push({ pathname: '/plan-edit', params: { id: p.id } })} />
          ))}
          <ListRow icon="plus" title="New plan" onPress={() => router.push('/plan-edit')} />
        </ListSection>
      ) : null}

      {dishes && tab === 'addons' ? (
        <ListSection footer="Extras customers can add to a day’s meal (paid from Kutti Wallet, then UPI).">
          {addons.map((a) => (
            <ListRow key={a.id} title={a.name} subtitle={`Up to ${a.max_qty} per order${a.is_active ? '' : ' · hidden'}`} value={rupees(a.price)}
              onPress={() => router.push({ pathname: '/addon-edit', params: { id: a.id } })} />
          ))}
          <ListRow icon="plus" title="New add-on" onPress={() => router.push('/addon-edit')} />
        </ListSection>
      ) : null}
    </Screen>
  );
}
