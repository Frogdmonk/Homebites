// Kutti Wallet (spec §22): Kutti hosts it from his own card above the balance and talks about your money (a fresh refund,
// what's available, meal credits); tap him for wallet tips. Meal credits are shown separately (not money); every
// transaction comes from the server ledger (date · type · order · amount); then help and Kutti's messages.
import { router, useFocusEffect } from 'expo-router';
import { Fragment, useCallback, useState } from 'react';
import { Linking, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon, type IconName } from '@/components/Icon';
import { KuttiFace } from '@/components/Kutti';
import { KuttiHost } from '@/components/KuttiHost';
import type { KuttiMood } from '@/components/KuttiLive';
import { ListRow, ListSection } from '@/components/List';
import { Stagger, TabScene } from '@/components/Motion';
import { Press } from '@/components/Press';
import { RowsSkeleton } from '@/components/Skeleton';
import { T } from '@/components/ui';
import { getSettings, myWallet, type Notification, type PublicSettings, type Wallet } from '@/lib/api';
import { inform } from '@/lib/confirm';
import { rupees, shortDate } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { C, CONT, F, R, S, SHADOW, GRAD, HERO_EDGE } from '@/theme/tokens';

const KIND: Record<string, { label: string; icon: IconName }> = {
  refund: { label: 'Refund', icon: 'refresh' }, addon_payment: { label: 'Add-ons', icon: 'plus' },
  addon_refund: { label: 'Add-ons refunded', icon: 'refresh' }, adjustment: { label: 'Adjustment', icon: 'info' },
};
function ago(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000); // display only
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  if (mins < 24 * 60) return `${Math.round(mins / 60)}h`;
  return shortDate(new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }));
}

/** What Kutti says about your money right now (a fresh refund first). */
function hostFor(w: Wallet | null, unread: number): { mood: KuttiMood; line: string; extras: string[] } {
  if (!w) return { mood: 'thinking', line: 'Counting your coins…', extras: [] };
  const extras = [
    unread ? `You have ${unread} new ${unread === 1 ? 'message' : 'messages'} below 👇` : '',
    'Add-ons are paid from here first, then UPI. Automatically ✨',
    'Meal credits aren’t money: they’re the lunches left in your package 🍱',
    'Wallet money is HomeBite credit, so it can’t be withdrawn. It never expires 💛',
    'Questions? Tap “Chat with HomeBite” below and a human replies 🙋',
  ];
  const fresh = w.entries.find((e) => e.amount > 0 && Date.now() - new Date(e.created_at).getTime() < 3 * 864e5);   // display only
  if (fresh) return { mood: 'celebration', line: `Good news! ${rupees(fresh.amount)} came back to you: ${fresh.description} 💸`, extras };
  if (w.balance > 0) return { mood: 'winking', line: `I’m keeping ${rupees(w.balance)} safe for you. It’ll pay for your next add-ons 😉`, extras };
  if (w.meal_credits > 0) return { mood: 'happy', line: `${w.meal_credits} home-cooked ${w.meal_credits === 1 ? 'meal is' : 'meals are'} waiting in your package 🍱`, extras };
  return { mood: 'welcome', line: 'Nothing here yet. If a chef ever can’t deliver, I keep the money safe right here 💛', extras };
}

