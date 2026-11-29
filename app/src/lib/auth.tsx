// Session + HomeBite profile. After every sign-in we call claim_profile(), which links a profile the owner
// pre-created for this phone number (seed data / owner) or returns null when the person still needs to register.
import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { isConfigured, supabase } from './supabase';

export type Role = 'customer' | 'chef' | 'owner';
export type Profile = {
  id: string; code: string; name: string; nickname: string | null; phone: string; role: Role; photo_url: string | null;
  usual_meal: 'veg' | 'non_veg'; preferred_window_start: string | null; default_address_id: string | null; created_at: string;
  chef: { kitchen_name: string; status: 'live' | 'paused' | 'suspended'; photo_url: string | null } | null;
};

type AuthState = {
  ready: boolean;
  session: Session | null;
  profile: Profile | null;
  profileError: string | null;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [ready, setReady] = useState(!isConfigured);

  const loadProfile = useCallback(async (s: Session | null) => {
    if (!s) { setProfile(null); return; }
    const { data, error } = await supabase.rpc('claim_profile');
    if (error) { setProfileError(error.message); setProfile(null); return; }
    setProfileError(null);
    setProfile((data as Profile | null) ?? null);
  }, []);

  useEffect(() => {
    if (!isConfigured) return;
    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      setSession(data.session);
      await loadProfile(data.session);
      if (alive) setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') void loadProfile(s);
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, [loadProfile]);

  const refreshProfile = useCallback(() => loadProfile(session), [loadProfile, session]);
  const signOut = useCallback(async () => { await supabase.auth.signOut(); setProfile(null); }, []);

  return <Ctx.Provider value={{ ready, session, profile, profileError, refreshProfile, signOut }}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside <AuthProvider>');
  return v;
}
