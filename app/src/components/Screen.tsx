// Screen wrapper: cream background, safe areas, scroll, keyboard-aware, 16 dp gutters.
// With a native header (TopBar) the scroll view lets iOS manage insets, so large titles collapse on scroll.
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { headerBase, headerLarge } from '@/lib/nav';
import { C, S } from '@/theme/tokens';
import { Icon } from './Icon';
import { Stagger } from './Motion';
import { T } from './ui';

export function Screen({ children, scroll = true, padded = true, footer, style, bg = C.cream, header, animate = true }:
  { children: React.ReactNode; scroll?: boolean; padded?: boolean; footer?: React.ReactNode; style?: StyleProp<ViewStyle>; bg?: string; header?: React.ReactNode; animate?: boolean }) {
  const body = animate ? <Stagger>{children}</Stagger> : children; // content rises in, top to bottom
  const insets = useSafeAreaInsets();
  const inner = [{ paddingHorizontal: padded ? S.lg : 0, paddingTop: padded ? (header ? S.sm : insets.top + S.md) : 0, paddingBottom: S.xxl, gap: S.lg }, style];
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {header}
      {scroll
        ? <ScrollView contentContainerStyle={inner} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
            contentInsetAdjustmentBehavior={header ? 'automatic' : 'never'} keyboardDismissMode="interactive">{body}</ScrollView>
        : <View style={[{ flex: 1 }, inner]}>{body}</View>}
      {footer ? <View style={{ paddingHorizontal: S.lg, paddingTop: S.md, paddingBottom: insets.bottom + S.md, backgroundColor: bg }}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}

/**
 * Configures the screen's NATIVE navigation bar (iOS UINavigationBar / Android toolbar): title, optional
 * subtitle, large title, and — only when the default back behaviour isn't right — a custom back action.
 * Renders nothing itself.
 */
export function TopBar({ title, sub, large, backAction, hideBack, right }:
  { title: string; sub?: string; large?: boolean; backAction?: () => void; hideBack?: boolean; right?: React.ReactNode }) {
  return (
    <Stack.Screen options={{
      ...(large ? headerLarge : headerBase),
      title,
      headerTitle: sub && !large ? () => (
        <View style={{ alignItems: Platform.OS === 'ios' ? 'center' : 'flex-start' }}>
          <T v="title" numberOfLines={1} accessibilityRole="header">{title}</T>
          <T v="caption" numberOfLines={1} style={{ fontSize: 12, lineHeight: 15 }}>{sub}</T>
        </View>
      ) : undefined,
      headerBackVisible: !hideBack && !backAction,
      gestureEnabled: !hideBack,
      headerLeft: backAction && !hideBack ? () => (
        <Pressable onPress={backAction} accessibilityRole="button" accessibilityLabel="Back" hitSlop={10}
          style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="chevronLeft" size={22} color={C.tint} stroke={2.6} />
        </Pressable>
      ) : hideBack ? () => null : undefined,
      headerRight: right ? () => right : undefined,
    }} />
  );
}
