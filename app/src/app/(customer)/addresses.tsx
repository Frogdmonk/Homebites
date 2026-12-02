// Saved addresses (spec §15.1 #4): pick one for tomorrow's lunch, add, edit, delete. Out-of-range ones are marked.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Icon, type IconName } from '@/components/Icon';
import { KuttiBubble } from '@/components/Kutti';
import { ListSection } from '@/components/List';
import { Press } from '@/components/Press';
import { RowsSkeleton } from '@/components/Skeleton';
import { Screen, TopBar } from '@/components/Screen';
import { Banner, Button, Chip, T } from '@/components/ui';
import { getAddresses, type Address } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useCart } from '@/lib/cart';
import { ask } from '@/lib/confirm';
import { friendlyError } from '@/lib/errors';
import { placeName } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { C, CONT, S } from '@/theme/tokens';

const ICON: Record<Address['label'], IconName> = { home: 'home', work: 'work', other: 'pin' };
const NAME = { home: 'Home', work: 'Work', other: 'Other' } as const;

export default function Addresses() {
  const { profile, refreshProfile } = useAuth();
  const cart = useCart();
  const [list, setList] = useState<Address[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    let live = true;
    getAddresses()
      .then((a) => { if (live) setList(a); })
      .catch((e) => { if (live) setError(friendlyError(e)); });
    return () => { live = false; };
  }, []);
  useFocusEffect(load);

  const selected = cart.addressId ?? profile?.default_address_id;

  async function choose(a: Address) {
    if (!a.in_range) return;
    setBusyId(a.id); setError(null);
    // make it the default too, so next time it's already picked
    const { error: e } = await supabase.rpc('save_address', {
      p_lat: a.lat, p_lng: a.lng, p_formatted: a.formatted_address, p_label: a.label, p_flat_floor: a.flat_floor, p_building: a.building,
      p_landmark: a.landmark, p_instructions: a.instructions, p_make_default: true, p_address_id: a.id,
    });
    setBusyId(null);
    if (e) { setError(friendlyError(e)); return; }
    cart.setAddressId(a.id);
    await refreshProfile();
    router.back();
  }

  async function remove(a: Address) {
    if (!(await ask('Delete this address?', [a.building, placeName(a.formatted_address)].filter(Boolean).join(', '), 'Delete', 'Keep', true))) return;
    const { error: e } = await supabase.rpc('delete_address', { p_address_id: a.id });
    if (e) { setError(friendlyError(e)); return; }
    if (cart.addressId === a.id) cart.setAddressId(null);
    await refreshProfile();
    load();
  }

  return (
    <Screen header={<TopBar title="Addresses" large />}
      footer={<Button label="Add a new address" variant="tinted" icon={<Icon name="plus" color={C.tint} stroke={2.6} />} onPress={() => router.push({ pathname: '/location', params: { ret: 'addresses' } })} />}>
      {!list ? <RowsSkeleton rows={2} /> : null}
      {list && list.length === 0 ? (
        <KuttiBubble state="thinking" title="No addresses yet" body="Pin your office or home on the map and I’ll check we deliver there." />
      ) : null}
      {error ? <Banner tone="bad" title={error} /> : null}
      {list && list.length > 0 ? (
        <ListSection header="Tap one to deliver there" footer="Each chef delivers within their own distance, so different addresses can show different chefs.">
          {list.map((a) => {
            const on = a.id === selected;
            return (
              <Press key={a.id} onPress={() => choose(a)} disabled={!a.in_range || !!busyId} scaleTo={0.99} accessibilityRole="radio" accessibilityState={{ selected: on, disabled: !a.in_range }}
                style={{ flexDirection: 'row', gap: S.md, paddingLeft: S.lg, paddingRight: S.sm, paddingVertical: S.md, backgroundColor: on ? C.aub50 : C.surface }}>
                <View style={[{ width: 36, height: 36, borderRadius: 10, backgroundColor: a.in_range ? C.aub100 : C.bad100, alignItems: 'center', justifyContent: 'center', marginTop: 2 }, CONT]}>
                  <Icon name={ICON[a.label]} color={a.in_range ? C.tint : C.bad} size={19} />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
                    <T v="title">{NAME[a.label]}</T>
                    {busyId === a.id ? <ActivityIndicator color={C.tint} size="small" /> : on ? <Icon name="check" size={16} color={C.tint} stroke={2.8} /> : null}
                  </View>
                  <T v="caption" numberOfLines={3} style={{ fontSize: 14, lineHeight: 19 }}>{[a.flat_floor, a.building, placeName(a.formatted_address)].filter(Boolean).join(', ')}</T>
                  {a.landmark ? <T v="caption">Landmark: {a.landmark}</T> : null}
                  <View style={{ marginTop: 2 }}>
                    {a.in_range
                      ? <Chip label={`${a.chefs_nearby} home ${a.chefs_nearby === 1 ? 'chef delivers' : 'chefs deliver'} here`} tone={on ? 'calm' : 'muted'} />
                      : <Chip label="No chef delivers here yet" tone="bad" />}
                  </View>
                </View>
                <View style={{ justifyContent: 'center' }}>
                  <Pressable onPress={() => router.push({ pathname: '/location', params: { ret: 'addresses', id: a.id, lat: String(a.lat), lng: String(a.lng) } })}
                    accessibilityRole="button" accessibilityLabel={`Edit ${NAME[a.label]} address`} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="edit" color={C.tint} size={19} />
                  </Pressable>
                  <Pressable onPress={() => remove(a)} accessibilityRole="button" accessibilityLabel={`Delete ${NAME[a.label]} address`} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="trash" color={C.bad} size={19} />
                  </Pressable>
                </View>
              </Press>
            );
          })}
        </ListSection>
      ) : null}
    </Screen>
  );
}
