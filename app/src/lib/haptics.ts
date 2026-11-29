// Haptic feedback (iOS Taptic Engine / Android vibration). Never throws: if the phone or Expo Go
// can't do haptics, the app simply stays silent.
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const safe = (fn: () => Promise<void>) => {
  if (Platform.OS === 'web') return;
  try { fn().catch(() => undefined); } catch { /* not available */ }
};

export const haptic = {
  /** light tap: buttons, Kutti tickle */
  tap: () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** a value changed: stepper, segmented control, stars */
  select: () => safe(() => Haptics.selectionAsync()),
  /** something good finished: order confirmed, saved */
  success: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warn: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  error: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
};
