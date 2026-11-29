// Chef presentation: avatar (photo, or a monogram until they add one), section header above their dishes,
// and the "Cooked by" card on the dish sheet.
import { Image } from 'expo-image';
import { View } from 'react-native';
import type { ChefCard } from '@/lib/api';
import { clock12, km, rupees } from '@/lib/format';
import { C, CONT, F, R, S, SHADOW } from '@/theme/tokens';
import { Icon } from './Icon';
import { Chip, T } from './ui';

const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');

export function Avatar({ name, photo, size = 44, ring }: { name: string; photo?: string | null; size?: number; ring?: boolean }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: C.aub, alignItems: 'center', justifyContent: 'center',
      borderWidth: ring ? 2.5 : 0, borderColor: C.tur }}>
      {photo
        ? <Image source={{ uri: photo }} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={150} />
        : <T style={{ fontFamily: F.display, fontSize: size * 0.4, lineHeight: size * 0.48, color: C.white }}>{initials(name) || '🙂'}</T>}
    </View>
  );
}

export function Stars({ value, size = 13 }: { value: number; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 1 }} accessibilityLabel={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => <Icon key={n} name="star" size={size} color={n <= Math.round(value) ? C.tur : C.line} fill={n <= Math.round(value) ? C.tur : 'none'} stroke={1.5} />)}
    </View>
  );
}

/** Section header above a chef's dishes on Home. */
export function ChefHeader({ chef, distance, fee, cutoffAt, open, closed }:
  { chef: ChefCard; distance: number; fee: number; cutoffAt: string; open: boolean; closed: boolean }) {
  const cutoff = new Date(cutoffAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
  return (
    <View style={[{ backgroundColor: C.surface, borderRadius: R.xl, padding: S.lg, gap: S.md }, CONT, SHADOW.e1]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
        <Avatar name={chef.name} photo={chef.photo_url} size={56} ring />
        <View style={{ flex: 1, gap: 2 }}>
          <T style={{ fontFamily: F.display, fontSize: 21, lineHeight: 26, color: C.ink }} numberOfLines={1}>{chef.kitchen_name}</T>
          <T v="caption" numberOfLines={1}>by {chef.name.split(' ')[0]}{chef.area_name ? ` · ${chef.area_name}` : ''} · {km(distance)}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            {chef.rating ? (
              <>
                <Icon name="star" size={14} color={C.tur} fill={C.tur} stroke={1.5} />
                <T v="caption" style={{ fontFamily: F.bodyBold, color: C.ink }}>{Number(chef.rating).toFixed(1)}</T>
                <T v="caption">({chef.reviews} {chef.reviews === 1 ? 'review' : 'reviews'})</T>
              </>
            ) : <T v="caption">New on HomeBite ✨</T>}
          </View>
        </View>
      </View>
      {chef.bio ? <T v="kutti" style={{ fontSize: 15, lineHeight: 20 }} color={C.muted}>“{chef.bio}”</T> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
        <Chip label={fee ? `${rupees(fee)} delivery` : 'Free delivery'} tone="calm" />
        {closed ? <Chip label="Closed tomorrow" tone="muted" /> : open ? <Chip label={`Order by ${cutoff}`} tone="free" icon={<Icon name="clock" size={13} color={C.ink} />} /> : <Chip label="Orders closed" tone="muted" />}
        {chef.offers_free_meal ? <Chip label="🎁 First meal free" tone="ok" /> : null}
      </View>
    </View>
  );
}

/** "Cooked by" card (dish sheet, receipts). */
export function CookedBy({ chef }: { chef: ChefCard }) {
  return (
    <View style={[{ flexDirection: 'row', gap: S.md, alignItems: 'center', backgroundColor: C.surface2, borderRadius: R.lg, padding: S.md }, CONT]}>
      <Avatar name={chef.name} photo={chef.photo_url} size={52} ring />
      <View style={{ flex: 1, gap: 2 }}>
        <T v="caption" style={{ fontFamily: F.bodyBold }}>Cooked by</T>
        <T v="title">{chef.name} · {chef.kitchen_name}</T>
        {chef.bio ? <T v="kutti" style={{ fontSize: 15, lineHeight: 20 }} color={C.muted}>“{chef.bio}”</T> : null}
      </View>
    </View>
  );
}

export const cutoffLabel = (t: string) => clock12(t);
