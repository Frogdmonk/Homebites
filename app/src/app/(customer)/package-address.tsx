// Change where your package's lunches are delivered (e.g. office → home). Pick one of your saved addresses; it applies
// from the next lunch you haven't chosen yet (a chosen or cooking lunch keeps the address the chef planned for).
// The server refuses an address the chef doesn't deliver to (package_set_address).
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { KuttiBubble } from '@/components/Kutti';
import { ListRow, ListSection } from '@/components/List';
import { Press } from '@/components/Press';
import { Screen, TopBar } from '@/components/Screen';
import { Banner, T } from '@/components/ui';
import { getAddresses, myPackages, packageSetAddress, type Address, type Subscription } from '@/lib/api';
import { friendlyError } from '@/lib/errors';
import { placeName } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { C, F, S } from '@/theme/tokens';

const LABEL = { home: 'Home', work: 'Work', other: 'Other' } as const;
const HEADER = <TopBar title="Delivery address" />;   // one header shape for the whole screen

export default function PackageAddress() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [sub, setSub] = useState<Subscription | null>(null);
  const [list, setList] = useState<Address[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    let live = true;
    Promise.all([myPackages(), getAddresses()])
      .then(([subs, addrs]) => { if (live) { setSub(subs.find((x) => x.id === id) ?? null); setList(addrs); } })
      .catch((e) => { if (live) setError(friendlyError(e)); });
    return () => { live = false; };
  }, [id]));

  async function choose(a: Address) {
    if (!sub || a.id === sub.address_id) return;
    setBusy(a.id); setError(null); setDone(null);
    try {
      await packageSetAddress(sub.id, a.id);
      haptic.success();
      setSub({ ...sub, address_id: a.id });
      setDone(`${sub.chef.name.split(' ')[0]} will bring your lunch to ${LABEL[a.label]} from the next lunch you choose.`);
    } catch (e) { haptic.error(); setError(friendlyError(e)); }
    setBusy(null);
  }

  return (
    <Screen header={HEADER}>
      <KuttiBubble state="thinking" title="Where should I bring your lunch?"
        body="Pick an address. It applies from your next lunch that isn’t chosen yet; a lunch that’s already chosen keeps its address." />
      {!list && !error ? <ActivityIndicator color={C.tint} style={{ marginTop: S.lg }} /> : null}
      {done ? <Banner tone="ok" title="Address changed ✓" body={done} /> : null}
      {error ? <Banner tone="bad" title={error} /> : null}
      {list ? (
        <ListSection header={sub ? `Your package · ${sub.chef.kitchen_name}` : undefined} footer="Only addresses your chef delivers to can be used.">
          {list.map((a) => {
            const on = a.id === sub?.address_id;
            return (
              <Press key={a.id} onPress={() => choose(a)} disabled={!!busy} scaleTo={0.99} accessibilityRole="radio" accessibilityState={{ selected: on }}
                accessibilityLabel={`${LABEL[a.label]}, ${placeName(a.formatted_address)}`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingHorizontal: S.lg, paddingVertical: S.md, minHeight: 64, backgroundColor: on ? C.aub50 : C.surface }}>
                <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: on ? C.aub100 : C.fill, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name={a.label === 'home' ? 'home' : a.label === 'work' ? 'work' : 'pin'} size={18} color={on ? C.tint : C.muted} />
                </View>
                <View style={{ flex: 1 }}>
                  <T v="title">{LABEL[a.label]}</T>
                  <T v="caption" numberOfLines={2}>{[a.flat_floor, a.building, placeName(a.formatted_address)].filter(Boolean).join(', ')}</T>
                </View>
                {busy === a.id ? <ActivityIndicator color={C.tint} /> : on ? <Icon name="check" size={20} color={C.tint} stroke={2.8} /> : null}
              </Press>
            );
          })}
          <ListRow icon="plus" title="Add a new address" onPress={() => router.push({ pathname: '/location', params: { ret: 'back' } })} />
        </ListSection>
      ) : null}
      {sub ? <T v="caption" center style={{ fontFamily: F.body }}>Your chef is told about the change.</T> : null}
    </Screen>
  );
}
