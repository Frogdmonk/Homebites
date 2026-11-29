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
    const load = () => supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null)
      .then(({ count }) => { if (live) setN(count ?? 0); });
    load();
    // unique per mount: the old channel is removed in the background, and reusing its name would return it already subscribed
    const ch = supabase.channel(`inbox-${customerId}-${Math.random().toString(36).slice(2, 10)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `customer_id=eq.${customerId}` }, load)
      .subscribe();
    return () => { live = false; supabase.removeChannel(ch); };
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
      <NativeTabs.Trigger name="orders">
        <NativeTabs.Trigger.Icon sf={{ default: 'bag', selected: 'bag.fill' }} md="shopping_bag" />
        <NativeTabs.Trigger.Label>My orders</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="kutti">
        {/* Kutti's avatar (same framing as KuttiFace): smiling, and winking when his tab is open */}
        <NativeTabs.Trigger.Icon src={{ default: require('../../../../assets/images/tab-kutti.png'), selected: require('../../../../assets/images/tab-kutti-on.png') }} renderingMode="original" />
        <NativeTabs.Trigger.Label>Kutti</NativeTabs.Trigger.Label>
        {unread > 0 ? <NativeTabs.Trigger.Badge>{unread > 9 ? '9+' : String(unread)}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Icon sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }} md="account_circle" />
        <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
