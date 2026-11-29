// Chef · add-on editor (sheet, spec §22.5): photo, name, price, how many per order, description, on/off.
// Add-ons are extras on top of the package meal; customers pay from Kutti Wallet first, then UPI.
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DishImage } from '@/components/Dish';
import { Icon } from '@/components/Icon';
import { ListRow, ListSection } from '@/components/List';
import { Press } from '@/components/Press';
import { Banner, Button, Field, Segmented, T } from '@/components/ui';
import { uploadPhoto } from '@/lib/api';
import { chefAddons } from '@/lib/chef';
import { friendlyError } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { C, F, S } from '@/theme/tokens';

export default function AddonEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const insets = useSafeAreaInsets();
  const [photo, setPhoto] = useState<string | null>(null);
  const [picked, setPicked] = useState(false);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [maxQty, setMaxQty] = useState('3');
  const [desc, setDesc] = useState('');
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let live = true;
    chefAddons().then((list) => {
      const a = list.find((x) => x.id === id);
      if (!live || !a) return;
      setPhoto(a.photo_url); setName(a.name); setPrice(String(a.price / 100)); setMaxQty(String(Math.min(5, a.max_qty))); setDesc(a.description ?? ''); setActive(a.is_active);
    }).catch(() => undefined);
    return () => { live = false; };
  }, [id]);

  async function pickPhoto() {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [4, 3], quality: 0.75 });
    if (!res.canceled && res.assets[0]) { setPhoto(res.assets[0].uri); setPicked(true); haptic.success(); }
  }

  const showError = (m: string) => { if (__DEV__) console.warn('[form]', m); setError(m); haptic.warn(); };
  async function save() {
    const paise = Math.round(Number(price.replace(/[^\d.]/g, '')) * 100);
    if (!name.trim()) { showError('Give your add-on a name.'); return; }
    if (!paise) { showError('Add a price.'); return; }
    setBusy(true); setError(null);
    try {
      const url = picked && photo ? await uploadPhoto('dishes', photo, 'addon') : photo;
      const { error: e } = await supabase.rpc('chef_save_addon', { p_addon_id: id ?? null, p_name: name.trim(), p_price: paise, p_max_qty: Number(maxQty),
        p_description: desc.trim() || null, p_photo_url: url, p_active: active });
      if (e) throw e;
      haptic.success();
      router.back();
    } catch (e) { setError(friendlyError(e)); haptic.error(); } finally { setBusy(false); }
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.cream }}>
      <ScrollView contentContainerStyle={{ padding: S.lg, gap: S.lg, paddingBottom: S.xxl }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive">
        <T v="h1">{id ? 'Edit add-on' : 'New add-on'}</T>
        <Press onPress={pickPhoto} accessibilityRole="button" accessibilityLabel="Choose a photo" style={{ borderRadius: 22, overflow: 'hidden' }}>
          <DishImage photo={photo} category="veg" height={160} radius={22} />
          <View style={{ position: 'absolute', right: S.md, bottom: S.md, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.surface, borderRadius: 999, paddingHorizontal: 14, height: 40 }}>
            <Icon name={photo ? 'edit' : 'plus'} size={16} color={C.tint} stroke={2.4} />
            <T style={{ fontFamily: F.bodyBold, fontSize: 14, color: C.tint }}>{photo ? 'Change photo' : 'Add a photo'}</T>
          </View>
        </Press>
        <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Extra chapati" maxLength={60} />
        <Field label="Price (₹)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="e.g. 20" prefix="₹" />
        <View style={{ gap: 6 }}>
          <T v="caption" style={{ fontFamily: F.bodyBold, marginLeft: 4 }}>Most per order</T>
          <Segmented options={['1', '2', '3', '4', '5'].map((v) => ({ value: v, label: v }))} value={maxQty} onChange={setMaxQty} />
        </View>
        <Field label="Description (optional)" value={desc} onChangeText={setDesc} placeholder="e.g. 2 soft chapatis" />
        <ListSection footer={active ? 'Customers see it when they choose their meal.' : 'Hidden from customers.'}>
          <ListRow title="Available" chevron={false}
            right={<Switch value={active} onValueChange={(v) => { haptic.select(); setActive(v); }} trackColor={{ true: C.aub, false: C.fillStrong }} thumbColor={C.white} accessibilityLabel="Available" />} />
        </ListSection>
      </ScrollView>
      <View style={{ padding: S.lg, paddingBottom: insets.bottom + S.md, borderTopWidth: 1, borderTopColor: C.separator, backgroundColor: C.cream, gap: S.md }}>
        {error ? <Banner tone="bad" title={error} /> : null}
        <View style={{ flexDirection: 'row', gap: S.md }}>
          <Button label="Cancel" variant="secondary" full={false} style={{ flex: 1 }} onPress={() => router.back()} />
          <Button label={id ? 'Save' : 'Add'} full={false} style={{ flex: 2 }} onPress={save} loading={busy} />
        </View>
      </View>
    </View>
  );
}
