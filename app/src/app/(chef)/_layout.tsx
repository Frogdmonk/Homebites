// Chef area (spec §21.2): native tabs + sheets (dish, plan, add-on editors; record a choice) and Subscribers on one stack.
import { Stack } from 'expo-router';
import { CurtainProvider } from '@/lib/curtain';
import { headerBase } from '@/lib/nav';
import { C } from '@/theme/tokens';

// iOS modal card (page sheet). Not 'formSheet': a scrolling form inside a form sheet renders blank on iOS.
const sheet = () => ({ presentation: 'modal', headerShown: false, contentStyle: { backgroundColor: C.cream } } as const);   // read at render (light / dark)

export default function ChefLayout() {
  return (
    <CurtainProvider>
      <Stack screenOptions={{ ...headerBase, title: '' }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="dish-edit" options={sheet()} />
        <Stack.Screen name="plan-edit" options={sheet()} />
        <Stack.Screen name="addon-edit" options={sheet()} />
        <Stack.Screen name="record/[id]" options={sheet()} />
        <Stack.Screen name="subscribers" options={{ title: 'Subscribers' }} />
        <Stack.Screen name="subscriber/[id]" options={{ title: '' }} />
        <Stack.Screen name="library" options={{ title: 'Library' }} />
        <Stack.Screen name="pricing" options={{ title: '' }} />
        <Stack.Screen name="closures" options={{ title: 'Days off' }} />
        <Stack.Screen name="messages" options={{ title: 'Messages' }} />
      </Stack>
    </CurtainProvider>
  );
}
