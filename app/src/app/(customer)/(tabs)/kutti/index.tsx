// The Kutti tab: your companion's corner. Home is about today's lunch (your package lives there); this tab holds the rest,
// most-used first, each section short with "See all":
//   Kutti (what's new: a refund, new messages, a package about to run out)
//   Kutti Wallet (balance, meal credits; tap ⓘ for how it works)
//   Messages (the latest three)
//   Explore home chefs (a swipeable shelf)
//   Your package (manage it: Cancel package) + recently ended packages with their refund
//   Wallet activity (the latest three) · Help
import { router, useFocusEffect } from 'expo-router';
import { Fragment, useCallback, useState } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Avatar } from '@/components/Chef';
import { ChefOffer } from '@/components/ChefOffer';
import { Icon, type IconName } from '@/components/Icon';
import { KuttiFace } from '@/components/Kutti';
import { KuttiHost } from '@/components/KuttiHost';
import type { KuttiMood } from '@/components/KuttiLive';
import { ListRow, ListSection } from '@/components/List';
import { Stagger, TabScene } from '@/components/Motion';
import { mealSplit } from '@/components/Package';
import { Press } from '@/components/Press';
import { RowsSkeleton } from '@/components/Skeleton';
import { T } from '@/components/ui';
import { getAddresses, getSettings, myPackages, myWallet, packageChefs, type Notification, type PackageChef, type PublicSettings, type Subscription, type Wallet } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { inform } from '@/lib/confirm';
import { rupees, shortDate } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { C, CONT, F, R, S, SHADOW, GRAD, HERO_EDGE } from '@/theme/tokens';

const KIND: Record<string, { label: string; icon: IconName }> = {
  refund: { label: 'Refund', icon: 'refresh' }, addon_payment: { label: 'Add-ons', icon: 'plus' },
  addon_refund: { label: 'Add-ons refunded', icon: 'refresh' }, adjustment: { label: 'Adjustment', icon: 'info' },
};
const PREVIEW = 3;   // rows shown before "See all"

function ago(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000); // display only
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  if (mins < 24 * 60) return `${Math.round(mins / 60)}h`;
  return shortDate(new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }));
}

/** What Kutti says first: a fresh refund, then new messages, then a package about to run out, then your money. */
function hostFor(w: Wallet | null, unread: number, sub: Subscription | null): { mood: KuttiMood; line: string; extras: string[] } {
  if (!w) return { mood: 'thinking', line: 'Counting your coins…', extras: [] };
  const extras = [
    'Add-ons are paid from your wallet first, then UPI. Automatically ✨',
    'Wallet money is HomeBite credit: it never expires and pays for add-ons 💛',
    'Questions? Tap “Chat with HomeBite” at the bottom and a human replies 🙋',
  ];
  const fresh = w.entries.find((e) => e.amount > 0 && Date.now() - new Date(e.created_at).getTime() < 3 * 864e5);   // display only
  if (fresh) return { mood: 'celebration', line: `Good news! ${rupees(fresh.amount)} came back to you: ${fresh.description} 💸`, extras };
  if (unread) return { mood: 'excited', line: `You’ve got ${unread} new ${unread === 1 ? 'message' : 'messages'} from me 💌`, extras };
  if (sub) {
    const left = mealSplit(sub).left;
    if (left === 0) return { mood: 'celebration', line: 'Every meal in your package is booked or enjoyed. What a week! 🎉', extras };
    if (left === 1) return { mood: 'surprised', line: 'Just 1 meal left in your package. Pick your next chef below? 🍱', extras };
  }
  if (w.balance > 0) return { mood: 'winking', line: `I’m keeping ${rupees(w.balance)} safe for you. It’ll pay for your next add-ons 😉`, extras };
  return { mood: 'welcome', line: 'Your messages, wallet and new chefs to try all live here with me 💛', extras };
}

