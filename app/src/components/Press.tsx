// Pressable with an iOS-style spring: shrinks a little while held, springs back on release (UI thread).
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { haptic } from '@/lib/haptics';
import { SPRING } from '@/theme/tokens';

const APressable = Animated.createAnimatedComponent(Pressable);

export type PressProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  /** how far it shrinks while held (default 0.97) */
  scaleTo?: number;
  /** light haptic tap on press */
  feedback?: boolean;
};

export function Press({ style, scaleTo = 0.97, feedback, onPressIn, onPressOut, onPress, disabled, ...rest }: PressProps) {
  const reduced = useReducedMotion();
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <APressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => { if (!reduced) s.set(withSpring(scaleTo, SPRING.press)); onPressIn?.(e); }}
      onPressOut={(e) => { s.set(withSpring(1, SPRING.press)); onPressOut?.(e); }}
      onPress={(e) => { if (feedback) haptic.tap(); onPress?.(e); }}
      style={[style, anim]}
    />
  );
}
