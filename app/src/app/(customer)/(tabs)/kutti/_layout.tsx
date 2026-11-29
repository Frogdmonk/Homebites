// Each tab is its own native stack, so its title can be a collapsing iOS large title.
import { Stack } from 'expo-router';
import { headerLarge } from '@/lib/nav';

export default function TabStack() {
  return <Stack screenOptions={{ ...headerLarge, title: 'Kutti Wallet' }} />;
}
