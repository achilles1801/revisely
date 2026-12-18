// Read coming back into view (BEHAVIOUR.md TAB-5). Each time Read is shown it reads its recent pages again, and until
// Dec 18 2026 that rendered every surah row in the list again: about half a second of the JavaScript thread on each tap
// of the Read tab, measured on CI's Android emulator with React's profiling renderer, while the tabs slid (Majd: "it's
// still rly slow navigating around the app especially when i click and switch through the tabs"). The real screen; a
// surah row is counted by its numbered mark.
import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react-native';

let mockFocus: (() => void) | null = null;
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@react-navigation/native', () => {
  const navigation = { navigate: jest.fn() };
  return {
    useNavigation: () => navigation,
    useScrollToTop: () => undefined,
    // Read shown again: the test calls it.
    useFocusEffect: (cb: () => void) => {
      mockFocus = cb;
    },
  };
});
jest.mock('../../../src/context/AppContext', () => ({ useApp: () => ({ user: null }) }));
jest.mock('../../../src/context/ThemeContext', () => {
  const { paletteLight, v2ThemeColors } = require('../../../src/theme/v2');
  return { useTheme: () => ({ theme: v2ThemeColors(false), isDark: false, palette: paletteLight }) };
});

let mockRecent: { pageNumber: number; lastReadAt: string }[] = [];
jest.mock('../../../src/lib/readingHistory', () => ({
  // A new list each read, as the store gives it.
  getRecentReadingPages: jest.fn(async () => mockRecent.map((e) => ({ ...e }))),
}));

const mockSurahRows = { n: 0 };
jest.mock('../../../src/components/v2/Mark', () => {
  const { View } = require('react-native');
  return {
    Mark: (props: { label?: string }) => {
      if (props.label != null) mockSurahRows.n++;
      return <View />;
    },
  };
});

afterEach(() => {
  cleanup();
  mockFocus = null;
});

it('[TAB-5] Read shown again draws its new recent page, and none of the surah rows again', async () => {
  const ReadIndexScreen = require('../../../src/screens/read/ReadIndexScreen').default;
  mockRecent = [];
  render(<ReadIndexScreen />);
  await act(async () => {});
  expect(screen.getByTestId('surah-1')).toBeTruthy();
  expect(mockSurahRows.n).toBeGreaterThan(0);

  // Read is left, a page is read in the reader, and Read is shown again.
  mockRecent = [{ pageNumber: 50, lastReadAt: new Date().toISOString() }];
  mockSurahRows.n = 0;
  await act(async () => {
    mockFocus!();
  });
  expect(screen.getByTestId('recent-50')).toBeTruthy();
  expect(mockSurahRows.n).toBe(0);

  // And again with nothing new: still none.
  await act(async () => {
    mockFocus!();
  });
  expect(mockSurahRows.n).toBe(0);
  expect(screen.getByTestId('surah-1')).toBeTruthy();
});
