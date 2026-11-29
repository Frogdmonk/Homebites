// DEVELOPMENT ONLY · Test clock: make the server think it's a weekday morning, so the same-day flow (post menu →
// choose → reminders → chef follow-up → cutoff → delivery) can be tried on any day. Needs supabase/dev-tools.sql.
// The clock is global for this database (everyone sees the same fake time). Hidden in production builds.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { KuttiFace } from '@/components/Kutti';
import { ListRow, ListSection } from '@/components/List';
import { Screen } from '@/components/Screen';
import { Banner, Button, T } from '@/components/ui';
import { ask } from '@/lib/confirm';
import { haptic } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { C, CONT, F, R, S, SHADOW } from '@/theme/tokens';

type Clock = { fake: boolean; ist: string };
const PRESETS: { time: string; title: string; sub: string }[] = [
  { time: '07:30', title: '7:30 AM · before the menu', sub: 'Chef posts today’s menu → subscribers are told at once' },
  { time: '08:05', title: '8:05 AM · after the 8:00 reminder', sub: 'Anyone told before 8 who hasn’t chosen gets a nudge' },
  { time: '09:35', title: '9:35 AM · after the 9:30 reminder', sub: 'Second reminder to people who haven’t chosen' },
  { time: '09:50', title: '9:50 AM · chef follow-up', sub: '“Needs a call” on the chef’s Today tab; customer asked to call' },
  { time: '10:35', title: '10:35 AM · after the 10:30 cutoff', sub: 'Choices locked; unanswered → “Not scheduled”' },
  { time: '12:30', title: '12:30 PM · delivery time', sub: 'Chef: Start cooking → Packed → Send out → Delivered' },
];
const missing = (m: string) => /Could not find the function|does not exist|PGRST202/i.test(m);

export default function DevClock() {
  const [clock, setClock] = useState<Clock | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ tone: 'ok' | 'bad' | 'warn'; text: string } | null>(null);

  const load = useCallback(() => {
    supabase.rpc('dev_clock').then(({ data, error }) => {
      if (error) { setNote({ tone: 'warn', text: missing(error.message) ? 'Run supabase/dev-tools.sql in the Supabase SQL Editor first.' : error.message }); return; }
      setClock(data as Clock);
    });
  }, []);
  useFocusEffect(load);

  async function set(time: string | null) {
    setBusy(time ?? 'real'); setNote(null);
    const { data, error } = await supabase.rpc('dev_set_clock', { p_time: time });
    if (error) { setBusy(null); setNote({ tone: 'bad', text: missing(error.message) ? 'Run supabase/dev-tools.sql first.' : error.message }); haptic.error(); return; }
    const jobs = await supabase.rpc('dev_run_jobs');   // fire the reminders / cutoff for this moment straight away
    setBusy(null); setClock(data as Clock); haptic.success();
    setNote({ tone: 'ok', text: `Server time is now ${(data as Clock).ist}.${jobs.error ? '' : ' Scheduled jobs ran.'} Pull to refresh other screens.` });
  }
  async function resetToday() {
    if (!(await ask('Start today over?', 'Removes today’s lunches (choices, skips, add-ons, wallet entries) and un-posts today’s menus for everyone on this test database, then sets the clock to 7:30 AM. The chef can post again and customers choose again.', 'Start over', 'Cancel', true))) return;
    setBusy('reset'); setNote(null);
    const { data, error } = await supabase.rpc('dev_reset_today', { p_clock: '07:30' });
    setBusy(null);
    if (error) { setNote({ tone: 'bad', text: missing(error.message) ? 'Run the latest supabase/dev-tools.sql first (it now includes “Start today over”).' : error.message }); haptic.error(); return; }
    const r = data as { orders_removed: number; menus_unposted: number; clock: Clock };
    setClock(r.clock); haptic.success();
    setNote({ tone: 'ok', text: `Fresh start at ${r.clock.ist}: ${r.orders_removed} ${r.orders_removed === 1 ? 'lunch' : 'lunches'} removed, ${r.menus_unposted} ${r.menus_unposted === 1 ? 'menu' : 'menus'} un-posted. Chef: post today’s menu again.` });
  }
  async function runJobs() {
    setBusy('jobs');
    const { error } = await supabase.rpc('dev_run_jobs');
    setBusy(null);
    setNote(error ? { tone: 'bad', text: error.message } : { tone: 'ok', text: 'Scheduled jobs ran.' });
  }

  return (
    <Screen footer={<Button label="Done" variant="secondary" onPress={() => router.back()} />}>
      <View style={[{ backgroundColor: C.surface, borderRadius: R.xl, padding: S.lg, flexDirection: 'row', gap: S.md, alignItems: 'center' }, CONT, SHADOW.e2]}>
        <KuttiFace state="thinking" size={56} />
        <View style={{ flex: 1, gap: 2 }}>
          <T v="caption" style={{ fontFamily: F.bodyBold }}>Test clock · development only</T>
          <T style={{ fontFamily: F.display, fontSize: 21, lineHeight: 26, color: C.ink }}>{clock ? clock.ist : '…'}</T>
          <T v="caption">{clock ? (clock.fake ? 'Pretend time (for everyone on this database)' : 'Real time') : ''}</T>
        </View>
      </View>
      {note ? <Banner tone={note.tone} title={note.text} /> : null}

      <ListSection header="Jump to a moment on a weekday" footer="Today if it’s a weekday, otherwise the next weekday. Tip: subscribe free at 7:30, post the menu as the chef, then step through the day.">
        {PRESETS.map((p) => (
          <ListRow key={p.time} icon="clock" title={busy === p.time ? 'Setting…' : p.title} subtitle={p.sub} onPress={() => set(p.time)} />
        ))}
        <ListRow icon="refresh" title={busy === 'real' ? 'Setting…' : 'Back to real time'} onPress={() => set(null)} />
      </ListSection>
      <ListSection header="Test the day again" footer="For everyone on this test database: today’s lunches go away, today’s menus are un-posted, and the clock goes to 7:30 AM.">
        <ListRow icon="refresh" iconBg={C.bad100} iconTint={C.bad} title={busy === 'reset' ? 'Starting over…' : 'Start today over'} subtitle="Chef posts again → customers choose again" onPress={resetToday} />
      </ListSection>
      <Button label={busy === 'jobs' ? 'Running…' : 'Run scheduled jobs now'} variant="secondary" onPress={runJobs} />
    </Screen>
  );
}
