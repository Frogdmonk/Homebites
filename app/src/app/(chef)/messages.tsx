// Chef · Messages: everything HomeBite tells the chef (new subscribers, cancellations with the reason, "not received"
// reports, reviews, the 8:30 "post today's menu" nudge, address changes, kitchen status). Until push notifications
// (development build), this inbox is how a chef hears about them. Newest first; marked read shortly after opening.
import { router, useFocusEffect } from 'expo-router';
import { Fragment, useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Icon, type IconName } from '@/components/Icon';
import { KuttiFace } from '@/components/Kutti';
import { Press } from '@/components/Press';
import { RowsSkeleton } from '@/components/Skeleton';
import { T } from '@/components/ui';
import type { Notification } from '@/lib/api';
import { shortDate } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { C, CONT, R, S, SHADOW } from '@/theme/tokens';

type Item = Notification & { wasUnread: boolean };

function when(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);   // display only
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  if (mins < 24 * 60) return `${Math.round(mins / 60)}h`;
  return shortDate(new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }));
}
const ICON: Record<string, IconName> = {
  new_subscriber: 'user', package_cancelled: 'close', delivery_issue: 'info', new_review: 'star', menu_nudge: 'clock',
  address_changed: 'pin', chef_status: 'info', pending_confirmation: 'phone', order_cancelled: 'close',
};
/** Where a message leads. */
function open(n: Notification) {
  if (n.type === 'menu_nudge') router.navigate('/menu');
  else if (['new_subscriber', 'package_cancelled', 'address_changed'].includes(n.type)) router.push('/subscribers');
  else if (['delivery_issue', 'pending_confirmation', 'order_cancelled'].includes(n.type)) router.navigate('/kitchen');
}

export default function ChefMessages() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    let live = true;
    supabase.from('notifications').select('id, type, title, body, data, read_at, created_at').order('created_at', { ascending: false }).limit(60)
      .then(({ data }) => {
        if (!live) return;
        const list = (data ?? []) as Notification[];
        setItems(list.map((x) => ({ ...x, wasUnread: !x.read_at })));
        if (list.some((x) => !x.read_at)) setTimeout(() => { if (live) supabase.rpc('mark_notifications_read', { p_ids: null }).then(() => undefined); }, 900);
      })
      .then(() => { if (live) setRefreshing(false); });
    return () => { live = false; };
  }, []);
  useFocusEffect(load);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.cream }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: S.lg, paddingBottom: S.xxxl, gap: S.md }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={C.tint} />}>
      {!items ? <RowsSkeleton rows={3} /> : null}
      {items && items.length === 0 ? (
        <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, padding: S.lg, flexDirection: 'row', alignItems: 'center', gap: S.md }, CONT, SHADOW.e1]}>
          <KuttiFace state="welcome" size={52} />
          <View style={{ flex: 1, gap: 2 }}>
            <T v="title">No messages yet</T>
            <T v="caption">New subscribers, cancellations, reviews and reminders show up here.</T>
          </View>
        </View>
      ) : null}
      {items && items.length > 0 ? (
        <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, overflow: 'hidden' }, CONT, SHADOW.e1]}>
          {items.map((n, i) => (
            <Fragment key={n.id}>
              {i > 0 ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: C.separator, marginLeft: 68 }} /> : null}
              <Press onPress={() => open(n)} scaleTo={0.99} accessibilityRole="button" accessibilityLabel={`${n.wasUnread ? 'New. ' : ''}${n.title}. ${n.body}`}
                style={{ flexDirection: 'row', gap: S.md, paddingVertical: S.md, paddingRight: S.lg, paddingLeft: 10, backgroundColor: C.surface }}>
                <View style={{ width: 8, alignItems: 'center', paddingTop: 16 }}>{n.wasUnread ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.aub }} /> : null}</View>
                <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: C.aub100, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name={ICON[n.type] ?? 'bell'} size={18} color={C.tint} stroke={2.2} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', gap: S.sm, alignItems: 'baseline' }}>
                    <T v="title" style={{ flex: 1, fontSize: 16 }} numberOfLines={1}>{n.title}</T>
                    <T v="caption" style={{ fontSize: 13 }}>{when(n.created_at)}</T>
                  </View>
                  <T v="caption" numberOfLines={3} style={{ fontSize: 14, lineHeight: 19 }}>{n.body}</T>
                </View>
              </Press>
            </Fragment>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}
