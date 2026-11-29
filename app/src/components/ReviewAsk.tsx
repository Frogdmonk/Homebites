// "How was the food?" Kutti asks about a lunch you haven't rated yet, right where you are (Home, My orders).
// Rate it with one tap on a star inside his card (like the App Store's tap-to-rate), and Kutti reacts to every star:
// sad → oops → happy → excited → confetti. Post it straight away, or add a note on the full review screen.
// After posting he thanks you (namaste), then asks about the next dish or steps away.
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { friendlyError } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { askLater, whenWord, type ReviewAskItem } from '@/lib/reviews';
import { supabase } from '@/lib/supabase';
import { C, CONT, F, R, S, SHADOW } from '@/theme/tokens';
import { Icon } from './Icon';
import { KuttiLive, type KuttiMood } from './KuttiLive';
import { Appear } from './Motion';
import { Button, FoodMark, T } from './ui';

const KH = 112;            // Kutti's height
const POP = 30;            // his hat rises this far above the card
const KUTTI_W = 74;        // room his body takes on the left
const SPOT = 76;
const WORDS = ['Tap a star to rate', 'Not good', 'Could be better', 'Okay', 'Tasty!', 'Loved it!'];
const MOOD: KuttiMood[] = ['thinking', 'sad', 'oops', 'happy', 'excited', 'celebration'];

function lineFor(r: number, it: ReviewAskItem, first: string, today: string, posted: boolean) {
  const chef = it.chef;
  if (posted) return r >= 4 ? `Thank you! ${chef} is going to smile all day 🙏` : `Thank you for telling us. ${chef} reads every review 🙏`;
  switch (r) {
    case 1: return `Oh no, I’m sorry 😔 Tell ${chef} what went wrong?`;
    case 2: return `Hmm, not the best. What could ${chef} do better?`;
    case 3: return 'Okay! What would make it a 5? 🤔';
    case 4: return `Tasty! ${chef} will be so happy 😋`;
    case 5: return `Loved it?! Yay! I’ll tell ${chef} right away 🎉`;
  }
  const when = whenWord(it.date, today);
  const who = first ? `${first}, h` : 'H';
  return when === 'today' ? `${who}ow was today’s ${it.dish}?` : `${who}ow was the ${it.dish} you had ${when}?`;
}

/**
 * items: the queue from reviewQueue(). today: server IST date. onChange: called after a review is posted or put off
 * (refresh the screen's data quietly).
 */
