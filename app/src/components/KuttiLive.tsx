// Kutti, alive: the layered rig from brand/mascot (same parts, pivots, states and choreography as the
// mascot playground), animated with Reanimated on the UI thread.
//  • idle loops per state: bounce / breath / jump, head tilt / bob / think / droop / nod, stir, wave, pump, steam
//  • random blinks every 3–5 s
//  • state change: squash → swap parts → entrance (pop · jump · startle · shake · droop) with hat + head follow-through
//  • tap him: tickle hop with a grin · tap his hat: it flies off and lands back
//  • effects: sparkles, hearts, question mark, ticks, sweat, wave lines, confetti
// Respects Reduce Motion (no loops / entrances; states swap with a soft fade), pauses when the screen is not
// focused or the app is in the background. Every layer shares the 400×600 viewBox, so pivots are exact.
import { useIsFocused } from 'expo-router';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { SvgXml } from 'react-native-svg';
import { RIG } from '@/brand/kuttiRig';
import { haptic } from '@/lib/haptics';

export type KuttiMood = keyof typeof RIG.states;
type Part = keyof typeof RIG.parts;
type StateDef = {
  eyes: string; brows: string; mouth: string; armLeft: string | null; armRight: string | null; armFront: string | null; arms?: string | null;
  bowl: boolean; steam: boolean; ladle: boolean; cheeks: boolean; effects: string[];
  motion: { root: string; head: string; armRight: string | null; armLeft: string | null; enter: string };
};
const resolve = (m: KuttiMood): StateDef => ({ ...(RIG.defaults as unknown as StateDef), ...(RIG.states[m] as unknown as Partial<StateDef>) });
const P = RIG.parts as Record<Part, string>;
const part = (k: string | null | undefined) => (k ? (P as Record<string, string>)[k] ?? '' : '');

// ---------- framing (viewBox crops) ----------
const CROPS = { full: { x: 40, y: 40, w: 330, h: 540 }, face: { x: 64, y: 70, w: 272, h: 272 }, wide: { x: 0, y: 20, w: 400, h: 560 } } as const;
export type KuttiCrop = keyof typeof CROPS;

