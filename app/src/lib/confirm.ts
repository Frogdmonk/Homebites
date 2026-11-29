// Yes/No question in each platform's own idiom:
//  iPhone  → action sheet from the bottom (Apple's pattern for destructive choices), alert otherwise
//  Android → native alert dialog
//  web     → window.confirm (preview only)
import { ActionSheetIOS, Alert, Platform } from 'react-native';
import { haptic } from './haptics';

export function ask(title: string, message: string, yes = 'Yes', no = 'No', destructive = false): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  if (destructive) haptic.warn();
  if (Platform.OS === 'ios' && destructive) {
    return new Promise((resolve) => {
      ActionSheetIOS.showActionSheetWithOptions(
        { title, message, options: [yes, no], destructiveButtonIndex: 0, cancelButtonIndex: 1, tintColor: '#4A2545' },
        (i) => resolve(i === 0));
    });
  }
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: no, style: 'cancel', onPress: () => resolve(false) },
      { text: yes, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}

/** Information-only sheet with one button (e.g. "How refunds work"). */
export function inform(title: string, message: string, ok = 'OK'): Promise<void> {
  if (Platform.OS === 'web') { window.alert(`${title}\n\n${message}`); return Promise.resolve(); }
  return new Promise((resolve) => Alert.alert(title, message, [{ text: ok, onPress: () => resolve() }], { cancelable: true, onDismiss: () => resolve() }));
}
