// Root: fonts behind the splash, auth provider, and four protected route groups.
//   (auth)      signed out          → welcome, sign-in, otp
//   (register)  signed in, no profile → register
//   (customer)  role = customer
//   (chef)      role = chef (home cooks)
//   (owner)     role = owner
import '@/lib/devDiagnostics';   // dev only: show the real error behind React's "recovered" warning
import { Baloo2_600SemiBold, Baloo2_700Bold } from '@expo-google-fonts/baloo-2';
import { Fraunces_500Medium_Italic, Fraunces_600SemiBold } from '@expo-google-fonts/fraunces';
import { PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Kutti } from '@/components/Kutti';
import { Screen } from '@/components/Screen';
import { T } from '@/components/ui';
import { AuthProvider, useAuth } from '@/lib/auth';
import { isConfigured } from '@/lib/supabase';
import { AppearanceProvider, useAppearance } from '@/lib/theme';
import { C } from '@/theme/tokens';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Fraunces_600SemiBold, Fraunces_500Medium_Italic,
    PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold,
    Baloo2_600SemiBold, Baloo2_700Bold,
  });
  const fontsReady = fontsLoaded || !!fontError;
  return (
    <AppearanceProvider>
      <Shell fontsReady={fontsReady} />
    </AppearanceProvider>
  );
}

/** Everything inside the light / dark provider, so the navigation theme and status bar read the current palette. */
function Shell({ fontsReady }: { fontsReady: boolean }) {
  const { scheme } = useAppearance();
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const theme = { ...base, colors: { ...base.colors, background: C.cream, card: C.cream, primary: C.tint, text: C.ink, border: C.line } };
  return (
    <SafeAreaProvider>
      <ThemeProvider value={theme}>
        <AuthProvider>
          <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
          {fontsReady ? <Gate /> : null}
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function Gate() {
  const { ready, session, profile } = useAuth();
  useEffect(() => { if (ready) SplashScreen.hide(); }, [ready]);
  if (!ready) return null;
  if (!isConfigured) return <NotConfigured />;
  const role = profile?.role;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.cream }, animation: 'slide_from_right' }}>
      <Stack.Screen name="index" />
      <Stack.Protected guard={!session}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={!!session && !profile}>
        <Stack.Screen name="(register)" />
      </Stack.Protected>
      <Stack.Protected guard={role === 'customer'}>
        <Stack.Screen name="(customer)" />
      </Stack.Protected>
      <Stack.Protected guard={role === 'chef'}>
        <Stack.Screen name="(chef)" />
      </Stack.Protected>
      <Stack.Protected guard={role === 'owner'}>
        <Stack.Screen name="(owner)" />
      </Stack.Protected>
    </Stack>
  );
}

function NotConfigured() {
  return (
    <Screen style={{ alignItems: 'center', justifyContent: 'center', flexGrow: 1 }}>
      <Kutti state="thinking" height={160} still />
      <T v="h1" center>Almost there!</T>
      <T center>Add your Supabase project URL and publishable key to <T v="bodyStrong">app/.env</T> (see README.md → “Run the app”), then restart with <T v="bodyStrong">npx expo start -c</T>.</T>
    </Screen>
  );
}
