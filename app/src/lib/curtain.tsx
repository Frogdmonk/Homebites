// Kutti's curtain: the branded transition for HomeBite's big moments only (checkout → payment,
// payment → confirmed, free meal booked, first-time setup done).
// Choreography (Apple-style springs, ≈ 1.6 s, staged like an iOS presentation):
//   0 ms     aubergine circle opens from where you tapped   spring(response 0.62, damping 0.86)
//   240 ms   Kutti rises in                                 spring(response 0.5, damping 0.7)
//   420 ms   his line settles in                            0.36 s ease-out
//   760 ms   the next screen is swapped in underneath (fully covered, never seen loading)
//   1280 ms  everything lifts away together                  0.46 s standard ease
// With Reduce Motion it is a calm cross-fade. Regular navigation keeps the native iOS slide / swipe-back.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { KuttiLive, type KuttiMood } from '@/components/KuttiLive';
import { T } from '@/components/ui';
import { haptic } from '@/lib/haptics';
import { appleSpring, C, EASE, S } from '@/theme/tokens';

type GoOptions = { mood?: KuttiMood; line?: string; from?: { x: number; y: number }; success?: boolean };
type Curtain = { go: (navigate: () => void, opts?: GoOptions) => void };

const Ctx = createContext<Curtain>({ go: (navigate) => navigate() });
export const useCurtain = () => useContext(Ctx);

const T_KUTTI = 240, T_LINE = 420, T_SWAP = 760, T_LIFT = 1280, LIFT = 460;
const WATCHDOG = 4000;   // the curtain can never stay longer than this, whatever happens
const ease = (b: readonly number[]) => Easing.bezier(b[0], b[1], b[2], b[3]);

export function CurtainProvider({ children }: { children: ReactNode }) {
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [scene, setScene] = useState<(GoOptions & { key: number }) | null>(null);
  const busy = useRef(false);
  const grow = useSharedValue(0), layer = useSharedValue(0), kutti = useSharedValue(0), line = useSharedValue(0), lift = useSharedValue(0);

  // Navigate safely: an error in the next screen's navigation must never leave the curtain (and its touch-blocking
  // layer) on screen.
  const safely = (navigate: () => void) => () => { try { navigate(); } catch (e) { if (__DEV__) console.warn('[curtain] navigation failed', e); } };

  const go = useCallback((navigate: () => void, opts: GoOptions = {}) => {
    if (busy.current) { safely(navigate)(); return; }   // a second tap mid-transition still goes through (never swallowed)
    busy.current = true;
    if (opts.success) haptic.success(); else haptic.tap();
    setScene({ ...opts, key: Date.now() });
    const end = () => { setScene(null); busy.current = false; };
    lift.set(0);
    if (reduced) {
      grow.set(1); kutti.set(1); line.set(1);
      layer.set(withSequence(withTiming(1, { duration: 260, easing: ease(EASE.inOut) }), withDelay(520, withTiming(0, { duration: 300, easing: ease(EASE.inOut) }))));
      setTimeout(safely(navigate), 280);
      setTimeout(end, 1100);
      return;
    }
    layer.set(1); grow.set(0); kutti.set(0); line.set(0);
    grow.set(withSpring(1, appleSpring(0.62, 0.86)));
    kutti.set(withDelay(T_KUTTI, withSpring(1, appleSpring(0.5, 0.7))));
    line.set(withDelay(T_LINE, withTiming(1, { duration: 360, easing: ease(EASE.out) })));
    setTimeout(safely(navigate), T_SWAP);
    lift.set(withDelay(T_LIFT, withTiming(1, { duration: LIFT, easing: ease(EASE.standard) })));
    layer.set(withDelay(T_LIFT + 60, withTiming(0, { duration: LIFT, easing: ease(EASE.standard) })));
    setTimeout(end, T_LIFT + LIFT + 120);
  }, [reduced, layer, grow, kutti, line, lift]);

  // Fail-safes: the touch-blocking layer always goes away — after WATCHDOG ms, and when you come back from another app
  // (UPI, Maps…) where the transition's timers may have been paused.
  const clear = useCallback(() => { setScene(null); busy.current = false; layer.set(0); }, [layer]);
  useEffect(() => {
    if (!scene) return;
    const t = setTimeout(clear, WATCHDOG);
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active' && Date.now() - scene.key > T_LIFT + LIFT) clear(); });
    return () => { clearTimeout(t); sub.remove(); };
  }, [scene, clear]);

  const from = scene?.from ?? { x: width / 2, y: height - 120 };
  const R = Math.hypot(Math.max(from.x, width - from.x), Math.max(from.y, height - from.y)) + 8;
  const layerStyle = useAnimatedStyle(() => ({ opacity: layer.value }));
  const circle = useAnimatedStyle(() => ({ transform: [{ scale: grow.value * (1 + lift.value * 0.04) }] }));
  const star = useAnimatedStyle(() => ({
    opacity: Math.min(1, kutti.value * 1.4) * (1 - lift.value),
    transform: [{ translateY: (1 - kutti.value) * 36 - lift.value * 18 }, { scale: (0.7 + 0.3 * kutti.value) * (1 - lift.value * 0.06) }],
  }));
  const words = useAnimatedStyle(() => ({ opacity: line.value * (1 - lift.value), transform: [{ translateY: (1 - line.value) * 12 - lift.value * 12 }] }));

  return (
    <Ctx.Provider value={{ go }}>
      {children}
      {scene ? (
        <Animated.View pointerEvents="auto" style={[StyleSheet.absoluteFill, { zIndex: 1000 }, layerStyle]} accessibilityViewIsModal accessibilityLiveRegion="polite"
          accessibilityLabel={scene.line}>
          <Animated.View style={[{ position: 'absolute', left: from.x - R, top: from.y - R, width: R * 2, height: R * 2, borderRadius: R, backgroundColor: C.aub }, circle]} />
          <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', gap: S.lg }]}>
            <Animated.View style={[{ width: 200, height: 200, borderRadius: 100, backgroundColor: 'rgba(255,248,236,0.07)', alignItems: 'center', justifyContent: 'center' }, star]}>
              <KuttiLive key={scene.key} state={scene.mood ?? 'excited'} height={176} />
            </Animated.View>
            {scene.line ? (
              <Animated.View style={words}>
                <T v="kutti" color={C.cream} center style={{ fontSize: 22, lineHeight: 28, paddingHorizontal: S.xxl }}>{scene.line}</T>
              </Animated.View>
            ) : null}
          </View>
        </Animated.View>
      ) : null}
    </Ctx.Provider>
  );
}
