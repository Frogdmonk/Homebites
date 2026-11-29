// A home chef's weekly-package card on Home (spec §22.4), designed like the best listing cards (Airbnb / Swiggy /
// App Store): a swipeable food photo with rating + distance on it and the chef's face on its edge; who cooks;
// the one question people have — veg or non-veg? — as two tiles with clear prices; three short facts; one button.
// Exact non-veg days and weeks are chosen on the next screen (package-buy).
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { PackageChef } from '@/lib/api';
import { clock12, km, rupees } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { C, CONT, F, R, S, SHADOW } from '@/theme/tokens';
import { Avatar, Stars } from './Chef';
import { Icon } from './Icon';
import { DishImage } from './Dish';
import { Press } from './Press';
import { Button, Chip, FoodMark, T } from './ui';

const PHOTO_H = 176;

export function ChefOffer({ c }: { c: PackageChef }) {
  const plans = [...c.plans].sort((a, b) => a.nonveg_meals - b.nonveg_meals || a.price - b.price);   // veg first
  const veg = plans.find((p) => p.nonveg_meals === 0) ?? null;
  const nvPlans = plans.filter((p) => p.nonveg_meals > 0);
  const nvFrom = [...nvPlans].sort((a, b) => a.price - b.price)[0] ?? null;   // the cheapest non-veg option
  const nvDays = [...new Set(nvPlans.map((p) => p.nonveg_meals))].sort((a, b) => a - b);
  const first = c.chef.name.split(' ')[0];
  const open = (planId?: string) => { haptic.tap(); router.push({ pathname: '/package-buy', params: { chef: c.chef.id, ...(planId ? { plan: planId } : {}) } }); };
  const dishes = [...c.dishes].sort((a, b) => Number(!!b.photo_url) - Number(!!a.photo_url));   // real photos first
  if (!plans.length) return null;

  return (
    <View style={[{ backgroundColor: C.surface, borderRadius: R.xl, overflow: 'hidden' }, CONT, SHADOW.e2]}>
      {/* food first: a swipeable photo, rating + distance on it, the chef's face on its edge */}
      <View>
        <Photos dishes={dishes} />
        <View pointerEvents="none" style={{ position: 'absolute', top: S.md, left: S.md, right: S.md, flexDirection: 'row', justifyContent: 'space-between' }}>
          <Chip label={c.chef.rating ? `★ ${Number(c.chef.rating).toFixed(1)}` : 'New ✨'} tone="glass" />
          <Chip label={c.distance_m < 300 ? 'Very close' : `${km(c.distance_m)} away`} tone="glass" />
        </View>
        <View style={{ position: 'absolute', left: S.lg, bottom: -26, borderRadius: 32, borderWidth: 3, borderColor: C.surface }}>
          <Avatar name={c.chef.name} photo={c.chef.photo_url} size={56} />
        </View>
      </View>

      <View style={{ paddingHorizontal: S.lg, paddingBottom: S.lg, paddingTop: 32, gap: S.md }}>
        {/* who cooks, with stars — tap for their menu and reviews */}
        <Press onPress={() => { haptic.tap(); router.push({ pathname: '/chef/[id]', params: { id: c.chef.id } }); }} scaleTo={0.99} accessibilityRole="button"
          accessibilityLabel={`${c.chef.kitchen_name}${c.chef.rating ? `, ${Number(c.chef.rating).toFixed(1)} stars from ${c.chef.reviews} reviews` : ', new chef'}. See menu and reviews.`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
          <View style={{ flex: 1, gap: 2 }}>
            <T style={{ fontFamily: F.display, fontSize: 21, lineHeight: 26, color: C.ink }} numberOfLines={1}>{c.chef.kitchen_name}</T>
            {c.chef.rating ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Stars value={Number(c.chef.rating)} size={14} />
                <T style={{ fontFamily: F.bodyBold, fontSize: 14, color: C.ink }}>{Number(c.chef.rating).toFixed(1)}</T>
                <T v="caption">({c.chef.reviews} {c.chef.reviews === 1 ? 'review' : 'reviews'})</T>
              </View>
            ) : <T v="caption" style={{ fontFamily: F.bodyBold }} color={C.tint}>New chef ✨ · no reviews yet</T>}
            <T v="caption" numberOfLines={1}>by {first} · cooks {c.dishes.slice(0, 2).map((d) => d.name).join(', ')}{c.dishes.length > 2 ? ` +${c.dishes.length - 2} more` : ''}</T>
            {c.chef.bio ? <T v="kutti" numberOfLines={1} style={{ fontSize: 15, lineHeight: 20, marginTop: 2 }} color={C.muted}>“{c.chef.bio}”</T> : null}
          </View>
          <View style={{ alignItems: 'center', gap: 2 }}>
            <Icon name="chevronRight" size={18} color={C.tint} stroke={2.6} />
          </View>
        </Press>
        <Press onPress={() => { haptic.tap(); router.push({ pathname: '/chef/[id]', params: { id: c.chef.id } }); }} accessibilityRole="link"
          style={{ alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center', marginTop: -6 }}>
          <T style={{ fontFamily: F.bodyBold, fontSize: 14, color: C.tint }}>See menu & reviews</T>
        </Press>

        {/* the real question: veg or non-veg? */}
        <View style={{ flexDirection: 'row', gap: S.sm }}>
          {veg ? (
            <Tile mark="veg" title="Pure veg" price={rupees(veg.price)} note={`${rupees(Math.round(veg.price / veg.meals))} a lunch`} disabled={c.full} onPress={() => open(veg.id)} />
          ) : null}
          {nvFrom ? (
            <Tile mark="non_veg" title="Non-veg" from={nvPlans.length > 1} price={rupees(nvFrom.price)}
              note={nvDays.length > 1 ? `${nvDays[0]}–${nvDays[nvDays.length - 1]} days a week` : nvDays[0] >= nvFrom.meals ? 'every day' : `${nvDays[0]} ${nvDays[0] === 1 ? 'day' : 'days'} a week`}
              disabled={c.full} onPress={() => open(nvFrom.id)} />
          ) : null}
        </View>

        {/* three short facts */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: S.sm }}>
          <Fact emoji="🍱" text="5 lunches a week" />
          <Fact emoji="⏰" text={`Pick by ${clock12(c.selection_cutoff)}`} />
          <Fact emoji="🛵" text="Delivery included" />
        </View>

        {c.full ? <Chip label="Full right now · check back next week" tone="muted" />
          : c.spots_left != null && c.spots_left <= 3 ? <Chip label={`Only ${c.spots_left} ${c.spots_left === 1 ? 'spot' : 'spots'} left this week`} tone="warn" /> : null}
        <Button label={c.full ? 'Full this week' : 'View packages'} onPress={() => open(plans[0].id)} disabled={c.full} />
      </View>
    </View>
  );
}

/** Swipe through the chef's dishes; page dots below the photo. */
function Photos({ dishes }: { dishes: PackageChef['dishes'] }) {
  const [w, setW] = useState(0);
  const [page, setPage] = useState(0);
  const shown = dishes.slice(0, 5);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: PHOTO_H, backgroundColor: C.photo }}>
      {w > 0 ? (
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEventThrottle={32}
          onScroll={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / w))} accessibilityLabel="Dish photos">
          {shown.map((d) => (
            <View key={d.id} style={{ width: w, height: PHOTO_H }}>
              <DishImage photo={d.photo_url} category={d.category} height={PHOTO_H} />
              <View pointerEvents="none" style={{ position: 'absolute', right: S.md, bottom: 26, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(42,26,43,0.55)', borderRadius: R.pill, paddingHorizontal: 10, paddingVertical: 4 }}>
                <FoodMark kind={d.category} size={11} />
                <T numberOfLines={1} style={{ fontFamily: F.bodySemi, fontSize: 12, color: C.white, maxWidth: w * 0.5 }}>{d.name}</T>
              </View>
            </View>
          ))}
        </ScrollView>
      ) : null}
      {shown.length > 1 ? (
        <View pointerEvents="none" style={{ position: 'absolute', bottom: 10, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 5 }}>
          {shown.map((d, i) => <View key={d.id} style={{ width: i === page ? 16 : 6, height: 6, borderRadius: 3, backgroundColor: i === page ? C.surface : 'rgba(255,255,255,0.6)' }} />)}
        </View>
      ) : null}
    </View>
  );
}

