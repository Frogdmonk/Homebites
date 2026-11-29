// Native navigation-bar styles (iOS UINavigationBar / Android toolbar) in HomeBite's palette.
// Large titles for top-level lists (My orders, Kutti, Profile, Addresses); inline titles for detail steps.
import type { NativeStackNavigationOptions } from 'expo-router';
import { C, F } from '@/theme/tokens';

// Getters: every spread (...headerBase) reads the current light / dark palette at render time.
export const headerBase: NativeStackNavigationOptions = {
  headerShown: true,
  get headerStyle() { return { backgroundColor: C.cream }; },
  headerShadowVisible: false,
  get headerTintColor() { return C.tint; },
  get headerTitleStyle() { return { fontFamily: F.bodyBold, fontSize: 17, color: C.ink }; },
  headerBackButtonDisplayMode: 'minimal',
  get contentStyle() { return { backgroundColor: C.cream }; },
};

export const headerLarge: NativeStackNavigationOptions = {
  headerShown: true,
  get headerStyle() { return { backgroundColor: C.cream }; },
  headerShadowVisible: false,
  get headerTintColor() { return C.tint; },
  get headerTitleStyle() { return { fontFamily: F.bodyBold, fontSize: 17, color: C.ink }; },
  headerBackButtonDisplayMode: 'minimal',
  get contentStyle() { return { backgroundColor: C.cream }; },
  headerLargeTitle: true,
  headerLargeTitleShadowVisible: false,
  get headerLargeStyle() { return { backgroundColor: C.cream }; },
  get headerLargeTitleStyle() { return { fontFamily: F.display, fontSize: 34, color: C.ink }; },
};