// ---------- keyframes (offsets 0–1; ty/tx in viewBox units; rot in degrees) ----------
type KF = { d: number; o: number[]; ty?: number[]; tx?: number[]; sx?: number[]; sy?: number[]; rot?: number[]; op?: number[] };
const ROOT: Record<string, KF> = {
  bounce: { d: 2400, o: [0, 0.4, 0.85, 1], ty: [0, -6.6, 0, 0], sx: [1, 0.992, 1.01, 1], sy: [1, 1.01, 0.99, 1] },
  'bounce-fast': { d: 900, o: [0, 0.45, 1], ty: [0, -14.4, 0], sx: [1.02, 0.98, 1.02], sy: [0.98, 1.02, 0.98] },
  breath: { d: 3600, o: [0, 0.5, 1], ty: [0, 0, 0], sx: [1, 1.006, 1], sy: [1, 1.012, 1] },
  jump: { d: 1000, o: [0, 0.38, 0.72, 0.86, 1], ty: [0, -42, 0, 0, 0], sx: [1.05, 0.97, 1.05, 0.99, 1.05], sy: [0.94, 1.04, 0.94, 1.01, 0.94] },
};
const SHADOW_KF: Record<string, KF> = {
  bounce: { d: 2400, o: [0, 0.4, 1], sx: [1, 0.95, 1], op: [1, 0.85, 1] },
  'bounce-fast': { d: 900, o: [0, 0.45, 1], sx: [1, 0.9, 1], op: [1, 0.8, 1] },
  breath: { d: 3600, o: [0, 1], sx: [1, 1], op: [1, 1] },
  jump: { d: 1000, o: [0, 0.38, 0.72, 1], sx: [1.04, 0.62, 1.04, 1.04], op: [1, 0.45, 1, 1] },
};
const HEAD: Record<string, KF> = {
  tilt: { d: 4800, o: [0, 0.5, 1], rot: [-2, 2.5, -2], ty: [0, 0, 0] },
  bob: { d: 900, o: [0, 0.5, 1], rot: [-3, 3, -3], ty: [0, -3.6, 0] },
  think: { d: 5000, o: [0, 0.5, 1], rot: [7, 5, 7], ty: [0, 2.4, 0] },
  droop: { d: 4000, o: [0, 0.5, 1], rot: [-4, -2.5, -4], ty: [6, 7.7, 6] },
  nod: { d: 2800, o: [0, 0.2, 0.45, 0.55, 0.8, 1], rot: [0, 0, 0, 0, 0, 0], ty: [0, 0, 9.6, 9.6, 0, 0] },
};
const ARM_R: Record<string, KF> = {
  stir: { d: 2400, o: [0, 0.5, 1], rot: [-5, 7, -5] },
  'stir-fast': { d: 1100, o: [0, 0.5, 1], rot: [-5, 7, -5] },
  wave: { d: 1800, o: [0, 0.12, 0.26, 0.4, 0.52, 0.6, 1], rot: [0, -16, 8, -14, 4, 0, 0] },
  pump: { d: 900, o: [0, 0.45, 1], rot: [4, -12, 4] },
  bob: { d: 2400, o: [0, 0.5, 1], rot: [0, -7, 0] },
};
const ARM_L: Record<string, KF> = {
  pump: { d: 900, o: [0, 0.45, 1], rot: [-4, 12, -4] },
  hold: { d: 2400, o: [0, 0.5, 1], rot: [0, 2.5, 0] },
};
const HAT: KF = { d: 4800, o: [0, 0.5, 1], rot: [1.5, -2.5, 1.5] };
const STEAM: KF = { d: 2400, o: [0, 0.3, 1], ty: [8, -1, -24], sx: [0.85, 0.95, 1.2], op: [0, 0.95, 0] };
const FX: Record<string, KF> = {
  'fx-sparkles': { d: 1600, o: [0, 0.5, 1], sx: [1, 0.82, 1], rot: [0, 12, 0] },
  'fx-hearts': { d: 2400, o: [0, 0.5, 1], ty: [0, -10, 0] },
  'fx-question': { d: 2000, o: [0, 0.5, 1], rot: [-6, 6, -6], ty: [0, -4, 0] },
  'fx-exclaim': { d: 1200, o: [0, 0.5, 1], sx: [1, 1.08, 1] },
  'fx-ticks': { d: 1200, o: [0, 0.5, 1], sx: [1, 1.08, 1] },
  'fx-sweat': { d: 1800, o: [0, 0.15, 1], ty: [0, 1.5, 8], op: [0, 1, 0] },
  'fx-wave-lines': { d: 900, o: [0, 0.5, 1], op: [1, 0.35, 1] },
};
const SCATTERED = new Set(['fx-sparkles', 'fx-hearts']); // each piece twinkles around its own centre

/** Eased sample of a keyframe track at progress p (smooth in-out between keys). */
function sample(p: number, o: number[], v: number[] | undefined, fallback: number): number {
  'worklet';
  if (!v) return fallback;
  for (let i = 0; i < o.length - 1; i++) {
    if (p <= o[i + 1]) {
      const t = (p - o[i]) / Math.max(1e-6, o[i + 1] - o[i]);
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      return v[i] + (v[i + 1] - v[i]) * e;
    }
  }
  return v[v.length - 1];
}

/** 0→1 looping progress for a channel; stops (and rests) when inactive. */
function useLoop(duration: number, active: boolean, delay = 0) {
  const p = useSharedValue(0);
  useEffect(() => {
    if (!active) { cancelAnimation(p); p.set(0); return; }
    p.set(0);
    p.set(withDelay(delay, withRepeat(withTiming(1, { duration, easing: Easing.linear }), -1, false)));
    return () => cancelAnimation(p);
  }, [duration, active, delay, p]);
  return p;
}

