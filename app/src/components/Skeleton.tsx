// Shimmer placeholders shaped like the content that's loading (instead of a spinner).
import { useEffect } from 'react';
import { View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { C, CONT, R, S, SHADOW } from '@/theme/tokens';

export function Bone({ w = '100%', h = 16, r = 8, style }: { w?: DimensionValue; h?: number; r?: number; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const o = useSharedValue(0.55);
  useEffect(() => {
    if (!reduced) o.set(withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true));
  }, [o, reduced]);
  const a = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View accessibilityElementsHidden style={[{ width: w, height: h, borderRadius: r, backgroundColor: C.fillStrong }, CONT, a, style]} />;
}

/** Placeholder for a food card (photo + text + price/stepper). */
export function FoodCardSkeleton() {
  return (
    <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, overflow: 'hidden' }, CONT, SHADOW.e1]} accessibilityLabel="Loading the menu">
      <Bone h={170} r={0} />
      <View style={{ padding: S.lg, gap: S.sm }}>
        <Bone w="40%" h={12} />
        <Bone w="75%" h={22} />
        <Bone w="90%" h={14} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: S.sm }}>
          <Bone w={70} h={26} />
          <Bone w={100} h={44} r={22} />
        </View>
      </View>
    </View>
  );
}

/** Placeholder for list rows (orders, messages). */
export function RowsSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <View style={{ gap: S.md }} accessibilityLabel="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={[{ backgroundColor: C.surface, borderRadius: R.lg, padding: S.lg, gap: S.sm }, CONT, SHADOW.e1]}>
          <Bone w="35%" h={12} /><Bone w="80%" h={18} /><Bone w="55%" h={14} />
        </View>
      ))}
    </View>
  );
}
