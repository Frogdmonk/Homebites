// Kutti, host of a screen: his own white card, Kutti standing inside it at the bottom-left with his hat popping out
// above the top edge (the card is his stage), and his line beside him. Tap the card (or Kutti) for the next line;
// page dots show there's more. Mood and words follow what matters right now.
import { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import { haptic } from '@/lib/haptics';
import { C, CONT, F, R, S, SHADOW } from '@/theme/tokens';
import { KuttiLive, type KuttiMood } from './KuttiLive';
import { Press } from './Press';
import { T } from './ui';

const KH = 112;          // Kutti's height
const POP = 30;          // how far his hat rises above the card
const KUTTI_W = 74;      // the space his body takes inside the card
const BODY_X = S.md + ((200 - 40) / 330) * (KH * 330 / 540);   // Kutti's body centre (x 200 of the 400-wide rig; the full crop starts at x 40, 330 wide)
const SPOT = 84;         // spotlight diameter

export function KuttiHost({ mood, line, extras = [] }: { mood: KuttiMood; line: string; extras?: string[] }) {
  const lines = [line, ...extras.filter(Boolean)];
  const [i, setI] = useState(0);
  const at = i % lines.length;
  const shown = lines[at] ?? line;
  const next = () => { if (lines.length > 1) { haptic.select(); setI((n) => n + 1); } };
  return (
    <View style={{ paddingTop: POP }}>
      <Press onPress={next} scaleTo={0.99} accessibilityRole="button"
        accessibilityLabel={`Kutti says: ${shown}${lines.length > 1 ? '. Tap for the next tip.' : ''}`}
        style={[{ minHeight: KH - POP + 6, backgroundColor: C.surface, borderRadius: R.xl, paddingLeft: KUTTI_W + S.lg + 4, paddingRight: S.lg, paddingVertical: S.md, justifyContent: 'center', gap: 8 }, CONT, SHADOW.e2]}>
        {/* a soft turmeric spotlight behind Kutti: he stands on it rather than floating */}
        <View pointerEvents="none" style={{ position: 'absolute', left: BODY_X - SPOT / 2, bottom: 6, width: SPOT, height: SPOT, borderRadius: SPOT / 2, backgroundColor: C.tur100 }} />
        <Animated.View key={shown} entering={FadeIn.duration(240).reduceMotion(ReduceMotion.System)}>
          <T style={{ fontFamily: F.kuttiSemi, fontSize: 17, lineHeight: 23, color: C.ink }} accessibilityLiveRegion="polite">{shown}</T>
        </Animated.View>
        {lines.length > 1 ? (
          <View style={{ flexDirection: 'row', gap: 5 }} importantForAccessibility="no-hide-descendants">
            {lines.map((_, k) => <View key={k} style={{ width: k === at ? 14 : 5, height: 5, borderRadius: 3, backgroundColor: k === at ? C.tur : C.fillStrong }} />)}
          </View>
        ) : null}
      </Press>
      {/* Kutti stands inside the card, bottom-left; his hat breaks out of the top edge */}
      <View pointerEvents="box-none" style={{ position: 'absolute', left: S.md, bottom: 2 }}>
        <KuttiLive state={mood} height={KH} interactive onTap={next} />
      </View>
    </View>
  );
}
