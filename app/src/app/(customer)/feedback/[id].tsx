// Rate your lunch (spec §21.7): one review per dish you received — stars + an optional comment. Verified by the
// server (only the customer who received it, after delivery, once). Shown on the dish with your first name + photo.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Avatar } from '@/components/Chef';
import { Icon } from '@/components/Icon';
import { Kutti } from '@/components/Kutti';
import { Screen, TopBar } from '@/components/Screen';
import { Banner, Button, FoodMark, T } from '@/components/ui';
import { getOrder, type Order } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { C, CONT, F, R, S, SHADOW } from '@/theme/tokens';

const WORDS = ['', 'Not good', 'Could be better', 'Okay', 'Tasty!', 'Loved it!'];

export default function Feedback() {
  // item + r: arriving from Kutti's tap-to-rate card, with that dish's stars already chosen
  const { id, item, r } = useLocalSearchParams<{ id: string; item?: string; r?: string }>();
  const { profile } = useAuth();
  const [order, setOrder] = useState<Order | null>(null);
  const [rating, setRating] = useState<Record<string, number>>(() => (item && Number(r) >= 1 && Number(r) <= 5 ? { [item]: Number(r) } : {}));
  const [comment, setComment] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    getOrder(id).then((o) => { if (live) setOrder(o); }).catch((e) => { if (live) setError(friendlyError(e)); });
    return () => { live = false; };
  }, [id]);

  const todo = (order?.order_items ?? []).filter((i) => !(order?.reviewed ?? []).includes(i.id));
  const rated = todo.filter((i) => rating[i.id]);
  const avg = rated.length ? rated.reduce((a, i) => a + rating[i.id], 0) / rated.length : 0;

  async function send() {
    setBusy(true); setError(null);
    for (const i of rated) {
      const { error: e } = await supabase.rpc('submit_review', { p_order_item_id: i.id, p_rating: rating[i.id], p_comment: comment[i.id]?.trim() || null });
      if (e && !/already_rated/.test(e.message)) { setBusy(false); setError(friendlyError(e)); haptic.error(); return; }
    }
    setBusy(false); haptic.success(); setDone(true);
  }

  if (done) {
    return (
      <Screen header={<TopBar title="Rate your lunch" />} footer={<Button label="Back" onPress={() => router.back()} />}>
        <View style={{ alignItems: 'center', gap: S.md, marginTop: S.xxl }}>
          <Kutti state="thank-you" height={210} />
          <T v="display" center>Thank you! ❤️</T>
          <T center color={C.muted}>{order?.chef?.name.split(' ')[0] ?? 'The chef'} reads every review. Yours now helps others choose.</T>
        </View>
      </Screen>
    );
  }

  return (
    // (the header keeps one shape: a custom two-line title appearing / disappearing can crash iOS's navigation bar)
    <Screen header={<TopBar title="Rate your lunch" />}
      footer={<Button label={rated.length > 1 ? `Post ${rated.length} reviews` : 'Post review'} onPress={send} loading={busy} disabled={!rated.length} />}>
      <View style={{ alignItems: 'center' }}>
        <Kutti state={avg >= 4.5 ? 'celebration' : avg >= 3.5 ? 'excited' : avg >= 2.5 ? 'happy' : avg >= 1.5 ? 'oops' : avg ? 'sad' : 'thinking'} height={140} />
      </View>
      {order && todo.length === 0 ? <Banner tone="ok" title="You’ve rated everything in this order" body="Thank you! ❤️" /> : null}
      {todo.map((i) => (
        <View key={i.id} style={[{ backgroundColor: C.surface, borderRadius: R.xl, padding: S.lg, gap: S.md }, CONT, SHADOW.e1]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
            <FoodMark kind={i.category} />
            <T v="title" style={{ flex: 1 }}>{i.dish_name}</T>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 2 }} accessibilityRole="adjustable" accessibilityLabel={`${i.dish_name} rating`} accessibilityValue={{ min: 0, max: 5, now: rating[i.id] ?? 0 }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable key={n} onPress={() => { haptic.select(); setRating((r) => ({ ...r, [i.id]: n })); }} accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`} style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="star" size={36} color={n <= (rating[i.id] ?? 0) ? C.tur : C.line} fill={n <= (rating[i.id] ?? 0) ? C.tur : 'none'} stroke={1.6} />
              </Pressable>
            ))}
          </View>
          <T v="kutti" center style={{ fontSize: 16 }}>{WORDS[rating[i.id] ?? 0] || 'Tap a star'}</T>
          {rating[i.id] ? (
            <View style={{ flexDirection: 'row', gap: S.md, alignItems: 'flex-start' }}>
              <Avatar name={profile?.name ?? ''} photo={profile?.photo_url} size={36} />
              <TextInput value={comment[i.id] ?? ''} onChangeText={(t) => setComment((c) => ({ ...c, [i.id]: t }))} multiline maxLength={600}
                placeholder="What did you love? (optional)" placeholderTextColor={C.dis} accessibilityLabel={`Comment for ${i.dish_name}`}
                style={[{ flex: 1, minHeight: 72, borderRadius: R.md, backgroundColor: C.fill, padding: S.md, fontFamily: F.body, fontSize: 16, color: C.ink, textAlignVertical: 'top' }, CONT]} />
            </View>
          ) : null}
        </View>
      ))}
      {!profile?.photo_url ? <T v="caption" center>Reviews show your first name{profile?.photo_url ? ' and photo' : ''}. Add a photo in Profile.</T> : null}
      {error ? <Banner tone="bad" title={error} /> : null}
    </Screen>
  );
}
