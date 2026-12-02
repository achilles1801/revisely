// The Text these screens import in React Native's place (v2/Text). In English it is React Native's Text itself, so no text of
// theirs can have moved; the screens right to left are in Text.rtl.test.
import { existsSync, readdirSync, readFileSync } from 'fs';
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
  // The Arabic text sweep, one folder a PR (Dec 2026): shared pieces.
  'components/v2/ContextMenu.tsx',
  'components/v2/Sheet.tsx',
  'components/v2/SwipeRow.tsx',
  'components/v2/ThreadRow.tsx',
  'components/ProgressBar.tsx',
  'components/plan/DayRow.tsx',
  'components/plan/ListPickerSheet.tsx',
  'components/plan/ReorderableDayList.tsx',
  'components/onboarding/ChoiceRow.tsx',
  'components/onboarding/QuestionScreen.tsx',
  'components/activity/DayBlockFrame.tsx',
  'components/activity/DayParts.tsx',
  'components/insights/InsightsV2.tsx',
];

/**
 * The rest of the sweep: one list a PR, a JSON file per area in textSweep/ (paths under src), so the sweep's PRs never
 * change the same lines.
 */
const SWEEP = join(__dirname, 'textSweep');
const SWEPT: string[] = readdirSync(SWEEP)
  .filter((f) => f.endsWith('.json'))
  .sort()
  .flatMap((f) => JSON.parse(readFileSync(join(SWEEP, f), 'utf8')) as string[]);

it('[LANG-3] each file is listed once, and is there', () => {
  const all = [...WITH_IT, ...SWEPT];
  expect(all.filter((f, i) => all.indexOf(f) !== i)).toEqual([]);
  expect(all.filter((f) => !existsSync(join(SRC, f)))).toEqual([]);
});

/** The import of v2/Text from a file anywhere under src (./Text inside v2 itself). */
const IMPORTS_IT = /import \{ Text \} from (['"])(?:\.\/|(?:\.\.\/)+(?:components\/)?v2\/|\.\/v2\/)Text\1;/;

it('[LANG-3] in English it is React Native’s own Text: the same component, so the same place', () => {
  expect(I18nManager.isRTL).toBe(false);
  expect(Text).toBe(NativeText);
  expect(textFor(false)).toBe(NativeText);
  expect(textFor(true)).not.toBe(NativeText);
});

it.each([...WITH_IT, ...SWEPT])('[LANG-3] %s has it, and React Native’s Text nowhere', (file) => {
  const code = readFileSync(join(SRC, file), 'utf8');
  expect(code).toMatch(IMPORTS_IT);
  const native = [...code.matchAll(/import \{([^}]*)\} from ['"]react-native['"];/g)].flatMap((m) => m[1].split(',').map((n) => n.trim()));
  expect(native).not.toContain('Text');
});