export default function KuttiTab() {
  const { profile } = useAuth();
  const { width } = useWindowDimensions();
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [items, setItems] = useState<(Notification & { when: string; wasUnread: boolean })[] | null>(null);
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [chefs, setChefs] = useState<PackageChef[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [allMsgs, setAllMsgs] = useState(false);
  const [allActivity, setAllActivity] = useState(false);
  const [chefPage, setChefPage] = useState(0);

  const load = useCallback(() => {
    let live = true;
    Promise.all([myWallet(), supabase.from('notifications').select('id, type, title, body, data, read_at, created_at').order('created_at', { ascending: false }).limit(40), getSettings()])
      .then(([w, n, s]) => {
        if (!live) return;
        const list = (n.data ?? []) as Notification[];
        setWallet(w); setSettings(s);
        setItems(list.map((x) => ({ ...x, when: ago(x.created_at), wasUnread: !x.read_at })));
        // mark read just AFTER the tab has finished opening (the badge update then never races the tab transition)
        if (list.some((x) => !x.read_at)) setTimeout(() => { if (live) supabase.rpc('mark_notifications_read', { p_ids: null }).then(() => undefined); }, 900);
      }).finally(() => { if (live) setRefreshing(false); });
    // your packages (to manage) and other home chefs near you: extras, the page works without them
    (async () => {
      const [list, addrs] = await Promise.all([myPackages(), getAddresses()]);
      const addr = addrs.find((a) => a.id === profile?.default_address_id) ?? addrs.find((a) => a.in_range) ?? addrs[0];
      const near = addr ? await packageChefs(addr.id).catch(() => [] as PackageChef[]) : [];
      if (live) { setSubs(list); setChefs(near.filter((c) => !c.my_active)); }
    })().catch(() => undefined);
    return () => { live = false; };
  }, [profile?.default_address_id]);
  useFocusEffect(load);

  function open(n: Notification) {
    const orderId = n.data?.order_id as string | undefined;
    if (orderId && ['menu_ready', 'selection_reminder', 'chef_will_call', 'menu_update'].includes(n.type)) router.push({ pathname: '/today/[id]', params: { id: orderId } });
    else if (orderId) router.push({ pathname: '/order/[id]', params: { id: orderId } });
    else router.navigate('/home');
  }

  const active = subs.filter((x) => x.status === 'active');
  // recently ended packages stay for two weeks (a cancelled one shows its refund)
  const since = settings ? new Date(Date.parse(settings.today + 'T00:00:00Z') - 14 * 864e5).toISOString().slice(0, 10) : '9999';
  const ended = subs.filter((x) => x.status !== 'active' && (x.cancelled_at?.slice(0, 10) ?? x.end_date ?? '') >= since);
  const unread = items?.filter((n) => n.wasUnread).length ?? 0;
  const host = hostFor(wallet, unread, active[0] ?? null);
  // the chef shelf: each card snaps to the centre, with the same peek of its neighbours on both sides
  const shelfW = Math.min(width - 56, 380), shelfGap = S.md, shelfPad = (width - shelfW) / 2;
  const cameIn = (wallet?.entries ?? []).filter((e) => e.amount > 0).reduce((a, e) => a + e.amount, 0);
  const used = (wallet?.entries ?? []).filter((e) => e.amount < 0).reduce((a, e) => a - e.amount, 0);
  const wa = settings?.whatsapp_number ? `https://wa.me/${settings.whatsapp_number}?text=${encodeURIComponent('Hi HomeBite! ')}` : null;
  const msgs = items ? (allMsgs ? items : items.slice(0, PREVIEW)) : [];
  const entries = wallet ? (allActivity ? wallet.entries : wallet.entries.slice(0, PREVIEW)) : [];

  return (
    <TabScene>
    <ScrollView style={{ flex: 1, backgroundColor: C.cream }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingTop: S.sm, paddingHorizontal: S.lg, paddingBottom: S.xxxl, gap: S.xxl }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={C.tint} />}>
      <View style={{ gap: S.md }}>
        {/* Kutti hosts: his own card, hat popping out of the top */}
        <KuttiHost key={host.line} mood={host.mood} line={host.line} extras={host.extras} />

        {/* Kutti Wallet */}
        <LinearGradient colors={GRAD.hero} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={[HERO_EDGE, { borderRadius: R.xl, padding: S.xl, gap: S.lg }, CONT, SHADOW.e3]}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            <View style={{ flex: 1, gap: 2 }}>
              <T v="caption" color={C.creamOnAub} style={{ fontFamily: F.bodyBold, letterSpacing: 0.4 }}>KUTTI WALLET</T>
              <T style={{ fontFamily: F.display, fontSize: 44, lineHeight: 50, color: C.white }} accessibilityLabel={`Balance ${rupees(wallet?.balance ?? 0)}`}>{wallet ? rupees(wallet.balance) : '…'}</T>
            </View>
            <Pressable hitSlop={10} accessibilityRole="button" accessibilityLabel="How Kutti Wallet works"
              onPress={() => { haptic.tap(); inform('Kutti Wallet', 'Balance: money refunded to you (for example, if your chef couldn’t deliver). It pays for add-ons first, before UPI. It’s HomeBite credit, so it can’t be withdrawn, and it never expires.\n\nMeal credits: lunches still in your weekly package. They aren’t money.\n\nCancelled a package? That refund goes straight back to your UPI, not here.'); }}
              style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,248,236,0.14)', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="info" size={17} color={C.white} stroke={2.2} />
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,248,236,0.25)', paddingTop: S.md }}>
            <WalletStat label="Meal credits" value={String(wallet?.meal_credits ?? 0)} />
            <View style={{ width: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,248,236,0.25)', marginHorizontal: S.md }} />
            <WalletStat label="Came in" value={`+${rupees(cameIn)}`} />
            <View style={{ width: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,248,236,0.25)', marginHorizontal: S.md }} />
            <WalletStat label="Used" value={`−${rupees(used)}`} />
          </View>
        </LinearGradient>
      </View>

      <Stagger>
      {/* Messages: the latest three */}
      <View style={{ gap: S.sm }}>
        <SectionTitle title="Messages" badge={unread} action={items && items.length > PREVIEW ? { label: allMsgs ? 'Show less' : `See all ${items.length}`, onPress: () => setAllMsgs((x) => !x) } : undefined} />
        {!items ? <RowsSkeleton rows={2} /> : null}
        {items && items.length === 0 ? (
          <Empty mood="welcome" title="No messages yet" body="I’ll ping you every weekday morning when your chef posts the menu 🔔" />
        ) : null}
        {msgs.length ? (
          <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, overflow: 'hidden' }, CONT, SHADOW.e1]}>
            {msgs.map((n, i) => (
              <Fragment key={n.id}>
                {i > 0 ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: C.separator, marginLeft: 76 }} /> : null}
                <Press onPress={() => open(n)} scaleTo={0.99} accessibilityRole="button" accessibilityLabel={`${n.wasUnread ? 'New. ' : ''}${n.title}. ${n.body}`}
                  style={{ flexDirection: 'row', gap: S.md, paddingVertical: S.md, paddingRight: S.lg, paddingLeft: 10, backgroundColor: C.surface }}>
                  <View style={{ width: 8, alignItems: 'center', paddingTop: 18 }}>{n.wasUnread ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.aub }} /> : null}</View>
                  <KuttiFace state={/refund|confirmed|active|wallet|review/.test(n.type) ? 'happy' : /issue|late|closed|cancel/.test(n.type) ? 'sad' : 'welcome'} size={44} />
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
        ) : null}
      </View>

      {/* Explore home chefs: a shelf to swipe */}
      {chefs.length ? (
        <View style={{ gap: S.sm }}>
          <SectionTitle title={active.length ? 'Explore more home chefs' : 'Home chefs near you'}
            sub={active.length ? 'One package at a time: to switch, cancel yours below' : 'Weekly packages, cooked in homes near you'} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={shelfW + shelfGap} decelerationRate="fast" disableIntervalMomentum
            onMomentumScrollEnd={(e) => setChefPage(Math.round(e.nativeEvent.contentOffset.x / (shelfW + shelfGap)))}
            style={{ marginHorizontal: -S.lg }} contentContainerStyle={{ paddingHorizontal: shelfPad, gap: shelfGap, paddingBottom: S.sm }}>
            {chefs.map((c) => <View key={c.chef.id} style={{ width: shelfW }}><ChefOffer c={c} /></View>)}
          </ScrollView>
          {chefs.length > 1 ? (
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }} importantForAccessibility="no-hide-descendants">
              {chefs.map((c, i) => <View key={c.chef.id} style={{ width: i === chefPage ? 16 : 6, height: 6, borderRadius: 3, backgroundColor: i === chefPage ? C.tint : C.fillStrong }} />)}
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Your package: manage it (what's left is on Home) */}
      {active.length || ended.length ? (
        <View style={{ gap: S.sm }}>
          <SectionTitle title={active.length > 1 ? 'Your packages' : 'Your package'} />
          {active.map((sub) => (
            <ListSection key={sub.id} footer="Cancel any time. Unused meals go back to the UPI you paid with.">
              <Press onPress={() => router.navigate('/home')} scaleTo={0.99} accessibilityRole="button" accessibilityLabel={`${sub.name}, see it on Home`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingHorizontal: S.lg, paddingVertical: S.md, backgroundColor: C.surface }}>
                <Avatar name={sub.chef.name} photo={sub.chef.photo_url} size={44} ring />
                <View style={{ flex: 1 }}>
                  <T v="title" numberOfLines={1}>{sub.name}</T>
                  <T v="caption" numberOfLines={2}>{sub.chef.kitchen_name} · {rupees(sub.price)} · until {shortDate(sub.end_date)}</T>
                </View>
                <Icon name="chevronRight" size={15} color={C.dis} stroke={2.4} />
              </Press>
              <ListRow icon="pin" title="Delivery address" subtitle="Office, home… change where lunch comes" onPress={() => router.push({ pathname: '/package-address', params: { id: sub.id } })} />
              <ListRow title="Cancel package" destructive chevron={false} onPress={() => router.push({ pathname: '/package-cancel', params: { id: sub.id } })} />
            </ListSection>
          ))}
          {ended.length ? (
            <ListSection header={active.length ? 'Recently ended' : undefined}>
              {ended.map((x) => (
                <ListRow key={x.id} icon="bag" iconBg={C.fill} iconTint={C.muted} title={x.name}
                  subtitle={`${x.chef.kitchen_name} · ${x.status === 'cancelled' ? 'Cancelled' : x.status === 'completed' ? 'Completed 🎉' : 'Ended'}${x.cancel_refund
                    ? ` · ${rupees(x.cancel_refund.amount)} ${x.cancel_refund.status === 'processed' ? 'refunded to UPI' : 'refund on the way'}` : ''}`} />
              ))}
            </ListSection>
          ) : null}
        </View>
      ) : null}

      {/* Wallet activity: the latest three */}
      <View style={{ gap: S.sm }}>
        <SectionTitle title="Wallet activity" action={wallet && wallet.entries.length > PREVIEW ? { label: allActivity ? 'Show less' : `See all ${wallet.entries.length}`, onPress: () => setAllActivity((x) => !x) } : undefined} />
        {!wallet ? <RowsSkeleton rows={2} /> : null}
        {wallet && wallet.entries.length === 0 ? <Empty mood="thinking" title="Nothing yet" body="Refunds and add-on payments show up here." /> : null}
        {entries.length ? (
          <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, overflow: 'hidden' }, CONT, SHADOW.e1]}>
            {entries.map((e, i) => {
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
                      <T v="caption">{k.label} · {new Date(e.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}</T>
                    </View>
                    <T style={{ fontFamily: F.bodyBold, fontSize: 16, color: plus ? C.ok : C.ink }}>{plus ? '+' : '−'}{rupees(Math.abs(e.amount))}</T>
                  </Press>
                </Fragment>
              );
            })}
          </View>
        ) : null}
      </View>

      {wa ? (
        <ListSection header="Help">
          <ListRow icon="chat" title="Chat with HomeBite" subtitle="WhatsApp · 7 AM – 10 PM" onPress={() => Linking.openURL(wa)} />
        </ListSection>
      ) : null}
      </Stagger>
    </ScrollView>
    </TabScene>
  );
}

