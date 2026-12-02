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
  { k: 'welcome', title: 'Lunch from home, every weekday', body: 'Hi, I’m Kutti! Home chefs near you cook fresh lunch, and I bring it to your desk.' },
  { k: 'thinking', title: 'Choose today’s lunch each morning', body: 'Your chef posts today’s menu in the morning. Pick your dish by the cutoff (usually 10:30 AM), or skip the day and keep the meal.' },
  { k: 'celebration', title: 'One weekly package, no daily payments', body: 'Pay once by UPI for the week. Cancel any time: unused meals go back to your UPI. 💛' },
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
