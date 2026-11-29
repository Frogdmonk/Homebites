// Entrance motion, Apple-style: content arrives with a short, springy rise and a fade, staggered top to bottom
// (≈ 40 ms apart, capped so long screens never wait). Reanimated respects the phone's Reduce Motion setting.
import { useFocusEffect } from 'expo-router';
import { Children, isValidElement, useCallback, type ReactNode } from 'react';
import { Platform, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeInDown, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { appleSpring } from '@/theme/tokens';

const SMOOTH = appleSpring(0.55, 0.86); // calm, no bounce: content settling like an iOS sheet

export const rise = (i = 0) =>
  FadeInDown.springify().damping(SMOOTH.damping).stiffness(SMOOTH.stiffness).mass(1).withInitialValues({ opacity: 0, transform: [{ translateY: 16 }] })
    .delay(Math.min(i, 8) * 50).reduceMotion(ReduceMotion.System);

/** One block that rises into place when it first appears. */
// The web preview skips entering animations: there Reanimated pins a block in place if its content changes
// size mid-animation. Phones run them natively and are unaffected.
const WEB = Platform.OS === 'web';

export function Rise({ i = 0, children, style }: { i?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <Animated.View entering={WEB ? undefined : rise(i)} style={style}>{children}</Animated.View>;
}

/** Wraps each child so a whole column rises in, one after another. */
export function Stagger({ children }: { children: ReactNode }) {
  if (WEB) return <>{children}</>;
  let i = 0;
  return (
    <>
      {Children.map(children, (c) => (isValidElement(c) ? <Animated.View key={c.key ?? undefined} entering={rise(i++)}>{c}</Animated.View> : c))}
    </>
  );
}

/**
 * Tab scene: when a tab comes into view, its page settles in — a quick fade with a 10 dp rise and a hint of scale,
 * on Apple's smooth spring (response 0.42, no bounce). Feels like iOS app-level transitions; respects Reduce Motion.
 */
export function TabScene({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const v = useSharedValue(1);
  useFocusEffect(useCallback(() => {
    if (reduced) return;
    v.set(0);
    v.set(withSpring(1, TAB));
  }, [reduced, v]));
  const st = useAnimatedStyle(() => ({
    flex: 1,
    opacity: 0.25 + 0.75 * v.value,
    transform: [{ translateY: (1 - v.value) * 10 }, { scale: 0.985 + 0.015 * v.value }],
  }));
  return <Animated.View style={st}>{children}</Animated.View>;
}
const TAB = appleSpring(0.42, 1);
