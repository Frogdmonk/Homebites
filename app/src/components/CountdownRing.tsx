// Countdown ring (like Apple's activity rings): time left to order, on the server's clock.
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { C, F } from '@/theme/tokens';
import { T } from './ui';

export function CountdownRing({ msLeft, size = 76, stroke = 8, track = 'rgba(255,248,236,0.16)', color = C.tur, ink = C.white }:
  { msLeft: number; size?: number; stroke?: number; track?: string; color?: string; ink?: string }) {
  const r = (size - stroke) / 2, circ = 2 * Math.PI * r;
  const frac = Math.max(0, Math.min(1, msLeft / (24 * 3_600_000)));
  const h = Math.floor(msLeft / 3_600_000), m = Math.floor((msLeft % 3_600_000) / 60_000);
  const big = msLeft <= 0 ? '0' : h >= 1 ? `${h}h` : `${Math.max(m, 1)}`;
  const small = msLeft <= 0 ? 'closed' : h >= 1 ? `${m}m` : 'min';
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      accessibilityLabel={msLeft > 0 ? `${h} hours ${m} minutes left to order` : 'Orders closed'}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={`${circ} ${circ}`} strokeDashoffset={circ * (1 - frac)} />
      </Svg>
      <T style={{ fontFamily: F.display, fontSize: size * 0.3, lineHeight: size * 0.34, color: ink }}>{big}</T>
      <T style={{ fontFamily: F.bodyBold, fontSize: 11, lineHeight: 13, color: ink, opacity: 0.85 }}>{small}</T>
    </View>
  );
}
