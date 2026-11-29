// Set delivery location (spec §8.1) — Kutti guides it. The map fills the screen and never resizes (no blinking);
// the pin IS Kutti (his face in the pin head; it lifts with a spring while you drag and settles with a bounce);
// a floating card shows the address with Kutti standing in it, whose mood changes only when an answer arrives
// (chefs nearby → excited, none → sad, failure → oops). Search + a round "my location" button; the map glides.
// Params: ret = where to go after saving (home | addresses), id = address being edited, lat/lng = its pin, first = onboarding.
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@/components/Icon';
import { KuttiFace } from '@/components/Kutti';
import { KuttiLive, type KuttiMood } from '@/components/KuttiLive';
import { MapView, type MapHandle, type MapMove } from '@/components/MapView';
import { Button, T } from '@/components/ui';
import { callFn, getSettings } from '@/lib/api';
import { friendlyError } from '@/lib/errors';
import { km } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { C, CONT, F, R, S, SHADOW } from '@/theme/tokens';

const SHOLINGANALLUR = { lat: 12.901, lng: 80.2279 };
type Preview = { chefs_nearby: number; in_range: boolean; nearest_m: number | null };
type Found = { formatted: string; area: string };
type Hit = { label: string; sub: string; lat: number; lng: number };
const KH = 104, POP = 34;   // Kutti in the card: height, and how far his hat rises above it
// The spotlight is centred on Kutti's body (x 200 of the 400-wide rig; the full crop starts at x 40 and is 330 wide;
// his torso sits ~62% down the frame). Offsets are relative to the spacer inside the card (card padding S.lg).
const KW = KH * 330 / 540, KUTTI_LEFT = S.lg - 4, SPOT = KW + 16;
const SPOT_LEFT = KUTTI_LEFT + ((200 - 40) / 330) * KW - SPOT / 2 - S.lg;
const SPOT_TOP = KH * 0.62 - SPOT / 2 - (POP + S.lg);

