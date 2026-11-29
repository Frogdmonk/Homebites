// Core HomeBite UI pieces, drawn to Apple's Human Interface Guidelines in the HomeBite palette:
// Dynamic Type ramp, capsule buttons with spring + haptics, filled text fields, borderless continuous-corner
// cards, an iOS segmented control with a sliding thumb. Tap targets ≥ 48 dp, WCAG AA colours.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, View, type LayoutChangeEvent, type PressableProps, type StyleProp, type TextInputProps, type TextProps, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { haptic } from '@/lib/haptics';
import { C, CONT, F, MIN_TAP, R, S, SCHEME, SHADOW, SPRING, TYPE, type TypeVariant } from '@/theme/tokens';
import { Press } from './Press';

// ---------- text ----------
export function T({ v = 'body', color, center, style, ...rest }: TextProps & { v?: TypeVariant; color?: string; center?: boolean }) {
  return (
    <Text
      maxFontSizeMultiplier={v === 'caption' || v === 'small' ? 1.5 : v === 'display' || v === 'h1' ? 1.35 : 1.7}
      style={[TYPE[v], color ? { color } : null, center ? { textAlign: 'center' } : null, style]}
      {...rest}
    />
  );
}

// ---------- buttons (capsules, like iOS 26) ----------
type BtnVariant = 'primary' | 'accent' | 'secondary' | 'text' | 'danger' | 'tinted';
export function Button({ label, variant = 'primary', loading, disabled, icon, full = true, style, onPress, ...rest }:
  Omit<PressableProps, 'style'> & { label: string; variant?: BtnVariant; loading?: boolean; icon?: React.ReactNode; full?: boolean; style?: StyleProp<ViewStyle> }) {
  const off = disabled || loading;
  return (
    <Press
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={(e) => { haptic.tap(); onPress?.(e); }}
      style={[styles.btn, full && { alignSelf: 'stretch' }, btnBg(variant), disabled && !loading && { backgroundColor: C.disBg, borderColor: C.disBg }, style]}
      {...rest}>
      {loading ? <ActivityIndicator color={variant === 'primary' || variant === 'danger' ? C.white : variant === 'accent' ? C.onTur : C.tint} /> : icon}
      <Text maxFontSizeMultiplier={1.4} numberOfLines={2} style={[styles.btnText, { flexShrink: 1, textAlign: 'center' }, { color: disabled && !loading ? C.dis : btnFg(variant) }]}>{label}</Text>
    </Press>
  );
}
// Read at render time (light / dark swap the palette in place).
const btnBg = (v: BtnVariant): ViewStyle => ({
  primary: { backgroundColor: C.aub, ...SHADOW.e2 },
  accent: { backgroundColor: C.tur },
  secondary: { backgroundColor: C.surface, borderWidth: 1.5, borderColor: C.tint },
  tinted: { backgroundColor: C.aub100 },
  text: { backgroundColor: 'transparent', minHeight: MIN_TAP },
  danger: { backgroundColor: C.bad },
}[v]);
const btnFg = (v: BtnVariant): string => ({ primary: C.white, accent: C.onTur, secondary: C.tint, tinted: C.tint, text: C.tint, danger: C.white }[v]);

// ---------- inputs (iOS filled style; turns aubergine-outlined while focused) ----------
export function Field({ label, prefix, error, hint, style, onFocus, onBlur, ...rest }: TextInputProps & { label: string; prefix?: string; error?: string | null; hint?: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <T v="caption" style={{ fontFamily: F.bodyBold, color: C.ink, marginLeft: 4 }}>{label}</T>
      <View style={[styles.input, { backgroundColor: C.fill }, focused && { borderColor: C.tint, backgroundColor: C.surface }, error ? { borderColor: C.bad, backgroundColor: C.surface } : null]}>
        {prefix ? <T v="bodyStrong" color={C.muted} style={[styles.prefix, { borderRightColor: C.muted }]}>{prefix}</T> : null}
        <TextInput placeholderTextColor={C.dis} style={[styles.inputText, { color: C.ink }, style]} accessibilityLabel={label} maxFontSizeMultiplier={1.5}
          selectionColor={C.tint} cursorColor={C.tint} keyboardAppearance={SCHEME}
          onFocus={(e) => { setFocused(true); onFocus?.(e); }} onBlur={(e) => { setFocused(false); onBlur?.(e); }} {...rest} />
      </View>
      {error ? <T v="caption" color={C.bad} style={{ fontFamily: F.bodyBold, marginLeft: 4 }}>{error}</T> : hint ? <T v="caption" style={{ marginLeft: 4 }}>{hint}</T> : null}
    </View>
  );
}

// ---------- surfaces ----------
/** Grouped-style card: white, borderless, continuous corners, soft shadow. */
export function Card({ children, style, raised }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; raised?: boolean }) {
  return <View style={[styles.card, { backgroundColor: C.surface }, raised ? SHADOW.e2 : SHADOW.e1, style]}>{children}</View>;
}

