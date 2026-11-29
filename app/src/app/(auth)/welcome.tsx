// Onboarding: three Kutti slides (spec §15.1 #1).
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Kutti, LogoMark } from '@/components/Kutti';
import { Screen } from '@/components/Screen';
import { Button, T } from '@/components/ui';
import type { KuttiState } from '@/brand/svgs';
import { C, F, S } from '@/theme/tokens';

const SLIDES: { k: KuttiState; title: string; body: string }[] = [
  { k: 'welcome', title: 'Lunch from home, every weekday', body: 'Hi, I\'m Kutti! I bring fresh, home-cooked lunch to your desk.' },
  { k: 'thinking', title: 'Pick tomorrow\'s meal by 9 PM', body: 'Every evening at 7 PM I show you tomorrow\'s menu. Add meals and pay by UPI in seconds.' },
  { k: 'celebration', title: 'Your first lunch is on us', body: 'Sign up, pin your office on the map, and your first meal is free. 🎁' },
];

export default function Welcome() {
  const [i, setI] = useState(0);
  const s = SLIDES[i];
  const last = i === SLIDES.length - 1;
  return (
    <Screen
      style={{ alignItems: 'center', flexGrow: 1 }}
      footer={<View style={{ gap: S.sm }}>
        <Button label={last ? 'Get started' : 'Next'} onPress={() => (last ? router.push('/sign-in') : setI(i + 1))} />
        <Button label="I already have an account" variant="text" onPress={() => router.push('/sign-in')} />
      </View>}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
        <LogoMark size={34} />
        <T style={{ fontFamily: F.kutti, fontSize: 22, color: C.tint }}>HomeBite</T>
      </View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: S.md, paddingVertical: S.lg }}>
        <Kutti state={s.k} height={230} />
        <T v="display" center>{s.title}</T>
        <T center color={C.muted} style={{ maxWidth: 300 }}>{s.body}</T>
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }} accessibilityLabel={`Slide ${i + 1} of ${SLIDES.length}`}>
        {SLIDES.map((_, n) => <View key={n} style={{ width: n === i ? 24 : 8, height: 8, borderRadius: 4, backgroundColor: n === i ? C.aub : C.line }} />)}
      </View>
    </Screen>
  );
}
