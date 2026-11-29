// The web preview can't hand off to UPI apps; real payments happen in the phone app.
import { View } from 'react-native';
import { C, S } from '@/theme/tokens';
import type { CheckoutEvent, CheckoutInfo } from './Checkout';
import { Button, T } from './ui';

export type { CheckoutEvent, CheckoutInfo } from './Checkout';

export function Checkout({ onEvent }: { info: CheckoutInfo; onEvent: (e: CheckoutEvent) => void }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: S.xl, gap: S.md, backgroundColor: C.cream }}>
      <T v="h2" center>Open HomeBite on your phone to pay</T>
      <T center>UPI payments (Google Pay, PhonePe) work in the phone app.</T>
      <Button label="Back" variant="secondary" onPress={() => onEvent({ type: 'dismissed' })} />
    </View>
  );
}
