import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: ({ name, color }: { name: string; color: string }) => <Text testID={`icon-${name}`}>{color}</Text> };
});
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined),
  selectionAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'l', Medium: 'm', Heavy: 'h' },
  NotificationFeedbackType: { Success: 's', Warning: 'w' },
}));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
const mockNavigation = { navigate: jest.fn(), goBack: jest.fn() };
const mockRoute: { params?: { edit?: boolean; focusPages?: number[] } } = {};
jest.mock('@react-navigation/native', () => {
  const mockReact = jest.requireActual('react');
  return { useNavigation: () => mockNavigation, useRoute: () => mockRoute, useFocusEffect: (cb: () => void | (() => void)) => mockReact.useEffect(cb, [cb]) };
});
const mockApp: any = {};
jest.mock('../../../context/AppContext', () => ({ useApp: () => mockApp }));

import MemorizationScreen from '../MemorizationScreen';
import { DesignProvider } from '../../../design/DesignContext';
import { ThemeProvider } from '../../../context/ThemeContext';
import { DEFAULT_ACCENT, paletteV2 } from '../../../theme/v2';
import type { User, UserPage } from '../../../types';


// Saving newly memorized pages asks "When did you memorize these?": the tests answer Before (no log).
beforeEach(() => {
  jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    const before = buttons?.find((b) => b.text === "Before (don't log)");
    before?.onPress?.();
  });
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const palette = paletteV2(false, DEFAULT_ACCENT);
const flat = (style: unknown) => Object.assign({}, ...[style].flat(5).filter(Boolean));

const v2 = (ui: React.ReactElement) => (
  <DesignProvider initial={{}}>
    <ThemeProvider>{ui}</ThemeProvider>
  </DesignProvider>
);

const page = (pageNumber: number, memorized: boolean): UserPage => ({
  pageNumber,
  status: memorized ? 'memorized' : 'not_memorized',
  dateMemorized: memorized ? '2025-01-01T00:00:00.000Z' : null,
  weaknessRating: 4,
  lastRevisedDate: null,
  totalRevisionCount: 0,
  skipCount: 0,
});

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@revisely_theme_v2', 'light');
  mockApp.user = { id: 'u1', memorizedSurahs: [1], customPlan: null } as unknown as User;
  // Al-Fatihah (page 1) memorized, Al-Baqarah's first page (2) not.
  mockApp.pages = [page(1, true), page(2, false), page(3, false)];
  mockApp.updatePages = jest.fn(async () => undefined);
  mockApp.saveUser = jest.fn(async () => undefined);
});

async function renderScreen() {
  render(v2(<MemorizationScreen />));
  await act(async () => {});
}

// Memorization opens Memorized pages (MEM-9; released with 1.0.5): the Settings-style editor, by the ayah (MEM-13). The screen
// before it is never shown. Its list and rows: tests/scenarios/scenarios/memorizedPages.scenario.
describe('[MEM-9] Memorized pages', () => {
  it('Memorization opens the editor, ready to edit: how much is memorized, then the list; no bar until something changes', async () => {
    await renderScreen();
    expect(screen.getByTestId('memorized-summary')).toBeTruthy();
    expect(screen.getByTestId('memorized-list')).toBeTruthy();
    expect(screen.queryByTestId('memorization-edit')).toBeNull();
    expect(screen.queryByTestId('memorized-save')).toBeNull();
  });

  it('opened at a day’s entry: its surah open, the entry’s pages ringed', async () => {
    mockRoute.params = { focusPages: [2, 3] };
    try {
      await renderScreen();
      expect(screen.getByTestId('memorized-group-surah-2')).toBeTruthy();
      for (const p of [2, 3]) expect(flat(screen.getByTestId(`memorized-page-2-${p}`).props.style)).toMatchObject({ borderWidth: 2, borderColor: palette.text });
      expect(flat(screen.getByTestId('memorized-page-2-4').props.style).borderWidth).not.toBe(2);
    } finally {
      mockRoute.params = undefined;
    }
  });

  it('back with unsaved marks asks first; Discard drops them and goes back', async () => {
    mockRoute.params = { focusPages: [2] };
    try {
      await renderScreen();
      fireEvent.press(screen.getByTestId('memorized-page-2-2'));
      expect(screen.getByTestId('memorized-save')).toBeTruthy();
      // Back from the surah's page: the list first, then leaving asks.
      fireEvent.press(screen.getByTestId('back'));
      expect(screen.getByTestId('memorized-list')).toBeTruthy();
      fireEvent.press(screen.getByTestId('back'));
      expect(mockNavigation.goBack).not.toHaveBeenCalled();
      expect(screen.getByTestId('memorized-leave')).toBeTruthy();
      fireEvent.press(screen.getByTestId('memorized-leave-discard'));
      expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId('memorized-save')).toBeNull();
      expect(mockApp.updatePages).not.toHaveBeenCalled();
    } finally {
      mockRoute.params = undefined;
    }
  });

  it('with a custom schedule, "Schedule needs review" follows a save', async () => {
    mockApp.user = {
      id: 'u1',
      memorizedSurahs: [1],
      customPlan: { days: [[1]], cycleStartDate: '2026-10-01', direction: 'forward' },
    } as unknown as User;
    mockRoute.params = { focusPages: [2] };
    try {
      await renderScreen();
      fireEvent.press(screen.getByTestId('memorized-page-2-2'));
      await act(async () => {
        fireEvent.press(screen.getByTestId('memorized-save'));
      });
      expect(mockApp.updatePages).toHaveBeenCalled();
      expect(await screen.findByText('Schedule needs review')).toBeTruthy();
    } finally {
      mockRoute.params = undefined;
    }
  });
});
