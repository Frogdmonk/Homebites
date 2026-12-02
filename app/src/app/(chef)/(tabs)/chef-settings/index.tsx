// Chef · Kitchen (spec §21.2): your public profile (photo, kitchen name, note), open/paused, and the rules you set —
// delivery distance + charge, the same-day choice cutoff, payout UPI, FSSAI. Saved through chef_update_kitchen.
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Switch, TextInput, View } from 'react-native';
import { Avatar } from '@/components/Chef';
import { Icon } from '@/components/Icon';
import { ListRow, ListSection } from '@/components/List';
import { TabScene } from '@/components/Motion';
import { PresetInput } from '@/components/PresetInput';
import { Press } from '@/components/Press';
import { Screen, TopBar } from '@/components/Screen';
import { Banner, Button, Segmented, T } from '@/components/ui';
import { uploadPhoto } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAppearance, type AppearancePref } from '@/lib/theme';
import { chefMe, kitchenLoad, type ChefMe } from '@/lib/chef';
import { ask, inform } from '@/lib/confirm';
import { friendlyError } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { C, CONT, F, R, S } from '@/theme/tokens';

const RANGES = [2000, 3000, 4000, 5000, 6000];
const FEES = [0, 1000, 1500, 2000, 3000];
const CUTOFFS = [{ v: '10:00', l: '10:00' }, { v: '10:30', l: '10:30' }, { v: '11:00', l: '11:00' }, { v: '11:30', l: '11:30' }];

