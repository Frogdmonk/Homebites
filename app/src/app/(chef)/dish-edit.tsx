// Chef · dish editor (sheet): photo, name, veg / non-veg + type, price, what's in the box, description,
// calories, spice. Saves to your own dish library (chef_save_dish); photos go to Storage dishes/<you>/.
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
import { chefDishes } from '@/lib/chef';
import { ask } from '@/lib/confirm';
import { friendlyError } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { C, F, S } from '@/theme/tokens';

export default function DishEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const insets = useSafeAreaInsets();
  const [photo, setPhoto] = useState<string | null>(null);      // existing URL or a newly picked local file
  const [picked, setPicked] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<'veg' | 'non_veg'>('veg');
  const [type, setType] = useState<'veg' | 'chicken' | 'fish' | 'egg'>('veg');
  const [price, setPrice] = useState('');
  const [sides, setSides] = useState('');
  const [desc, setDesc] = useState('');
  const [kcal, setKcal] = useState('');
  const [spice, setSpice] = useState<'mild' | 'medium' | 'spicy' | null>(null);
  const [limit, setLimit] = useState('');
  const [active, setActive] = useState(true);   // how many you can cook a day; empty = no limit
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let live = true;
    chefDishes().then((ds) => {
      const d = ds.find((x) => x.id === id);
      if (!live || !d) return;
      setPhoto(d.photo_url); setName(d.name); setCategory(d.category); setType(d.dish_type); setPrice(String(d.price / 100));
      setSides(d.sides ?? ''); setDesc(d.description ?? ''); setKcal(d.kcal_approx ? String(d.kcal_approx) : ''); setSpice(d.spice); setLimit(d.daily_limit ? String(d.daily_limit) : ''); setActive(d.is_active);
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
    if (!name.trim()) { showError('Give your dish a name.'); return; }
    if (!paise || paise < 0) { showError('Add a price.'); return; }
    const lim = limit.trim() ? Number(limit.replace(/[^\d]/g, '')) : null;
    if (lim != null && (!Number.isInteger(lim) || lim < 1 || lim > 500)) { showError('Daily limit: a number from 1 to 500, or leave it empty.'); return; }
    setBusy(true); setError(null);
    try {
      const url = picked && photo ? await uploadPhoto('dishes', photo, 'dish') : photo;
      const { data: saved, error: e } = await supabase.rpc('chef_save_dish', {
        p_dish_id: id ?? null, p_name: name.trim(), p_category: category, p_dish_type: category === 'veg' ? 'veg' : type, p_price: paise,
        p_sides: sides.trim() || null, p_description: desc.trim() || null, p_photo_url: url, p_kcal: kcal ? Number(kcal) : null, p_spice: spice, p_allergens: [],
      });
      if (e) throw e;
      const { error: e2 } = await supabase.rpc('chef_set_dish_limit', { p_dish_id: (saved as { id: string }).id, p_limit: lim });
      if (e2) throw e2;
      haptic.success();
      router.back();
    } catch (e) { setError(friendlyError(e)); haptic.error(); } finally { setBusy(false); }
  }

  async function setAvailable(v: boolean) {
    if (!id) return;
    if (!v && !(await ask('Make this dish unavailable?', 'It stays in your library but can’t go on menus until you switch it back on. Past orders keep it.', 'Unavailable', 'Keep', true))) return;
    const { error: e } = await supabase.rpc('chef_set_dish_active', { p_dish_id: id, p_active: v });
    if (e) { showError(friendlyError(e)); return; }
    haptic.success(); setActive(v);
  }


  return (
    <View style={{ flex: 1, backgroundColor: C.cream }}>
      <ScrollView contentContainerStyle={{ padding: S.lg, gap: S.lg, paddingBottom: S.xxl }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive">
        <T v="h1">{id ? 'Edit dish' : 'New dish'}</T>
        <Press onPress={pickPhoto} accessibilityRole="button" accessibilityLabel="Choose a dish photo" style={{ borderRadius: 22, overflow: 'hidden' }}>
          <DishImage photo={photo} category={category} height={200} radius={22} />
          <View style={{ position: 'absolute', right: S.md, bottom: S.md, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.surface, borderRadius: 999, paddingHorizontal: 14, height: 40 }}>
            <Icon name={photo ? 'edit' : 'plus'} size={16} color={C.tint} stroke={2.4} />
            <T style={{ fontFamily: F.bodyBold, fontSize: 14, color: C.tint }}>{photo ? 'Change photo' : 'Add a photo'}</T>
          </View>
        </Press>
        <T v="caption" center>Tip: daylight, top-down, the whole plate. Dishes with real photos get ordered more.</T>
        <Field label="Dish name" value={name} onChangeText={setName} placeholder="e.g. Chicken Curry Meal" maxLength={80} />
        <View style={{ gap: 6 }}>
          <T v="caption" style={{ fontFamily: F.bodyBold, marginLeft: 4 }}>Type</T>
          <Segmented options={[{ value: 'veg', label: '🟢  Veg' }, { value: 'non_veg', label: '🟤  Non-veg' }]} value={category} onChange={(v) => { setCategory(v as 'veg' | 'non_veg'); setType(v === 'veg' ? 'veg' : 'chicken'); }} />
          {category === 'non_veg' ? <Segmented options={[{ value: 'chicken', label: 'Chicken' }, { value: 'fish', label: 'Fish' }, { value: 'egg', label: 'Egg' }]} value={type} onChange={(v) => setType(v as 'chicken' | 'fish' | 'egg')} /> : null}
        </View>
        <Field label="How many can you cook a day? (optional)" value={limit} onChangeText={setLimit} keyboardType="number-pad" placeholder="e.g. 10"
          hint={limit.trim() ? `Customers see how many are left. After ${limit.trim()} it shows “Sold out”.` : 'Leave empty for no limit. You can change one day on the Menu tab.'} />
        <Field label="Price (₹)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="e.g. 119" prefix="₹" />
        <Field label="What’s in the box" value={sides} onChangeText={setSides} placeholder="e.g. Steamed rice • Chicken curry • Boiled egg" />
        <Field label="Description (optional)" value={desc} onChangeText={setDesc} multiline placeholder="What makes it special?" style={{ minHeight: 72, textAlignVertical: 'top' }} />
        <Field label="Calories (optional)" value={kcal} onChangeText={setKcal} keyboardType="number-pad" placeholder="e.g. 520" />
        <View style={{ gap: 6 }}>
          <T v="caption" style={{ fontFamily: F.bodyBold, marginLeft: 4 }}>Spice</T>
          <Segmented options={[{ value: 'mild', label: '🌶 Mild' }, { value: 'medium', label: '🌶🌶 Medium' }, { value: 'spicy', label: '🌶🌶🌶 Spicy' }]} value={spice} onChange={(v) => setSpice(v as 'mild' | 'medium' | 'spicy')} />
        </View>
        {id ? (
          <ListSection footer={active ? 'You can put it on any day’s menu.' : 'Hidden from your menu list. Switch on to use it again.'}>
            <ListRow title="Available" chevron={false}
              right={<Switch value={active} onValueChange={setAvailable} trackColor={{ true: C.aub, false: C.fillStrong }} thumbColor={C.white} accessibilityLabel="Dish available" />} />
          </ListSection>
        ) : null}
      </ScrollView>
      <View style={{ padding: S.lg, paddingBottom: insets.bottom + S.md, borderTopWidth: 1, borderTopColor: C.separator, backgroundColor: C.cream, gap: S.md }}>
        {error ? <Banner tone="bad" title={error} /> : null}
        <View style={{ flexDirection: 'row', gap: S.md }}>
          <Button label="Cancel" variant="secondary" full={false} style={{ flex: 1 }} onPress={() => router.back()} />
          <Button label={id ? 'Save' : 'Add dish'} full={false} style={{ flex: 2 }} onPress={save} loading={busy} />
        </View>
      </View>
    </View>
  );
}
