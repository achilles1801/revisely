import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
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
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNavigation, useRoute: () => mockRoute }));
const mockApp: any = {};
jest.mock('../../../context/AppContext', () => ({ useApp: () => mockApp }));

import { touchHandlingAncestor } from '../../../../jest/scrollable';
import MemorizationScreen from '../MemorizationScreen';
import { DesignProvider } from '../../../design/DesignContext';
import { ThemeProvider } from '../../../context/ThemeContext';
import { DEFAULT_ACCENT, paletteV2 } from '../../../theme/v2';
import type { User, UserPage } from '../../../types';
import { storeAppBefore105 } from '../../../lib/release/testing';

// Written for the store app's screens before 1.0.5: they stay tested, switched off (lib/release/testing).
beforeEach(() => storeAppBefore105(true));
afterEach(() => storeAppBefore105(false));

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

describe('Memorization in the new design', () => {
  it('a top bar, how much is memorized with its bar, flat rows; no glass, no help', async () => {
    await renderScreen();
    expect(screen.getByText('Memorization')).toBeTruthy();
    expect(screen.getByText('1 of 604 pages')).toBeTruthy();
    expect(screen.getByText('0 of 30 juz · 1 of 114 surahs')).toBeTruthy();
    expect(screen.getByTestId('memorization-progress')).toBeTruthy();
    expect(screen.getByTestId('memorization-list')).toBeTruthy();
    expect(screen.queryByTestId('icon-help')).toBeNull();
    expect(touchHandlingAncestor(screen.getByTestId('memorization-v2'))).toBeNull();
    // Lenses are pills.
    expect(screen.getByTestId('pill-chapter')).toBeTruthy();
    expect(screen.getByTestId('pill-hizb')).toBeTruthy();
  });

  it('a fully memorized surah wears the "done" mark; the others their number', async () => {
    await renderScreen();
    const fatihah = screen.getByTestId('surah-1');
    const hidden = { includeHiddenElements: true };
    expect(flat(within(fatihah).getByTestId('mark-done', hidden).props.style).backgroundColor).toBe(palette.done);
    const baqarah = screen.getByTestId('surah-2');
    expect(within(baqarah).queryByTestId('mark-done', hidden)).toBeNull();
    expect(within(baqarah).getByText('2', hidden)).toBeTruthy();
    expect(within(baqarah).getByText('Al-Baqarah')).toBeTruthy();
  });

  it('opening a surah shows its pages, memorized ones filled', async () => {
    await renderScreen();
    fireEvent.press(screen.getByTestId('surah-1'));
    expect(flat(screen.getByTestId('page-chip-1').props.style).backgroundColor).toBe(palette.done);
    fireEvent.press(screen.getByTestId('surah-2'));
    expect(flat(screen.getByTestId('page-chip-2').props.style).backgroundColor).toBe(palette.fill);
  });

  it('opened from Home’s Memorized line, it is ready to edit at once', async () => {
    mockRoute.params = { edit: true };
    try {
      await renderScreen();
      expect(screen.getByTestId('surah-1-check')).toBeTruthy();
      expect(screen.getByTestId('memorization-cancel')).toBeTruthy();
      expect(screen.queryByTestId('memorization-edit')).toBeNull();
    } finally {
      mockRoute.params = undefined;
    }
  });

  // Activity's Memorized → Edit (Majd, Nov 8 2026): the editor at that entry, not at the top.
  it('opened at a day’s entry: ready to edit, its surah open and scrolled to, its pages ringed', async () => {
    mockRoute.params = { edit: true, focusPages: [2, 3] };
    const { ScrollView } = jest.requireActual('react-native');
    try {
      await renderScreen();
      expect(screen.getByTestId('memorization-cancel')).toBeTruthy();
      // Al-Baqarah (pages 2–3 of it here) is open, with the entry's pages ringed in ink.
      for (const p of [2, 3]) {
        const chip = screen.getByTestId(`page-chip-${p}`);
        expect(flat(chip.props.style)).toMatchObject({ borderWidth: 2, borderColor: palette.text });
        expect(chip.props.accessibilityLabel).toBe(`Page ${p}, in the entry you opened`);
      }
      expect(flat(screen.getByTestId('page-chip-4').props.style).borderWidth).toBeUndefined();
      // Scrolled to its row once the rows are laid out: the browser's place, then the row's in it.
      const scroll = screen.UNSAFE_getByType(ScrollView).instance as { scrollTo: jest.Mock };
      scroll.scrollTo = jest.fn();
      fireEvent(screen.getByTestId('memorization-browser'), 'layout', { nativeEvent: { layout: { x: 0, y: 120, width: 393, height: 4000 } } });
      fireEvent(screen.getByTestId('memorization-browser-list'), 'layout', { nativeEvent: { layout: { x: 0, y: 56, width: 393, height: 3900 } } });
      fireEvent(screen.getByTestId('surah-2-row'), 'layout', { nativeEvent: { layout: { x: 0, y: 60, width: 393, height: 200 } } });
      expect(scroll.scrollTo).toHaveBeenCalledWith({ y: 120 + 56 + 60 - 8, animated: true });
    } finally {
      mockRoute.params = undefined;
    }
  });

  it('edit: checkboxes, a flat bar with Cancel and Save, then a sheet to confirm', async () => {
    await renderScreen();
    expect(screen.queryByTestId('surah-1-check')).toBeNull();
    fireEvent.press(screen.getByTestId('memorization-edit'));
    // Al-Fatihah's box is checked, in the primary fill.
    const check = screen.getByTestId('surah-1-check');
    expect(check.props.accessibilityState).toMatchObject({ checked: true });
    expect(flat(check.props.style).backgroundColor).toBe(palette.primary);
    // One check per row: while marking, the mark keeps the surah's number.
    const hidden = { includeHiddenElements: true };
    expect(within(screen.getByTestId('surah-1')).queryByTestId('mark-done', hidden)).toBeNull();
    expect(within(screen.getByTestId('surah-1')).getByText('1', hidden)).toBeTruthy();
    expect(screen.getByText('No changes')).toBeTruthy();

    fireEvent.press(screen.getByTestId('surah-2'));
    fireEvent.press(screen.getByTestId('page-chip-2'));
    expect(screen.getByText('Save (1)')).toBeTruthy();
    // Al-Baqarah is now partly memorized.
    expect(screen.getByTestId('surah-2-check').props.accessibilityState).toMatchObject({ checked: 'mixed' });

    fireEvent.press(screen.getByTestId('memorization-save'));
    expect(screen.getByText('Save 1 change?')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByTestId('confirm-save'));
    });
    expect(mockApp.updatePages).toHaveBeenCalledWith(expect.any(Array), [2]);
    expect(screen.queryByTestId('memorization-save')).toBeNull();
    expect(screen.getByTestId('memorization-edit')).toBeTruthy();
  });

  it('back with unsaved marks asks first; Discard drops them', async () => {
    await renderScreen();
    fireEvent.press(screen.getByTestId('memorization-edit'));
    fireEvent.press(screen.getByTestId('surah-2'));
    fireEvent.press(screen.getByTestId('page-chip-2'));
    fireEvent.press(screen.getByTestId('back'));
    expect(mockNavigation.goBack).not.toHaveBeenCalled();
    expect(screen.getByTestId('memorization-confirm')).toBeTruthy();
    fireEvent.press(screen.getByTestId('confirm-discard'));
    expect(screen.queryByText('Save (1)')).toBeNull();
    expect(mockApp.updatePages).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('back'));
    expect(mockNavigation.goBack).toHaveBeenCalled();
  });

  it('with a custom schedule, "Schedule needs review" follows once the save sheet has gone', async () => {
    // On the test's own clock: the save sheet's close (its animation, then the modal reporting it has gone) ran on real
    // timers, and a runner that stalled inside the save's act could finish it before "not yet" was checked (CI, Nov 22).
    jest.useFakeTimers();
    mockApp.user = {
      id: 'u1',
      memorizedSurahs: [1],
      customPlan: { days: [[1]], cycleStartDate: '2026-10-01', direction: 'forward' },
    } as unknown as User;
    await renderScreen();
    fireEvent.press(screen.getByTestId('memorization-edit'));
    fireEvent.press(screen.getByTestId('surah-2'));
    fireEvent.press(screen.getByTestId('page-chip-2'));
    fireEvent.press(screen.getByTestId('memorization-save'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('confirm-save'));
    });
    expect(mockApp.saveUser).toHaveBeenCalled();
    // The save sheet is still going: the review waits for it.
    expect(screen.queryByText('Schedule needs review')).toBeNull();
    // It goes (its animation ends, then the modal reports it has gone, as iOS does), and the review follows.
    for (let i = 0; i < 3; i++) act(() => jest.advanceTimersByTime(200));
    expect(screen.getByText('Schedule needs review')).toBeTruthy();
    fireEvent.press(screen.getByTestId('review-now'));
    expect(mockNavigation.navigate).toHaveBeenCalledWith('PlanEdit');
  });
});