/** Apple-style section header: a bold title (+ unread count), an optional line under it, an optional link on the right. */
function SectionTitle({ title, sub, badge, action }: { title: string; sub?: string; badge?: number; action?: { label: string; onPress: () => void } }) {
  return (
    <View style={{ paddingHorizontal: S.xs, gap: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
        <T style={{ fontFamily: F.display, fontSize: 22, lineHeight: 27, color: C.ink }} accessibilityRole="header">{title}</T>
        {badge ? (
          <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: C.aub, alignItems: 'center', justifyContent: 'center' }}>
            <T style={{ fontFamily: F.bodyBold, fontSize: 12, lineHeight: 15, color: C.white }}>{badge > 9 ? '9+' : badge}</T>
          </View>
        ) : null}
        {action ? (
          <Pressable onPress={() => { haptic.select(); action.onPress(); }} hitSlop={10} accessibilityRole="button" style={{ marginLeft: 'auto', minHeight: 32, justifyContent: 'center' }}>
            <T style={{ fontFamily: F.bodySemi, fontSize: 15, color: C.tint }}>{action.label}</T>
          </Pressable>
        ) : null}
      </View>
      {sub ? <T v="caption">{sub}</T> : null}
    </View>
  );
}

function WalletStat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <T v="caption" color={C.creamOnAub} style={{ fontSize: 12 }} numberOfLines={1}>{label}</T>
      <T style={{ fontFamily: F.bodyBold, fontSize: 17, color: C.white }} numberOfLines={1} adjustsFontSizeToFit>{value}</T>
    </View>
  );
}

function Empty({ mood, title, body }: { mood: 'welcome' | 'thinking'; title: string; body: string }) {
  return (
    <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, padding: S.lg, flexDirection: 'row', alignItems: 'center', gap: S.md }, CONT, SHADOW.e1]}>
      <KuttiFace state={mood} size={52} />
      <View style={{ flex: 1, gap: 2 }}>
        <T v="title">{title}</T>
        <T v="caption">{body}</T>
      </View>
    </View>
  );
}
