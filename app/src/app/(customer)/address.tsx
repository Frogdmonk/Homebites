// Address details (spec §8.1): after pinning — flat / desk / floor, building / tower, landmark, instructions, label.
// The exact pin (lat/lng) comes from the map screen; distance, range and charge are worked out by the database.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Icon, type IconName } from '@/components/Icon';
import { MapView } from '@/components/MapView';
import { Screen, TopBar } from '@/components/Screen';
import { Button, Field, T } from '@/components/ui';
import { getAddresses, type Address } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useCart } from '@/lib/cart';
import { useCurtain } from '@/lib/curtain';
import { friendlyError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { C, R, S } from '@/theme/tokens';

const LABELS: { value: Address['label']; label: string; icon: IconName }[] = [
  { value: 'work', label: 'Work', icon: 'work' }, { value: 'home', label: 'Home', icon: 'home' }, { value: 'other', label: 'Other', icon: 'pin' },
];

export default function AddressDetails() {
  const p = useLocalSearchParams<{ lat: string; lng: string; formatted?: string; ret?: string; id?: string; first?: string }>();
  const { profile, refreshProfile } = useAuth();
  const curtain = useCurtain();
  const cart = useCart();
  const lat = Number(p.lat), lng = Number(p.lng);
  const [formatted, setFormatted] = useState(p.formatted ?? '');
  const [flat, setFlat] = useState('');
  const [building, setBuilding] = useState('');
  const [landmark, setLandmark] = useState('');
  const [instructions, setInstructions] = useState('');
  const [label, setLabel] = useState<Address['label']>('work');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Editing: keep what the customer typed before.
  useEffect(() => {
    if (!p.id) return;
    let live = true;
    getAddresses().then((all) => {
      const a = all.find((x) => x.id === p.id);
      if (!live || !a) return;
      setFlat(a.flat_floor ?? ''); setBuilding(a.building ?? ''); setLandmark(a.landmark ?? ''); setInstructions(a.instructions ?? ''); setLabel(a.label);
    }).catch(() => undefined);
    return () => { live = false; };
  }, [p.id]);

  async function save() {
    if (!formatted.trim()) { setError('Please add the address.'); return; }
    setBusy(true); setError(null);
    const { data, error: e } = await supabase.rpc('save_address', {
      p_lat: lat, p_lng: lng, p_formatted: formatted.trim(), p_label: label,
      p_flat_floor: flat.trim() || null, p_building: building.trim() || null, p_landmark: landmark.trim() || null, p_instructions: instructions.trim() || null,
      p_make_default: true, p_address_id: p.id ?? null,
    });
    if (e) { setBusy(false); setError(friendlyError(e)); return; }
    const saved = data as Address & { chefs_nearby: number };
    if (saved.chefs_nearby > 0) cart.setAddressId(saved.id);
    await refreshProfile();
    setBusy(false);
    const ret = p.ret === 'addresses' ? '/addresses' : '/home';
    // ret=back: return to the screen that opened the map (e.g. the package's address picker): close map + this form
    const leave = () => { if (p.ret === 'back' && router.canDismiss()) router.dismiss(2); else if (router.canDismiss()) router.dismissTo(ret); else router.replace(ret); };
    if (p.first) {
      // end of first-time setup: a little celebration
      const name = profile?.nickname || profile?.name?.split(' ')[0] || '';
      curtain.go(leave, { mood: 'celebration', line: saved.chefs_nearby > 0 ? `All set, ${name}! ${saved.chefs_nearby} home ${saved.chefs_nearby === 1 ? 'chef' : 'chefs'} near you 🍱` : `Saved, ${name}! I’ll tell you when we reach you 💛`, success: true });
    } else leave();
  }

  return (
    <Screen header={<TopBar title="Address details" sub="So the chef finds you easily" />}
      footer={<Button label="Save address" onPress={save} loading={busy} />}>
      <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Change pin on the map"
        style={{ borderRadius: R.lg, overflow: 'hidden', borderWidth: 1, borderColor: C.line }}>
        <MapView lat={lat} lng={lng} zoom={17} interactive={false} style={{ height: 130 }} />
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: C.aub, borderWidth: 4, borderColor: C.surface, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.tur }} />
          </View>
        </View>
        <View style={{ position: 'absolute', right: S.sm, top: S.sm, backgroundColor: C.surface, borderRadius: R.pill, paddingHorizontal: S.md, paddingVertical: 6, flexDirection: 'row', gap: 4, alignItems: 'center' }}>
          <Icon name="edit" size={14} color={C.tint} /><T v="small" color={C.tint}>Move pin</T>
        </View>
      </Pressable>

      <Field label="Address" value={formatted} onChangeText={setFormatted} multiline hint="Found from your pin. Correct it if something’s off." style={{ minHeight: 52 }} />
      <Field label="Flat / desk / floor" value={flat} onChangeText={setFlat} placeholder="e.g. Desk 2A, 4th floor" />
      <Field label="Building / tower" value={building} onChangeText={setBuilding} placeholder="e.g. Tower B" />
      <Field label="Landmark (optional)" value={landmark} onChangeText={setLandmark} placeholder="e.g. Opposite the food court" />
      <Field label="Delivery instructions (optional)" value={instructions} onChangeText={setInstructions} placeholder="e.g. Call me at the reception" />

      <View style={{ gap: 6 }}>
        <T v="small" style={{ fontFamily: 'PlusJakartaSans_700Bold' }}>Save as</T>
        <View style={{ flexDirection: 'row', gap: S.sm }} accessibilityRole="radiogroup">
          {LABELS.map((l) => {
            const on = l.value === label;
            return (
              <Pressable key={l.value} onPress={() => setLabel(l.value)} accessibilityRole="radio" accessibilityState={{ selected: on }}
                style={{ flex: 1, minHeight: 52, borderRadius: R.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
                  backgroundColor: on ? C.aub100 : C.surface, borderWidth: on ? 2.5 : 1.5, borderColor: on ? C.tint : C.line }}>
                <Icon name={l.icon} size={18} color={C.tint} />
                <T v="bodyStrong" color={on ? C.tint : C.ink}>{l.label}</T>
              </Pressable>
            );
          })}
        </View>
      </View>
      {error ? <T v="small" color={C.bad}>{error}</T> : null}
    </Screen>
  );
}
