// Customer tabs (spec §15.1): Home · My orders · Kutti · Profile — the platform's own tab bar
// (iOS: UITabBar with Liquid Glass on iOS 26 + SF Symbols; Android: Material bottom navigation).
// Kutti's tab is his face; unread messages show as a native badge.
import { NativeTabs } from 'expo-router/native-tabs';
import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { C, F } from '@/theme/tokens';

function useUnread(customerId: string | undefined) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!customerId) return;
    let live = true;
    let t: ReturnType<typeof setTimeout> | null = null;
    const fetchCount = () => supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null)
      .then(({ count }) => { if (live) setN(count ?? 0); });
    // Marking messages read sends one realtime event PER message: coalesce the burst into one refresh, so the native
    // tab bar isn't re-rendered dozens of times in a row (that froze the screen when opening the Kutti tab).
    const load = () => { if (t) clearTimeout(t); t = setTimeout(fetchCount, 600); };
    fetchCount();
    // unique per mount: the old channel is removed in the background, and reusing its name would return it already subscribed
    const ch = supabase.channel(`inbox-${customerId}-${Math.random().toString(36).slice(2, 10)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `customer_id=eq.${customerId}` }, load)
      .subscribe();
    return () => { live = false; if (t) clearTimeout(t); supabase.removeChannel(ch); };
  }, [customerId]);
  return n;
}

export default function CustomerTabs() {
  const { profile } = useAuth();
  const unread = useUnread(profile?.id);
  return (
    <NativeTabs
      tintColor={C.tint}
      iconColor={{ default: C.muted, selected: C.tint }}
      labelStyle={{ default: { fontFamily: F.bodySemi, fontSize: 11, color: C.muted }, selected: { fontFamily: F.bodyBold, fontSize: 11, color: C.tint } }}
      badgeBackgroundColor={C.bad}
      indicatorColor={C.aub100}
      rippleColor={C.aub100}
      labelVisibilityMode="labeled"
      minimizeBehavior="onScrollDown">
      <NativeTabs.Trigger name="home">
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} md="home" />
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="kutti">
        {/* Kutti's avatar (same framing as KuttiFace): smiling, and winking when his tab is open */}
        <NativeTabs.Trigger.Icon src={{ default: require('../../../../assets/images/tab-kutti.png'), selected: require('../../../../assets/images/tab-kutti-on.png') }} renderingMode="original" />
        <NativeTabs.Trigger.Label>Kutti</NativeTabs.Trigger.Label>
        {/* always mounted, only hidden: adding / removing the Badge element makes the native tab bar rebuild itself */}
        {/* (expo-router ignores `hidden` when the badge has text, so the text is only passed when there's something unread) */}
        <NativeTabs.Trigger.Badge hidden={unread === 0}>{unread > 0 ? (unread > 9 ? '9+' : String(unread)) : undefined}</NativeTabs.Trigger.Badge>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="orders">
        <NativeTabs.Trigger.Icon sf={{ default: 'bag', selected: 'bag.fill' }} md="shopping_bag" />
        <NativeTabs.Trigger.Label>My orders</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Icon sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }} md="account_circle" />
        <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
