// First-time setup as a conversation with Kutti (spec §21.1). First: "Here to eat or to cook?"
//  Customer → ① name ② veg or non-veg ③ lunch time ④ where to deliver (the map opens right after)
//  Chef     → ① name ② kitchen name + one-line note ③ photo ④ kitchen location (private) ⑤ delivery distance + charge
//             ⑥ same-day choice cutoff ⑦ UPI ID for weekly payouts → live immediately
// Answers appear as chat bubbles (tap to change); Kutti's mood follows the conversation.
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import Animated, { FadeIn, FadeOut, ReduceMotion, SlideInRight, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { Avatar } from '@/components/Chef';
import { DishImage } from '@/components/Dish';
import { Icon } from '@/components/Icon';
import { KuttiLive, type KuttiMood } from '@/components/KuttiLive';
import { MapView, type MapHandle, type MapMove } from '@/components/MapView';
import { PresetInput } from '@/components/PresetInput';
import { Press } from '@/components/Press';
import { Screen } from '@/components/Screen';
import { Button, Field, FoodMark, T } from '@/components/ui';
import { callFn, uploadPhoto, type LunchWindow } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { onboarding } from '@/lib/onboarding';
import { supabase } from '@/lib/supabase';
import { appleSpring, C, CONT, F, R, S, SHADOW } from '@/theme/tokens';

type Step = 'role' | 'name' | 'meal' | 'time' | 'place' | 'kitchen' | 'photo' | 'kloc' | 'range' | 'cutoff' | 'upi';
const CUSTOMER: Step[] = ['role', 'name', 'meal', 'time', 'place'];
const CHEF: Step[] = ['role', 'name', 'kitchen', 'photo', 'kloc', 'range', 'cutoff', 'upi'];
const SPR = appleSpring(0.5, 0.86);
const enter = SlideInRight.springify().damping(SPR.damping).stiffness(SPR.stiffness).reduceMotion(ReduceMotion.System);
const FEES = [0, 1000, 1500, 2000, 3000];
const RANGES = [2000, 3000, 4000, 5000, 6000];
const CUTOFFS = [{ v: '10:00', l: '10:00 AM', sub: 'Early: most time to cook' }, { v: '10:30', l: '10:30 AM', sub: 'Recommended: good for you and customers' }, { v: '11:00', l: '11:00 AM', sub: 'Late: quick dishes only' }];

export default function Register() {
  const { refreshProfile, signOut } = useAuth();
  const [role, setRole] = useState<'customer' | 'chef' | null>(null);
  const [step, setStep] = useState<Step>('role');
  const [name, setName] = useState('');
  const [meal, setMeal] = useState<'veg' | 'non_veg' | null>(null);
  const [windows, setWindows] = useState<LunchWindow[]>([]);
  const [win, setWin] = useState<string | null>(null);
  const [area, setArea] = useState<{ lat: number; lng: number } | null>(null);
  // chef answers
  const [kitchen, setKitchen] = useState('');
  const [bio, setBio] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [kpin, setKpin] = useState<{ lat: number; lng: number } | null>(null);
  const [kplace, setKplace] = useState<{ formatted: string; area: string } | null>(null);
  const [range, setRange] = useState(4000);
  const [fee, setFee] = useState(1500);
  const [cutoff, setCutoff] = useState('10:30');
  const [upi, setUpi] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.rpc('get_public_settings').then(({ data }) => {
      const d = data as { lunch_windows?: LunchWindow[]; area_lat?: number; area_lng?: number } | null;
      setWindows(d?.lunch_windows ?? []);
      if (d?.area_lat != null && d.area_lng != null) setArea({ lat: d.area_lat, lng: d.area_lng });
    });
  }, []);

  const steps = (role === 'chef' ? CHEF : CUSTOMER).filter((s) => s !== 'time' || windows.length > 0);
  const idx = steps.indexOf(step);
  const first = name.trim().split(/\s+/)[0] ?? '';
  const go = (s: Step) => { haptic.select(); setError(null); setStep(s); };
  const next = () => {
    if (step === 'name' && !name.trim()) { setError('Please tell me your name.'); haptic.warn(); return; }
    if (step === 'kitchen' && !kitchen.trim()) { setError('Give your kitchen a name.'); haptic.warn(); return; }
    go(steps[idx + 1]);
  };

  async function finishCustomer() {
    setBusy(true); setError(null);
    const { error: e } = await supabase.rpc('register_customer', { p_name: name.trim(), p_usual_meal: meal ?? 'veg', p_window_start: win });
    if (e) { setBusy(false); setError(friendlyError(e)); haptic.error(); return; }
    haptic.success();
    onboarding.markLocationNext();   // Home opens the map straight away for the last answer
    await refreshProfile();
  }

  async function finishChef() {
    if (!kpin) return;
    setBusy(true); setError(null);
    try {
      const photoUrl = photo ? await uploadPhoto('avatars', photo, 'kitchen') : null;
      const { error: e } = await supabase.rpc('register_chef', {
        p_name: name.trim(), p_kitchen_name: kitchen.trim(), p_bio: bio.trim() || null, p_photo_url: photoUrl,
        p_lat: kpin.lat, p_lng: kpin.lng, p_address: kplace?.formatted ?? null, p_area: kplace?.area ?? null,
        p_max_delivery_m: range, p_delivery_fee: fee, p_cutoff_time: '21:00', p_offers_free_meal: false, p_upi_id: upi.trim() || null,
      });
      if (e) throw e;
      // The kitchen is open now; the cutoff (default 10:30) can also be changed later in Kitchen settings.
      if (cutoff !== '10:30') await supabase.rpc('chef_set_selection_cutoff', { p_time: cutoff });
      haptic.success();
      await refreshProfile();          // the app moves on to the chef's kitchen
    } catch (e) { setError(friendlyError(e)); haptic.error(); } finally { setBusy(false); }
  }

  const mood: KuttiMood = step === 'role' ? 'welcome'
    : step === 'name' ? (name.trim() ? 'happy' : 'welcome')
    : step === 'meal' ? (meal === 'veg' ? 'happy' : meal === 'non_veg' ? 'excited' : 'thinking')
    : step === 'time' ? (win ? 'winking' : 'cooking')
    : step === 'kitchen' ? (kitchen.trim() ? 'excited' : 'cooking')
    : step === 'photo' ? (photo ? 'excited' : 'happy')
    : step === 'kloc' || step === 'place' ? 'thinking'
    : step === 'range' || step === 'cutoff' ? 'cooking'
    : 'thank-you';

  const Q: Record<Step, { hi: string; ask: string; note?: string }> = {
    role: { hi: 'Hi! I’m Kutti 👋', ask: 'What brings you to HomeBite?', note: 'You can’t switch later with this number, so pick what fits you.' },
    name: { hi: role === 'chef' ? 'A home chef! I love that 👩‍🍳' : 'Yay, let’s get you fed! 🍱', ask: 'What’s your name?' },
    meal: { hi: `Lovely to meet you, ${first}! 😊`, ask: 'Are you a veg or a non-veg person?', note: 'I’ll highlight it on the menu. Nothing is ordered automatically.' },
    time: { hi: meal === 'veg' ? 'Veg it is! 🌱' : 'Non-veg it is! 🍗', ask: 'When do you like your lunch?', note: 'Chefs bring it in this half hour. You can change it any time.' },
    place: { hi: 'Last one, I promise!', ask: 'Where should I bring your lunch?', note: 'Pin your office or home. I’ll show every home chef who delivers there.' },
    kitchen: { hi: `Welcome, Chef ${first}!`, ask: 'What’s your kitchen called?', note: 'Customers see this name and your one-line note on every dish.' },
    photo: { hi: 'People love to see who cooks their food', ask: 'Add a photo of you?', note: 'A friendly face builds trust. You can skip and add it later.' },
    kloc: { hi: 'Now the important bit', ask: 'Where is your kitchen?', note: 'Drag the map to your gate. Customers never see this pin, only your area name and distance.' },
    range: { hi: 'You deliver yourself, so you decide', ask: 'How far will you deliver?', note: 'Only customers inside this distance see your food.' },
    cutoff: { hi: 'So you cook exact quantities', ask: 'When should today’s choices close?', note: 'You post today’s menu each weekday morning; subscribers are told at once, with reminders at 8:00 and 9:30. At your cutoff you know exactly what to cook.' },
    upi: { hi: 'Last one, Chef!', ask: 'Where should we send your earnings?', note: 'HomeBite pays you every week by UPI: food + delivery charges, minus any refunds.' },
  };
  const q = Q[step];
  const answers: { step: Step; text: string }[] = [];
  const past = (s: Step) => steps.indexOf(s) > -1 && idx > steps.indexOf(s);
  if (past('role') && role) answers.push({ step: 'role', text: role === 'chef' ? '👩‍🍳 I cook' : '🍱 I order' });
  if (past('name') && name.trim()) answers.push({ step: 'name', text: name.trim() });
  if (past('meal') && meal) answers.push({ step: 'meal', text: meal === 'veg' ? '🟢 Veg' : '🟤 Non-veg' });
  if (past('time') && win) answers.push({ step: 'time', text: `⏰ ${windows.find((w) => w.start === win)?.label ?? ''}` });
  if (past('kitchen') && kitchen.trim()) answers.push({ step: 'kitchen', text: `🏠 ${kitchen.trim()}` });
  if (past('photo')) answers.push({ step: 'photo', text: photo ? '📷 Photo added' : '📷 Later' });
  if (past('kloc') && kplace) answers.push({ step: 'kloc', text: `📍 ${kplace.area || 'Pinned'}` });
  if (past('range')) answers.push({ step: 'range', text: `🛵 ${range / 1000} km · ${fee ? `₹${fee / 100}` : 'free'}` });
  if (past('cutoff')) answers.push({ step: 'cutoff', text: `🔒 ${CUTOFFS.find((c) => c.v === cutoff)?.l}` });

  const footer = step === 'role' ? null
    : step === 'place' ? <Button label="Pin my location on the map" icon={<Icon name="pin" color={C.white} />} onPress={finishCustomer} loading={busy} />
    : step === 'upi' ? <Button label="Open my kitchen 🎉" onPress={finishChef} loading={busy} disabled={!kpin} />
    : step === 'photo' ? <Button label={photo ? 'Continue' : 'Skip for now'} variant={photo ? 'primary' : 'secondary'} onPress={next} />
    : <Button label="Continue" onPress={next} disabled={(step === 'meal' && !meal) || (step === 'time' && !win) || (step === 'kloc' && !kpin)} />;

  return (
    <Screen animate={false} footer={<View style={{ gap: S.xs }}>{footer}{step === 'role' || step === 'name' ? <Button label="Use a different number" variant="text" onPress={signOut} /> : null}</View>}>
      {/* back + progress */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 44 }}>
        {idx > 0 ? (
          <Pressable onPress={() => go(steps[idx - 1])} accessibilityRole="button" accessibilityLabel="Back" hitSlop={10}
            style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface }}>
            <Icon name="chevronLeft" size={20} color={C.tint} stroke={2.6} />
          </Pressable>
        ) : <View style={{ width: 40 }} />}
        <View style={{ flex: 1, flexDirection: 'row', gap: 6 }} accessibilityLabel={`Step ${idx + 1} of ${steps.length}`}>
          {steps.map((s, i) => <ProgressDot key={s} on={i <= idx} />)}
        </View>
        <T v="caption" style={{ width: 40, textAlign: 'right' }}>{idx + 1}/{steps.length}</T>
      </View>

      {/* Kutti + his question */}
      <View style={{ alignItems: 'center', gap: S.md }}>
        {step !== 'kloc' ? <KuttiLive state={mood} height={step === 'role' ? 190 : 160} interactive /> : null}
        <Animated.View key={`q-${step}`} entering={FadeIn.duration(320).reduceMotion(ReduceMotion.System)} exiting={FadeOut.duration(120)}
          style={[{ backgroundColor: C.surface, borderRadius: R.xl, paddingVertical: S.lg, paddingHorizontal: S.xl, alignSelf: 'stretch', gap: 4 }, CONT, SHADOW.e2]}>
          <T v="kutti" center color={C.muted} style={{ fontSize: 16 }}>{q.hi}</T>
          <T v="kutti" center style={{ fontSize: 24, lineHeight: 30 }} accessibilityRole="header">{q.ask}</T>
          {q.note ? <T v="caption" center style={{ marginTop: 2 }}>{q.note}</T> : null}
        </Animated.View>
      </View>

      {answers.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: S.sm }}>
          {answers.map((a) => (
            <Press key={a.step} onPress={() => go(a.step)} accessibilityRole="button" accessibilityLabel={`${a.text}, change`}
              style={[{ backgroundColor: C.aub, borderRadius: R.lg, borderBottomRightRadius: 6, paddingHorizontal: S.md, paddingVertical: 8 }, CONT]}>
              <T style={{ fontFamily: F.bodyBold, fontSize: 15, color: C.white }}>{a.text}</T>
            </Press>
          ))}
        </View>
      ) : null}

      <Animated.View key={`a-${step}`} entering={enter} style={{ gap: S.md }}>
        {step === 'role' ? (
          <View style={{ gap: S.md }}>
            <RoleCard emoji="🍱" title="I want to order lunch" body="Fresh home-cooked food from chefs near you, delivered to your desk." onPress={() => { setRole('customer'); go('name'); }} />
            <RoleCard emoji="👩‍🍳" title="I cook and want to sell" body="Open your home kitchen, set your menu and prices, earn every week." onPress={() => { setRole('chef'); go('name'); }} />
          </View>
        ) : null}

        {step === 'name' ? (
          <Field label="Your name" value={name} autoFocus onChangeText={(t) => { setName(t); setError(null); }} placeholder={role === 'chef' ? 'e.g. Lakshmi Raman' : 'e.g. Rahul Kumar'}
            autoCapitalize="words" textContentType="name" autoComplete="name" returnKeyType="next" onSubmitEditing={next} error={error} />
        ) : null}

        {step === 'meal' ? (
          <View style={{ flexDirection: 'row', gap: S.md }} accessibilityRole="radiogroup">
            {(['veg', 'non_veg'] as const).map((m) => {
              const on = meal === m;
              return (
                <Press key={m} onPress={() => { haptic.select(); setMeal(m); }} accessibilityRole="radio" accessibilityState={{ selected: on }}
                  style={[{ flex: 1, backgroundColor: C.surface, borderRadius: R.lg, overflow: 'hidden', borderWidth: 2.5, borderColor: on ? C.tint : 'transparent' }, CONT, SHADOW.e1]}>
                  <DishImage photo={null} category={m} height={96} />
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, padding: S.md }}>
                    <FoodMark kind={m} /><T v="title" style={{ flex: 1 }}>{m === 'veg' ? 'Veg' : 'Non-veg'}</T>
                    {on ? <Icon name="check" size={18} color={C.tint} stroke={2.8} /> : null}
                  </View>
                </Press>
              );
            })}
          </View>
        ) : null}

        {step === 'time' ? (
          <View style={{ gap: S.sm }} accessibilityRole="radiogroup">
            {windows.map((w, i) => (
              <Choice key={w.start} on={win === w.start} icon="clock" title={w.label} sub={i === 0 ? 'Early lunch' : 'Relaxed lunch'} onPress={() => setWin(w.start)} />
            ))}
          </View>
        ) : null}

        {step === 'place' ? (
          <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, padding: S.lg, flexDirection: 'row', gap: S.md, alignItems: 'center' }, CONT, SHADOW.e1]}>
            <View style={[{ width: 48, height: 48, borderRadius: 14, backgroundColor: C.aub100, alignItems: 'center', justifyContent: 'center' }, CONT]}><Icon name="pin" color={C.tint} size={24} /></View>
            <View style={{ flex: 1 }}><T v="title">Drop a pin at your gate</T><T v="caption">Drag the map, search, or use your current location.</T></View>
          </View>
        ) : null}

        {step === 'kitchen' ? (
          <View style={{ gap: S.md }}>
            <Field label="Kitchen name" value={kitchen} autoFocus onChangeText={(t) => { setKitchen(t); setError(null); }} placeholder="e.g. Lakshmi’s Kitchen" autoCapitalize="words" error={error} maxLength={60} />
            <Field label="Your one-line note (optional)" value={bio} onChangeText={setBio} placeholder="e.g. I cook it the way I cook for my own family." maxLength={160} hint={`${bio.length}/160 · shown as “Cooked by” on your dishes`} />
          </View>
        ) : null}

        {step === 'photo' ? (
          <View style={{ alignItems: 'center', gap: S.md }}>
            <Press onPress={async () => {
              const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
              if (!res.canceled && res.assets[0]) { setPhoto(res.assets[0].uri); haptic.success(); }
            }} accessibilityRole="button" accessibilityLabel="Choose a photo" style={[{ borderRadius: 70 }, SHADOW.e2]}>
              <Avatar name={name} photo={photo} size={132} ring />
              <View style={{ position: 'absolute', right: 2, bottom: 2, width: 40, height: 40, borderRadius: 20, backgroundColor: C.aub, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: C.cream }}>
                <Icon name={photo ? 'edit' : 'plus'} size={18} color={C.white} stroke={2.6} />
              </View>
            </Press>
            <T v="caption" color={C.tint} style={{ fontFamily: F.bodyBold }}>{photo ? 'Looks great! Tap to change' : 'Tap to choose a photo'}</T>
          </View>
        ) : null}

        {step === 'kloc' && area ? <KitchenPin start={kpin ?? area} onPick={(p, place) => { setKpin(p); setKplace(place); }} place={kplace} /> : null}

        {step === 'range' ? (
          <View style={{ gap: S.md }}>
            <View style={{ gap: 6 }}>
              <T v="caption" style={{ fontFamily: F.bodyBold, marginLeft: 4 }}>Delivery distance</T>
              <PresetInput kind="km" presets={RANGES} value={range} onCommit={setRange} live />
            </View>
            <View style={{ gap: 6 }}>
              <T v="caption" style={{ fontFamily: F.bodyBold, marginLeft: 4 }}>Delivery charge per order (yours to keep)</T>
              <PresetInput kind="rupees" presets={FEES} value={fee} onCommit={setFee} live />
            </View>
            <T v="caption" center>Pick one, or tap Other to type your own. You can change both later in Kitchen settings.</T>
          </View>
        ) : null}

        {step === 'cutoff' ? (
          <View style={{ gap: S.sm }}>
            {CUTOFFS.map((c) => <Choice key={c.v} on={cutoff === c.v} icon="clock" title={`${c.l} on the day`} sub={c.sub} onPress={() => setCutoff(c.v)} />)}
          </View>
        ) : null}

        {step === 'upi' ? (
          <Field label="UPI ID for payouts" value={upi} onChangeText={setUpi} placeholder="e.g. lakshmi@okaxis" autoCapitalize="none" autoCorrect={false} keyboardType="email-address"
            hint="Optional now, needed before your first weekly payout." />
        ) : null}

        {error && step !== 'name' && step !== 'kitchen' ? <T v="caption" color={C.bad} center style={{ fontFamily: F.bodyBold }}>{error}</T> : null}
      </Animated.View>
    </Screen>
  );
}