export function ReviewAsk({ items, first, today, onChange }: { items: ReviewAskItem[]; first: string; today: string; onChange?: () => void }) {
  const [gone, setGone] = useState<string[]>([]);              // dishes rated / orders put off, in this session
  const it = items.find((x) => !gone.includes(x.itemId) && !gone.includes(x.orderId)) ?? null;
  const [rating, setRating] = useState(0);
  const [posted, setPosted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reduced = useReducedMotion();
  const fade = useSharedValue(1);
  const card = useAnimatedStyle(() => ({ opacity: fade.get(), transform: [{ scale: 0.97 + 0.03 * fade.get() }] }));

  // a new dish: fresh question
  const key = it?.itemId ?? '';
  const [shownKey, setShownKey] = useState(key);
  if (key !== shownKey) { setShownKey(key); setRating(0); setPosted(false); setError(null); }

  // after the thank-you, step aside (fade) and move on to the next dish
  // (the parent re-renders freely: timers depend only on which dish was posted)
  const changed = useRef(onChange);
  useEffect(() => { changed.current = onChange; });
  useEffect(() => {
    if (!posted || !key) return;
    const t1 = setTimeout(() => { fade.set(reduced ? 0 : withTiming(0, { duration: 240 })); }, 1900);
    const t2 = setTimeout(() => { setGone((g) => [...g, key]); fade.set(reduced ? 1 : withTiming(1, { duration: 260 })); changed.current?.(); }, 2200);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [posted, key, fade, reduced]);

  if (!it) return null;

  const rate = (n: number) => { if (posted || busy) return; haptic.select(); setRating(n); setError(null); };
  async function post() {
    if (!it || !rating) return;
    setBusy(true); setError(null);
    const { error: e } = await supabase.rpc('submit_review', { p_order_item_id: it.itemId, p_rating: rating, p_comment: null });
    setBusy(false);
    if (e && !/already_rated/.test(e.message)) { setError(friendlyError(e)); haptic.error(); return; }
    haptic.success(); setPosted(true);
  }
  const note = () => router.push({ pathname: '/feedback/[id]', params: { id: it.orderId, item: it.itemId, r: String(rating) } });
  const later = () => { haptic.tap(); askLater(it.orderId); setGone((g) => [...g, it.orderId]); onChange?.(); };

  const mood: KuttiMood = posted ? 'thank-you' : MOOD[rating];
  const line = lineFor(rating, it, first, today, posted);
  const low = rating > 0 && rating <= 2;

  return (
    <Animated.View style={[{ paddingTop: POP }, card]}>
      <View style={[{ backgroundColor: C.surface, borderRadius: R.xl, padding: S.lg, gap: S.md }, CONT, SHADOW.e2]}>
        {/* the spotlight Kutti stands on */}
        <View pointerEvents="none" style={{ position: 'absolute', left: S.md + 4, top: KH - POP - SPOT - 2, width: SPOT, height: SPOT, borderRadius: SPOT / 2, backgroundColor: C.tur100 }} />

        <View style={{ paddingLeft: KUTTI_W + S.sm, paddingRight: 28, minHeight: KH - POP - S.lg + 2, justifyContent: 'center', gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <FoodMark kind={it.category} size={13} />
            <T v="caption" numberOfLines={1} style={{ flexShrink: 1, fontFamily: F.bodyBold, fontSize: 12, letterSpacing: 0.3 }}>
              {(it.kitchen ?? `${it.chef}’s kitchen`).toUpperCase()}{it.of > 1 ? ` · ${it.index} OF ${it.of}` : ''}
            </T>
          </View>
          <Appear key={line} from="fade">
            <T style={{ fontFamily: F.kuttiSemi, fontSize: 17, lineHeight: 23, color: C.ink }} accessibilityLiveRegion="polite">{line}</T>
          </Appear>
        </View>

        {!posted ? (
          <Pressable onPress={later} hitSlop={10} accessibilityRole="button" accessibilityLabel="Ask me later"
            style={{ position: 'absolute', top: S.sm, right: S.sm, width: 32, height: 32, borderRadius: 16, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="close" size={14} color={C.muted} stroke={2.6} />
          </Pressable>
        ) : null}

        {/* tap-to-rate */}
        <View style={{ alignItems: 'center', gap: 2 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'center' }} accessibilityRole="adjustable" accessibilityLabel={`Rate ${it.dish}`}
            accessibilityValue={{ min: 0, max: 5, now: rating }}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={(e) => rate(Math.max(1, Math.min(5, rating + (e.nativeEvent.actionName === 'increment' ? 1 : -1))))}>
            {[1, 2, 3, 4, 5].map((n) => <Star key={n} n={n} on={n <= rating} onPress={() => rate(n)} reduced={reduced} />)}
          </View>
          <T v="caption" center style={{ fontFamily: rating ? F.bodyBold : F.body, color: rating ? C.tint : C.muted }}>{WORDS[rating]}</T>
        </View>

        {rating > 0 && !posted ? (
          <Appear from="up" style={{ flexDirection: 'row', gap: S.sm }}>
            {low ? (
              <>
                <Button label="Just post" variant="secondary" onPress={post} loading={busy} style={{ flex: 1 }} />
                <Button label={`Tell ${it.chef}`} onPress={note} style={{ flex: 1.3 }} />
              </>
            ) : (
              <>
                <Button label="Add a note" variant="secondary" onPress={note} style={{ flex: 1 }} />
                <Button label="Post" onPress={post} loading={busy} style={{ flex: 1.3 }} />
              </>
            )}
          </Appear>
        ) : null}
        {error ? <T v="caption" center color={C.bad}>{error}</T> : null}
      </View>

      {/* Kutti stands at the top-left; his hat pops out of the card */}
      <View pointerEvents="box-none" style={{ position: 'absolute', left: S.md, top: 0 }}>
        <KuttiLive state={mood} height={KH} interactive />
      </View>
    </Animated.View>
  );
}

/** One star: fills with a little pop, cascading left to right. */
function Star({ n, on, onPress, reduced }: { n: number; on: boolean; onPress: () => void; reduced: boolean }) {
  const s = useSharedValue(1);
  useEffect(() => {
    if (!on || reduced) return;
    s.set(withDelay((n - 1) * 40, withSequence(withTiming(1.3, { duration: 110 }), withSpring(1, { damping: 9, stiffness: 260 }))));
  }, [on, n, reduced, s]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }] }));
  return (
    <Pressable onPress={onPress} accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`} style={{ width: 50, height: 50, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={st}>
        <Icon name="star" size={34} color={on ? C.tur : C.dis} fill={on ? C.tur : 'none'} stroke={1.6} />
      </Animated.View>
    </Pressable>
  );
}
