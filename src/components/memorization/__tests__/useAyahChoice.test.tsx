// The classic picker on a beginner's choice (BEHAVIOUR.md BEGIN-9): MemorizationBrowser by the ayah and the short list
// show one choice, each pick in one showing in the other; a surah sharing its page marks itself alone.
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { paletteV2 } from '../../../theme/v2';
import { PICKER_SURAHS } from '../../../lib/beginner/surahs';
import { MemorizationBrowser } from '../../MemorizationBrowser';
import { ShortSurahList } from '../../beginner/ShortSurahList';
import { useAyahChoice } from '../useAyahChoice';
import { ayahCount } from '../../../lib/ayahKeys';
import type { UserPage } from '../../../types';

const mockPalette = paletteV2(false, 'indigo');
jest.mock('../../../context/ThemeContext', () => ({ useTheme: () => ({ palette: mockPalette, theme: mockPalette, isDark: false }) }));
jest.mock('@expo/vector-icons', () => {
  const { Text: T } = require('react-native');
  return { Ionicons: ({ name }: { name: string }) => <T>{name}</T> };
});
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(), impactAsync: jest.fn(), notificationAsync: jest.fn(), ImpactFeedbackStyle: {}, NotificationFeedbackType: {} }));

const page = (n: number, over: Partial<UserPage> = {}): UserPage => ({
  pageNumber: n,
  status: 'not_memorized',
  dateMemorized: null,
  weaknessRating: 4,
  lastRevisedDate: null,
  totalRevisionCount: 0,
  skipCount: 0,
  ...over,
});
const fresh = () => Array.from({ length: 604 }, (_, i) => page(i + 1));

let latest: ReturnType<typeof useAyahChoice> | null = null;

function Both({ pages }: { pages: UserPage[] }) {
  const c = useAyahChoice(pages);
  latest = c;
  const whole = new Set([...c.bySurah].filter(([s, n]) => n >= ayahCount(s)).map(([s]) => s));
  return (
    <>
      <ShortSurahList surahs={PICKER_SURAHS} chosen={whole} onToggle={c.toggleSurah} testID="short" />
      <MemorizationBrowser pages={pages} pendingChanges={new Map()} onChange={() => undefined} byAyah={c.byAyah} markMode hideMarkToggle />
    </>
  );
}

const checked = (id: string) => screen.getByTestId(id).props.accessibilityState?.checked;

describe('[BEGIN-9] the classic picker and the short list on one choice', () => {
  it('An-Nas ticked on the list shows ticked in the picker alone, not Al-Ikhlas or Al-Falaq on its page', () => {
    render(<Both pages={fresh()} />);
    fireEvent.press(screen.getByTestId('short-114'));
    expect(checked('surah-114-check')).toBe(true);
    expect([checked('surah-113-check'), checked('surah-112-check')]).toEqual([false, false]);
    // Taken off again in the picker: off on the list too.
    fireEvent.press(screen.getByTestId('surah-114-check'));
    expect(checked('short-114')).toBe(false);
    expect(latest!.chosen.size).toBe(0);
  });

  it('a surah ticked in the picker shows on the list, and off on the list shows off in the picker, back and forth', () => {
    render(<Both pages={fresh()} />);
    fireEvent.press(screen.getByTestId('surah-112-check'));
    expect(checked('short-112')).toBe(true);
    expect([checked('short-113'), checked('short-114')]).toEqual([false, false]);
    fireEvent.press(screen.getByTestId('short-112'));
    expect(checked('surah-112-check')).toBe(false);
    fireEvent.press(screen.getByTestId('short-112'));
    expect(checked('surah-112-check')).toBe(true);
  });

  it('Juz 30 in the picker ticks all eleven but Al-Fatihah, and Al-Fatihah stays as it was', () => {
    render(<Both pages={fresh()} />);
    fireEvent.press(screen.getByTestId('short-1'));
    fireEvent.press(screen.getByText('Juz'));
    fireEvent.press(screen.getByTestId('juz-30-check'));
    for (const s of PICKER_SURAHS) expect([s, checked(`short-${s}`)]).toEqual([s, true]);
    expect(checked('juz-30-check')).toBe(true);
    // Juz 30 off again: Al-Fatihah is still chosen.
    fireEvent.press(screen.getByTestId('juz-30-check'));
    expect(PICKER_SURAHS.map((s) => checked(`short-${s}`))).toEqual([true, ...Array(10).fill(false)]);
  });

  it('what the account knows starts chosen in both: An-Nas by its ayahs on the last page', () => {
    const pages = fresh();
    pages[603] = page(604, { status: 'in_progress', verses: [1, 2, 3, 4, 5, 6].map((a) => 114000 + a) });
    render(<Both pages={pages} />);
    expect([checked('short-114'), checked('surah-114-check'), checked('surah-113-check')]).toEqual([true, true, false]);
    fireEvent.press(screen.getByTestId('surah-114-check'));
    expect(latest!.choice.removed.size).toBe(6);
  });
});
