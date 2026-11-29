import { Stack } from 'expo-router';
import { C } from '@/theme/tokens';

export default function RegisterLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.cream } }} />;
}
