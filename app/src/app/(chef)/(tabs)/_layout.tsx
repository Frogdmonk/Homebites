// Chef tabs: Today (what to cook + deliveries) · Menu · Earnings · Kitchen (settings) — the platform's native tab bar.
import { NativeTabs } from 'expo-router/native-tabs';
import { C, F } from '@/theme/tokens';

export default function ChefTabs() {
  return (
    <NativeTabs tintColor={C.tint} iconColor={{ default: C.muted, selected: C.tint }}
      labelStyle={{ default: { fontFamily: F.bodySemi, fontSize: 11, color: C.muted }, selected: { fontFamily: F.bodyBold, fontSize: 11, color: C.tint } }}
      indicatorColor={C.aub100} rippleColor={C.aub100} labelVisibilityMode="labeled" minimizeBehavior="onScrollDown">
      <NativeTabs.Trigger name="kitchen">
        <NativeTabs.Trigger.Icon sf={{ default: 'frying.pan', selected: 'frying.pan.fill' }} md="skillet" />
        <NativeTabs.Trigger.Label>Today</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="menu">
        <NativeTabs.Trigger.Icon sf={{ default: 'menucard', selected: 'menucard.fill' }} md="restaurant_menu" />
        <NativeTabs.Trigger.Label>Menu</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="earnings">
        <NativeTabs.Trigger.Icon sf={{ default: 'indianrupeesign.circle', selected: 'indianrupeesign.circle.fill' }} md="payments" />
        <NativeTabs.Trigger.Label>Earnings</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="chef-settings">
        <NativeTabs.Trigger.Icon src={{ default: require('../../../../assets/images/tab-kutti.png'), selected: require('../../../../assets/images/tab-kutti-on.png') }} renderingMode="original" />
        <NativeTabs.Trigger.Label>Kitchen</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
