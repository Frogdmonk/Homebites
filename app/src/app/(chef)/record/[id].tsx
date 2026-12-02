// Chef · record a customer's choice (spec §22.4): after a call or WhatsApp, the chef records the dish (or a skip)
// the customer asked for. Same server rules as the customer's own choice (meals left, non-veg allowance,
// sold out, capacity, max skips); allowed after the cutoff because the chef is approving it. Add-ons stay
// with the customer (they pay for them).
import { router, useLocalSearchParams } from 'expo-router';
import { Fragment, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DishImage } from '@/components/Dish';
import { Icon } from '@/components/Icon';
import { Press } from '@/components/Press';
import { Banner, Button, Chip, FoodMark, T } from '@/components/ui';
import { packageDay, type PackageDay } from '@/lib/api';
import { ask } from '@/lib/confirm';
import { friendlyError } from '@/lib/errors';
import { shortDate } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { C, CONT, F, R, S, SHADOW } from '@/theme/tokens';

const SKIP = 'skip';

export default function RecordChoice() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const insets = useSafeAreaInsets();
  const [d, setD] = useState<PackageDay | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    packageDay(id).then((x) => {
      if (!live) return;
      setD(x);
      setPick(x.order.status === 'skipped' ? SKIP : x.order.menu_item_id);
    }).catch((e) => { if (live) setError(friendlyError(e)); });
    return () => { live = false; };
  }, [id]);

  if (!d) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.cream, padding: S.lg, gap: S.md }}>
        {error ? <Banner tone="bad" title={error} /> : <ActivityIndicator color={C.tint} />}
      </View>
    );
  }

  const who = (name ?? 'the customer').split(' ')[0];
  const current = d.items.find((i) => i.id === d.order.menu_item_id);
  const heldNv = current?.dish.category === 'non_veg' && d.order.status === 'confirmed';
  const nvLeft = d.usage.nv_remaining + (heldNv ? 1 : 0);
  const unchanged = pick === (d.order.status === 'skipped' ? SKIP : d.order.menu_item_id);
  const chosen = d.items.find((i) => i.id === pick);

  async function save() {
    if (!pick) return;
    const what = pick === SKIP ? 'skip today' : chosen?.dish.name ?? 'this dish';
    if (!(await ask(`Record “${what}” for ${who}?`, `Only record what ${who} asked for. They get a message saying you recorded it.`, 'Record', 'Cancel'))) return;
    setBusy(true); setError(null);
    const { error: e } = await supabase.rpc('chef_record_choice', { p_order_id: d!.order.id, p_menu_item_id: pick === SKIP ? null : pick, p_skip: pick === SKIP });
    setBusy(false);
    if (e) { setError(friendlyError(e)); haptic.error(); return; }
    haptic.success();
    router.back();
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.cream }}>
      <ScrollView contentContainerStyle={{ padding: S.lg, gap: S.lg, paddingBottom: S.xxl }}>
        <View style={{ gap: 4 }}>
          <T v="caption" style={{ fontFamily: F.bodyBold }}>{shortDate(d.order.date)} · {d.subscription.name}</T>
          <T v="h1">What would {who} like?</T>
        </View>

        <View style={{ flexDirection: 'row', gap: S.sm }}>
          <Stat value={`${d.usage.remaining}`} label="meals left" />
          <Stat value={`${nvLeft}`} label="non-veg left" />
          <Stat value={`${d.usage.skipped}/${d.subscription.max_skips}`} label="skips used" />
        </View>

        <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, overflow: 'hidden' }, CONT, SHADOW.e1]}>
          {d.items.length === 0 ? <T v="caption" style={{ padding: S.lg }}>No menu published for this day.</T> : null}
          {d.items.map((it, i) => {
            const nvLocked = it.dish.category === 'non_veg' && nvLeft <= 0;
            const full = it.left === 0 && it.id !== d.order.menu_item_id;
            const off = it.sold_out || nvLocked || full;
            const on = pick === it.id;
            return (
              <Fragment key={it.id}>
                {i > 0 ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: C.separator, marginLeft: 76 }} /> : null}
                <Press onPress={() => { haptic.select(); setPick(it.id); }} disabled={off} accessibilityRole="radio" accessibilityState={{ checked: on, disabled: off }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, padding: S.md, paddingHorizontal: S.lg, opacity: off ? 0.5 : 1, backgroundColor: on ? C.aub100 : C.surface }}>
                  <DishImage photo={it.dish.photo_url} category={it.dish.category} height={48} radius={12} style={{ width: 48 }} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><FoodMark kind={it.dish.category} size={12} /><T v="title" numberOfLines={2} style={{ flex: 1, fontSize: 16 }}>{it.dish.name}</T></View>
                    <T v="caption" style={{ fontSize: 12 }}>
                      {it.sold_out ? 'Sold out' : nvLocked ? 'Non-veg used up this package' : full ? 'No more left' : it.left != null ? `${it.left} left` : it.dish.sides ?? ''}
                    </T>
                  </View>
                  <Radio on={on} />
                </Press>
              </Fragment>
            );
          })}
          <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: C.separator }} />
          <Press onPress={() => { haptic.select(); setPick(SKIP); }} accessibilityRole="radio" accessibilityState={{ checked: pick === SKIP }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, padding: S.md, paddingHorizontal: S.lg, minHeight: 64, backgroundColor: pick === SKIP ? C.aub100 : C.surface }}>
            <View style={{ width: 48, height: 48, borderRadius: 12, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={20} color={C.muted} stroke={2.4} /></View>
            <View style={{ flex: 1 }}>
              <T v="title" style={{ fontSize: 16 }}>Skip today</T>
              <T v="caption" style={{ fontSize: 12 }}>The meal stays in the package (max {d.subscription.max_skips} skips)</T>
            </View>
            <Radio on={pick === SKIP} />
          </Press>
        </View>

        {d.order.addons.length ? <Chip label="Add-ons are kept as the customer paid for them" tone="muted" /> : null}
        <T v="caption">Recording works even after your cutoff, because you are approving it. The server checks meals left, non-veg and sold-out dishes.</T>
        {error ? <Banner tone="bad" title={error} /> : null}
      </ScrollView>
      <View style={{ padding: S.lg, paddingBottom: insets.bottom + S.md, borderTopWidth: 1, borderTopColor: C.separator, backgroundColor: C.cream, flexDirection: 'row', gap: S.md }}>
        <Button label="Cancel" variant="secondary" full={false} style={{ flex: 1 }} onPress={() => router.back()} />
        <Button label={pick === SKIP ? 'Record skip' : 'Record choice'} full={false} style={{ flex: 2 }} onPress={save} loading={busy} disabled={!pick || unchanged} />
      </View>
    </View>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={[{ flex: 1, backgroundColor: C.surface, borderRadius: R.md, padding: S.md, gap: 2 }, CONT, SHADOW.e1]}>
      <T style={{ fontFamily: F.display, fontSize: 24, lineHeight: 29, color: C.ink }}>{value}</T>
      <T v="caption" style={{ fontSize: 12 }} numberOfLines={1}>{label}</T>
    </View>
  );
}

function Radio({ on }: { on: boolean }) {
  return (
    <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: on ? 0 : 2, borderColor: C.fillStrong, backgroundColor: on ? C.aub : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
      {on ? <Icon name="check" size={15} color={C.white} stroke={3} /> : null}
    </View>
  );
}
