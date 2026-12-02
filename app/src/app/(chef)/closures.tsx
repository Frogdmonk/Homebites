// Days off: "I'm not cooking that day" (sick today, festival, family function). Pick a weekday and a reason, see who
// it affects, close. Lunches already chosen are cancelled and refunded to the customers' Kutti Wallet; everyone else is
// told their meal is saved (their package runs a weekday longer). A coming day can be reopened. (Server: migration 018.)
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { KuttiBubble } from '@/components/Kutti';
import { ListRow, ListSection } from '@/components/List';
import { Press } from '@/components/Press';
import { Screen } from '@/components/Screen';
import { Banner, Button, Field, T } from '@/components/ui';
import { getSettings } from '@/lib/api';
import { chefClosures, closeKitchen, closurePreview, isWeekday, reopenKitchen, type Closure, type ClosurePreview } from '@/lib/chef';
import { ask } from '@/lib/confirm';
import { friendlyError } from '@/lib/errors';
import { shortDate } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { C, CONT, F, R, S, SHADOW } from '@/theme/tokens';

const REASONS = ['I’m not well', 'Family function', 'Festival / holiday', 'Other'];
const addDays = (iso: string, n: number) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

export default function Closures() {
  const [today, setToday] = useState<string | null>(null);
  const [list, setList] = useState<Closure[]>([]);
  const [date, setDate] = useState<string | null>(null);
  const [preview, setPreview] = useState<ClosurePreview | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [other, setOther] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);

  const load = useCallback(() => {
    let live = true;
    Promise.all([getSettings(), chefClosures()])
      .then(([s, l]) => { if (live) { setToday(s.today); setList(l); } })
      .catch((e) => { if (live) setNote({ tone: 'bad', text: friendlyError(e) }); });
    return () => { live = false; };
  }, []);
  useFocusEffect(load);

  // the next 10 weekdays, starting today
  const days: string[] = [];
  for (let i = 0; today && days.length < 10 && i < 20; i++) { const d = addDays(today, i); if (isWeekday(d)) days.push(d); }
  const closed = new Set(list.map((c) => c.date));
  const label = (d: string) => (d === today ? 'Today' : today && d === addDays(today, 1) ? 'Tomorrow' : shortDate(d).replace(/ \w+$/, ''));

  async function pick(d: string) {
    haptic.select(); setDate(d); setPreview(null); setNote(null);
    try { setPreview(await closurePreview(d)); } catch (e) { setNote({ tone: 'bad', text: friendlyError(e) }); }
  }

  const why = reason === 'Other' ? other.trim() : reason;
  async function close() {
    if (!date || !why || !preview) return;
    const who = `${preview.subscribers} ${preview.subscribers === 1 ? 'subscriber' : 'subscribers'}`;
    if (!(await ask(`Close your kitchen ${date === today ? 'today' : 'on ' + shortDate(date)}?`,
      `${who} will be told now.${preview.chosen ? ` ${preview.chosen} chosen ${preview.chosen === 1 ? 'lunch is' : 'lunches are'} cancelled and refunded to their Kutti Wallet.` : ''}`,
      'Close kitchen', 'Cancel', true))) return;
    setBusy(true); setNote(null);
    try {
      const r = await closeKitchen(date, why, preview.emergency);
      haptic.success();
      setNote({ tone: 'ok', text: `Closed ${date === today ? 'today' : 'on ' + shortDate(date)}. ${r.subscribers_told + r.orders_cancelled} ${r.subscribers_told + r.orders_cancelled === 1 ? 'person was' : 'people were'} told. Get well soon 💛` });
      setDate(null); setPreview(null); setReason(null); setOther('');
      load();
    } catch (e) { haptic.error(); setNote({ tone: 'bad', text: friendlyError(e) }); }
    setBusy(false);
  }

  async function reopen(c: Closure) {
    if (!(await ask(`Open on ${shortDate(c.date)} after all?`, 'Your subscribers are told lunch is on. Remember to post the menu that morning.', 'Reopen', 'Keep closed'))) return;
    try { await reopenKitchen(c.date); haptic.success(); setNote({ tone: 'ok', text: `Open on ${shortDate(c.date)} again ✓` }); load(); }
    catch (e) { haptic.error(); setNote({ tone: 'bad', text: friendlyError(e) }); }
  }

  return (
    <Screen footer={date && preview && !preview.already_closed
      ? <Button label={`Close kitchen ${date === today ? 'today' : 'on ' + shortDate(date)}`} variant="danger" onPress={close} loading={busy} disabled={!why} />
      : undefined}>
      <KuttiBubble state="thinking" title="Not cooking one day?"
        body="Tell your subscribers here. Lunches already chosen are refunded to their Kutti Wallet; everyone else’s meal is saved and their package runs a day longer." />
      {!today ? <ActivityIndicator color={C.tint} /> : null}
      {note ? <Banner tone={note.tone} title={note.text} /> : null}

      {today ? (
        <View style={{ gap: S.sm }}>
          <T v="title">Which day?</T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: S.sm, paddingVertical: 2 }}>
            {days.map((d) => {
              const on = d === date, off = closed.has(d);
              return (
                <Press key={d} onPress={() => pick(d)} disabled={off} scaleTo={0.95} accessibilityRole="button" accessibilityState={{ selected: on, disabled: off }}
                  accessibilityLabel={`${label(d)}${off ? ', already closed' : ''}`}
                  style={[{ minHeight: 44, paddingHorizontal: 14, borderRadius: R.pill, justifyContent: 'center', backgroundColor: on ? C.aub : off ? C.fill : C.surface, borderWidth: 1, borderColor: on ? C.aub : C.line }, CONT]}>
                  <T style={{ fontFamily: F.bodySemi, fontSize: 15, color: on ? C.white : off ? C.dis : C.ink }}>{label(d)}{off ? ' · closed' : ''}</T>
                </Press>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {date && preview ? (
        <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, padding: S.lg, gap: 4 }, CONT, SHADOW.e1]}>
          <T v="title">{preview.subscribers} {preview.subscribers === 1 ? 'subscriber' : 'subscribers'} will be told</T>
          <T v="caption">{preview.chosen
            ? `${preview.chosen} already chose lunch: cancelled and refunded to their Kutti Wallet.`
            : 'Nobody has chosen lunch for that day yet.'} Everyone else’s meal is saved.</T>
        </View>
      ) : null}
      {date && preview?.emergency ? <Banner tone="warn" title="Short notice" body="Please also call or WhatsApp your subscribers, so nobody waits for lunch." /> : null}

      {date ? (
        <View style={{ gap: S.sm }}>
          <T v="title">Reason <T v="caption">(your subscribers see it)</T></T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
            {REASONS.map((r) => {
              const on = reason === r;
              return (
                <Press key={r} onPress={() => { haptic.select(); setReason(r); }} scaleTo={0.95} accessibilityRole="button" accessibilityState={{ selected: on }}
                  style={[{ minHeight: 40, paddingHorizontal: 14, borderRadius: R.pill, justifyContent: 'center', backgroundColor: on ? C.aub : C.surface, borderWidth: 1, borderColor: on ? C.aub : C.line }, CONT]}>
                  <T style={{ fontFamily: F.bodySemi, fontSize: 15, color: on ? C.white : C.ink }}>{r}</T>
                </Press>
              );
            })}
          </View>
          {reason === 'Other' ? <Field label="Reason" value={other} onChangeText={setOther} maxLength={120} placeholder="e.g. Gas cylinder delayed" /> : null}
        </View>
      ) : null}

      {list.length ? (
        <ListSection header="Coming days off">
          {list.map((c) => (
            <ListRow key={c.date} icon="close" iconBg={C.fill} iconTint={C.muted} title={c.date === today ? 'Today' : shortDate(c.date)} subtitle={c.reason}
              value={c.date === today ? 'Closed' : 'Reopen'} chevron={false} onPress={c.date === today ? undefined : () => reopen(c)} />
          ))}
        </ListSection>
      ) : null}
    </Screen>
  );
}
