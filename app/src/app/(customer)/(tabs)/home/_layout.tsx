// Each tab is its own native stack, so its title can be a collapsing iOS large title.
import { Stack } from 'expo-router';
import { C } from '@/theme/tokens';

export default function TabStack() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.cream } }} />;
}
