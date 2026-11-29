// Icons: Apple's SF Symbols on iPhone (native weight, optical sizing, crisp at any size), and a matching
// rounded line-icon set drawn with react-native-svg on Android and the web (24×24 grid).
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { Platform } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { C } from '@/theme/tokens';

const PATHS = {
  home: 'M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1h-5v-6h-5v6h-5a1 1 0 0 1-1-1z',
  bag: 'M5.5 8h13l-1 12.5h-11zM9 8V6.5a3 3 0 0 1 6 0V8',
  user: 'M4.5 21c1.4-3.8 4.2-5.8 7.5-5.8s6.1 2 7.5 5.8',
  pin: 'M12 21.5s7-6.1 7-11.8a7 7 0 0 0-14 0c0 5.7 7 11.8 7 11.8z',
  chevronRight: 'M9 5.5l6.5 6.5L9 18.5',
  chevronLeft: 'M15 5.5L8.5 12l6.5 6.5',
  chevronDown: 'M5.5 9l6.5 6.5L18.5 9',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  locate: 'M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3',
  search: 'M20 20l-4.2-4.2',
  clock: 'M12 7.5V12l3 2',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  edit: 'M4 20h4L19.5 8.5l-4-4L4 16z',
  trash: 'M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13',
  star: 'M12 3.2l2.7 5.5 6 .9-4.35 4.25 1.03 6L12 17l-5.38 2.85 1.03-6L3.3 9.6l6-.9z',
  phone: 'M5 3.5h3.5l2 5-2.4 1.5a11 11 0 0 0 5.9 5.9l1.5-2.4 5 2V19a2 2 0 0 1-2 2A16.5 16.5 0 0 1 3 5.5a2 2 0 0 1 2-2z',
  bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.8 1.8H4.2zM10 20.5a2 2 0 0 0 4 0',
  chat: 'M4 20l1.4-4.1A8.5 8.5 0 1 1 8.3 18.8z',
  work: 'M3.5 8h17v11.5h-17zM9 8V5.5h6V8M3.5 13h17',
  gift: 'M4.5 11h15v9.5h-15zM3 7.5h18V11H3zM12 7.5v13M12 7.5C10.5 3.5 6 4 7.2 7.5M12 7.5c1.5-4 6-3.5 4.8 0',
  info: 'M12 11v6M12 7.5v.5',
  receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  refresh: 'M20 12a8 8 0 1 1-2.3-5.6M20 4v4.5h-4.5',
} as const;
export type IconName = keyof typeof PATHS;

const CIRCLES: Partial<Record<IconName, [number, number, number, boolean?][]>> = {
  user: [[12, 8.5, 4]],
  pin: [[12, 9.7, 2.6]],
  locate: [[12, 12, 6.5], [12, 12, 2, true]],
  search: [[10.5, 10.5, 6.5]],
  clock: [[12, 12, 9]],
  info: [[12, 12, 9]],
};

const SF: Record<IconName, SFSymbol> = {
  home: 'house', bag: 'bag', user: 'person.crop.circle', pin: 'mappin.and.ellipse', chevronRight: 'chevron.right', chevronLeft: 'chevron.left',
  chevronDown: 'chevron.down', plus: 'plus', minus: 'minus', close: 'xmark', locate: 'location', search: 'magnifyingglass', clock: 'clock',
  check: 'checkmark', edit: 'pencil', trash: 'trash', star: 'star', phone: 'phone', bell: 'bell', chat: 'bubble.left.and.bubble.right',
  work: 'briefcase', gift: 'gift', info: 'info.circle', receipt: 'doc.text', refresh: 'arrow.clockwise',
};
const FILLED: Partial<Record<IconName, SFSymbol>> = { star: 'star.fill', home: 'house.fill', bag: 'bag.fill', pin: 'mappin.circle.fill', user: 'person.crop.circle.fill', locate: 'location.fill' };

export function Icon({ name, size = 22, color = C.ink, stroke = 2, fill }: { name: IconName; size?: number; color?: string; stroke?: number; fill?: string }) {
  const svg = <SvgIcon name={name} size={size} color={color} stroke={stroke} fill={fill} />;
  if (Platform.OS !== 'ios') return svg;
  const sym = fill && fill !== 'none' ? FILLED[name] ?? SF[name] : SF[name];
  return (
    <SymbolView name={sym} size={size} tintColor={fill && fill !== 'none' ? fill : color} type="monochrome"
      weight={stroke >= 2.4 ? 'semibold' : stroke <= 1.8 ? 'regular' : 'medium'} fallback={svg} resizeMode="scaleAspectFit" style={{ width: size, height: size }} />
  );
}

function SvgIcon({ name, size, color, stroke, fill }: { name: IconName; size: number; color: string; stroke: number; fill?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" pointerEvents="none">
      <Path d={PATHS[name]} stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" fill={fill ?? 'none'} />
      {CIRCLES[name]?.map(([cx, cy, r, solid], i) => (
        <Circle key={i} cx={cx} cy={cy} r={r} stroke={color} strokeWidth={stroke} fill={solid ? color : 'none'} />
      ))}
    </Svg>
  );
}
