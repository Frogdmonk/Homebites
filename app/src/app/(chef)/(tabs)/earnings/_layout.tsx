import { Stack } from 'expo-router';
import { headerLarge } from '@/lib/nav';

export default function TabStack() {
  return <Stack screenOptions={{ ...headerLarge, title: 'Earnings' }} />;
}
