// The Text these screens import in React Native's place (v2/Text). In English it is React Native's Text itself, so no text of
// theirs can have moved; the screens right to left are in Text.rtl.test.
import { readFileSync } from 'fs';
import { join } from 'path';
import { I18nManager, Text as NativeText } from 'react-native';
import { Text, textFor } from '../Text';

const SRC = join(__dirname, '../../..');
/** Every screen and shared piece with it. One that goes back to React Native's Text loses its place in Arabic. */
const WITH_IT = [
  'components/prayer/PrayerAlertSheet.tsx',
  'components/revo/RevoPages.tsx',
  'components/plan/Grouped.tsx',
  'components/activity/AddMemorizedSheet.tsx',
  'components/v2/ActionSheet.tsx',
  'components/revision/UndoToast.tsx',
  'components/activity/AddSheetParts.tsx',
  'components/activity/MemorizedPagePicker.tsx',
  'components/activity/MemorizedPreview.tsx',
  'screens/prayer/AthanVoiceScreen.tsx',
  'screens/prayer/PrayerNotificationsScreen.tsx',
  'screens/prayer/PrayerCalculationScreen.tsx',
];

it('[LANG-3] in English it is React Native’s own Text: the same component, so the same place', () => {
  expect(I18nManager.isRTL).toBe(false);
  expect(Text).toBe(NativeText);
  expect(textFor(false)).toBe(NativeText);
  expect(textFor(true)).not.toBe(NativeText);
});

it.each(WITH_IT)('[LANG-3] %s has it, and React Native’s Text nowhere', (file) => {
  const code = readFileSync(join(SRC, file), 'utf8');
  expect(code).toMatch(/import \{ Text \} from '(\.|\.\.\/v2|\.\.\/\.\.\/components\/v2)\/Text';/);
  const native = [...code.matchAll(/import \{([^}]*)\} from 'react-native';/g)].flatMap((m) => m[1].split(',').map((n) => n.trim()));
  expect(native).not.toContain('Text');
});
