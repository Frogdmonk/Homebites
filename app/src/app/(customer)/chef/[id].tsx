// A home chef's profile (spec §21.3), opened from their card on Home: who they are, a clear rating summary
// (average, stars, 5→1 bars), the menu they've served — each dish with its own rating and how often it was
// served — and verified reviews (only people who received the dish can write one). One button: View packages.
import { router, useLocalSearchParams } from 'expo-router';
import { Fragment, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Avatar, Stars } from '@/components/Chef';
import { DishImage } from '@/components/Dish';
import { KuttiFace } from '@/components/Kutti';
import { Screen, TopBar } from '@/components/Screen';
import { RowsSkeleton } from '@/components/Skeleton';
import { Banner, Button, Chip, FoodMark, Segmented, T } from '@/components/ui';
import { chefProfile, type ChefProfile, type ProfileDish } from '@/lib/api';
import { friendlyError } from '@/lib/errors';
import { rupees, shortDate } from '@/lib/format';
import { C, CONT, F, R, S, SHADOW } from '@/theme/tokens';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
type Filter = 'all' | 'veg' | 'non_veg';

export default function ChefProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [p, setP] = useState<ChefProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');

  useEffect(() => {
    let live = true;
    chefProfile(id).then((x) => { if (live) { if (x) setP(x); else setError('This chef isn’t taking orders right now.'); } })
      .catch((e) => { if (live) setError(friendlyError(e)); });
    return () => { live = false; };
  }, [id]);

  if (!p) return <Screen header={<TopBar title="Chef" />}>{error ? <Banner tone="bad" title={error} /> : <RowsSkeleton rows={4} />}</Screen>;
  const c = p.chef;
  const first = c.name.split(' ')[0];
  const rating = c.rating ? Number(c.rating) : null;
  const total = Number(c.reviews) || 0;
  const since = c.since ? `${MONTHS[Number(c.since.slice(5, 7)) - 1]} ${c.since.slice(0, 4)}` : '';
  const dishes = p.dishes.filter((d) => filter === 'all' || d.category === filter);
  const hasBoth = p.dishes.some((d) => d.category === 'veg') && p.dishes.some((d) => d.category === 'non_veg');
  const from = [...p.plans].sort((a, b) => a.price - b.price)[0];

  return (
    <Screen header={<TopBar title={c.kitchen_name} />}
      footer={p.plans.length ? <Button label={`View packages · from ${rupees(from.price)}/week`} onPress={() => router.push({ pathname: '/package-buy', params: { chef: c.id } })} /> : undefined}>
      {/* who */}
      <View style={{ alignItems: 'center', gap: 6 }}>
        <Avatar name={c.name} photo={c.photo_url} size={96} ring />
        <T v="h1" center>{c.kitchen_name}</T>
        <T v="caption" center>by {first}{c.area_name ? ` · ${c.area_name}` : ''}{since ? ` · cooking on HomeBite since ${since}` : ''}</T>
        {rating ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
            <Stars value={rating} size={16} />
            <T style={{ fontFamily: F.bodyBold, fontSize: 15, color: C.ink }}>{rating.toFixed(1)}</T>
            <T v="caption">({total} {total === 1 ? 'review' : 'reviews'})</T>
          </View>
        ) : <Chip label="New chef ✨" tone="free" />}
        {c.bio ? <T v="kutti" center style={{ fontSize: 16, lineHeight: 22, marginTop: 4 }} color={C.muted}>“{c.bio}”</T> : null}
        <View style={{ flexDirection: 'row', gap: S.sm, marginTop: 4, flexWrap: 'wrap', justifyContent: 'center' }}>
          <Chip label={`🍱 ${p.lunches_served} ${p.lunches_served === 1 ? 'lunch' : 'lunches'} served`} tone="muted" />
          <Chip label={`🍽 ${p.dishes.length} ${p.dishes.length === 1 ? 'dish' : 'dishes'}`} tone="muted" />
        </View>
      </View>

      {/* rating summary */}
      <View style={[{ backgroundColor: C.surface, borderRadius: R.xl, padding: S.lg, flexDirection: 'row', gap: S.lg, alignItems: 'center' }, CONT, SHADOW.e1]}>
        {total > 0 ? (
          <>
            <View style={{ alignItems: 'center', gap: 2, minWidth: 92 }}>
              <T style={{ fontFamily: F.display, fontSize: 44, lineHeight: 50, color: C.ink }}>{rating?.toFixed(1)}</T>
              <Stars value={rating ?? 0} />
              <T v="caption" style={{ fontSize: 12 }}>{total} {total === 1 ? 'review' : 'reviews'}</T>
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              {(['5', '4', '3', '2', '1'] as const).map((k) => {
                const n = Number(p.distribution[k]) || 0;
                return (
                  <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} accessible accessibilityLabel={`${k} stars: ${n}`}>
                    <T v="caption" style={{ width: 10, fontSize: 12 }}>{k}</T>
                    <View style={{ flex: 1, height: 7, borderRadius: 4, backgroundColor: C.fill, overflow: 'hidden' }}>
                      <View style={{ width: `${total ? (n / total) * 100 : 0}%`, height: '100%', backgroundColor: C.tur }} />
                    </View>
                    <T v="caption" style={{ width: 22, fontSize: 12, textAlign: 'right' }}>{n}</T>
                  </View>
                );
              })}
            </View>
          </>
        ) : (
          <>
            <KuttiFace state="winking" size={52} />
            <T v="callout" style={{ flex: 1 }}>No reviews yet. {first} is new on HomeBite: be one of the first to taste and rate!</T>
          </>
        )}
      </View>

      {/* the menu they've served */}
      <View style={{ gap: S.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: S.sm, marginLeft: 4 }}>
          <T style={{ fontFamily: F.display, fontSize: 22, lineHeight: 27, color: C.ink }} accessibilityRole="header">Menu</T>
          <T v="caption">What {first} cooks, most served first</T>
        </View>
        {hasBoth ? <Segmented options={[{ value: 'all', label: 'All' }, { value: 'veg', label: '🟢 Veg' }, { value: 'non_veg', label: '🟤 Non-veg' }]} value={filter} onChange={(v) => setFilter(v as Filter)} /> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md }}>
          {dishes.map((d) => <DishTile key={d.id} d={d} />)}
        </View>
        {dishes.length === 0 ? <T v="caption" center>No dishes here yet.</T> : null}
      </View>

      {/* verified reviews */}
      {p.reviews.length ? (
        <View style={{ gap: S.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: S.sm, marginLeft: 4 }}>
            <T style={{ fontFamily: F.display, fontSize: 22, lineHeight: 27, color: C.ink }} accessibilityRole="header">Reviews</T>
            <T v="caption">Only from people who ate it</T>
          </View>
          <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, overflow: 'hidden' }, CONT, SHADOW.e1]}>
            {p.reviews.map((r, i) => (
              <Fragment key={r.id}>
                {i > 0 ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: C.separator, marginLeft: S.lg }} /> : null}
                <View style={{ padding: S.lg, gap: S.sm }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
                    <Avatar name={r.name} photo={r.photo_url} size={38} />
                    <View style={{ flex: 1 }}>
                      <T v="title" style={{ fontSize: 15 }}>{r.name}</T>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Stars value={r.rating} size={12} />
                        <T v="caption" style={{ fontSize: 12 }}>{shortDate(r.created_at.slice(0, 10))}</T>
                      </View>
                    </View>
                  </View>
                  {r.comment ? <T v="callout">{r.comment}</T> : null}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <FoodMark kind={r.dish_category} size={11} />
                    <T v="caption" style={{ fontSize: 12 }}>Had the {r.dish_name}</T>
                  </View>
                </View>
              </Fragment>
            ))}
          </View>
        </View>
      ) : null}
    </Screen>
  );
}

