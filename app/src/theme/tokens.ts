// Design tokens from style-guide.md (palette A, three type voices, 4 dp grid).
import type { TextStyle } from 'react-native';

// Colour system v2 (3 Dec 2026) — "calm canvas, one voice, one spark" (60 / 30 / 10):
//   canvas + cards carry 90% of the screen; aubergine is the ONE voice for actions, selection and hero moments;
//   turmeric is the spark (Kutti, stars, picks, progress, one hero CTA) and never text on light backgrounds;
//   veg green / non-veg brown are reserved for food marks; status colours (teal / burnt orange / red) never look like food.
// Light and dark palettes share the same roles. Every text pair passes WCAG AA in both (style-guide.md → Colour v2).
//   aub  = the brand FILL (buttons, selected, avatars) — white text sits on it
//   tint = brand TEXT / icons / outlines on the canvas (same as aub in light, a lighter orchid in dark)
//   surface = cards (was "white"); white = always white (text on fills, photos)
const LIGHT = {
  aub: '#4A2545', aub700: '#36182F', aub600: '#3E1F3A', aub200: '#E4D3E1', aub100: '#F4EDF3', aub50: '#FAF6F9',
  tint: '#4A2545',
  tur: '#F2A900', tur100: '#FDF1D2', onTur: '#1E1620',
  cream: '#F8F5F0',            // canvas
  surface: '#FFFFFF', surface2: '#F4F0EA',
  fill: '#F1ECE4', fillStrong: '#E5DED3',
  line: '#E6DFD5', separator: 'rgba(30, 22, 32, 0.10)',
  ink: '#1E1620',              // 16.2:1 on canvas
  muted: '#615A66',            // 6.1:1
  faint: '#8A8290',            // icons / large text only
  disBg: '#EEE9E3', dis: '#8A8290',
  ok: '#0F6B63', ok100: '#E7F3F1',
  warn: '#9A3412', warn100: '#FFF1E6',
  bad: '#B42318', bad100: '#FEF0EE',
  veg: '#1A8F3C', vegText: '#156B2F', vegPale: '#CFE6D6', nv: '#7A3E12', nvPale: '#EBDCD0',
  white: '#FFFFFF', creamOnAub: 'rgba(255,248,236,0.82)',
  glass: 'rgba(248, 245, 240, 0.72)',
  photo: '#E7CFAB', map: '#F3EAD9',
};
export type Palette = typeof LIGHT;

// Dark: a warm aubergine-black (not pure black), raised cards, light warm ink; the brand fill is lifted so white
// text still reads (9:1), and brand text becomes a soft orchid (9.5:1). Food marks are brightened for dark cards.
const DARK: Palette = {
  aub: '#6B3563', aub700: '#4E2848', aub600: '#5A2C53', aub200: '#4A2E46', aub100: '#2E1D2C', aub50: '#231722',
  tint: '#D9A5CC',
  tur: '#F2A900', tur100: '#3A2D0E', onTur: '#1E1620',
  cream: '#0F0B10',
  surface: '#1B151C', surface2: '#241D26',
  fill: '#272029', fillStrong: '#342B36',
  line: '#3A313C', separator: 'rgba(255, 240, 250, 0.12)',
  ink: '#F4EEF3',              // 17:1 on canvas
  muted: '#B7ADB9',            // 9:1
  faint: '#8E8492',
  disBg: '#2A232C', dis: '#7C7280',
  ok: '#5CC8B9', ok100: '#10302C',
  warn: '#F5A26A', warn100: '#3A1F10',
  bad: '#FF8B80', bad100: '#3B1512',
  veg: '#3FBF63', vegText: '#6FD58C', vegPale: '#1F3A27', nv: '#C9824B', nvPale: '#3A2A1E',
  white: '#FFFFFF', creamOnAub: 'rgba(255,248,236,0.82)',
  glass: 'rgba(15, 11, 16, 0.72)',
  photo: '#3A2F26', map: '#22201E',
};

/** The live palette. Read it at render time (C.ink…); applyScheme() swaps every value in place. */
export const C: Palette = { ...LIGHT };

// One signature gradient for hero cards (menu ready, balances, order headers) — never copied by hand.
export const GRAD: { hero: [string, string, string]; past: [string, string] } = {
  hero: ['#62335B', '#4A2545', '#2C1229'],
  past: ['#8A8290', '#615A66'],
};
/** A 1 px inner highlight that gives dark hero cards a polished "glass" edge. */
export const HERO_EDGE = { borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.09)' } as const;   // same in light and dark (never mutated)

// Fonts (loaded in src/app/_layout.tsx). Fraunces = food & big moments · Jakarta = UI · Baloo 2 = Kutti speaking.
export const F = {
  display: 'Fraunces_600SemiBold',
  displayItalic: 'Fraunces_500Medium_Italic',
  body: 'PlusJakartaSans_500Medium',
  bodySemi: 'PlusJakartaSans_600SemiBold',
  bodyBold: 'PlusJakartaSans_700Bold',
  bodyXBold: 'PlusJakartaSans_800ExtraBold',
  kutti: 'Baloo2_700Bold',
  kuttiSemi: 'Baloo2_600SemiBold',
} as const;

export const S = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32, xxxxl: 40 } as const;
// Continuous ("squircle") corners on iOS via borderCurve; capsules for primary buttons (iOS 26).
export const R = { sm: 12, md: 14, lg: 22, xl: 28, pill: 999 } as const;