// One-shot keyframe tracks for reactions (squash, entrances, hop, follow-through).
type Frames = [number, number][]; // [offset, value]
function track(frames: Frames, dur: number, delay = 0) {
  let prev = 0;
  const steps = frames.slice(1).map(([o, v]) => { const d = Math.max(1, (o - prev) * dur); prev = o; return withTiming(v, { duration: d, easing: Easing.bezier(0.33, 0, 0.3, 1) }); });
  const seq = steps.length > 1 ? withSequence(...steps) : steps[0];
  return delay ? withDelay(delay, seq) : seq;
}
const SQ = { sx: 1.07, sy: 0.9 };
const ENTER: Record<string, { d: number; o: number[]; ty: number[]; tx?: number[]; rot?: number[]; sx: number[]; sy: number[] }> = {
  pop: { d: 600, o: [0, 0.35, 0.66, 0.84, 1], ty: [0, -19.2, 0, 0, 0], sx: [SQ.sx, 0.95, 1.04, 0.99, 1], sy: [SQ.sy, 1.07, 0.96, 1.01, 1] },
  jump: { d: 780, o: [0, 0.38, 0.7, 0.86, 1], ty: [0, -42, 0, 0, 0], sx: [SQ.sx, 0.94, 1.06, 0.99, 1], sy: [SQ.sy, 1.08, 0.93, 1.01, 1] },
  startle: { d: 680, o: [0, 0.26, 0.58, 0.78, 1], ty: [0, -27.6, 0, -4.8, 0], sx: [SQ.sx, 0.92, 1.05, 1, 1], sy: [SQ.sy, 1.1, 0.95, 1, 1] },
  shake: { d: 680, o: [0, 0.16, 0.3, 0.45, 0.6, 0.75, 1], ty: [0, 0, 0, 0, 0, 0, 0], tx: [0, 0, -8.8, 8.8, -5.6, 3.2, 0], rot: [0, 0, -2.5, 2.5, -1.5, 0.6, 0], sx: [SQ.sx, 1, 1, 1, 1, 1, 1], sy: [SQ.sy, 1, 1, 1, 1, 1, 1] },
  droop: { d: 820, o: [0, 0.45, 1], ty: [0, 3.6, 0], sx: [SQ.sx, 1.02, 1], sy: [SQ.sy, 0.97, 1] },
  hop: { d: 700, o: [0, 0.14, 0.45, 0.74, 1], ty: [0, 0, -36, 0, 0], sx: [1, 1.06, 0.95, 1.05, 1], sy: [1, 0.92, 1.06, 0.95, 1] },
};
const zip = (o: number[], v: number[]): Frames => o.map((x, i) => [x, v[i]]);
const BLINKS = new Set(['eyes-open', 'eyes-wide', 'eyes-up', 'eyes-sad']);