export default function KitchenSettings() {
  const { signOut, refreshProfile } = useAuth();
  const appearance = useAppearance();
  const [me, setMe] = useState<ChefMe | null>(null);
  const [kitchen, setKitchen] = useState('');
  const [bio, setBio] = useState('');
  const [upi, setUpi] = useState('');
  const [fssai, setFssai] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);

  const load = useCallback(() => {
    let live = true;
    chefMe().then((m) => {
      if (!live) return;
      setMe(m); setKitchen(m.kitchen_name); setBio(m.bio ?? ''); setUpi(m.upi_id ?? ''); setFssai(m.fssai_number ?? '');
    }).catch((e) => { if (live) setNote({ tone: 'bad', text: friendlyError(e) }); });
    return () => { live = false; };
  }, []);
  useFocusEffect(load);

  async function update(patch: Record<string, unknown>, msg = 'Saved') {
    setBusy(true); setNote(null);
    const { data, error } = await supabase.rpc('chef_update_kitchen', patch);
    setBusy(false);
    if (error) { setNote({ tone: 'bad', text: friendlyError(error) }); haptic.error(); return; }
    setMe(data as ChefMe); haptic.success(); setNote({ tone: 'ok', text: msg });
    refreshProfile();
  }
  async function setCutoff(v: string) {
    const { error } = await supabase.rpc('chef_set_selection_cutoff', { p_time: v });
    if (error) { setNote({ tone: 'bad', text: friendlyError(error) }); haptic.error(); return; }
    haptic.success(); setNote({ tone: 'ok', text: 'Cutoff saved' }); load();
  }
  async function setFee(fee: number) {
    if (!me) return;
    const { error } = await supabase.rpc('chef_set_fee_slabs', { p_slabs: [{ from_m: 0, to_m: me.max_delivery_m, fee }] });
    if (error) { setNote({ tone: 'bad', text: friendlyError(error) }); return; }
    haptic.select(); load();
  }
  async function setRange(m: number) {
    if (!me) return;
    await update({ p_max_delivery_m: m }, 'Delivery distance saved');
    const fee = me.fee_slabs[0]?.fee ?? 0;
    await supabase.rpc('chef_set_fee_slabs', { p_slabs: [{ from_m: 0, to_m: m, fee }] });
  }
  async function pickPhoto() {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    if (res.canceled || !res.assets[0]) return;
    setBusy(true);
    try { const url = await uploadPhoto('avatars', res.assets[0].uri, 'kitchen'); await update({ p_photo_url: url }, 'Photo updated'); }
    catch (e) { setNote({ tone: 'bad', text: friendlyError(e) }); } finally { setBusy(false); }
  }
  async function toggleOpen(v: boolean) {
    const { error } = await supabase.rpc('chef_set_status', { p_status: v ? 'live' : 'paused' });
    if (error) { setNote({ tone: 'bad', text: friendlyError(error) }); return; }
    haptic.success(); load();
  }

  const dirty = !!me && (kitchen.trim() !== me.kitchen_name || bio.trim() !== (me.bio ?? '') || upi.trim() !== (me.upi_id ?? '') || fssai.trim() !== (me.fssai_number ?? ''));
  const fee = me?.fee_slabs[0]?.fee ?? 0;

  return (
    <TabScene>
    <Screen header={<TopBar title="Kitchen" large />}>
      {me ? (
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Press onPress={pickPhoto} accessibilityRole="button" accessibilityLabel="Change your photo" style={{ borderRadius: 60 }}>
            <Avatar name={me.name} photo={me.photo_url} size={104} ring />
            <View style={{ position: 'absolute', right: 0, bottom: 0, width: 34, height: 34, borderRadius: 17, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.cream }}>
              <Icon name="edit" size={15} color={C.tint} stroke={2.4} />
            </View>
          </Press>
          <T v="h1" center>{me.kitchen_name}</T>
          <T v="caption" center>{me.code} · {me.area_name ?? 'Your area'}{me.rating ? ` · ★ ${Number(me.rating).toFixed(1)} (${me.reviews})` : ''}</T>
        </View>
      ) : null}

      {me ? (
        <ListSection footer={me.status === 'suspended' ? 'HomeBite paused your kitchen. Message HomeBite to reopen.' : 'Pause when you’re away; customers won’t see your food until you reopen.'}>
          <ListRow icon="home" title={me.status === 'live' ? 'Open for orders' : me.status === 'paused' ? 'Paused' : 'Suspended by HomeBite'}
            right={<Switch value={me.status === 'live'} disabled={me.status === 'suspended'} onValueChange={toggleOpen} trackColor={{ true: C.ok, false: C.fillStrong }} thumbColor={C.white} />} />
        </ListSection>
      ) : null}

      <ListSection header="What customers see" footer="Your note appears as “Cooked by” on every dish.">
        <EditRow label="Kitchen" value={kitchen} onChange={setKitchen} />
        <EditRow label="Your note" value={bio} onChange={setBio} placeholder="One line about your cooking" />
      </ListSection>

      {me ? (
        <ListSection header="Delivery" footer="Only customers inside this distance see your food. The charge is per order and fully yours.">
          <ListRow title="Distance">
            <View style={{ marginTop: S.sm }}><PresetInput key={`r${me.max_delivery_m}`} kind="km" presets={RANGES} value={me.max_delivery_m} onCommit={setRange} /></View>
          </ListRow>
          <ListRow title="Delivery charge">
            <View style={{ marginTop: S.sm }}><PresetInput key={`f${fee}`} kind="rupees" presets={FEES} value={fee} onCommit={setFee} /></View>
          </ListRow>
        </ListSection>
      ) : null}

      {me ? <Capacity key={`cap${me.max_subscribers ?? 'none'}`} me={me} onSaved={(msg) => { setNote({ tone: 'ok', text: msg }); load(); }} onError={(m) => setNote({ tone: 'bad', text: m })} /> : null}

      {me ? (
        <ListSection header="Daily choices" footer="Subscribers get a message the moment you publish today’s menu, reminders at 8:00 and 9:30, and you get a list of who hasn’t chosen at 9:45. Choices close at this time (AM).">
          <ListRow title="Choices close at">
            <View style={{ marginTop: S.sm }}><Segmented options={CUTOFFS.map((c) => ({ value: c.v, label: c.l }))} value={me.selection_cutoff?.slice(0, 5) ?? '10:30'} onChange={setCutoff} /></View>
          </ListRow>
        </ListSection>
      ) : null}

      <ListSection header="Days off" footer="Close your kitchen for a day. Subscribers are told; chosen lunches are refunded to their Kutti Wallet and everyone else’s meal is saved.">
        <ListRow icon="close" title="Close the kitchen for a day" onPress={() => router.push('/closures' as Href)} />
      </ListSection>

      <ListSection header="Appearance" footer="System follows your phone's light or dark setting.">
        <ListRow title="Theme">
          <View style={{ marginTop: S.sm }}>
            <Segmented options={[{ value: 'system', label: 'System' }, { value: 'light', label: '☀️ Light' }, { value: 'dark', label: '🌙 Dark' }]} value={appearance.pref}
              onChange={(v) => { haptic.select(); appearance.setPref(v as AppearancePref); }} />
          </View>
        </ListRow>
      </ListSection>

      <ListSection header="Payouts & licence" footer="HomeBite pays you weekly by UPI.">
        <EditRow label="UPI ID" value={upi} onChange={setUpi} placeholder="name@bank" />
        <EditRow label="FSSAI no." value={fssai} onChange={setFssai} placeholder="Optional" />
      </ListSection>
      {dirty ? <Button label="Save changes" loading={busy} onPress={() => update({ p_kitchen_name: kitchen.trim(), p_bio: bio.trim(), p_upi_id: upi.trim(), p_fssai: fssai.trim() })} /> : null}
      {note ? <Banner tone={note.tone} title={note.text} /> : null}

      {__DEV__ ? (
        <ListSection header="Development only">
          <ListRow icon="clock" iconBg={C.tur100} iconTint={C.ink} title="Test clock" subtitle="Try the daily flow any day" onPress={() => router.push('/dev-clock' as Href)} />
        </ListSection>
      ) : null}

      <ListSection>
        <ListRow title="Sign out" destructive chevron={false} onPress={async () => { if (await ask('Sign out?', 'You can sign in again with your phone number.', 'Sign out', 'Cancel', true)) signOut(); }} />
      </ListSection>
      <ListSection footer="Your subscribers and payouts are settled first, so HomeBite deletes chef accounts for you, usually within 2 working days.">
        <ListRow title="Delete my account" destructive chevron={false} onPress={() => inform('Delete your chef account',
          'Message HomeBite on WhatsApp with “Delete my chef account”. We’ll settle your subscribers and payouts, then delete your kitchen, dishes and details.')} />
      </ListSection>
    </Screen>
    </TabScene>
  );
}