export default function KuttiWallet() {
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [items, setItems] = useState<(Notification & { when: string; wasUnread: boolean })[] | null>(null);
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    let live = true;
    Promise.all([myWallet(), supabase.from('notifications').select('id, type, title, body, data, read_at, created_at').order('created_at', { ascending: false }).limit(40), getSettings()])
      .then(([w, n, s]) => {
        if (!live) return;
        const list = (n.data ?? []) as Notification[];
        setWallet(w); setSettings(s);
        setItems(list.map((x) => ({ ...x, when: ago(x.created_at), wasUnread: !x.read_at })));
        if (list.some((x) => !x.read_at)) supabase.rpc('mark_notifications_read', { p_ids: null }).then(() => undefined);
      }).finally(() => { if (live) setRefreshing(false); });
    return () => { live = false; };
  }, []);
  useFocusEffect(load);

  function open(n: Notification) {
    const orderId = n.data?.order_id as string | undefined;
    if (orderId && ['menu_ready', 'selection_reminder', 'chef_will_call', 'menu_update'].includes(n.type)) router.push({ pathname: '/today/[id]', params: { id: orderId } });
    else if (orderId) router.push({ pathname: '/order/[id]', params: { id: orderId } });
    else router.navigate('/home');
  }
  const host = hostFor(wallet, items?.filter((n) => n.wasUnread).length ?? 0);
  const cameIn = (wallet?.entries ?? []).filter((e) => e.amount > 0).reduce((a, e) => a + e.amount, 0);
  const used = (wallet?.entries ?? []).filter((e) => e.amount < 0).reduce((a, e) => a - e.amount, 0);
  const wa = settings?.whatsapp_number ? `https://wa.me/${settings.whatsapp_number}?text=${encodeURIComponent('Hi HomeBite! ')}` : null;

  return (
    <TabScene>
    <ScrollView style={{ flex: 1, backgroundColor: C.cream }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingTop: S.sm, paddingHorizontal: S.lg, paddingBottom: S.xxxl, gap: S.xl }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={C.tint} />}>
      {/* Kutti, host of the wallet: his own card, hat popping out of the top */}
      <KuttiHost key={host.line} mood={host.mood} line={host.line} extras={host.extras} />
      <Stagger>
      <LinearGradient colors={GRAD.hero} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={[HERO_EDGE, { borderRadius: R.xl, padding: S.xl, gap: S.md, marginTop: -S.sm }, CONT, SHADOW.e3]}>
        <View style={{ gap: 4 }}>
          <T v="caption" color={C.creamOnAub} style={{ fontFamily: F.bodyBold }}>Available balance</T>
          <T style={{ fontFamily: F.display, fontSize: 44, lineHeight: 50, color: C.white }} accessibilityLabel={`Balance ${rupees(wallet?.balance ?? 0)}`}>{wallet ? rupees(wallet.balance) : '…'}</T>
          <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,248,236,0.12)', borderRadius: R.pill, paddingHorizontal: 12, paddingVertical: 6, marginTop: 4 }}>
            <T style={{ fontSize: 14 }}>🍱</T>
            <T style={{ fontFamily: F.bodyBold, fontSize: 13, color: C.white }}>{wallet?.meal_credits ?? 0} meal credits</T>
            <T style={{ fontFamily: F.body, fontSize: 12, color: C.creamOnAub }}>· not money</T>
          </View>
        </View>
        <View style={{ flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,248,236,0.25)', paddingTop: S.md }}>
          <View style={{ flex: 1, gap: 2 }}>
            <T v="caption" color={C.creamOnAub} style={{ fontSize: 12 }}>Came in</T>
            <T style={{ fontFamily: F.bodyBold, fontSize: 17, color: C.white }}>+{rupees(cameIn)}</T>
          </View>
          <View style={{ width: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,248,236,0.25)', marginHorizontal: S.md }} />
          <View style={{ flex: 1, gap: 2 }}>
            <T v="caption" color={C.creamOnAub} style={{ fontSize: 12 }}>Used on add-ons</T>
            <T style={{ fontFamily: F.bodyBold, fontSize: 17, color: C.white }}>−{rupees(used)}</T>
          </View>
        </View>
      </LinearGradient>

      <ListSection footer="Money comes into Kutti Wallet only from refunds (for example, if your chef can’t deliver). It pays for add-ons first. It’s HomeBite credit: you can’t withdraw it. Meal credits are the lunches left in your package.">
        <ListRow icon="info" title="How Kutti Wallet works" onPress={() => inform('Kutti Wallet', 'Balance: money refunded to you, used automatically for add-ons before UPI.\n\nMeal credits: lunches still in your weekly package. They aren’t money and don’t expire until 2 weeks after your package ends.\n\nEvery change is listed below with its date and order.')} />
      </ListSection>

      {/* transactions */}
      <View style={{ gap: 6 }}>
        <T v="caption" style={{ marginLeft: S.lg, fontFamily: F.bodyBold }} accessibilityRole="header">Activity</T>
        {!wallet ? <RowsSkeleton rows={2} /> : null}
        {wallet && wallet.entries.length === 0 ? (
          <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, padding: S.xl, alignItems: 'center', gap: S.sm }, CONT, SHADOW.e1]}>
            <KuttiFace state="thinking" size={56} />
            <T v="title" center>No transactions yet</T>
            <T v="caption" center>Refunds and add-on payments will show up here.</T>
          </View>
        ) : null}
        {wallet && wallet.entries.length > 0 ? (
          <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, overflow: 'hidden' }, CONT, SHADOW.e1]}>
            {wallet.entries.map((e, i) => {
              const k = KIND[e.kind] ?? KIND.adjustment;
              const plus = e.amount > 0;
              return (
                <Fragment key={e.id}>
                  {i > 0 ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: C.separator, marginLeft: 64 }} /> : null}
                  <Press onPress={() => e.order_id && router.push({ pathname: '/order/[id]', params: { id: e.order_id } })} disabled={!e.order_id} scaleTo={0.99}
                    accessibilityLabel={`${k.label}, ${plus ? 'plus' : 'minus'} ${rupees(Math.abs(e.amount))}, ${e.description}`}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingHorizontal: S.lg, paddingVertical: S.md, backgroundColor: C.surface }}>
                    <View style={[{ width: 36, height: 36, borderRadius: 10, backgroundColor: plus ? C.ok100 : C.fill, alignItems: 'center', justifyContent: 'center' }, CONT]}>
                      <Icon name={k.icon} size={17} color={plus ? C.ok : C.ink} stroke={2.2} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <T v="title" style={{ fontSize: 16 }} numberOfLines={1}>{e.description}</T>
                      <T v="caption">{k.label} · {new Date(e.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}{e.order_number ? ` · ${e.order_number}` : ''}</T>
                    </View>
                    <T style={{ fontFamily: F.bodyBold, fontSize: 16, color: plus ? C.ok : C.ink }}>{plus ? '+' : '−'}{rupees(Math.abs(e.amount))}</T>
                  </Press>
                </Fragment>
              );
            })}
          </View>
        ) : null}
      </View>

      <ListSection header="Help">
        {wa ? <ListRow icon="chat" title="Chat with HomeBite" subtitle="WhatsApp · 7 AM – 10 PM" onPress={() => Linking.openURL(wa)} /> : null}
      </ListSection>

      {/* Kutti's messages */}
      <View style={{ gap: 6 }}>
        <T v="caption" style={{ marginLeft: S.lg, fontFamily: F.bodyBold }} accessibilityRole="header">Messages</T>
        {items && items.length > 0 ? (
          <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, overflow: 'hidden' }, CONT, SHADOW.e1]}>
            {items.map((n, i) => (
              <Fragment key={n.id}>
                {i > 0 ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: C.separator, marginLeft: 76 }} /> : null}
                <Press onPress={() => open(n)} scaleTo={0.99} accessibilityRole="button" accessibilityLabel={`${n.wasUnread ? 'New. ' : ''}${n.title}. ${n.body}`}
                  style={{ flexDirection: 'row', gap: S.md, paddingVertical: S.md, paddingRight: S.lg, paddingLeft: 10, backgroundColor: C.surface }}>
                  <View style={{ width: 8, alignItems: 'center', paddingTop: 18 }}>{n.wasUnread ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.aub }} /> : null}</View>
                  <KuttiFace state={/refund|confirmed|active|wallet/.test(n.type) ? 'happy' : /issue|late|closed/.test(n.type) ? 'sad' : 'welcome'} size={44} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: 'row', gap: S.sm, alignItems: 'baseline' }}>
                      <T v="title" style={{ flex: 1, fontSize: 16 }} numberOfLines={1}>{n.title}</T>
                      <T v="caption" style={{ fontSize: 13 }}>{n.when}</T>
                    </View>
                    <T v="caption" numberOfLines={2} style={{ fontSize: 14, lineHeight: 19 }}>{n.body}</T>
                  </View>
                </Press>
              </Fragment>
            ))}
          </View>
        ) : items ? <T v="caption" center>No messages yet. I’ll ping you every weekday morning when your chef posts the menu! 🔔</T> : null}
      </View>
      </Stagger>
    </ScrollView>
    </TabScene>
  );
}