// ---------- layers ----------
const origin = (px: number, py: number) => `${(px / 400) * 100}% ${(py / 600) * 100}%`;
const FILL = { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 } as const;
const svgOf = (markup: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600">${markup}</svg>`;
const Svg = memo(function Svg({ markup, w, h }: { markup: string; w: number; h: number }) {
  const xml = useMemo(() => svgOf(markup), [markup]);
  // every layer is pinned to the full 400×600 frame (never laid out in flow, or siblings would squeeze each other)
  return markup ? <View pointerEvents="none" style={FILL}><SvgXml xml={xml} width={w} height={h} /></View> : null;
});

// ---------- component ----------
export type KuttiLiveProps = {
  state?: KuttiMood;
  /** height in dp (width follows the crop) */
  height?: number;
  crop?: KuttiCrop;
  /** tap to tickle / pop his hat (default true for full-body Kutti) */
  interactive?: boolean;
  /** only blink + gentle head tilt (for small faces) */
  calm?: boolean;
  style?: StyleProp<ViewStyle>;
  onTap?: () => void;
};

export function KuttiLive({ state = 'happy', height = 160, crop = 'full', interactive, calm, style, onTap }: KuttiLiveProps) {
  const reduced = useReducedMotion();
  const focused = useIsFocused();
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setAppActive(s === 'active'));
    return () => sub.remove();
  }, []);
  const running = focused && appActive && !reduced;

  const c = CROPS[crop];
  const u = height / c.h;                      // dp per viewBox unit
  const W = 400 * u, H = 600 * u;              // the full 400×600 frame
  const boxW = c.w * u;

  // shown state + temporary reaction face
  const [shown, setShown] = useState<KuttiMood>(state);
  const [face, setFace] = useState<{ eyes: string; brows: string; mouth: string } | null>(null);
  // Reduce Motion: swap straight away (adjusting state during render, React's pattern for derived state)
  if (reduced && state !== shown) { setShown(state); setFace(null); }
  const s = resolve(shown);
  const mo = s.motion;
  const eyesNow = face?.eyes ?? s.eyes;

  // ----- loops -----
  const rootKF = calm ? ROOT.breath : ROOT[mo.root] ?? ROOT.bounce;
  const shKF = calm ? SHADOW_KF.breath : SHADOW_KF[mo.root] ?? SHADOW_KF.bounce;
  const headKF = calm ? HEAD.tilt : HEAD[mo.head] ?? HEAD.tilt;
  const armRKF = !calm && mo.armRight ? ARM_R[mo.armRight] : undefined;
  const armLKF = !calm && mo.armLeft ? ARM_L[mo.armLeft] : undefined;
  const pRoot = useLoop(rootKF.d, running);
  const pHead = useLoop(headKF.d, running);
  const pArmR = useLoop(armRKF?.d ?? 2400, running && !!armRKF);
  const pArmL = useLoop(armLKF?.d ?? 2400, running && !!armLKF);
  const pHat = useLoop(HAT.d, running, 140);
  const pSteam = useLoop(STEAM.d, running && !calm);
  const pFx = useLoop(2400, running);

  // ----- reactions -----
  const rTy = useSharedValue(0), rTx = useSharedValue(0), rRot = useSharedValue(0), rSx = useSharedValue(1), rSy = useSharedValue(1);
  const hatTy = useSharedValue(0), hatRot = useSharedValue(0), headRot = useSharedValue(0);
  const mSx = useSharedValue(1), mSy = useSharedValue(1), browTy = useSharedValue(0), blink = useSharedValue(1);
  const fxIn = useSharedValue(1), fade = useSharedValue(1);

  const playEnter = useCallback((name: string) => {
    const E = ENTER[name] ?? ENTER.pop;
    rTy.set(track(zip(E.o, E.ty), E.d)); rSx.set(track(zip(E.o, E.sx), E.d)); rSy.set(track(zip(E.o, E.sy), E.d));
    if (E.tx) rTx.set(track(zip(E.o, E.tx), E.d));
    if (E.rot) rRot.set(track(zip(E.o, E.rot), E.d));
    hatTy.set(track([[0, 0], [0.3, -7], [0.58, 0], [1, 0]], 760, 70));
    hatRot.set(track([[0, 0], [0.3, -7], [0.58, 4], [0.8, -2], [1, 0]], 760, 70));
    headRot.set(track([[0, 0], [0.4, -3], [0.75, 1.5], [1, 0]], 620, 40));
    mSx.set(track([[0, 1], [0.4, 1.12], [0.7, 0.96], [1, 1]], 340, 60)); mSy.set(track([[0, 1], [0.4, 1.3], [0.7, 0.9], [1, 1]], 340, 60));
    if (name === 'startle') browTy.set(track([[0, 0], [0.3, -12], [1, 0]], 640));
    fxIn.set(0); fxIn.set(withDelay(180, withSpring(1, { damping: 9, stiffness: 180 })));
  }, [rTy, rSx, rSy, rTx, rRot, hatTy, hatRot, headRot, mSx, mSy, browTy, fxIn]);

  // state changes: squash → swap → entrance (or a soft fade with Reduce Motion)
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      if (!reduced && focused) playEnter(resolve(state).motion.enter);
      return;
    }
    if (reduced) { fade.set(0.35); fade.set(withTiming(1, { duration: 220 })); return; } // swapped during render (below)
    if (state === shown) return;
    rSx.set(withTiming(SQ.sx, { duration: 110, easing: Easing.bezier(0.45, 0, 0.75, 0.6) }));
    rSy.set(withTiming(SQ.sy, { duration: 110, easing: Easing.bezier(0.45, 0, 0.75, 0.6) }));
    const t = setTimeout(() => { setShown(state); setFace(null); playEnter(resolve(state).motion.enter); }, 110);
    return () => clearTimeout(t);
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps -- react only to the requested state

  // random blinks
  useEffect(() => {
    if (!focused || !appActive || !BLINKS.has(eyesNow)) return;
    let t: ReturnType<typeof setTimeout>;
    const next = () => {
      t = setTimeout(() => {
        blink.set(withSequence(withTiming(0.1, { duration: 70 }), withTiming(1, { duration: 80 })));
        next();
      }, 3000 + Math.random() * 2000);
    };
    next();
    return () => clearTimeout(t);
  }, [focused, appActive, eyesNow, blink]);

  // taps: hat → hat pop, anywhere else → tickle
  const restore = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onPress = useCallback((e: GestureResponderEvent) => {
    haptic.tap();
    onTap?.();
    const y = e.nativeEvent.locationY / u + c.y, x = e.nativeEvent.locationX / u + c.x;
    const onHat = y < 196 && x > 110 && x < 290;
    if (restore.current) clearTimeout(restore.current);
    if (onHat) {
      setFace({ eyes: 'eyes-up', brows: 'brows-raised', mouth: 'mouth-o' });
      if (!reduced) {
        hatTy.set(track([[0, 0], [0.36, -53], [0.68, 0], [0.84, -5.5], [1, 0]], 980));
        hatRot.set(track([[0, 0], [0.36, -16], [0.68, 7], [0.84, -3], [1, 0]], 980));
        rSx.set(track([[0, 1], [0.62, 1.03], [0.8, 0.99], [1, 1]], 980)); rSy.set(track([[0, 1], [0.62, 0.97], [0.8, 1.01], [1, 1]], 980));
      }
      restore.current = setTimeout(() => setFace(null), 1000);
    } else {
      setFace({ eyes: 'eyes-happy', brows: 'brows-raised', mouth: 'mouth-grin' });
      if (!reduced) {
        const E = ENTER.hop;
        rTy.set(track(zip(E.o, E.ty), E.d)); rSx.set(track(zip(E.o, E.sx), E.d)); rSy.set(track(zip(E.o, E.sy), E.d));
        hatTy.set(track([[0, 0], [0.3, -7], [0.58, 0], [1, 0]], 820, 90)); hatRot.set(track([[0, 0], [0.3, -7], [0.58, 4], [0.8, -2], [1, 0]], 820, 90));
        mSx.set(track([[0, 1], [0.4, 1.12], [0.7, 0.96], [1, 1]], 340)); mSy.set(track([[0, 1], [0.4, 1.3], [0.7, 0.9], [1, 1]], 340));
      }
      restore.current = setTimeout(() => setFace(null), 1150);
    }
  }, [u, c.x, c.y, reduced, onTap, hatTy, hatRot, rSx, rSy, rTy, mSx, mSy]);
  useEffect(() => () => { if (restore.current) clearTimeout(restore.current); }, []);

  // ----- animated styles (units → dp with u) -----
  const rootStyle = useAnimatedStyle(() => {
    const p = pRoot.value;
    return {
      opacity: fade.value,
      transform: [
        { translateX: rTx.value * u },
        { translateY: (sample(p, rootKF.o, rootKF.ty, 0) + rTy.value) * u },
        { rotate: `${rRot.value}deg` },
        { scaleX: sample(p, rootKF.o, rootKF.sx, 1) * rSx.value },
        { scaleY: sample(p, rootKF.o, rootKF.sy, 1) * rSy.value },
      ],
    };
  });
  const shadowStyle = useAnimatedStyle(() => ({
    opacity: sample(pRoot.value, shKF.o, shKF.op, 1),
    transform: [{ scaleX: sample(pRoot.value, shKF.o, shKF.sx, 1) }],
  }));
  const headStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: sample(pHead.value, headKF.o, headKF.ty, 0) * u },
      { rotate: `${sample(pHead.value, headKF.o, headKF.rot, 0) * (calm ? 0.6 : 1) + headRot.value}deg` },
    ],
  }));
  const hatStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: hatTy.value * u }, { rotate: `${sample(pHat.value, HAT.o, HAT.rot, 0) + hatRot.value}deg` }],
  }));
  const armRStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${armRKF ? sample(pArmR.value, armRKF.o, armRKF.rot, 0) : 0}deg` }] }));
  const armLStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${armLKF ? sample(pArmL.value, armLKF.o, armLKF.rot, 0) : 0}deg` }] }));
  const eyesStyle = useAnimatedStyle(() => ({ transform: [{ scaleY: blink.value }] }));
  const mouthStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: mSx.value }, { scaleY: mSy.value }] }));
  const browStyle = useAnimatedStyle(() => ({ transform: [{ translateY: browTy.value * u }] }));

  // ----- parts for the shown state -----
  const al = s.arms || s.armLeft;
  const armLMarkup = al === 'arm-left-hold' ? RIG.holdBack + (s.bowl ? P.bowl : '') + RIG.holdFront : part(al);
  const showSteam = al === 'arm-left-hold' && s.bowl && s.steam && !calm;
  const armRMarkup = s.armRight === 'arm-right-ladle' ? (s.ladle ? P.ladle : '') + P['arm-right-ladle'] : part(s.armRight);
  const bodyMarkup = P.legs + P.body + P.apron + P.neck + P.neckerchief;
  const effects = (calm || crop === 'face' ? [] : s.effects).filter((e) => e !== 'fx-confetti');
  const confetti = !calm && s.effects.includes('fx-confetti');
  const avatar = crop === 'face';            // avatar circle: head + collar only, no arms, props or effects
  const showBody = !avatar;

  const pv = RIG.pivots as Record<string, readonly number[]>;
  const rig = (
    <View style={{ position: 'absolute', left: -c.x * u, top: -c.y * u, width: W, height: H }}>
      {showBody ? <Animated.View style={[FILL, { transformOrigin: origin(200, 566) }, shadowStyle]}><Svg markup={P.shadow} w={W} h={H} /></Animated.View> : null}
      <Animated.View style={[FILL, { transformOrigin: origin(pv.root[0], pv.root[1]) }, rootStyle]}>
        <Svg markup={bodyMarkup} w={W} h={H} />
        {showBody ? (
          <Animated.View style={[FILL, { transformOrigin: origin(pv['arm-left'][0], pv['arm-left'][1]) }, armLStyle]}>
            <Svg markup={armLMarkup} w={W} h={H} />
            {showSteam ? RIG.steam.map((w, i) => <Steam key={i} markup={w.svg} cx={w.c[0]} cy={w.c[1]} p={pSteam} phase={i / 3} u={u} W={W} H={H} />) : null}
          </Animated.View>
        ) : null}
        {showBody ? <Animated.View style={[FILL, { transformOrigin: origin(pv['arm-right'][0], pv['arm-right'][1]) }, armRStyle]}><Svg markup={armRMarkup} w={W} h={H} /></Animated.View> : null}
        <Animated.View style={[FILL, { transformOrigin: origin(pv.head[0], pv.head[1]) }, headStyle]}>
          <Svg markup={P.head + P.hair} w={W} h={H} />
          {s.cheeks ? <Svg markup={P.cheeks} w={W} h={H} /> : null}
          <Animated.View style={[FILL, { transformOrigin: origin(pv.eyes[0], pv.eyes[1]) }, eyesStyle]}><Svg markup={part(eyesNow)} w={W} h={H} /></Animated.View>
          <Animated.View style={[FILL, browStyle]}><Svg markup={part(face?.brows ?? s.brows)} w={W} h={H} /></Animated.View>
          <Animated.View style={[FILL, { transformOrigin: origin(pv.mouth[0], pv.mouth[1]) }, mouthStyle]}><Svg markup={part(face?.mouth ?? s.mouth)} w={W} h={H} /></Animated.View>
          <Animated.View style={[FILL, { transformOrigin: origin(pv.hat[0], pv.hat[1]) }, hatStyle]}><Svg markup={P.hat} w={W} h={H} /></Animated.View>
        </Animated.View>
        {showBody && s.armFront ? <Svg markup={part(s.armFront)} w={W} h={H} /> : null}
        {effects.map((id) => <Effect key={`${shown}-${id}`} id={id} p={pFx} fxIn={fxIn} u={u} W={W} H={H} />)}
      </Animated.View>
      {confetti && running ? <Confetti W={W} H={H} /> : null}
    </View>
  );

  const box = { width: boxW, height, overflow: crop === 'face' ? 'hidden' as const : 'visible' as const };
  const label = `Kutti, ${String(shown).replace('-', ' ')}`;
  if (!interactive) return <View style={[box, style]} accessible accessibilityRole="image" accessibilityLabel={label} pointerEvents="none">{rig}</View>;
  return (
    <Pressable onPress={onPress} style={[box, style]} accessibilityRole="button" accessibilityLabel={`${label}. Tap to play with him.`}>
      {rig}
    </Pressable>
  );
}