// Apple's Dynamic Type ramp (Large Title 34 · Title1 28 · Title3 20 · Headline 17 · Body 17 · Subhead 15 · Footnote 13),
// drawn in HomeBite's three voices: Fraunces = food & big moments · Jakarta = UI · Baloo 2 = Kutti speaking.
export const TYPE = {
  display: { fontFamily: F.display, fontSize: 34, lineHeight: 40, color: C.ink },               // Large Title
  name: { fontFamily: F.display, fontSize: 28, lineHeight: 34, color: C.white },
  h1: { fontFamily: F.display, fontSize: 28, lineHeight: 34, color: C.ink },                    // Title 1
  h2: { fontFamily: F.display, fontSize: 20, lineHeight: 25, color: C.ink },                    // Title 3
  title: { fontFamily: F.bodyBold, fontSize: 17, lineHeight: 22, color: C.ink },                // Headline
  body: { fontFamily: F.body, fontSize: 17, lineHeight: 24, color: C.ink },                     // Body
  bodyStrong: { fontFamily: F.bodyBold, fontSize: 17, lineHeight: 24, color: C.ink },
  callout: { fontFamily: F.body, fontSize: 16, lineHeight: 21, color: C.ink },                  // Callout
  small: { fontFamily: F.bodySemi, fontSize: 15, lineHeight: 20, color: C.muted },              // Subhead
  caption: { fontFamily: F.bodySemi, fontSize: 13, lineHeight: 18, color: C.muted },            // Footnote (sentence case, no shouting caps)
  kutti: { fontFamily: F.kutti, fontSize: 17, lineHeight: 23, color: C.tint },
} satisfies Record<string, TextStyle & { color: string }>;
export type TypeVariant = keyof typeof TYPE;

// Elevation (RN boxShadow works on Android and iOS): a hairline for cards, real shadows only for floating / hero.
const SHADOW_LIGHT = {
  e1: '0 0 0 1px rgba(30, 22, 32, 0.045), 0 1px 2px rgba(30, 22, 32, 0.04)',          // cards & grouped lists: a hairline
  e2: '0 0 0 1px rgba(30, 22, 32, 0.03), 0 8px 24px -12px rgba(30, 22, 32, 0.20)',    // raised: primary buttons, key cards
  e3: '0 16px 36px -14px rgba(46, 18, 48, 0.36)',                                       // floating & hero
};
const SHADOW_DARK = {   // shadows don't show on dark: a light hairline does the work
  e1: '0 0 0 1px rgba(255, 240, 250, 0.06)',
  e2: '0 0 0 1px rgba(255, 240, 250, 0.07), 0 10px 28px -12px rgba(0, 0, 0, 0.65)',
  e3: '0 0 0 1px rgba(255, 240, 250, 0.06), 0 18px 40px -14px rgba(0, 0, 0, 0.75)',
};
export const SHADOW = { e1: { boxShadow: SHADOW_LIGHT.e1 }, e2: { boxShadow: SHADOW_LIGHT.e2 }, e3: { boxShadow: SHADOW_LIGHT.e3 } };

// Apple describes springs by response (seconds per oscillation) and damping fraction (1 = no bounce),
// e.g. SwiftUI .spring(response: 0.55, dampingFraction: 0.825) for sheets. This converts them for Reanimated.
export function appleSpring(response: number, dampingFraction: number) {
  return { mass: 1, stiffness: Math.pow((2 * Math.PI) / response, 2), damping: (4 * Math.PI * dampingFraction) / response };
}
// Spring presets: quick presses, playful pops, calm presentations (iOS sheet-like), smooth content.
export const SPRING = {
  press: appleSpring(0.3, 0.75),
  pop: appleSpring(0.5, 0.68),
  gentle: appleSpring(0.55, 0.86),
  smooth: appleSpring(0.5, 1),
} as const;
// Apple-style easing curves (UIKit ease-in-out and the "emphasised" decelerate used for reveals).
export const EASE = {
  inOut: [0.42, 0, 0.58, 1] as const,
  out: [0.2, 0.8, 0.2, 1] as const,
  standard: [0.4, 0, 0.2, 1] as const,
};
export const CONT = { borderCurve: 'continuous' } as const;

export const MIN_TAP = 48;

// ---------------------------------------------------------------------------------------------
// Light / dark. The root layout calls applyScheme() and re-mounts the app when the scheme changes,
// so every screen re-renders with the new values (screens read C / TYPE / SHADOW at render time).
// ---------------------------------------------------------------------------------------------
export type Scheme = 'light' | 'dark';
export let SCHEME: Scheme = 'light';
const TYPE_ROLE: Record<TypeVariant, keyof Palette> = {
  display: 'ink', name: 'white', h1: 'ink', h2: 'ink', title: 'ink', body: 'ink', bodyStrong: 'ink', callout: 'ink', small: 'muted', caption: 'muted', kutti: 'tint',
};
export function applyScheme(scheme: Scheme) {
  SCHEME = scheme;
  const dark = scheme === 'dark';
  Object.assign(C, dark ? DARK : LIGHT);
  GRAD.hero = dark ? ['#5A2D53', '#43213F', '#241024'] : ['#62335B', '#4A2545', '#2C1229'];
  GRAD.past = dark ? ['#4A4250', '#352E3A'] : ['#8A8290', '#615A66'];
  // Style objects that screens have already used are frozen by React Native (dev): never change them in place
  // ("attempted to set the key … on an object that is meant to be immutable" broke rendering). Put new objects in.
  const sh = dark ? SHADOW_DARK : SHADOW_LIGHT;
  SHADOW.e1 = { boxShadow: sh.e1 }; SHADOW.e2 = { boxShadow: sh.e2 }; SHADOW.e3 = { boxShadow: sh.e3 };
  (Object.keys(TYPE) as TypeVariant[]).forEach((k) => { (TYPE as Record<TypeVariant, object>)[k] = { ...TYPE[k], color: C[TYPE_ROLE[k]] }; });
}
