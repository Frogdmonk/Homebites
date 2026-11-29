// Light / dark appearance. Follows the phone (System) unless the person picks Light or Dark in Profile.
// The palette is swapped in place (applyScheme) BEFORE children render, and the app subtree re-mounts when the scheme
// changes, so every screen reads the new colours. Appearance.setColorScheme makes native parts (tab bar, keyboard,
// alerts, date pickers) follow the same choice.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Appearance, useColorScheme, View } from 'react-native';
import { applyScheme, C, SCHEME, type Scheme } from '@/theme/tokens';

export type AppearancePref = 'system' | 'light' | 'dark';
const KEY = 'hb.appearance';
const read = (): AppearancePref => {
  try { const v = (globalThis as { localStorage?: Storage }).localStorage?.getItem(KEY); return v === 'light' || v === 'dark' ? v : 'system'; } catch { return 'system'; }
};

const Ctx = createContext<{ pref: AppearancePref; scheme: Scheme; setPref: (p: AppearancePref) => void }>({ pref: 'system', scheme: 'light', setPref: () => undefined });
export const useAppearance = () => useContext(Ctx);

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [pref, setPrefState] = useState<AppearancePref>(read);
  const system = useColorScheme();
  useEffect(() => {   // phones only (the web build follows the browser)
    if (typeof Appearance.setColorScheme === 'function') Appearance.setColorScheme(pref === 'system' ? 'unspecified' : pref);
  }, [pref]);
  const scheme: Scheme = pref === 'system' ? (system === 'dark' ? 'dark' : 'light') : pref;
  if (SCHEME !== scheme) applyScheme(scheme);   // swap the palette before any child reads it
  const setPref = (p: AppearancePref) => {
    try { (globalThis as { localStorage?: Storage }).localStorage?.setItem(KEY, p); } catch { /* the choice just won't persist */ }
    setPrefState(p);
  };
  return (
    <Ctx.Provider value={{ pref, scheme, setPref }}>
      {/* re-mount everything when light ↔ dark, so every screen re-reads the palette */}
      <View key={scheme} style={{ flex: 1, backgroundColor: C.cream }}>{children}</View>
    </Ctx.Provider>
  );
}