function Steam({ markup, cx, cy, p, phase, u, W, H }: { markup: string; cx: number; cy: number; p: SharedValue<number>; phase: number; u: number; W: number; H: number }) {
  const st = useAnimatedStyle(() => {
    const q = (p.value + phase) % 1;
    return {
      opacity: sample(q, STEAM.o, STEAM.op, 1),
      transform: [{ translateY: sample(q, STEAM.o, STEAM.ty, 0) * u }, { scaleX: sample(q, STEAM.o, STEAM.sx, 1) }],
    };
  });
  return <Animated.View style={[FILL, { transformOrigin: origin(cx, cy) }, st]}><Svg markup={markup} w={W} h={H} /></Animated.View>;
}

function Effect({ id, p, fxIn, u, W, H }: { id: string; p: SharedValue<number>; fxIn: SharedValue<number>; u: number; W: number; H: number }) {
  const pieces = (RIG.fx as Record<string, readonly { svg: string; c: readonly number[] }[]>)[id] ?? [];
  const kf = FX[id];
  if (!kf) return null;
  if (SCATTERED.has(id)) return <>{pieces.map((pc, i) => <FxPiece key={i} markup={pc.svg} cx={pc.c[0]} cy={pc.c[1]} kf={kf} p={p} fxIn={fxIn} u={u} W={W} H={H} />)}</>;
  const cx = pieces.reduce((a, pc) => a + pc.c[0], 0) / Math.max(1, pieces.length);
  const cy = pieces.reduce((a, pc) => a + pc.c[1], 0) / Math.max(1, pieces.length);
  return <FxPiece markup={pieces.map((pc) => pc.svg).join('')} cx={cx} cy={cy} kf={kf} p={p} fxIn={fxIn} u={u} W={W} H={H} />;
}

