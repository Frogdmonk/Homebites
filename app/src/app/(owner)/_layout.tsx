import { Stack } from 'expo-router';
import { C } from '@/theme/tokens';

// Phase 3 turns this into the owner tab bar (Today · Menu · Kitchen · Delivery · More) + first-run setup.
export default function OwnerLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.cream } }} />;
}
