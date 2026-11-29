// Runs after `npm install` (package.json "postinstall"). Safe to run any number of times.
//
// expo-router's NativeTabs gives every tab screen `pointerEvents: isFocused ? 'box-none' : 'none'`, where isFocused comes
// from a *deferred* (low-priority) render after you tap a tab. If that render is slow, interrupted or has to be retried
// (React's "error during concurrent rendering … recover by synchronously rendering" warning), the tab you just opened is
// on screen but ignores every touch: "the app froze after I tapped the tab bar".
// The native tab bar already hides inactive tabs, so blocking their touches isn't needed (expo-router's own TODO says to
// remove it: ENG-20736). We keep every tab touchable.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const file = join(dirname(fileURLToPath(import.meta.url)), '..', 'node_modules', 'expo-router', 'build', 'native-tabs', 'NativeTabsView.shared.js');
const FROM = "pointerEvents: isFocused ? 'box-none' : 'none',";
const TO = "pointerEvents: 'box-none', // patched by scripts/patch-native-tabs.mjs (inactive tabs are hidden natively)";

if (!existsSync(file)) {
  console.warn('[patch-native-tabs] expo-router not found, skipped');
} else {
  const src = readFileSync(file, 'utf8');
  if (src.includes(TO)) console.log('[patch-native-tabs] already patched');
  else if (src.includes(FROM)) { writeFileSync(file, src.replace(FROM, TO)); console.log('[patch-native-tabs] patched NativeTabs pointerEvents'); }
  else console.warn('[patch-native-tabs] pattern not found: expo-router changed. Check whether NativeTabs still blocks touches on unfocused tabs.');
}
