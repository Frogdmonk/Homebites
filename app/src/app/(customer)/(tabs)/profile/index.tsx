// Profile (spec §15.1 #15), Apple ID / Settings style: monogram header, then inset-grouped sections —
// your details (inline editing), lunch preferences, delivery, orders & help, sign out. Same saves as before.
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Avatar } from '@/components/Chef';
import { ListRow, ListSection } from '@/components/List';
import { Press } from '@/components/Press';
import { TabScene } from '@/components/Motion';
import { Screen, TopBar } from '@/components/Screen';
import { Button, FoodMark, Segmented, T } from '@/components/ui';
import { deleteMyAccount, getAddresses, getSettings, uploadPhoto, type PublicSettings } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAppearance, type AppearancePref } from '@/lib/theme';
import { ask, inform } from '@/lib/confirm';
import { friendlyError } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { C, CONT, F, S, SHADOW } from '@/theme/tokens';
import { Icon } from '@/components/Icon';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function Profile() {
  const { profile, refreshProfile, signOut } = useAuth();
  const appearance = useAppearance();
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [addressCount, setAddressCount] = useState<number | null>(null);
  const [name, setName] = useState(profile?.name ?? '');
  const [nickname, setNickname] = useState(profile?.nickname ?? '');
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    let live = true;
    getSettings().then((s) => { if (live) setSettings(s); }).catch(() => undefined);
    getAddresses().then((a) => { if (live) setAddressCount(a.length); }).catch(() => undefined);
    return () => { live = false; };
  }, []));

  const [uploading, setUploading] = useState(false);
  async function pickPhoto() {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    if (res.canceled || !res.assets[0]) return;
    setUploading(true); setNote(null);
    try {
      const url = await uploadPhoto('avatars', res.assets[0].uri, 'me');
      await update({ p_photo_url: url });
    } catch (e) { setNote(friendlyError(e)); } finally { setUploading(false); }
  }

  async function update(patch: { p_name?: string; p_nickname?: string; p_window_start?: string; p_usual_meal?: 'veg' | 'non_veg'; p_photo_url?: string }) {
    setSaving(true); setNote(null);
    const { error } = await supabase.rpc('update_my_profile', patch);
    setSaving(false);
    if (error) { setNote(friendlyError(error)); haptic.error(); return; }
    await refreshProfile();
    haptic.success();
    setNote('Saved');
  }

  const dirty = name.trim() !== (profile?.name ?? '') || nickname.trim() !== (profile?.nickname ?? '');
  const initials = (profile?.name ?? '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '🙂';
  const since = profile?.created_at ? `${MONTHS[Number(profile.created_at.slice(5, 7)) - 1]} ${profile.created_at.slice(0, 4)}` : '';
  const phone = profile?.phone ? `+${profile.phone.slice(0, 2)} ${profile.phone.slice(2, 7)} ${profile.phone.slice(7)}` : '';

  async function deleteAccount() {
    if (!(await ask('Delete your account?',
      'If you have a package, it is cancelled now and unused meals are refunded to your UPI. Money in Kutti Wallet can’t be paid out and is lost. Your name, number, photo, addresses and messages are erased. This can’t be undone.',
      'Continue', 'Keep my account', true))) return;
    if (!(await ask('Are you sure?', 'Your HomeBite account will be deleted permanently.', 'Delete account', 'Cancel', true))) return;
    try {
      const r = await deleteMyAccount();
      haptic.success();
      await inform('Account deleted', r.refund > 0 ? `Your refund is on its way to your UPI. Thank you for eating with us 💛` : 'Thank you for eating with us 💛');
      await signOut();
    } catch (e) { haptic.error(); inform('Couldn’t delete', friendlyError(e)); }
  }

  return (
    <TabScene>
    <Screen header={<TopBar title="Profile" large />}>
      {/* monogram header */}
      <View style={{ alignItems: 'center', gap: 6, paddingTop: S.sm }}>
        <Press onPress={pickPhoto} accessibilityRole="button" accessibilityLabel="Change profile photo" style={[{ borderRadius: 50 }, SHADOW.e2]}>
          <Avatar name={profile?.name ?? initials} photo={profile?.photo_url} size={96} ring />
          <View style={{ position: 'absolute', right: -2, bottom: -2, width: 32, height: 32, borderRadius: 16, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.cream }}>
            <Icon name={uploading ? 'refresh' : 'edit'} size={15} color={C.tint} stroke={2.4} />
          </View>
        </Press>
        <T v="caption" color={C.tint} style={{ fontFamily: F.bodyBold }}>{uploading ? 'Uploading…' : profile?.photo_url ? 'Change photo' : 'Add a photo · shown with your reviews'}</T>
        <T v="h1" center numberOfLines={1} style={{ marginTop: 4 }}>{profile?.name}</T>
        <T v="caption" center>{profile?.code}{since ? ` · Member since ${since}` : ''}</T>
      </View>

      <ListSection header="Your details" footer={note === 'Saved' ? 'Saved ✓' : note ?? 'Kutti uses your nickname when he talks to you.'}>
        <EditRow label="Name" value={name} onChange={setName} placeholder="Your name" />
        <EditRow label="Nickname" value={nickname} onChange={setNickname} placeholder="Optional" />
        <ListRow title="Phone" value={phone} />
      </ListSection>
      {dirty ? <Button label="Save changes" onPress={() => update({ p_name: name.trim(), p_nickname: nickname.trim() })} loading={saving} /> : null}

      <ListSection header="Lunch preferences" footer="I highlight your usual meal on the menu. Nothing is ordered automatically.">
        <ListRow title="Usual meal">
          <View style={{ marginTop: S.sm }}>
            <Segmented options={[{ value: 'veg', label: '🟢  Veg' }, { value: 'non_veg', label: '🟤  Non-veg' }]} value={profile?.usual_meal ?? null}
              onChange={(v) => update({ p_usual_meal: v as 'veg' | 'non_veg' })} />
          </View>
        </ListRow>
        {settings?.lunch_windows.length ? (
          <ListRow title="Lunch time">
            <View style={{ marginTop: S.sm }}>
              <Segmented options={settings.lunch_windows.map((w) => ({ value: w.start, label: w.label }))} value={profile?.preferred_window_start ?? null} onChange={(v) => update({ p_window_start: v })} />
            </View>
          </ListRow>
        ) : null}
      </ListSection>

      <ListSection header="Delivery">
        <ListRow icon="pin" title="Saved addresses" value={addressCount != null ? String(addressCount) : undefined} onPress={() => router.push('/addresses')} />
      </ListSection>

      <ListSection header="Appearance" footer="System follows your phone's light or dark setting.">
        <ListRow title="Theme">
          <View style={{ marginTop: S.sm }}>
            <Segmented options={[{ value: 'system', label: 'System' }, { value: 'light', label: '☀️ Light' }, { value: 'dark', label: '🌙 Dark' }]} value={appearance.pref}
              onChange={(v) => { haptic.select(); appearance.setPref(v as AppearancePref); }} />
          </View>
        </ListRow>
      </ListSection>

      <ListSection header="Orders & help">
        <ListRow icon="receipt" title="My orders" onPress={() => router.navigate('/orders' as Href)} />
        <ListRow icon="chat" title="Help & messages" onPress={() => router.navigate('/kutti' as Href)} />
        <ListRow icon="info" title="How packages work" onPress={() => inform('Weekly packages',
          'One package at a time, from one chef: choose how many non-veg days a week and 1 to 4 weeks (5 weekday lunches a week). Every weekday morning your chef posts today’s menu: pick your dish or skip by your chef’s cutoff. If you don’t answer, nothing is used.\n\nSkip a day and the meal stays in your package (up to 2 skips a week). If your chef posts no lunch on a weekday, your package simply runs a day longer. Unused meals are yours until 2 weeks after the package ends; I remind you 2 days before.\n\nCancel any time in the Kutti tab: unused meals are refunded to the UPI you paid with. If your chef can’t deliver, the meal’s value goes to your Kutti Wallet. Add-ons are extra: paid from Kutti Wallet first, then UPI.')} />
        {__DEV__ ? <ListRow icon="star" iconBg={C.tur100} iconTint={C.ink} title="Kutti lab" subtitle="Development only" onPress={() => router.push('/kutti-lab')} /> : null}
        {__DEV__ ? <ListRow icon="clock" iconBg={C.tur100} iconTint={C.ink} title="Test clock" subtitle="Development only · try the daily flow any day" onPress={() => router.push('/dev-clock' as Href)} /> : null}
      </ListSection>

      <ListSection>
        <ListRow title="Sign out" destructive chevron={false}
          onPress={async () => { if (await ask('Sign out of HomeBite?', 'You can sign in again any time with your phone number.', 'Sign out', 'Cancel', true)) signOut(); }} />
      </ListSection>

      {/* Delete account (App Store / Play Store requirement): an active package is cancelled first with the normal refund */}
      <ListSection footer="Deletes your name, phone number, photo, addresses and messages. Past orders and payments are kept without your details, for our accounts.">
        <ListRow title="Delete my account" destructive chevron={false} onPress={deleteAccount} />
      </ListSection>

      <View style={{ alignItems: 'center', gap: 2, paddingBottom: S.lg }}>
        <FoodMark kind="veg" size={12} />
        <T v="caption" center>HomeBite · Your Daily Dose of Homemade Happiness ❤️</T>
      </View>
    </Screen>
    </TabScene>
  );
}

/** Contacts-style inline field: label on the left, editable value on the right. */
function EditRow({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (t: string) => void; placeholder?: string }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: S.lg, gap: S.md, backgroundColor: C.surface }, CONT]}>
      <T v="callout" style={{ width: 92, fontFamily: F.bodySemi, fontSize: 17 }}>{label}</T>
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={C.dis} autoCapitalize="words"
        accessibilityLabel={label} selectionColor={C.tint} maxFontSizeMultiplier={1.5}
        style={{ flex: 1, textAlign: 'right', fontFamily: F.body, fontSize: 17, color: C.muted, paddingVertical: S.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'transparent' }} />
    </View>
  );
}