function Tile({ mark, title, price, note, onPress, disabled, from }: { mark: 'veg' | 'non_veg'; title: string; price: string; note: string; onPress: () => void; disabled?: boolean; from?: boolean }) {
  return (
    <Press onPress={onPress} disabled={disabled} scaleTo={0.97} accessibilityRole="button" accessibilityLabel={`${title}, ${from ? 'from ' : ''}${price} a week, ${note}`}
      style={[{ flex: 1, backgroundColor: C.surface2, borderRadius: R.lg, padding: S.md, gap: 3, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line }, CONT]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <FoodMark kind={mark} size={14} />
        <T style={{ fontFamily: F.bodyBold, fontSize: 15, color: C.ink }}>{title}</T>
      </View>
      <T style={{ fontFamily: F.display, fontSize: 20, lineHeight: 25, color: C.ink }} numberOfLines={1} adjustsFontSizeToFit>{from ? <T v="caption" style={{ fontSize: 12 }}>from </T> : null}{price}<T v="caption" style={{ fontSize: 12 }}>/week</T></T>
      <T v="caption" numberOfLines={1} style={{ fontSize: 12 }}>{note}</T>
    </Press>
  );
}

function Fact({ emoji, text }: { emoji: string; text: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <T style={{ fontSize: 16, lineHeight: 20 }}>{emoji}</T>
      <T v="caption" center numberOfLines={2} style={{ fontSize: 11, lineHeight: 14 }}>{text}</T>
    </View>
  );
}
