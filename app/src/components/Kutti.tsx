// Kutti (mascot) and the logo. <Kutti> is the live, layered rig (KuttiLive: blinks, breathes, reacts to taps);
// `still` falls back to the flat state picture (used in long lists, where many animated Kuttis would be wasteful).
import { useMemo } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { RIG } from '@/brand/kuttiRig';
import { KUTTI, LOGO_MARK, LOGO_MARK_REVERSED, type KuttiState } from '@/brand/svgs';
import { C, R, S, SHADOW } from '@/theme/tokens';
import { KuttiLive } from './KuttiLive';
import { T } from './ui';

const FULL = { vb: '40 40 330 540', ratio: 330 / 540 };

function withViewBox(xml: string, vb: string) {
  return xml.replace(/viewBox="[^"]*"/, `viewBox="${vb}"`).replace(/ width="\d+"/, '').replace(/ height="\d+"/, '');
}

/** Full-body Kutti, alive. `height` in dp. Tap him to play (unless `interactive={false}`). */
export function Kutti({ state = 'happy', height = 120, style, still, interactive = true }:
  { state?: KuttiState; height?: number; style?: StyleProp<ViewStyle>; still?: boolean; interactive?: boolean }) {
  const xml = useMemo(() => (still ? withViewBox(KUTTI[state], FULL.vb) : ''), [state, still]);
  if (!still) return <KuttiLive state={state} height={height} interactive={interactive} style={style} />;
  return (
    <View style={style} accessible accessibilityRole="image" accessibilityLabel={`Kutti, ${state.replace('-', ' ')}`}>
      <SvgXml xml={xml} width={height * FULL.ratio} height={height} />
    </View>
  );
}

/** Kutti's avatar in a turmeric-ringed circle: chef hat, face and collar, framed the same live or still. */
export function KuttiFace({ state = 'happy', size = 48, ring = true, bg = C.tur100, live }: { state?: KuttiState; size?: number; ring?: boolean; bg?: string; live?: boolean }) {
  const rw = ring ? Math.max(1.5, Math.round(size * 0.045 * 2) / 2) : 0; // ring scales with the circle
  const inner = size - rw * 2;
  const xml = useMemo(() => (live ? '' : avatarXml(state)), [state, live]);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Kutti"
      style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: bg, borderWidth: rw, borderColor: C.tur, alignItems: 'center', justifyContent: 'center' }}>
      {live
        ? <KuttiLive state={state} crop="face" calm interactive height={inner} />
        : <SvgXml xml={xml} width={inner} height={inner} />}
    </View>
  );
}

// Still avatar built from the rig's own parts (same framing as the live one): collar, head, face for the state, hat.
const AVATAR_VB = '64 70 272 272'; // keep in sync with CROPS.face in KuttiLive
function avatarXml(state: KuttiState) {
  const P = RIG.parts as Record<string, string>;
  const st = { ...RIG.defaults, ...RIG.states[state] } as { eyes: string; brows: string; mouth: string; cheeks: boolean };
  const body = P.legs + P.body + P.apron + P.neck + P.neckerchief;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${AVATAR_VB}">${body}${P.head}${P.hair}${st.cheeks ? P.cheeks : ''}${P[st.eyes]}${P[st.brows]}${P[st.mouth]}${P.hat}</svg>`;
}

/** Kutti beside a speech bubble (style-guide §6.10). Kutti always speaks in Baloo 2. */
export function KuttiBubble({ state = 'happy', title, body, children }: { state?: KuttiState; title: string; body?: string; children?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
      <Kutti state={state} height={92} />
      <View style={[{ flex: 1, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, borderRadius: R.lg, borderBottomLeftRadius: 6, padding: S.md, gap: 3 }, SHADOW.e1]}>
        <T v="kutti">{title}</T>
        {body ? <T v="small">{body}</T> : null}
        {children}
      </View>
    </View>
  );
}

export function LogoMark({ size = 40, reversed = false }: { size?: number; reversed?: boolean }) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="HomeBite">
      <SvgXml xml={withViewBox(reversed ? LOGO_MARK_REVERSED : LOGO_MARK, '1 1 98 98')} width={size} height={size} />
    </View>
  );
}
