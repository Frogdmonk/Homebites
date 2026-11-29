// Dish details sheet (spec §21.3): photo, price, what's in the box, details → Cooked by (chef photo, name, note)
// → verified reviews (stars, comment, date, reviewer's first name + photo). Quantity + Add at the bottom.
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, CookedBy, Stars } from '@/components/Chef';
import { DishImage } from '@/components/Dish';
import { Icon } from '@/components/Icon';
import { KuttiFace } from '@/components/Kutti';
import { Button, Chip, FoodMark, T } from '@/components/ui';
import { dishDetail, getSettings, type DishDetail, type PublicSettings } from '@/lib/api';
import { rupees, shortDate } from '@/lib/format';
import { C, CONT, F, R, S, SHADOW } from '@/theme/tokens';

const SPICE = { mild: '🌶 Mild', medium: '🌶🌶 Medium', spicy: '🌶🌶🌶 Spicy' } as const;
const TYPE = { veg: 'Veg', chicken: 'Chicken', fish: 'Fish', egg: 'Egg' } as const;

export default function DishSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [d, setD] = useState<DishDetail | null>(null);
  const [s, setS] = useState<PublicSettings | null>(null);

  useEffect(() => {
    let live = true;
    Promise.all([dishDetail(id), getSettings()]).then(([x, st]) => { if (live) { setD(x); setS(st); } }).catch(() => undefined);
    return () => { live = false; };
  }, [id]);

  if (!d || !s) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.cream }}><ActivityIndicator color={C.tint} /></View>;
  const dish = d.dish;
  const unit = d.menu_item.price;
  const counts = [5, 4, 3, 2, 1].map((n) => d.reviews.filter((r) => r.rating === n).length);

  return (
    <View style={{ flex: 1, backgroundColor: C.cream }}>
      <ScrollView contentContainerStyle={{ paddingBottom: S.xl }}>
        <DishImage photo={dish.photo_url} category={dish.category} height={250} />
        <View style={{ padding: S.lg, gap: S.lg }}>
          <View style={{ gap: S.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
              <FoodMark kind={dish.category} size={18} />
              <T v="caption" style={{ fontFamily: F.bodyBold }} color={dish.category === 'veg' ? C.vegText : C.nv}>{dish.category === 'veg' ? 'Veg' : `Non-veg · ${TYPE[dish.dish_type]}`}</T>
              {d.menu_item.is_special ? <Chip label="Chef’s special" tone="free" /> : null}
            </View>
            <T v="display" style={{ color: C.ink }}>{dish.name}</T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
              <T style={{ fontFamily: F.display, fontSize: 28, lineHeight: 33, color: C.ink }}>{rupees(unit)}</T>
              {d.rating ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Stars value={Number(d.rating)} size={15} />
                  <T v="caption" style={{ fontFamily: F.bodyBold, color: C.ink }}>{Number(d.rating).toFixed(1)}</T>
                  <T v="caption">({d.review_count})</T>
                </View>
              ) : null}
            </View>
            {dish.description ? <T color={C.muted}>{dish.description}</T> : null}
          </View>

          {dish.sides ? (
            <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, padding: S.lg, gap: 4 }, CONT, SHADOW.e1]}>
              <T v="caption" style={{ fontFamily: F.bodyBold }}>In the box</T>
              <T v="bodyStrong">{dish.sides}</T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, marginTop: S.sm }}>
                {dish.kcal_approx ? <Chip label={`~${dish.kcal_approx} kcal`} tone="muted" /> : null}
                {dish.spice ? <Chip label={SPICE[dish.spice]} tone="muted" /> : null}
                {dish.allergens?.length ? <Chip label={`Contains: ${dish.allergens.join(', ')}`} tone="warn" /> : null}
              </View>
            </View>
          ) : null}

          <CookedBy chef={d.chef} />

          {/* verified reviews */}
          <View style={{ gap: S.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: S.sm }}>
              <T style={{ fontFamily: F.display, fontSize: 22, lineHeight: 27, color: C.ink }} accessibilityRole="header">Reviews</T>
              <T v="caption">Only from people who ordered it</T>
            </View>
            {d.review_count > 0 ? (
              <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, padding: S.lg, flexDirection: 'row', gap: S.lg, alignItems: 'center' }, CONT, SHADOW.e1]}>
                <View style={{ alignItems: 'center', gap: 2 }}>
                  <T style={{ fontFamily: F.display, fontSize: 40, lineHeight: 46, color: C.ink }}>{Number(d.rating).toFixed(1)}</T>
                  <Stars value={Number(d.rating)} />
                  <T v="caption">{d.review_count} {d.review_count === 1 ? 'review' : 'reviews'}</T>
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  {counts.map((n, i) => (
                    <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <T v="caption" style={{ width: 10, fontSize: 12 }}>{5 - i}</T>
                      <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: C.fill, overflow: 'hidden' }}>
                        <View style={{ width: `${d.reviews.length ? (n / d.reviews.length) * 100 : 0}%`, height: '100%', backgroundColor: C.tur }} />
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            ) : (
              <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, padding: S.lg, flexDirection: 'row', gap: S.md, alignItems: 'center' }, CONT, SHADOW.e1]}>
                <KuttiFace state="winking" size={44} />
                <T v="caption" style={{ flex: 1 }}>No reviews yet. Be the first to taste it and tell everyone!</T>
              </View>
            )}
            {d.reviews.map((r) => (
              <View key={r.id} style={[{ backgroundColor: C.surface, borderRadius: R.lg, padding: S.lg, gap: S.sm }, CONT, SHADOW.e1]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
                  {r.photo_url ? <Image source={{ uri: r.photo_url }} style={{ width: 40, height: 40, borderRadius: 20 }} contentFit="cover" /> : <Avatar name={r.name} size={40} />}
                  <View style={{ flex: 1 }}>
                    <T v="title" style={{ fontSize: 16 }}>{r.name}</T>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Stars value={r.rating} size={12} />
                      <T v="caption" style={{ fontSize: 12 }}>{shortDate(r.created_at.slice(0, 10))}</T>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                    <Icon name="check" size={12} color={C.ok} stroke={2.8} /><T v="caption" style={{ fontSize: 11, color: C.ok, fontFamily: F.bodyBold }}>Ordered</T>
                  </View>
                </View>
                {r.comment ? <T v="callout">{r.comment}</T> : null}
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
      <View style={{ padding: S.lg, paddingBottom: insets.bottom + S.md, borderTopWidth: 1, borderTopColor: C.separator, backgroundColor: C.cream }}>
        <Button label="Close" variant="secondary" onPress={() => router.back()} />
      </View>
    </View>
  );
}
