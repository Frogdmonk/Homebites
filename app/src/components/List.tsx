// iOS "inset grouped" lists (like Settings): a footnote header, white rounded group, rows with an icon tile,
// title / subtitle, a trailing value and chevron, hairline separators inset past the icon.
import { Children, Fragment, isValidElement } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { C, CONT, F, R, S, SHADOW } from '@/theme/tokens';
import { Icon, type IconName } from './Icon';
import { Press } from './Press';
import { T } from './ui';

export function ListSection({ header, footer, children, style }: { header?: string; footer?: string; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={[{ gap: 6 }, style]}>
      {header ? <T v="caption" style={{ marginLeft: S.lg, fontFamily: F.bodyBold }} accessibilityRole="header">{header}</T> : null}
      <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, overflow: 'hidden' }, CONT, SHADOW.e1]}>
        {rows.map((r, i) => (
          <Fragment key={r.key ?? i}>
            {i > 0 ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: C.separator, marginLeft: (r.props as { icon?: unknown }).icon ? 60 : S.lg }} /> : null}
            {r}
          </Fragment>
        ))}
      </View>
      {footer ? <T v="caption" style={{ marginHorizontal: S.lg }}>{footer}</T> : null}
    </View>
  );
}

export function ListRow({ icon, iconTint = C.tint, iconBg = C.aub100, title, subtitle, value, onPress, chevron = !!onPress, destructive, right, accessibilityLabel, children }: {
  icon?: IconName; iconTint?: string; iconBg?: string; title?: string; subtitle?: string; value?: string; onPress?: () => void;
  chevron?: boolean; destructive?: boolean; right?: React.ReactNode; accessibilityLabel?: string; children?: React.ReactNode;
}) {
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 52, paddingHorizontal: S.lg, paddingVertical: 10 }}>
      {icon ? (
        <View style={[{ width: 32, height: 32, borderRadius: 9, backgroundColor: destructive ? C.bad100 : iconBg, alignItems: 'center', justifyContent: 'center' }, CONT]}>
          <Icon name={icon} size={18} color={destructive ? C.bad : iconTint} stroke={2.2} />
        </View>
      ) : null}
      <View style={{ flex: 1, gap: 1 }}>
        {title ? <T v="callout" style={{ fontFamily: F.bodySemi, fontSize: 17 }} color={destructive ? C.bad : C.ink}>{title}</T> : null}
        {subtitle ? <T v="caption" numberOfLines={3}>{subtitle}</T> : null}
        {children}
      </View>
      {value ? <T v="callout" color={C.muted} numberOfLines={1} style={{ maxWidth: '62%' }}>{value}</T> : null}
      {right}
      {chevron ? <Icon name="chevronRight" size={15} color={C.dis} stroke={2.4} /> : null}
    </View>
  );
  if (!onPress) return body;
  return (
    <Press onPress={onPress} scaleTo={0.99} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title}
      android_ripple={{ color: C.aub100 }} style={{ backgroundColor: C.surface }}>
      {body}
    </Press>
  );
}