export default function SetLocation() {
  const p = useLocalSearchParams<{ ret?: string; id?: string; lat?: string; lng?: string; first?: string }>();
  const insets = useSafeAreaInsets();
  const map = useRef<MapHandle>(null);
  const [start, setStart] = useState<{ lat: number; lng: number } | null>(p.lat && p.lng ? { lat: Number(p.lat), lng: Number(p.lng) } : null);
  const [centre, setCentre] = useState<{ lat: number; lng: number } | null>(start);
  const [moving, setMoving] = useState(false);
  const [found, setFound] = useState<Found | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [looking, setLooking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mood, setMood] = useState<KuttiMood>('welcome');   // changes only when an answer arrives (never per drag)
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Hit[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [panelH, setPanelH] = useState(260);
  const reqId = useRef(0);

  // Where the map starts: the address being edited, else the kitchen's area (rounded, never the exact kitchen).
  useEffect(() => {
    if (start) return;
    let live = true;
    getSettings()
      .then((s) => { if (live) setStart(s.area_lat != null && s.area_lng != null ? { lat: s.area_lat, lng: s.area_lng } : SHOLINGANALLUR); })
      .catch(() => { if (live) setStart(SHOLINGANALLUR); });
    return () => { live = false; };
  }, [start]);

  const lookUp = useCallback((lat: number, lng: number) => {
    const id = ++reqId.current;
    setLooking(true); setError(null);
    Promise.all([
      callFn<Found>('geo', { lat, lng }).catch(() => null),
      supabase.rpc('preview_location', { p_lat: lat, p_lng: lng }).then((r) => (r.error ? null : (r.data as Preview))), // the database checks again on save
    ]).then(([f, pv]) => {
      if (id !== reqId.current) return; // a newer pin position already started
      setFound(f ?? { formatted: `Pinned location (${lat.toFixed(5)}, ${lng.toFixed(5)})`, area: '' });
      setPreview(pv);
      setMood(pv?.in_range ? 'excited' : pv ? 'sad' : 'happy');
      if (pv?.in_range) haptic.success();
    }).catch((e) => { if (id === reqId.current) { setError(friendlyError(e)); setMood('oops'); } })
      .finally(() => { if (id === reqId.current) setLooking(false); });
  }, []);

  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onMove = useCallback((m: MapMove) => {
    if (m.type === 'movestart') { setMoving(true); return; }
    if (m.type === 'error') { setError('The map couldn’t load. Check your internet and try again.'); setMood('oops'); return; }
    setMoving(false);
    setCentre({ lat: m.lat, lng: m.lng });
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => lookUp(m.lat, m.lng), m.type === 'ready' ? 0 : 400);
  }, [lookUp]);

  async function useMyLocation() {
    haptic.tap();
    setLocating(true); setError(null);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') { setError('Location is off for HomeBite. Drag the map or search instead.'); return; }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      map.current?.setCenter(pos.coords.latitude, pos.coords.longitude, 18);
    } catch {
      setError('Couldn’t find you. Drag the map or search instead.');
    } finally { setLocating(false); }
  }

  // Search (free OpenStreetMap search through our geo function), biased to where the map is.
  useEffect(() => {
    const text = q.trim();
    if (text.length < 3) return;
    let live = true;
    const t = setTimeout(() => {
      setSearching(true);
      callFn<{ results: Hit[] }>('geo', { q: text, near_lat: centre?.lat, near_lng: centre?.lng })
        .then((r) => { if (live) setHits(r.results); })
        .catch(() => { if (live) setHits([]); })
        .finally(() => { if (live) setSearching(false); });
    }, 450);
    return () => { live = false; clearTimeout(t); };
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps -- search only when the text changes

  function pick(h: Hit) {
    Keyboard.dismiss();
    setHits([]); setQ(h.label);
    map.current?.setCenter(h.lat, h.lng, 17);
  }

  function confirm() {
    if (!centre || !found) return;
    haptic.tap();
    router.push({ pathname: '/address', params: { lat: String(centre.lat), lng: String(centre.lng), formatted: found.formatted, ret: p.ret ?? 'addresses', ...(p.id ? { id: p.id } : {}), ...(p.first ? { first: '1' } : {}) } });
  }

  const inRange = preview?.in_range;
  const busy = moving || looking;
  const line = error ? error
    : moving ? 'Keep going… stop right on your gate 👀'
    : looking ? 'Let me check who cooks near here…'
    : !preview ? 'Drag the map so the pin sits right on your gate 📍'
    : inRange ? `${preview.chefs_nearby} home ${preview.chefs_nearby === 1 ? 'chef cooks' : 'chefs cook'} near here, nearest ${km(preview.nearest_m)}. I’ll bring lunch right here! 🍱`
    : 'No home chef delivers here yet. Save it anyway and I’ll tell you the moment one does 💛';

  return (
    <View style={{ flex: 1, backgroundColor: C.map }}>
      {/* the map fills the screen and never changes size */}
      {start ? <MapView ref={map} lat={start.lat} lng={start.lng} zoom={p.lat ? 18 : 16} onMove={onMove} style={StyleSheet.absoluteFill} />
        : <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}><ActivityIndicator color={C.tint} /></View>}

      {/* Kutti pin: its tip is exactly the map centre */}
      <KuttiPin moving={moving} />

      {/* back + search */}
      <View style={{ position: 'absolute', top: insets.top + S.sm, left: S.md, right: S.md, gap: S.sm }}>
        <View style={{ flexDirection: 'row', gap: S.sm }}>
          <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back"
            style={[{ width: 52, height: 52, borderRadius: 26, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' }, SHADOW.e3]}>
            <Icon name="chevronLeft" size={26} color={C.tint} stroke={2.4} />
          </Pressable>
          <View style={[{ flex: 1, height: 52, borderRadius: 26, backgroundColor: C.surface, flexDirection: 'row', alignItems: 'center', paddingHorizontal: S.lg, gap: S.sm }, SHADOW.e3]}>
            <Icon name="search" size={20} color={C.muted} />
            <TextInput value={q} onChangeText={(t) => { setQ(t); if (t.trim().length < 3) setHits([]); }} placeholder="Search office, building, street…" placeholderTextColor={C.dis}
              style={{ flex: 1, fontFamily: F.bodySemi, fontSize: 16, color: C.ink, paddingVertical: 0 }} returnKeyType="search" accessibilityLabel="Search for a place" maxFontSizeMultiplier={1.4} />
            {searching ? <ActivityIndicator size="small" color={C.tint} /> : q ? (
              <Pressable onPress={() => { setQ(''); setHits([]); }} hitSlop={10} accessibilityLabel="Clear search"><Icon name="close" size={18} color={C.muted} /></Pressable>
            ) : null}
          </View>
        </View>
        {hits.length > 0 ? (
          <ScrollView keyboardShouldPersistTaps="handled" style={[{ maxHeight: 300, backgroundColor: C.surface, borderRadius: R.lg }, CONT, SHADOW.e3]}>
            {hits.map((h, i) => (
              <Pressable key={`${h.lat},${h.lng},${i}`} onPress={() => pick(h)} style={({ pressed }) => [{ flexDirection: 'row', gap: S.md, padding: S.md, minHeight: 56, alignItems: 'center',
                borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: C.separator }, pressed && { backgroundColor: C.surface2 }]}>
                <Icon name="pin" size={20} color={C.tint} />
                <View style={{ flex: 1 }}>
                  <T v="title" numberOfLines={1}>{h.label}</T>
                  {h.sub ? <T v="small" numberOfLines={1}>{h.sub}</T> : null}
                </View>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
      </View>

      {/* my location: a round floating button just above the card (Apple Maps style) */}
      <Pressable onPress={useMyLocation} disabled={locating} accessibilityRole="button" accessibilityLabel="Use my current location"
        style={({ pressed }) => [{ position: 'absolute', right: S.lg, bottom: panelH + S.md, width: 52, height: 52, borderRadius: 26, backgroundColor: C.surface,
          alignItems: 'center', justifyContent: 'center' }, SHADOW.e3, pressed && { backgroundColor: C.aub100 }]}>
        {locating ? <ActivityIndicator size="small" color={C.tint} /> : <Icon name="locate" size={22} color={C.tint} />}
      </Pressable>

      {/* the floating card: Kutti stands in it and guides; fixed layout, so nothing jumps */}
      <View onLayout={(e) => setPanelH(e.nativeEvent.layout.height)} style={{ position: 'absolute', left: S.md, right: S.md, bottom: insets.bottom + S.md, paddingTop: POP }}>
        <View style={[{ backgroundColor: C.surface, borderRadius: R.xl, padding: S.lg, gap: S.md }, CONT, SHADOW.e3]}>
          <View style={{ flexDirection: 'row', gap: S.md }}>
            <View style={{ width: KH * 330 / 540 }}>
              {/* the same turmeric spotlight Kutti stands on everywhere */}
              <View style={{ position: 'absolute', left: SPOT_LEFT, top: SPOT_TOP, width: SPOT, height: SPOT, borderRadius: SPOT / 2, backgroundColor: C.tur100 }} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <T v="caption" style={{ fontFamily: F.bodyBold }}>{p.first ? 'Last step · your lunch spot' : 'Lunch comes to'}</T>
              <T v="title" numberOfLines={2} style={{ minHeight: 44, opacity: busy && !found ? 0.5 : 1 }}>{found?.formatted ?? 'Finding the address…'}</T>
            </View>
          </View>
          <View style={[{ backgroundColor: error ? C.bad100 : inRange === false && !busy ? C.warn100 : C.surface2, borderRadius: R.md, paddingHorizontal: S.md, paddingVertical: S.sm, minHeight: 58, justifyContent: 'center' }, CONT]}>
            <T style={{ fontFamily: F.kuttiSemi, fontSize: 15, lineHeight: 20, color: error ? C.bad : C.ink }} numberOfLines={2} accessibilityLiveRegion="polite">{line}</T>
          </View>
          <Button label={inRange === false ? 'Save this spot anyway' : 'Confirm this spot'} variant={inRange === false ? 'secondary' : 'primary'}
            onPress={confirm} disabled={!found || busy} />
          {Platform.OS === 'web' ? <T v="small" center>Tip: drag the map with your mouse.</T> : null}
        </View>
        {/* Kutti stands in the card, top-left, his hat breaking out of the top edge */}
        <View pointerEvents="box-none" style={{ position: 'absolute', left: KUTTI_LEFT, top: 0 }}>
          <KuttiLive state={mood} height={KH} interactive />
        </View>
      </View>
    </View>
  );
}

/** The pin is Kutti: his face in a white ring on a short stem. It lifts while you drag and settles with a bounce. */
function KuttiPin({ moving }: { moving: boolean }) {
  const lift = useSharedValue(0);
  useEffect(() => {
    if (moving) lift.set(withSpring(-16, { damping: 14, stiffness: 220 }));
    else lift.set(withSequence(withSpring(0, { damping: 9, stiffness: 260 }), withTiming(0, { duration: 1 })));
  }, [moving, lift]);
  const pinStyle = useAnimatedStyle(() => ({ transform: [{ translateY: lift.get() }] }));
  const shadowStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: 1 + lift.get() / 40 }], opacity: 0.35 + lift.get() / 80 }));
  const label = useAnimatedStyle(() => ({ opacity: 1 + lift.get() / 10 }));
  // head 48 + stem 12 = 60 tall; the column is centred, so shifting it up by 30 puts the stem's tip on the centre
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
      <View style={{ width: 16, height: 6, borderRadius: 4, overflow: 'visible', position: 'absolute' }}>
        <Animated.View style={[{ width: 16, height: 6, borderRadius: 4, backgroundColor: 'rgba(42,26,43,0.45)' }, shadowStyle]} />
      </View>
      <Animated.View style={[{ alignItems: 'center', marginTop: -60 }, pinStyle]}>
        <Animated.View style={[{ position: 'absolute', bottom: 66, backgroundColor: C.aub, paddingHorizontal: S.md, paddingVertical: 6, borderRadius: R.pill }, SHADOW.e3, label]}>
          <T style={{ fontFamily: F.bodyBold, fontSize: 13, color: C.white }} numberOfLines={1}>Your lunch comes here</T>
        </Animated.View>
        <View style={[{ width: 52, height: 52, borderRadius: 26, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' }, SHADOW.e3]}>
          <KuttiFace state="happy" size={44} />
        </View>
        <View style={{ width: 4, height: 12, borderBottomLeftRadius: 2, borderBottomRightRadius: 2, backgroundColor: C.aub, marginTop: -2 }} />
      </Animated.View>
    </View>
  );
}