function DishTile({ d }: { d: ProfileDish }) {
  const r = d.rating ? Number(d.rating) : null;
  return (
    <View style={[{ width: '47.5%', flexGrow: 1, backgroundColor: C.surface, borderRadius: R.lg, overflow: 'hidden' }, CONT, SHADOW.e1]}
      accessible accessibilityLabel={`${d.name}, ${d.category === 'veg' ? 'veg' : 'non-veg'}${r ? `, ${r} stars from ${d.reviews} reviews` : ''}, served ${d.served} times`}>
      <DishImage photo={d.photo_url} category={d.category} height={108} />
      <View style={{ padding: S.md, gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <FoodMark kind={d.category} size={12} />
          <T v="title" numberOfLines={2} style={{ fontSize: 15, lineHeight: 19, flex: 1 }}>{d.name}</T>
        </View>
        {r ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Stars value={r} size={11} />
            <T v="caption" style={{ fontSize: 12, fontFamily: F.bodyBold, color: C.ink }}>{r.toFixed(1)}</T>
            <T v="caption" style={{ fontSize: 12 }}>({d.reviews})</T>
          </View>
        ) : <T v="caption" style={{ fontSize: 12 }}>No ratings yet</T>}
        <T v="caption" style={{ fontSize: 12 }}>{d.served ? `Served ${d.served}×${d.last_served ? ` · last ${shortDate(d.last_served)}` : ''}` : 'New dish ✨'}</T>
      </View>
    </View>
  );
}
