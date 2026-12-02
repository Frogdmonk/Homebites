// Kutti lab (development only; open /kutti-lab): every state, sizes and taps, to compare with the playground.
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { RIG } from '@/brand/kuttiRig';
import { KuttiFace } from '@/components/Kutti';
import { KuttiLive, type KuttiMood } from '@/components/KuttiLive';
import { Screen, TopBar } from '@/components/Screen';
import { Banner, Button, T } from '@/components/ui';
import { useCurtain } from '@/lib/curtain';
import { C, F, R, S } from '@/theme/tokens';

const STATES = Object.keys(RIG.states) as KuttiMood[];

export default function KuttiLab() {
  const [state, setState] = useState<KuttiMood>('happy');
  const curtain = useCurtain();
  if (!__DEV__) return <Screen header={<TopBar title="Kutti" />}><Banner title="Not available" /></Screen>;
  return (
    <Screen header={<TopBar title="Kutti lab" sub="Tap him · tap his hat" />} footer={<View style={{ gap: S.sm }}>
      <Button label="Preview the curtain" onPress={(e) => curtain.go(() => setState('excited'), { mood: 'excited', line: 'Payment received!', from: { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY } })} />
      <Button label="Close" variant="secondary" onPress={() => router.back()} />
    </View>}>
      <View style={{ alignItems: 'center', backgroundColor: C.surface, borderRadius: R.xl, paddingVertical: S.xl }}>
        <KuttiLive state={state} height={300} interactive />
        <T v="h2" style={{ marginTop: S.md }}>{RIG.states[state].title}</T>
        <T v="caption" center>{RIG.states[state].use}</T>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
        {STATES.map((k) => (
          <Pressable key={k} onPress={() => setState(k)} style={{ minHeight: 44, paddingHorizontal: S.md, borderRadius: R.pill, justifyContent: 'center', backgroundColor: k === state ? C.aub : C.surface }}>
            <T style={{ fontFamily: F.bodyBold, fontSize: 14, color: k === state ? C.white : C.ink }}>{RIG.states[k].title}</T>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: S.lg, alignItems: 'center', justifyContent: 'center' }}>
        <KuttiFace state={state} size={40} live /><KuttiFace state={state} size={56} live /><KuttiFace state={state} size={80} live />
        <KuttiLive state={state} height={120} />
      </View>
    </Screen>
  );
}