/** Kitchen cap: how many people the chef can cook for. Full kitchens stop selling plans (paid customers are never affected). */
function Capacity({ me, onSaved, onError }: { me: ChefMe; onSaved: (msg: string) => void; onError: (m: string) => void }) {
  const [taken, setTaken] = useState<number | null>(null);
  const [text, setText] = useState(me.max_subscribers ? String(me.max_subscribers) : '');
  const [saving, setSaving] = useState(false);
  useFocusEffect(useCallback(() => {
    let live = true;
    kitchenLoad().then((l) => { if (live) setTaken(l.taken); }).catch(() => undefined);
    return () => { live = false; };
  }, []));
  const on = me.max_subscribers != null;
  async function save(n: number | null) {
    setSaving(true);
    const { error } = await supabase.rpc('chef_set_capacity', { p_max: n });
    setSaving(false);
    if (error) { onError(friendlyError(error)); haptic.error(); return; }
    haptic.success();
    onSaved(n == null ? 'No limit on subscribers' : `Limit saved: ${n} people`);
  }
  const n = Number(text.replace(/[^\d]/g, ''));
  const changed = on && !!text.trim() && n !== me.max_subscribers;
  return (
    <ListSection header="How many people you cook for"
      footer={`${taken != null ? `${taken} active ${taken === 1 ? 'subscriber' : 'subscribers'} now. ` : ''}When you’re full, your plans show “Full” to new customers. People who already paid always get their meals.`}>
      <ListRow icon="user" title="Limit subscribers" chevron={false}
        right={<Switch value={on} disabled={saving} onValueChange={(v) => save(v ? Math.max(taken ?? 0, 10) : null)} trackColor={{ true: C.aub, false: C.fillStrong }} thumbColor={C.white} accessibilityLabel="Limit subscribers" />} />
      {on ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: S.lg, gap: S.md, backgroundColor: C.surface }}>
          <T v="callout" style={{ flex: 1, fontFamily: F.bodySemi, fontSize: 17 }}>Up to</T>
          <TextInput value={text} onChangeText={setText} keyboardType="number-pad" accessibilityLabel="Maximum subscribers" selectionColor={C.tint} maxFontSizeMultiplier={1.5}
            style={{ minWidth: 56, textAlign: 'right', fontFamily: F.bodyBold, fontSize: 17, color: C.ink, paddingVertical: S.md }} />
          <T v="callout" style={{ fontSize: 17 }}>people</T>
          {changed ? (
            <Press onPress={() => save(n)} disabled={saving} accessibilityRole="button" style={[{ minHeight: 36, paddingHorizontal: 14, borderRadius: R.pill, justifyContent: 'center', backgroundColor: C.aub }, CONT]}>
              <T style={{ fontFamily: F.bodyBold, fontSize: 14, color: C.white }}>{saving ? '…' : 'Save'}</T>
            </Press>
          ) : null}
        </View>
      ) : null}
    </ListSection>
  );
}

function EditRow({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (t: string) => void; placeholder?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: S.lg, gap: S.md, backgroundColor: C.surface }}>
      <T v="callout" style={{ width: 92, fontFamily: F.bodySemi, fontSize: 17 }}>{label}</T>
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={C.dis} accessibilityLabel={label} selectionColor={C.tint} maxFontSizeMultiplier={1.5}
        autoCapitalize={label === 'UPI ID' ? 'none' : 'sentences'} style={{ flex: 1, textAlign: 'right', fontFamily: F.body, fontSize: 17, color: C.muted, paddingVertical: S.md }} />
    </View>
  );
}