function RoleCard({ emoji, title, body, onPress }: { emoji: string; title: string; body: string; onPress: () => void }) {
  return (
    <Press onPress={() => { haptic.tap(); onPress(); }} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={title}
      style={[{ backgroundColor: C.surface, borderRadius: R.xl, padding: S.lg, flexDirection: 'row', gap: S.md, alignItems: 'center' }, CONT, SHADOW.e2]}>
      <View style={[{ width: 60, height: 60, borderRadius: 18, backgroundColor: C.tur100, alignItems: 'center', justifyContent: 'center' }, CONT]}>
        <T style={{ fontSize: 30, lineHeight: 36 }}>{emoji}</T>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T style={{ fontFamily: F.display, fontSize: 20, lineHeight: 25, color: C.ink }}>{title}</T>
        <T v="caption">{body}</T>
      </View>
      <Icon name="chevronRight" size={16} color={C.muted} stroke={2.4} />
    </Press>
  );
}

function Choice({ on, icon, title, sub, onPress }: { on: boolean; icon: 'clock' | 'gift' | 'close'; title: string; sub: string; onPress: () => void }) {
  return (
    <Press onPress={() => { haptic.select(); onPress(); }} accessibilityRole="radio" accessibilityState={{ selected: on }}
      style={[{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 64, paddingHorizontal: S.lg, backgroundColor: on ? C.aub : C.white, borderRadius: R.lg }, CONT, SHADOW.e1]}>
      <Icon name={icon} color={on ? C.tur : C.tint} />
      <View style={{ flex: 1 }}>
        <T v="title" color={on ? C.white : C.ink}>{title}</T>
        <T v="caption" color={on ? C.creamOnAub : C.muted}>{sub}</T>
      </View>
      {on ? <Icon name="check" size={18} color={C.white} stroke={2.8} /> : null}
    </Press>
  );
}

