// Weekly package presentation (spec §22): progress rings (meals left, non-veg left), the "My package" card,
// and today's choice card with one clear next step. Numbers always come from the server (sub_usage).
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import type { KitchenStage, PackageDay, Subscription } from '@/lib/api';
import { rupees, shortDate } from '@/lib/format';
import { C, CONT, F, GRAD, HERO_EDGE, R, S, SHADOW } from '@/theme/tokens';
import { Avatar } from './Chef';
import { DishImage } from './Dish';
import { Icon } from './Icon';
import { KuttiFace } from './Kutti';
import { Press } from './Press';
import { Chip, FoodMark, T } from './ui';

/** Activity-style ring: how much is left of a total. */
export function Ring({ left, total, label, color = C.tur, size = 84, track = C.fill, ink = C.ink }:
  { left: number; total: number; label: string; color?: string; size?: number; track?: string; ink?: string }) {
  const stroke = 9, r = (size - stroke) / 2, circ = 2 * Math.PI * r;
  const frac = total > 0 ? Math.max(0, Math.min(1, left / total)) : 0;
  return (
    <View style={{ alignItems: 'center', gap: 4 }} accessibilityLabel={`${left} of ${total} ${label}`}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${circ} ${circ}`} strokeDashoffset={circ * (1 - frac)} />
        </Svg>
        <T style={{ fontFamily: F.display, fontSize: size * 0.32, lineHeight: size * 0.38, color: ink }}>{left}</T>
        <T style={{ fontFamily: F.bodyBold, fontSize: 11, lineHeight: 13, color: ink, opacity: 0.7 }}>of {total}</T>
      </View>
      <T v="caption" style={{ fontFamily: F.bodyBold, color: ink, opacity: 0.85 }}>{label}</T>
    </View>
  );
}

/** How the package's meals split: veg/non-veg slots, and how many of each are used (eaten or booked). */
export function mealSplit(sub: Subscription) {
  const nvSlots = Math.min(sub.nonveg_meals, sub.meals), vegSlots = sub.meals - nvSlots;
  const consumed = Math.min(sub.meals, sub.used + sub.reserved);
  const nvUsed = Math.min(nvSlots, sub.nv_used + sub.nv_reserved);
  const vegUsedRaw = consumed - nvUsed;
  const vegUsed = Math.min(vegSlots, vegUsedRaw);
  const nvTaken = Math.min(nvSlots, nvUsed + (vegUsedRaw - vegUsed));   // extra veg meals use up non-veg days (flexible plans)
  return { vegSlots, nvSlots, vegUsed, nvTaken, vegLeft: vegSlots - vegUsed, nvLeft: nvSlots - nvTaken, left: sub.meals - consumed };
}

/** A ring cut into one slice per meal: veg slices first (green), then non-veg (brown); used slices go pale. */
export function MealDonut({ sub, size = 124 }: { sub: Subscription; size?: number }) {
  const m = mealSplit(sub);
  const n = Math.max(1, sub.meals), sw = 13, r = (size - sw) / 2, c = size / 2;
  const gap = n > 12 ? 2.5 : 5;   // degrees between slices
  const pt = (deg: number) => { const a = ((deg - 90) * Math.PI) / 180; return `${(c + r * Math.cos(a)).toFixed(2)} ${(c + r * Math.sin(a)).toFixed(2)}`; };
  const arc = (i: number) => {
    const a0 = (i * 360) / n + gap / 2, a1 = ((i + 1) * 360) / n - gap / 2;
    return `M ${pt(a0)} A ${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${pt(a1)}`;
  };
  const colour = (i: number) => {
    if (i < m.vegSlots) return i < m.vegUsed ? C.vegPale : C.veg;
    const k = i - m.vegSlots;
    return k < m.nvTaken ? C.nvPale : C.nv;
  };
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      accessible accessibilityLabel={`${m.left} of ${sub.meals} meals left: ${m.vegLeft} veg and ${m.nvLeft} non-veg`}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        {Array.from({ length: n }, (_, i) => <Path key={i} d={arc(i)} stroke={colour(i)} strokeWidth={sw} fill="none" strokeLinecap="butt" />)}
      </Svg>
      <T style={{ fontFamily: F.display, fontSize: 34, lineHeight: 38, color: C.ink }}>{m.left}</T>
      <T style={{ fontFamily: F.bodyBold, fontSize: 11, lineHeight: 13, color: C.muted }}>{m.left === 1 ? 'MEAL LEFT' : 'MEALS LEFT'}</T>
      <T style={{ fontFamily: F.body, fontSize: 11, lineHeight: 13, color: C.muted }}>of {sub.meals}</T>
    </View>
  );
}

/** The donut and a plain legend: "Veg 2 of 3 left · Non-veg 1 of 2 left · Skips 2 left". */
function MealDonutRow({ sub, skipsLeft }: { sub: Subscription; skipsLeft: number }) {
  const m = mealSplit(sub);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.lg }}>
      <MealDonut sub={sub} />
      <View style={{ flex: 1, gap: S.sm }}>
        <View>
          <T style={{ fontFamily: F.bodyBold, fontSize: 16, lineHeight: 21, color: C.ink }}>{sub.meals} meals {sub.weeks > 1 ? `· ${sub.weeks} weeks` : 'this week'}</T>
          <T v="caption">{m.nvSlots ? `${m.vegSlots} veg + ${m.nvSlots} non-veg` : 'All veg'}</T>
        </View>
        {m.vegSlots ? <Legend colour={C.veg} label="Veg" text={`${m.vegLeft} of ${m.vegSlots} left`} /> : null}
        {m.nvSlots ? <Legend colour={C.nv} label="Non-veg" text={`${m.nvLeft} of ${m.nvSlots} left`} /> : null}
        <Legend colour={C.tur} label="Skips" text={`${skipsLeft} of ${sub.max_skips} left`} />
        {m.nvSlots && sub.veg_flexible ? <T v="caption" style={{ fontSize: 11, lineHeight: 14 }}>Prefer veg on a non-veg day? Any time.</T> : null}
      </View>
    </View>
  );
}

function Legend({ colour, label, text }: { colour: string; label: string; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: colour }} />
      <T v="caption" style={{ fontFamily: F.bodyBold, color: C.ink, width: 62 }}>{label}</T>
      <T v="caption" style={{ flex: 1 }}>{text}</T>
    </View>
  );
}

/** The plan's veg rule in plain words (the chef decides it per plan). */
export function vegRule(p: { meals: number; nonveg_meals: number; veg_flexible: boolean }): string {
  if (p.nonveg_meals === 0) return 'Veg every day';
  return p.veg_flexible
    ? `Up to ${p.nonveg_meals} non-veg · veg any day`
    : `${p.meals - p.nonveg_meals} veg + ${p.nonveg_meals} non-veg`;
}

export type DayDot = { date: string; status: string };
const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const GLYPH: Record<string, string> = { delivered: '😋', resolved: '😋', delivery_issue: '😋', confirmed: '🍱', skipped: '⏭', cancelled: '✕', unconfirmed: '–', awaiting_selection: '?', pending_chef: '?' };

/** The package, one row per week: a dot per weekday (😋 enjoyed, 🍱 booked, ⏭ skipped, ✕ closed); Kutti marks today. */
export function WeekStrip({ start, end, days, today }: { start: string; end: string; days: DayDot[]; today: string }) {
  const dates: string[] = [];
  for (let t = Date.UTC(+start.slice(0, 4), +start.slice(5, 7) - 1, +start.slice(8, 10)); dates.length < 12; t += 864e5) {
    const d = new Date(t); const iso = d.toISOString().slice(0, 10);
    if (iso > end) break;
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) dates.push(iso);
  }
  const by = Object.fromEntries(days.map((d) => [d.date, d.status]));
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: S.sm }} accessibilityLabel="Your package, day by day">
      {dates.map((iso) => {
        const st = by[iso];
        const isToday = iso === today, past = iso < today;
        const g = st ? GLYPH[st] ?? '·' : past ? '–' : '';
        const bg = st === 'delivered' || st === 'resolved' || st === 'delivery_issue' ? C.ok100 : st === 'confirmed' ? C.tur100 : C.fill;
        const dow = DOW[new Date(iso + 'T00:00:00Z').getUTCDay()];
        return (
          <View key={iso} style={{ alignItems: 'center', gap: 4, width: '20%' }} accessible accessibilityLabel={`${iso}: ${st ?? (past ? 'no lunch' : 'coming up')}`}>
            <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: isToday && !g ? C.tur100 : bg, borderWidth: isToday ? 2.5 : 0, borderColor: C.tint }}>
              {isToday && !g ? <KuttiFace state="excited" size={28} ring={false} />
                : <T style={{ fontSize: g.length > 1 ? 16 : 15, lineHeight: 20, fontFamily: F.bodyBold, color: C.muted }}>{g}</T>}
              {isToday && g ? (   // Kutti marks today: a tiny badge on the corner
                <View style={{ position: 'absolute', top: -8, right: -10 }}><KuttiFace state={st === 'confirmed' ? 'happy' : st?.startsWith('deliver') ? 'thank-you' : 'excited'} size={22} /></View>
              ) : null}
            </View>
            <T v="caption" style={{ fontSize: 11, lineHeight: 13, fontFamily: isToday ? F.bodyBold : F.body, color: isToday ? C.ink : C.muted }}>{dow} {+iso.slice(8, 10)}</T>
          </View>
        );
      })}
    </View>
  );
}

/** "My package" card: chef, your week (with Kutti on today), rings, dates, skips. */
export function PackageCard({ sub, days, today }: { sub: Subscription; days?: DayDot[]; today?: string }) {
  const done = sub.status !== 'active';
  const skipsLeft = Math.max(0, sub.max_skips - sub.skips_used);
  return (
    <View style={[{ backgroundColor: C.surface, borderRadius: R.xl, padding: S.lg, gap: S.lg }, CONT, SHADOW.e2]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
        <Avatar name={sub.chef.name} photo={sub.chef.photo_url} size={44} ring />
        <View style={{ flex: 1 }}>
          <T v="caption" style={{ fontFamily: F.bodyBold }}>{done ? (sub.status === 'completed' ? 'Completed package' : 'Expired package') : `Your package · ${sub.chef.kitchen_name}`}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <FoodMark kind={sub.nonveg_meals ? 'non_veg' : 'veg'} size={14} />
            <T style={{ fontFamily: F.display, fontSize: 19, lineHeight: 24, color: C.ink, flex: 1 }} numberOfLines={2}>{sub.name}</T>
          </View>
          <T v="caption">{rupees(sub.price)} · {shortDate(sub.start_date)} → {shortDate(sub.end_date)}</T>
        </View>
      </View>
      {/* the package in one picture: a slice per meal (green veg, brown non-veg; pale once used) + a plain legend */}
      <MealDonutRow sub={sub} skipsLeft={skipsLeft} />
      {days && today && sub.start_date && sub.end_date ? <WeekStrip start={sub.start_date} end={sub.end_date} days={days} today={today} /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
        {sub.used ? <Chip label={`${sub.used} enjoyed`} tone="ok" /> : null}
        {sub.reserved ? <Chip label={`${sub.reserved} booked`} tone="free" /> : null}
        {sub.remaining > 0 ? <Chip label={`Use by ${shortDate(sub.credits_expire_on)}`} tone="muted" /> : null}
      </View>
    </View>
  );
}

/** "2h 15m" / "12 min" until a time on the server's clock. */
export function timeLeft(ms: number): string {
  if (ms <= 0) return 'Closed';
  const h = Math.floor(ms / 3_600_000), m = Math.floor((ms % 3_600_000) / 60_000);
  return h ? `${h}h ${m}m` : `${Math.max(1, m)} min`;
}

const STEPS = ['Confirmed', 'Cooking', 'Packed', 'On the way', 'Delivered'] as const;
/** Delivery-style progress for today's meal: Confirmed → Cooking → Packed → On the way → Delivered. */
export function StageTracker({ status, stage }: { status: string; stage: KitchenStage }) {
  const at = status === 'delivered' || status === 'resolved' ? 4 : stage === 'out_for_delivery' ? 3 : stage === 'prepared' ? 2 : stage === 'preparing' ? 1 : 0;
  return (
    <View accessible accessibilityLabel={`Status: ${STEPS[at]}`} style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {STEPS.map((_, i) => (
          <View key={i} style={{ flex: i === 0 ? 0 : 1, flexDirection: 'row', alignItems: 'center' }}>
            {i > 0 ? <View style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i <= at ? C.ok : C.fill }} /> : null}
            <View style={{ width: i === at ? 14 : 10, height: i === at ? 14 : 10, borderRadius: 7, backgroundColor: i <= at ? C.ok : C.fillStrong, borderWidth: i === at ? 3 : 0, borderColor: C.ok100 }} />
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {STEPS.map((l, i) => (
          <T key={l} v="caption" numberOfLines={1} style={{ fontSize: 11, lineHeight: 14, color: i === at ? C.ink : C.muted, fontFamily: i === at ? F.bodyBold : F.body }}>{l}</T>
        ))}
      </View>
    </View>
  );
}

/** A calm round status icon (the Today card's quiet states; Kutti himself hosts the screen above). */
function StatusIcon({ icon, tone }: { icon: 'clock' | 'check' | 'refresh' | 'info' | 'close'; tone: 'calm' | 'ok' | 'muted' }) {
  const [bg, fg] = tone === 'ok' ? [C.ok100, C.ok] : tone === 'calm' ? [C.aub100, C.tint] : [C.fill, C.muted];
  return (
    <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={22} color={fg} stroke={2.4} />
    </View>
  );
}

/** Today, at a glance: the single most important card on Home for a subscriber. */
export function TodayHero({ sub, msLeft, day, kuttiPick, onSkip }: { sub: Subscription; msLeft: number; day: PackageDay | null; kuttiPick?: string | null; onSkip?: (orderId: string) => void }) {
  const t = sub.today;
  const chef = sub.chef.name.split(' ')[0];
  const open = (id: string, pick?: string) => router.push({ pathname: '/today/[id]', params: pick ? { id, pick } : { id } });

  // kitchen closed today (chef is sick, festival…): the meal is saved
  if (!t && sub.closed_today) {
    return (
      <View style={[{ backgroundColor: C.surface, borderRadius: R.xl, padding: S.lg, flexDirection: 'row', gap: S.md, alignItems: 'center' }, CONT, SHADOW.e2]}>
        <StatusIcon icon="close" tone="muted" />
        <View style={{ flex: 1, gap: 2 }}>
          <T v="title">{sub.chef.kitchen_name} is closed today</T>
          <T v="caption">{sub.closed_today}. Your meal is saved: your package runs one weekday longer 💛</T>
        </View>
      </View>
    );
  }

  // menu not posted yet
  if (!t) {
    return (
      <View style={[{ backgroundColor: C.surface, borderRadius: R.xl, padding: S.lg, flexDirection: 'row', gap: S.md, alignItems: 'center' }, CONT, SHADOW.e2]}>
        <StatusIcon icon={sub.remaining > 0 ? 'clock' : 'check'} tone={sub.remaining > 0 ? 'calm' : 'ok'} />
        <View style={{ flex: 1, gap: 2 }}>
          <T v="title">{sub.remaining > 0 ? `Waiting for ${chef}’s menu` : 'All meals booked or enjoyed'}</T>
          <T v="caption">{sub.remaining > 0 ? `You’ll get a message the moment ${sub.chef.kitchen_name} posts today’s lunch.` : 'Thank you for eating home-cooked this week ❤️'}</T>
        </View>
      </View>
    );
  }

  // choose now
  if (t.status === 'awaiting_selection' || t.status === 'pending_chef') {
    const items = (day?.items ?? []).filter((i) => !i.sold_out && i.left !== 0).slice(0, 4);
    return (
      <LinearGradient colors={GRAD.hero} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={[HERO_EDGE, { borderRadius: R.xl, padding: S.lg, gap: S.md }, CONT, SHADOW.e3]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
          <View style={{ flex: 1, gap: 2 }}>
            <T v="caption" color={C.creamOnAub} style={{ fontFamily: F.bodyBold }}>{sub.chef.kitchen_name}</T>
            <T style={{ fontFamily: F.display, fontSize: 24, lineHeight: 29, color: C.white }}>Today’s menu is ready</T>
          </View>
          <View style={[{ backgroundColor: msLeft > 3_600_000 ? 'rgba(255,248,236,0.14)' : C.tur, borderRadius: R.pill, paddingHorizontal: 12, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 5 }, CONT]}>
            <Icon name="clock" size={13} color={msLeft > 3_600_000 ? C.white : C.onTur} />
            <T style={{ fontFamily: F.bodyBold, fontSize: 13, color: msLeft > 3_600_000 ? C.white : C.onTur }}>{timeLeft(msLeft)}</T>
          </View>
        </View>
        {items.length ? (
          <View style={{ flexDirection: 'row', gap: S.sm }}>
            {items.map((it) => (
              <Press key={it.id} onPress={() => open(t.order_id, it.id)} scaleTo={0.96} accessibilityRole="button" accessibilityLabel={`Choose ${it.dish.name}`}
                style={[{ flex: 1, backgroundColor: 'rgba(255,248,236,0.1)', borderRadius: R.md, overflow: 'hidden' }, CONT]}>
                <DishImage photo={it.dish.photo_url} category={it.dish.category} height={76} />
                {it.id === kuttiPick ? (
                  <View style={{ position: 'absolute', top: 4, left: 4, right: 4, alignItems: 'flex-start' }}>
                    <View style={[{ backgroundColor: C.tur, borderRadius: R.pill, paddingHorizontal: 6, paddingVertical: 2 }, CONT]}>
                      <T style={{ fontFamily: F.bodyBold, fontSize: 10, lineHeight: 13, color: C.onTur }}>Kutti’s pick ⭐</T>
                    </View>
                  </View>
                ) : null}
                <View style={{ padding: 6, gap: 3 }}>
                  <FoodMark kind={it.dish.category} size={11} />
                  <T numberOfLines={2} style={{ fontFamily: F.bodySemi, fontSize: 12, lineHeight: 15, color: C.white }}>{it.dish.name}</T>
                </View>
              </Press>
            ))}
          </View>
        ) : null}
        {t.status === 'pending_chef' ? <T v="caption" color={C.creamOnAub}>{chef} may call you. Choose now to save the call!</T> : null}
        <Press onPress={() => open(t.order_id)} scaleTo={0.98} accessibilityRole="button" accessibilityLabel="Choose my lunch"
          style={[{ minHeight: 52, borderRadius: R.pill, backgroundColor: C.tur, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 }, CONT]}>
          <T style={{ fontFamily: F.bodyBold, fontSize: 17, color: C.onTur }}>Choose my lunch</T>
          <Icon name="chevronRight" size={16} color={C.onTur} stroke={2.6} />
        </Press>
        {onSkip && sub.max_skips - sub.skips_used > 0 ? (
          <Press onPress={() => onSkip(t.order_id)} scaleTo={0.98} accessibilityRole="button" accessibilityLabel="Skip today’s lunch"
            style={[{ minHeight: 48, borderRadius: R.pill, borderWidth: 1.5, borderColor: 'rgba(255,248,236,0.55)', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 }, CONT]}>
            <Icon name="refresh" size={16} color={C.white} stroke={2.4} />
            <T style={{ fontFamily: F.bodyBold, fontSize: 16, color: C.white }}>Skip today</T>
            <T style={{ fontFamily: F.body, fontSize: 13, color: C.creamOnAub }}>· meal saved · {sub.max_skips - sub.skips_used} left</T>
          </Press>
        ) : null}
      </LinearGradient>
    );
  }

  // confirmed → photo + tracker
  if (t.status === 'confirmed' || t.status === 'delivered' || t.status === 'resolved' || t.status === 'delivery_issue') {
    const it = day?.items.find((i) => i.id === day.order.menu_item_id);
    const canChange = t.status === 'confirmed' && msLeft > 0 && !t.kitchen_stage;
    return (
      <Press onPress={() => open(t.order_id)} scaleTo={0.985} accessibilityRole="button" accessibilityLabel={`Today: ${t.dish?.name ?? 'your lunch'}`}
        style={[{ backgroundColor: C.surface, borderRadius: R.xl, overflow: 'hidden' }, CONT, SHADOW.e2]}>
        <DishImage photo={it?.dish.photo_url} category={t.dish?.category ?? 'veg'} height={132} />
        <View style={{ padding: S.lg, gap: S.md }}>
          <View style={{ gap: 2 }}>
            <T v="caption" style={{ fontFamily: F.bodyBold }}>Today’s lunch · {sub.chef.kitchen_name}</T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {t.dish ? <FoodMark kind={t.dish.category} size={14} /> : null}
              <T style={{ fontFamily: F.display, fontSize: 21, lineHeight: 26, color: C.ink, flex: 1 }} numberOfLines={1}>{t.dish?.name ?? 'Your lunch'}</T>
            </View>
            {t.addons.length ? <T v="caption" color={C.tint}>+ {t.addons.map((a) => `${a.quantity} × ${a.name}`).join(', ')}{t.addons_status === 'pending_payment' ? ` · pay ${rupees(t.addons_upi_due)}` : ''}</T> : null}
          </View>
          <StageTracker status={t.status} stage={t.kitchen_stage} />
          {canChange ? <T v="caption">Changed your mind? Tap to change · {timeLeft(msLeft)} left</T>
            : t.status === 'delivered' ? <T v="caption">Enjoy! You can rate it in My orders.</T>
            : t.selected_by === 'chef' ? <T v="caption">Confirmed by {chef} after your call.</T> : null}
        </View>
      </Press>
    );
  }

  const map: Record<string, { title: string; body: string; icon: 'refresh' | 'info' | 'close' }> = {
    skipped: { title: 'Skipped today', body: msLeft > 0 ? 'Your meal stays in your package. Tap to choose a dish instead.' : 'Your meal stays in your package.', icon: 'refresh' },
    unconfirmed: { title: 'Not chosen today', body: 'No meal was used. See you at the next lunch!', icon: 'info' },
    cancelled: { title: 'Kitchen closed today', body: 'The meal’s value is in your Kutti Wallet.', icon: 'close' },
  };
  const v = map[t.status] ?? { title: 'Today', body: '', icon: 'info' as const };
  return (
    <Press onPress={() => open(t.order_id)} scaleTo={0.985} accessibilityRole="button" accessibilityLabel={v.title}
      style={[{ backgroundColor: C.surface, borderRadius: R.xl, padding: S.lg, flexDirection: 'row', gap: S.md, alignItems: 'center' }, CONT, SHADOW.e2]}>
      <StatusIcon icon={v.icon} tone="muted" />
      <View style={{ flex: 1, gap: 2 }}>
        <T v="title">{v.title}</T>
        <T v="caption">{v.body}</T>
      </View>
      <Icon name="chevronRight" size={16} color={C.dis} stroke={2.4} />
    </Press>
  );
}
