// Customer area: the native tab bar plus full-screen steps (location, cart, payment, receipt…) on one stack,
// with native navigation bars (inline titles, swipe-back). The cart lives here so it survives tab switches.
import { Stack } from 'expo-router';
import { CartProvider } from '@/lib/cart';
import { CurtainProvider } from '@/lib/curtain';
import { headerBase } from '@/lib/nav';
import { C } from '@/theme/tokens';

export default function CustomerLayout() {
  return (
    <CartProvider>
      <CurtainProvider>
      <Stack screenOptions={{ ...headerBase, title: '', animation: 'default' }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="location" options={{ headerShown: false }} />
        <Stack.Screen name="dish/[id]" options={{ headerShown: false, presentation: 'modal', contentStyle: { backgroundColor: C.cream } }} />
        <Stack.Screen name="pay/[id]" options={{ gestureEnabled: false }} />
        <Stack.Screen name="package-cancel" options={{ presentation: 'modal', contentStyle: { backgroundColor: C.cream } }} />
      </Stack>
      </CurtainProvider>
    </CartProvider>
  );
}
