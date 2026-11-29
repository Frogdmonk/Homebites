// Owner (HomeBite admin) · spec §21.8: money overview, chefs (status, rating, orders; suspend / reopen),
// weekly payouts (create last week's, mark each paid by UPI with a reference). Full admin screens come next.
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KuttiFace } from '@/components/Kutti';
import { ListRow, ListSection } from '@/components/List';
import { Banner, Button, T } from '@/components/ui';
import { getSettings } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { weekOf } from '@/lib/chef';
import { ask } from '@/lib/confirm';
import { friendlyError } from '@/lib/errors';
import { rupees, shortDate } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { C, CONT, F, R, S, SHADOW, GRAD } from '@/theme/tokens';

type Money = { paid: number; refunds: number; net: number; payouts_pending: number; to_verify: number; failed_refunds: number; chefs_live: number };
type ChefRow = { id: string; code: string; name: string; kitchen_name: string; area_name: string | null; status: 'live' | 'paused' | 'suspended'; rating: number | null; reviews: number; orders_30d: number; upi_id: string | null };
type Payout = { id: string; chef_id: string; period_start: string; period_end: string; amount: number; status: 'pending' | 'paid'; orders_count: number };

export default function OwnerToday() {
  const { signOut } = useAuth();
  const insets = useSafeAreaInsets();
  const [money, setMoney] = useState<Money | null>(null);
  const [chefs, setChefs] = useState<ChefRow[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [lastWeek, setLastWeek] = useState<{ from: string; to: string } | null>(null);
  const [note, setNote] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let live = true;
    (async () => {
      const s = await getSettings();
      const wk = weekOf(s.today);
      const lw = weekOf(new Date(new Date(wk.from).getTime() - 864e5).toISOString().slice(0, 10));
      const [m, c, p] = await Promise.all([
        supabase.rpc('owner_money', { p_from: lw.from, p_to: s.today }), supabase.rpc('owner_chefs'),
        supabase.from('payouts').select('id, chef_id, period_start, period_end, amount, status, orders_count').order('period_start', { ascending: false }).limit(40),
      ]);
      if (!live) return;
      if (m.error) throw m.error;
      setMoney(m.data as Money); setChefs((c.data ?? []) as ChefRow[]); setPayouts((p.data ?? []) as Payout[]); setLastWeek(lw);
    })().catch((e) => { if (live) setNote({ tone: 'bad', text: friendlyError(e) }); }).finally(() => { if (live) setRefreshing(false); });
    return () => { live = false; };
  }, [reload]);
  const load = useCallback(() => setReload((n) => n + 1), []);

  async function setStatus(c: ChefRow, live: boolean) {
    if (!live && !(await ask(`Suspend ${c.kitchen_name}?`, 'Their food disappears from the app until you reopen them.', 'Suspend', 'Cancel', true))) return;
    const { error } = await supabase.rpc('owner_set_chef_status', { p_chef: c.id, p_status: live ? 'live' : 'suspended', p_note: live ? null : 'Paused by HomeBite' });
    if (error) { setNote({ tone: 'bad', text: friendlyError(error) }); return; }
    haptic.success(); load();
  }
  async function createPayouts() {
    if (!lastWeek) return;
    const { data, error } = await supabase.rpc('owner_create_payouts', { p_from: lastWeek.from, p_to: lastWeek.to });
    if (error) { setNote({ tone: 'bad', text: friendlyError(error) }); return; }
    haptic.success(); setNote({ tone: 'ok', text: `${data} payouts created for ${shortDate(lastWeek.from)} – ${shortDate(lastWeek.to)}` }); load();
  }
  async function markPaid(p: Payout) {
    if (!(await ask(`Mark ${rupees(p.amount)} as paid?`, 'Only after you’ve sent it by UPI. The chef gets a message.', 'Mark paid', 'Cancel'))) return;
    const { error } = await supabase.rpc('owner_mark_payout_paid', { p_payout_id: p.id, p_method: 'UPI', p_reference: null });
    if (error) { setNote({ tone: 'bad', text: friendlyError(error) }); return; }
    haptic.success(); load();
  }
  const chefName = (id: string) => chefs.find((c) => c.id === id)?.kitchen_name ?? 'Chef';

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.cream }} contentContainerStyle={{ paddingBottom: insets.bottom + S.xxl }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={C.tint} />}>
      <LinearGradient colors={GRAD.hero} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }}
        style={{ paddingTop: insets.top + S.md, paddingHorizontal: S.lg, paddingBottom: 44, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, gap: S.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
          <KuttiFace state="happy" size={48} live />
          <View style={{ flex: 1 }}>
            <T v="caption" color={C.creamOnAub}>HomeBite admin</T>
            <T v="name">Marketplace</T>
          </View>
        </View>
        {money ? (
          <View style={{ flexDirection: 'row', gap: S.sm }}>
            {([['Paid in', money.paid], ['Refunds', money.refunds], ['To pay chefs', money.payouts_pending]] as const).map(([l, v]) => (
              <View key={l} style={[{ flex: 1, backgroundColor: 'rgba(255,248,236,0.1)', borderRadius: R.md, padding: S.md }, CONT]}>
                <T v="caption" color={C.creamOnAub}>{l}</T>
                <T style={{ fontFamily: F.display, fontSize: 19, color: C.white }}>{rupees(v)}</T>
              </View>
            ))}
          </View>
        ) : null}
      </LinearGradient>

      <View style={{ marginTop: -24, paddingHorizontal: S.lg, gap: S.lg }}>
        {note ? <Banner tone={note.tone} title={note.text} /> : null}
        {money && (money.to_verify || money.failed_refunds) ? <Banner tone="warn" title={`${money.to_verify} delivery issues waiting for chefs · ${money.failed_refunds} failed refunds`} /> : null}

        <ListSection header={`Chefs · ${money?.chefs_live ?? 0} live`}>
          {chefs.map((c) => (
            <ListRow key={c.id} title={c.kitchen_name}
              subtitle={`${c.name} · ${c.code}${c.area_name ? ` · ${c.area_name}` : ''} · ${c.orders_30d} orders/30d${c.rating ? ` · ★ ${Number(c.rating).toFixed(1)} (${c.reviews})` : ''}${c.upi_id ? '' : ' · no UPI yet'}`}
              right={<Switch value={c.status === 'live'} onValueChange={(v) => setStatus(c, v)} trackColor={{ true: C.ok, false: C.fillStrong }} thumbColor={C.white} />} />
          ))}
        </ListSection>

        <ListSection header="Weekly payouts" footer="Create last week’s payouts on Monday, send each by UPI, then mark it paid.">
          {payouts.length === 0 ? <ListRow title="No payouts yet" /> : null}
          {payouts.map((p) => (
            <ListRow key={p.id} icon={p.status === 'paid' ? 'check' : 'clock'} iconBg={p.status === 'paid' ? C.ok100 : C.tur100} iconTint={p.status === 'paid' ? C.ok : C.ink}
              title={`${chefName(p.chef_id)} · ${rupees(p.amount)}`} subtitle={`${shortDate(p.period_start)} – ${shortDate(p.period_end)} · ${p.orders_count} orders · ${p.status === 'paid' ? 'paid' : 'tap to mark paid'}`}
              onPress={p.status === 'pending' ? () => markPaid(p) : undefined} />
          ))}
        </ListSection>
        {lastWeek ? <Button label={`Create payouts for ${shortDate(lastWeek.from)} – ${shortDate(lastWeek.to)}`} variant="tinted" onPress={createPayouts} /> : null}
        <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, padding: S.lg }, CONT, SHADOW.e1]}>
          <T v="caption">Commission is 0% (owner decision). Change it later in admin settings.</T>
        </View>
        <Button label="Sign out" variant="text" onPress={signOut} />
      </View>
    </ScrollView>
  );
}