function FxPiece({ markup, cx, cy, kf, p, fxIn, u, W, H }: { markup: string; cx: number; cy: number; kf: KF; p: SharedValue<number>; fxIn: SharedValue<number>; u: number; W: number; H: number }) {
  const st = useAnimatedStyle(() => {
    const q = ((p.value * 2400) / kf.d) % 1; // shared clock, each effect at its own speed
    const pop = fxIn.value;
    return {
      opacity: sample(q, kf.o, kf.op, 1) * Math.min(1, pop * 1.4),
      transform: [
        { translateY: sample(q, kf.o, kf.ty, 0) * u },
        { rotate: `${sample(q, kf.o, kf.rot, 0) + (1 - pop) * -14}deg` },
        { scale: sample(q, kf.o, kf.sx, 1) * (0.3 + 0.7 * pop) },
      ],
    };
  });
  return <Animated.View style={[FILL, { transformOrigin: origin(cx, cy) }, st]}><Svg markup={markup} w={W} h={H} /></Animated.View>;
}

// Confetti for big moments: 18 pieces falling with drift and spin (deterministic spread, staggered).
const CONF_COLS = ['#F2A900', '#4A2545', '#E8742A', '#E9876F', '#F2A900', '#1A8F3C'];
function Confetti({ W, H }: { W: number; H: number }) {
  return <View pointerEvents="none" style={FILL}>{Array.from({ length: 18 }, (_, i) => <ConfettiPiece key={i} i={i} W={W} H={H} />)}</View>;
}
function ConfettiPiece({ i, W, H }: { i: number; W: number; H: number }) {
  const r = (n: number) => { const x = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); };
  const dur = 1900 + r(1) * 1300, delay = r(2) * 1600;
  const p = useLoop(dur, true, delay);
  const left = (0.04 + r(3) * 0.92) * W, dx = (r(4) - 0.5) * W * 0.5, spin = 300 + r(5) * 500;
  const st = useAnimatedStyle(() => ({
    opacity: p.value < 0.08 ? p.value / 0.08 : p.value > 0.75 ? (1 - p.value) / 0.25 : 1,
    transform: [{ translateX: dx * p.value }, { translateY: -0.05 * H + p.value * H * 0.95 }, { rotate: `${spin * p.value}deg` }],
  }));
  const w = 0.025 * W, h = 0.032 * H * (0.8 + r(6) * 0.5);
  return <Animated.View style={[{ position: 'absolute', top: 0, left, width: w, height: h, borderRadius: i % 3 === 0 ? w : 2, backgroundColor: CONF_COLS[i % CONF_COLS.length] }, st]} />;
}