// Standard Indian food mark: green square + dot (veg), brown square + triangle (non-veg)
export function FoodMark({ kind, size = 16 }: { kind: 'veg' | 'non_veg'; size?: number }) {
  const col = kind === 'veg' ? C.veg : C.nv;
  return (
    <View accessibilityLabel={kind === 'veg' ? 'Veg' : 'Non-veg'} style={{ width: size, height: size, borderWidth: 2, borderColor: col, borderRadius: 3, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' }}>
      {kind === 'veg'
        ? <View style={{ width: size * 0.44, height: size * 0.44, borderRadius: size, backgroundColor: col }} />
        : <View style={{ width: 0, height: 0, borderLeftWidth: size * 0.25, borderRightWidth: size * 0.25, borderBottomWidth: size * 0.44, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: col }} />}
    </View>
  );
}

type ChipTone = 'calm' | 'ok' | 'warn' | 'bad' | 'free' | 'muted' | 'glass';
const chipColours = (t: ChipTone): [string, string] => ({
  calm: [C.aub100, C.tint], ok: [C.ok100, C.ok], warn: [C.warn100, C.warn], bad: [C.bad100, C.bad], free: [C.tur100, C.ink], muted: [C.fill, C.muted],
  glass: ['rgba(255,255,255,0.88)', '#1E1620'],   // on photos: always light glass, dark text
} as Record<ChipTone, [string, string]>)[t];
export function Chip({ label, tone = 'calm', icon }: { label: string; tone?: ChipTone; icon?: React.ReactNode }) {
  const [bg, fg] = chipColours(tone);
  return (
    <View style={[styles.chip, { backgroundColor: bg }]}>
      {icon}
      <Text maxFontSizeMultiplier={1.4} style={{ fontFamily: F.bodyBold, fontSize: 13, color: fg }}>{label}</Text>
    </View>
  );
}

/** iOS segmented control: tinted track, white thumb that springs to the chosen option. */
export function Segmented({ options, value, onChange }: { options: { value: string; label: string }[]; value: string | null; onChange: (v: string) => void }) {
  const [w, setW] = useState(0);
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  const seg = options.length ? (w - 8) / options.length : 0;
  const x = useSharedValue(0);
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  useEffect(() => { x.set(withSpring(idx * seg, SPRING.press)); }, [idx, seg, x]);
  return (
    <View style={[styles.seg, { backgroundColor: C.fill }]} accessibilityRole="radiogroup" onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}>
      {w > 0 && value != null ? <Animated.View style={[styles.segThumb, { width: seg, backgroundColor: C.surface }, SHADOW.e1, thumb]} /> : null}
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => { if (!on) haptic.select(); onChange(o.value); }} style={styles.segItem}>
            <Text maxFontSizeMultiplier={1.3} style={{ fontFamily: on ? F.bodyBold : F.bodySemi, fontSize: 15, color: on ? C.tint : C.ink }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Banner({ tone = 'warn', title, body, children }: { tone?: 'warn' | 'ok' | 'bad'; title: string; body?: string; children?: React.ReactNode }) {
  const [bg, fg] = tone === 'ok' ? [C.ok100, C.ok] : tone === 'bad' ? [C.bad100, C.bad] : [C.warn100, C.warn];
  return (
    <View style={[{ backgroundColor: bg, borderRadius: R.lg, padding: S.lg, gap: 4 }, CONT]} accessibilityRole="alert">
      <T v="title" color={fg}>{title}</T>
      {body ? <T v="small" color={fg}>{body}</T> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  btn: { minHeight: 54, borderRadius: R.pill, paddingHorizontal: S.xxl, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: S.sm, ...CONT },
  btnText: { fontFamily: F.bodyBold, fontSize: 17 },
  input: { minHeight: 52, borderRadius: R.md, borderWidth: 1.5, borderColor: 'transparent', flexDirection: 'row', alignItems: 'center', paddingHorizontal: S.lg, ...CONT },
  // (web preview only: hide the browser's own focus outline — the field's border shows focus instead)
  inputText: { flex: 1, fontFamily: F.bodySemi, fontSize: 17, paddingVertical: S.md, ...(Platform.OS === 'web' ? { outlineStyle: 'none' as never } : null) },
  prefix: { paddingRight: S.sm, marginRight: S.sm, borderRightWidth: StyleSheet.hairlineWidth },
  card: { borderRadius: R.lg, padding: S.lg, ...CONT },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', minHeight: 28, paddingHorizontal: 10, borderRadius: R.pill },
  seg: { flexDirection: 'row', borderRadius: R.md, padding: 4, ...CONT },
  segThumb: { position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: 10, ...CONT },
  segItem: { flex: 1, minHeight: MIN_TAP - 4, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
});