/** Kitchen pin: drag the map under a fixed pin (private), area name from the free OpenStreetMap lookup. */
function KitchenPin({ start, onPick, place }: { start: { lat: number; lng: number }; onPick: (p: { lat: number; lng: number }, place: { formatted: string; area: string } | null) => void; place: { formatted: string; area: string } | null }) {
  const map = useRef<MapHandle>(null);
  const [moving, setMoving] = useState(false);
  const [locating, setLocating] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onMove = (m: MapMove) => {
    if (m.type === 'movestart') { setMoving(true); return; }
    if (m.type !== 'moveend' && m.type !== 'ready') return;
    setMoving(false);
    if (t.current) clearTimeout(t.current);
    t.current = setTimeout(() => {
      onPick({ lat: m.lat, lng: m.lng }, null);
      callFn<{ formatted: string; area: string }>('geo', { lat: m.lat, lng: m.lng }).then((f) => onPick({ lat: m.lat, lng: m.lng }, f)).catch(() => undefined);
    }, 350);
  };
  async function locate() {
    setLocating(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status === 'granted') { const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }); map.current?.setCenter(pos.coords.latitude, pos.coords.longitude, 18); }
    } catch { /* drag instead */ } finally { setLocating(false); }
  }
  return (
    <View style={{ gap: S.sm }}>
      <View style={[{ height: 260, borderRadius: R.xl, overflow: 'hidden' }, CONT, SHADOW.e2]}>
        <MapView ref={map} lat={start.lat} lng={start.lng} zoom={16} onMove={onMove} style={{ flex: 1 }} />
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ transform: [{ translateY: moving ? -24 : -16 }] }}>
            <View style={{ width: 32, height: 32, borderRadius: 16, borderBottomRightRadius: 3, backgroundColor: C.aub, borderWidth: 3, borderColor: C.surface, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '45deg' }] }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: C.tur }} />
            </View>
          </View>
        </View>
        <Pressable onPress={locate} accessibilityRole="button" style={{ position: 'absolute', right: S.sm, bottom: S.sm, flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: C.surface, borderRadius: R.pill, paddingHorizontal: S.md, height: 40 }}>
          {locating ? <ActivityIndicator size="small" color={C.tint} /> : <Icon name="locate" size={18} color={C.tint} />}
          <T v="caption" style={{ fontFamily: F.bodyBold, color: C.tint }}>My location</T>
        </Pressable>
      </View>
      <T v="caption" center numberOfLines={2}>{moving ? 'Drop the pin at your kitchen…' : place ? `📍 ${place.formatted}` : 'Finding the address…'}</T>
    </View>
  );
}

// Worked out once on the JS side: worklets (UI thread) may only call worklet functions; calling a plain
// helper like appleSpring() in there crashes the app natively on Reanimated 4.
const DOT_SPRING = appleSpring(0.45, 0.9);

function ProgressDot({ on }: { on: boolean }) {
  const st = useAnimatedStyle(() => ({ transform: [{ scaleX: withSpring(on ? 1 : 0, DOT_SPRING) }] }));
  return (
    <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: C.fillStrong, overflow: 'hidden' }}>
      <Animated.View style={[{ flex: 1, backgroundColor: C.aub, transformOrigin: 'left center' }, st]} />
    </View>
  );
}
