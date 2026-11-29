// Food cards (style-guide §6 "food card"): dish photo (or the illustrated thali until the chef uploads one),
// veg / non-veg mark, name, what's in the box, price and a − 1 + stepper.
import { Image } from 'expo-image';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { DISH_ART } from '@/brand/svgs';
import type { MenuItem } from '@/lib/api';
import { rupees } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { C, CONT, F, MIN_TAP, R, S, SHADOW } from '@/theme/tokens';
import { Icon } from './Icon';
import { Press } from './Press';
import { Chip, FoodMark, T } from './ui';

export function DishImage({ photo, category, height, radius = 0, style }:
  { photo: string | null | undefined; category: 'veg' | 'non_veg' | 'thali'; height: number; radius?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ height, borderRadius: radius, overflow: 'hidden', backgroundColor: C.photo }, style]}>
      {photo
        ? <Image source={{ uri: photo }} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={200} accessibilityIgnoresInvertColors />
        : <SvgXml xml={DISH_ART[category]} width="100%" height="100%" preserveAspectRatio="xMidYMid slice" />}
    </View>
  );
}

export function QtyStepper({ qty, onChange, max, compact, disabled, label }:
  { qty: number; onChange: (n: number) => void; max: number; compact?: boolean; disabled?: boolean; label: string }) {
  const h = compact ? 40 : MIN_TAP;
  if (qty === 0) {
    return (
      <Press accessibilityRole="button" accessibilityLabel={`Add ${label}`} disabled={disabled} onPress={() => { haptic.tap(); onChange(1); }}
        style={[{ minHeight: h, minWidth: 100, paddingHorizontal: S.lg, borderRadius: R.pill, backgroundColor: disabled ? C.disBg : C.tint,
          flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }, CONT]}>
        <Icon name="plus" size={18} color={disabled ? C.dis : C.white} stroke={2.6} />
        <T v="title" color={disabled ? C.dis : C.white} style={{ fontSize: 16 }}>Add</T>
      </Press>
    );
  }
  const btn = (icon: 'minus' | 'plus', next: number, a11y: string, off = false) => (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} disabled={off || disabled} onPress={() => { haptic.select(); onChange(next); }} hitSlop={4}
      style={({ pressed }) => [{ width: h, height: h, alignItems: 'center', justifyContent: 'center', borderRadius: R.pill }, pressed && { backgroundColor: 'rgba(255,255,255,0.16)' }]}>
      <Icon name={icon} size={18} color={off ? 'rgba(255,255,255,0.45)' : C.white} stroke={2.6} />
    </Pressable>
  );
  return (
    <View accessibilityLabel={`${label}: ${qty}`} style={[{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.aub, borderRadius: R.pill, minHeight: h, paddingHorizontal: 2 }, CONT, SHADOW.e2]}>
      {btn('minus', qty - 1, `One less ${label}`)}
      <T v="title" color={C.white} style={{ minWidth: 26, textAlign: 'center', fontSize: 17 }} accessibilityLiveRegion="polite">{qty}</T>
      {btn('plus', qty + 1, `One more ${label}`, qty >= max)}
    </View>
  );
}

const TYPE_LABEL = { veg: 'Veg', chicken: 'Chicken', fish: 'Fish', egg: 'Egg' } as const;

/** Photo-first food card (App Store / Airbnb style): big image with glass tags, name in Fraunces, price + stepper. */
export function FoodCard({ item, price, qty, onQty, max, canOrder, usual, onOpen, deliveryNote }:
  { item: MenuItem; price: number; qty: number; onQty: (n: number) => void; max: number; canOrder: boolean; usual: boolean; onOpen: () => void; deliveryNote?: string | null }) {
  const d = item.dish;
  return (
    <View style={[{ backgroundColor: C.surface, borderRadius: R.xl, overflow: 'hidden', borderWidth: qty ? 2 : 0, borderColor: C.tint }, CONT, SHADOW.e2]}>
      <Press onPress={onOpen} scaleTo={0.985} accessibilityRole="button" accessibilityLabel={`${d.name}, details`}>
        <DishImage photo={d.photo_url} category={d.category} height={188} />
        <View style={{ position: 'absolute', top: S.md, left: S.md, right: S.md, flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          {usual ? <Chip label="Your usual ❤️" tone="glass" /> : null}
          {item.is_special ? <Chip label="Chef’s special" tone="glass" /> : null}
          {qty ? <View style={{ marginLeft: 'auto' }}><Chip label={`${qty} in your cart`} tone="free" /></View> : null}
        </View>
      </Press>
      <View style={{ paddingHorizontal: S.lg + 2, paddingTop: S.md, paddingBottom: S.lg, gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
          <FoodMark kind={d.category} size={15} />
          <T v="caption" style={{ fontFamily: F.bodyBold }} color={d.category === 'veg' ? C.vegText : C.nv}>{d.category === 'veg' ? 'Veg' : `Non-veg · ${TYPE_LABEL[d.dish_type]}`}</T>
          <View style={{ marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            {item.rating ? <><Icon name="star" size={13} color={C.tur} fill={C.tur} stroke={1.5} /><T v="caption" style={{ fontFamily: F.bodyBold, color: C.ink }}>{Number(item.rating).toFixed(1)}</T><T v="caption">({item.reviews})</T></> : null}
            {d.kcal_approx ? <T v="caption">{item.rating ? ' · ' : ''}~{d.kcal_approx} kcal</T> : null}
          </View>
        </View>
        <Press onPress={onOpen} scaleTo={1}>
          <T v="h2" style={{ fontSize: 22, lineHeight: 27, color: C.ink }}>{d.name}</T>
          {d.sides ? <T v="caption" style={{ marginTop: 2, fontSize: 14, lineHeight: 19 }}>{d.sides}</T> : null}
        </Press>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: S.sm, gap: S.md }}>
          <View style={{ flexShrink: 1 }}>
            <T style={{ fontFamily: F.display, fontSize: 24, lineHeight: 28, color: C.ink }}>{rupees(price)}</T>
            {deliveryNote ? <T v="caption">{deliveryNote}</T> : null}
          </View>
          {canOrder ? <QtyStepper qty={qty} onChange={onQty} max={max} label={d.name} /> : null}
        </View>
      </View>
    </View>
  );
}
