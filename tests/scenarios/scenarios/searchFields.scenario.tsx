// A search field keeps every letter typed (SEARCH-5). On iPhone a field with a `value` lost letters typed while the results
// drew: React Native wrote its older copy of the text back over them (the E2E runs of Dec 31 2026: "ahzab" typed quickly stayed
// "a"). The overwrite is the phone's and can't be had here, so this checks what keeps it from happening, field by field: the app
// writes nothing into the field while someone types (jest/nativeField.ts refuses a field with a value), and everything that
// changes the text on purpose still shows in the field. The others: Revised elsewhere in journalDesign.scenario, Revo's Add to
// chat in revoAttach.scenario and its history in Revo.test, All activity in ActivityScreens.v2.test, the Qur'an search in
// QuranSearchScreen.test and the schedule's picker in PlanEditScreen.v2.test. React Native's own field is in useSearchText.test.
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { shownIn, typeIn, writtenIn } from '../../../jest/nativeField';
import { FindSheet, type FindItem } from '../../../src/components/activity/FindSheet';
import { AnswerFirst } from '../../../src/components/pace/AnswerFirst';
import { TranslationPicker } from '../../../src/components/verse/TranslationPicker';
import { EditSheet } from '../../../src/screens/activity/SurahSetsScreen';
import type { SurahSets } from '../../../src/lib/surahSets/model';
import type { TranslationInfo } from '../../../src/lib/translation';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }),
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('../../../src/context/ThemeContext', () => {
  const { paletteDark, v2ThemeColors } = require('../../../src/theme/v2');
  return { useTheme: () => ({ theme: v2ThemeColors(true), isDark: true, palette: paletteDark }) };
});

/** What a sheet does as it opens and closes: its turn, its animation's end. */
async function flush() {
  for (let i = 0; i < 5; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
}
async function closed(testID: string) {
  for (let i = 0; i < 100 && screen.queryByTestId(testID); i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
  }
  expect(screen.queryByTestId(testID)).toBeNull();
}

const field = (testID: string) => screen.getByTestId(testID);
/** A word, a letter at a time: after each the field holds it, and the app has written nothing. */
function typeWord(testID: string, word: string) {
  const before = writtenIn(field(testID)).length;
  for (let n = 1; n <= word.length; n++) {
    typeIn(fireEvent, field(testID), word.slice(0, n));
    expect(shownIn(field(testID))).toBe(word.slice(0, n));
  }
  expect(writtenIn(field(testID))).toHaveLength(before);
}

const surah = (number: number, name: string): FindItem => ({ of: 'surah', number, name, value: '9 days ago', label: name });

it('[SEARCH-5] the find sheet: typed, cleared, and empty when opened again', async () => {
  const sheet = (visible: boolean) => <FindSheet visible={visible} items={[surah(2, 'Al-Baqarah'), surah(67, 'Al-Mulk')]} onPick={jest.fn()} onClose={jest.fn()} />;
  const view = render(sheet(true));
  await flush();
  typeWord('find-input', 'mulk');
  expect(screen.queryByTestId('find-surah-row-2')).toBeNull();
  expect(screen.getByTestId('find-surah-row-67')).toBeTruthy();
  fireEvent.press(screen.getByTestId('find-clear'));
  expect(shownIn(field('find-input'))).toBe('');
  expect(screen.getByTestId('find-surah-row-2')).toBeTruthy();

  typeWord('find-input', 'mulk');
  view.rerender(sheet(false));
  await closed('find-input');
  view.rerender(sheet(true));
  await flush();
  expect(shownIn(field('find-input'))).toBe('');
  expect(screen.getByTestId('find-surah-row-2')).toBeTruthy();
});

it("[SEARCH-5] Your surahs' Edit: typed, in Arabic too, and its search still there when opened again", async () => {
  const model = { cards: [], wholeSurahs: [] } as unknown as SurahSets;
  const sheet = (visible: boolean) => <EditSheet visible={visible} picks={[]} model={model} onClose={jest.fn()} onToggle={jest.fn()} />;
  const view = render(sheet(true));
  await flush();
  typeWord('surah-sets-search', 'mulk');
  expect(screen.getAllByTestId(/^surah-pick-/)).toHaveLength(1);
  typeIn(fireEvent, field('surah-sets-search'), '');
  typeWord('surah-sets-search', 'الملك');
  expect(screen.getByTestId('surah-pick-67')).toBeTruthy();

  view.rerender(sheet(false));
  await closed('surah-sets-search');
  view.rerender(sheet(true));
  await flush();
  // The list is still the search's, so the field says so.
  expect(shownIn(field('surah-sets-search'))).toBe('الملك');
  expect(screen.getAllByTestId(/^surah-pick-/)).toHaveLength(1);
});

it('[SEARCH-5] Answer first: typed, and empty when opened again', async () => {
  const revised = [[582, 583], [600]].map((pages, i) => ({ id: `r${i}`, day: '2026-12-05', countsFor: '2026-12-05', pages, skipped: [], assigned: pages, minutes: 10, occurredAt: null }));
  const data = {
    sources: { revised, read: [], memorized: [], sessions: [] },
    today: '2026-12-06',
    from: '2026-09-01',
    memorized: Array.from({ length: 23 }, (_, i) => 582 + i),
    plan: null,
    uid: null,
  } as unknown as React.ComponentProps<typeof AnswerFirst>;
  const view = render(<AnswerFirst {...data} finding />);
  await flush();
  const all = screen.getAllByTestId(/^pace-answer-row-surah-/).length;
  typeWord('pace-answer-search', 'naba');
  expect(screen.getAllByTestId(/^pace-answer-row-surah-/).length).toBeLessThan(all);
  view.rerender(<AnswerFirst {...data} />);
  await closed('pace-answer-search');
  view.rerender(<AnswerFirst {...data} finding />);
  await flush();
  expect(shownIn(field('pace-answer-search'))).toBe('');
  expect(screen.getAllByTestId(/^pace-answer-row-surah-/)).toHaveLength(all);
});

it('[SEARCH-5] the translation picker: typed, corrected by the keyboard, and cleared', async () => {
  const translations = [
    { id: 'qe.french_rashid', name: 'Rashid Maash', language: 'fr', credit: '' },
    { id: 'qe.urdu_junagarhi', name: 'Muhammad Junagarhi', language: 'ur', credit: '' },
  ] as unknown as TranslationInfo[];
  render(<TranslationPicker translations={translations} chosenId="qe.french_rashid" onChoose={jest.fn()} accountId="account-a" />);
  await flush();
  typeWord('translation-search', 'junagarhy');
  typeIn(fireEvent, field('translation-search'), 'junagarhi');
  expect(shownIn(field('translation-search'))).toBe('junagarhi');
  expect(screen.getByTestId('translation-row-qe.urdu_junagarhi')).toBeTruthy();
  expect(screen.queryByTestId('translation-row-qe.french_rashid')).toBeNull();
  expect(writtenIn(field('translation-search'))).toHaveLength(0);
  fireEvent.press(screen.getByTestId('translation-search-clear'));
  expect(shownIn(field('translation-search'))).toBe('');
  expect(screen.getByTestId('translation-row-qe.french_rashid')).toBeTruthy();
});
