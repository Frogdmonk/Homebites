// Entrance motion, Apple-style: content arrives with a short, springy rise and a fade, staggered top to bottom
// (≈ 50 ms apart, capped so long screens never wait). Respects the phone's Reduce Motion setting.
//
// Built on plain shared values started on mount — NOT Reanimated's layout-animation system (`entering=`). On iOS with
// the new architecture and native-stack transitions, layout animations can leave a view invisible but still catching
// touches ("the screen froze"). These run on the UI thread the same way, without that risk.
import { Children, isValidElement, useEffect, type ReactNode } from 'react';
import { Platform, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { appleSpring } from '@/theme/tokens';

const SMOOTH = appleSpring(0.55, 0.86); // calm, no bounce: content settling like an iOS sheet
const WEB = Platform.OS === 'web';

/**
 * Appears when mounted: fades in while rising (or sliding in from the right). Re-key it to play again.
 * from: 'up' (default) · 'right' · 'fade'
 */
export function Appear({ delay = 0, from = 'up', children, style }: { delay?: number; from?: 'up' | 'right' | 'fade'; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const still = reduced || WEB;
  const v = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) return;
    v.set(withDelay(delay, from === 'fade' ? withTiming(1, { duration: 260 }) : withSpring(1, SMOOTH)));
  }, [v, delay, from, still]);
  const st = useAnimatedStyle(() => {
    const p = v.get();
    return {
      opacity: Math.min(1, p),
      transform: from === 'right' ? [{ translateX: (1 - p) * 36 }] : from === 'up' ? [{ translateY: (1 - p) * 16 }] : [],
    };
  });
  return <Animated.View style={[style, st]}>{children}</Animated.View>;
}

/** One block that rises into place when it first appears. */
export function Rise({ i = 0, children, style }: { i?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <Appear delay={Math.min(i, 8) * 50} style={style}>{children}</Appear>;
}

/** Wraps each child so a whole column rises in, one after another. */
export function Stagger({ children }: { children: ReactNode }) {
  if (WEB) return <>{children}</>;
  let i = 0;
  return (
    <>
      {Children.map(children, (c) => (isValidElement(c) ? <Appear key={c.key ?? undefined} delay={Math.min(i++, 8) * 50}>{c}</Appear> : c))}
    </>
  );
}

/**
 * Tab scene: renders the tab's page as is. (It used to fade + scale the whole page in on every focus. That also replayed
 * when coming back from a pushed screen, moving the ScrollView under iOS's large title while it tracks the scroll, and
 * the scroll could stick: "froze after coming back and swiping to the top". Apple's tab switches don't animate content.)
 * The ScrollView stays the direct child of the screen, which is what native large titles expect.
 */
export function TabScene({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
