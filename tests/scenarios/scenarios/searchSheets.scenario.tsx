// A list under a search box in a sheet (SHEET-4): it takes the first tap with the keyboard up, and the sheet sits above the
// keyboard so its results show. The iOS E2E app log (Dec 7 2026): in Answer first's sheet and the find sheet, whose lists shrink
// as you type, a row's first tap got the touch and never pressed (the keyboard went away; a second tap picked it); Your surahs'
// Edit had no lift, and its narrowed list shrank the sheet behind the keyboard. A real keyboard can't be had here: these check that
// what's under the search is pressed through Gesture Handler (v2/PickTap), that a press picks, and that the sheet rises.
import React from 'react';
import { DeviceEventEmitter, Dimensions, StyleSheet } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { FindSheet, type FindItem } from '../../../src/components/activity/FindSheet';
import { PickTap } from '../../../src/components/v2/PickTap';
import { KEYBOARD_TOP_GAP } from '../../../src/components/v2/Sheet';
import { EditSheet } from '../../../src/screens/activity/SurahSetsScreen';
import type { SurahSets } from '../../../src/lib/surahSets/model';

const TOP = 62;
const KEYBOARD = 335;

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }),
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('../../../src/context/ThemeContext', () => {
  const { paletteDark, v2ThemeColors } = require('../../../src/theme/v2');
  return { useTheme: () => ({ theme: v2ThemeColors(true), isDark: true, palette: paletteDark }) };
});

async function flush() {
  for (let i = 0; i < 5; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
}

function keyboard(event: 'keyboardWillShow' | 'keyboardWillHide', height: number) {
  const window = Dimensions.get('window');
  act(() => {
    DeviceEventEmitter.emit(event, {
      endCoordinates: { height, screenY: window.height - height, screenX: 0, width: window.width },
      duration: 250,
    });
  });
}

/** The testIDs of what is pressed through Gesture Handler. */
const picks = (screen: ReturnType<typeof render>) => screen.UNSAFE_getAllByType(PickTap).map((el) => el.props.testID as string);

const item = (of: 'juz' | 'surah', number: number, name: string): FindItem => ({ of, number, name, value: '9 days ago', label: name });

describe('a list under a search box (SHEET-4)', () => {
  it('[SHEET-4] the find sheet: its surahs, its juz and its extras are pressed through Gesture Handler, and a found row picks', async () => {
    const onPick = jest.fn();
    const onClose = jest.fn();
    const extra = [{ key: 'all', name: 'All of it', value: '10 h', label: 'All of it', onPress: jest.fn() }];
    const screen = render(<FindSheet visible items={[item('surah', 2, 'Al-Baqarah'), item('surah', 67, 'Al-Mulk'), item('juz', 1, 'Juz 1')]} onPick={onPick} onClose={onClose} extra={extra} />);
    await flush();
    expect(picks(screen)).toEqual(expect.arrayContaining(['find-extra-all', 'find-juz-1', 'find-surah-row-2', 'find-surah-row-67']));
    fireEvent.changeText(screen.getByTestId('find-input'), 'baq');
    expect(picks(screen)).toEqual(expect.arrayContaining(['find-surah-row-2', 'find-clear']));
    expect(screen.queryByTestId('find-surah-row-67')).toBeNull();
    fireEvent.press(screen.getByTestId('find-surah-row-2'));
    expect(onPick).toHaveBeenCalledWith({ of: 'surah', number: 2 });
    expect(onClose).toHaveBeenCalled();
  });

  it("[SHEET-4] Your surahs' Edit sits above the keyboard, and its surahs are pressed through Gesture Handler", async () => {
    const window = Dimensions.get('window');
    const onToggle = jest.fn();
    const model = { cards: [], wholeSurahs: [] } as unknown as SurahSets;
    const screen = render(<EditSheet visible picks={[]} model={model} onClose={jest.fn()} onToggle={onToggle} />);
    await flush();
    const maxHeight = () => StyleSheet.flatten(screen.getByTestId('surah-sets-edit-sheet').props.style).maxHeight;
    expect(maxHeight()).toBe(window.height * 0.9);
    keyboard('keyboardWillShow', KEYBOARD);
    // All of it above the keyboard and under the status bar: the search and what it finds stay in sight.
    expect(maxHeight()).toBe(window.height - KEYBOARD - TOP - KEYBOARD_TOP_GAP);
    fireEvent.changeText(screen.getByTestId('surah-sets-search'), 'mulk');
    expect(picks(screen)).toEqual(['surah-pick-67']);
    fireEvent.press(screen.getByTestId('surah-pick-67'));
    expect(onToggle).toHaveBeenCalledWith(67);
    keyboard('keyboardWillHide', 0);
    expect(maxHeight()).toBe(window.height * 0.9);
  });
});
