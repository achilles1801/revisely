// A sheet with a text field over the keyboard (SHEET-2): it fits above the keyboard and under the
// status bar, so its header (Cancel, Add) stays on screen, and its content shrinks instead (a long
// note scrolls inside its field). Found by a 20-times run of the Note sheet on a CI iOS Simulator
// (Nov 26 2026, run 45757305984): with the note typed again each time, the tenth opening put Cancel
// and Add under the clock (Cancel at y 40–61 of 874), where Maestro's tap never reached the app.
// And it sits on the keys, with nothing of the screen between them: Majd's Timer sheet (Dec 7 2026, "clicking notes opens up some
// weird ui bug") had a see-through bar with a floating Done over the page, and the journal showing between the sheet and the keys.
import React from 'react';
import { Animated, DeviceEventEmitter, Dimensions, StyleSheet } from 'react-native';
import { act, render } from '@testing-library/react-native';
import fc from 'fast-check';
import { AddNoteSheet } from '../../../src/components/activity/AddNoteSheet';
import { TimedSittingSheet } from '../../../src/components/activity/TimedSittingSheet';
import { layoutV2, paletteDark } from '../../../src/theme/v2';
import { KEYBOARD_TOP_GAP, sheetMaxHeight } from '../../../src/components/v2/Sheet';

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
jest.mock('../../../src/lib/offline/queue', () => ({ queueChange: jest.fn(async () => undefined), currentAccount: () => null }));
jest.mock('../../../src/services/firestoreService', () => ({
  getActivityItemsForDay: jest.fn(async () => ({
    revisions: [{ id: 'rev', day: '2026-11-03', countsFor: '2026-11-03' }],
    memorized: [],
    reads: [],
  })),
}));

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

const maxHeightOf = (screen: ReturnType<typeof render>) => StyleSheet.flatten(screen.getByTestId('add-note-sheet').props.style).maxHeight;

describe('a sheet over the keyboard (SHEET-2)', () => {
  it('[SHEET-2] the Note sheet fits above the keyboard and under the status bar, and its note field shrinks to scroll', async () => {
    const window = Dimensions.get('window');
    const screen = render(<AddNoteSheet visible onClose={jest.fn()} day="2026-11-03" />);
    await flush();
    expect(maxHeightOf(screen)).toBe(window.height * 0.9);

    keyboard('keyboardWillShow', KEYBOARD);
    // The sheet's top stays below the status bar: everything it can hold is above the keyboard.
    expect(maxHeightOf(screen)).toBe(window.height - KEYBOARD - TOP - KEYBOARD_TOP_GAP);
    expect(maxHeightOf(screen) + KEYBOARD + TOP).toBeLessThanOrEqual(window.height);
    // A long note scrolls inside its field rather than growing the sheet past that.
    expect(StyleSheet.flatten(screen.getByTestId('add-note-text').props.style).flexShrink).toBe(1);

    keyboard('keyboardWillHide', 0);
    expect(maxHeightOf(screen)).toBe(window.height * 0.9);
  });

  it('[SHEET-2] the keyboard coming up as a sheet opens never leaves it at the start of its slide, under the keys', async () => {
    // #1440's and #1466's iOS E2E, 05-daily-log (Dec 16 2026, 3 openings in about 20): the Note sheet's second opening stayed
    // 0.6 of the screen down (y 857 of 874, its container rightly above the keys), the day dimmed and the typed note out of
    // sight with its Add. The keyboard resizes the sheet as it slides in, and on iOS a view whose size changes takes its
    // transform again from its props. E2E logs showed the keyboard's render landing after the native slide had ended and
    // before JS heard so (its value still 0), so the resize put the view back at the start; 5 of 24 runs failed that way, none
    // of 24 that slid on JS. A sheet with a text field slides on the JS thread, so its props always hold where it is: every slide
    // it makes, in and out, again and again.
    const window = Dimensions.get('window');
    const timing = jest.spyOn(Animated, 'timing');
    const slides = () =>
      timing.mock.calls
        .map(([, config]) => config as Animated.TimingAnimationConfig)
        .filter((config) => config.duration === 260 || config.duration === 180);
    try {
      const onClose = jest.fn();
      const screen = render(<AddNoteSheet visible onClose={onClose} day="2026-11-03" />);
      await flush();
      // The keyboard comes up under the opening sheet and the predictive bar moves its top: each resizes it.
      keyboard('keyboardWillShow', KEYBOARD);
      act(() => {
        DeviceEventEmitter.emit('keyboardWillChangeFrame', { endCoordinates: { height: KEYBOARD + 44, screenY: window.height - KEYBOARD - 44, screenX: 0, width: window.width }, duration: 250 });
      });
      expect(StyleSheet.flatten(screen.getByTestId('add-note-sheet').props.style).maxHeight).toBe(window.height - KEYBOARD - 44 - TOP - KEYBOARD_TOP_GAP);
      // Closed and opened again, as the flow's second note.
      keyboard('keyboardWillHide', 0);
      screen.rerender(<AddNoteSheet visible={false} onClose={onClose} day="2026-11-03" noteCount={1} />);
      await flush();
      screen.rerender(<AddNoteSheet visible onClose={onClose} day="2026-11-03" noteCount={1} />);
      await flush();
      keyboard('keyboardWillShow', KEYBOARD);

      // In, out and in again: never on the native driver.
      expect(slides().map((config) => config.toValue)).toEqual([1, 0, 1]);
      expect(slides().map((config) => config.useNativeDriver)).toEqual([false, false, false]);
    } finally {
      timing.mockRestore();
    }
  });

  it('[SHEET-2] for any window, keyboard and status bar, a sheet over the keyboard never reaches under the status bar', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 480, max: 1400 }),
        fc.integer({ min: 1, max: 700 }),
        fc.integer({ min: 0, max: 70 }),
        (windowHeight, keyboardHeight, top) => {
          // A keyboard and status bar that leave room at all.
          fc.pre(keyboardHeight + top + KEYBOARD_TOP_GAP <= windowHeight);
          const most = sheetMaxHeight(windowHeight, keyboardHeight, top);
          expect(most).toBeGreaterThanOrEqual(0);
          expect(most).toBeLessThanOrEqual(windowHeight * 0.9);
          expect(most + keyboardHeight + top).toBeLessThanOrEqual(windowHeight);
        },
      ),
    );
    // No keyboard: 90% of the window, as before.
    expect(sheetMaxHeight(874, 0, TOP)).toBe(874 * 0.9);
  });

  it('[SHEET-2] the Timer sheet sits on the keyboard: no bar of React Native’s over the page, its colour behind the keys, no room for the home indicator', async () => {
    const sitting = { id: 't1', from: Date.UTC(2026, 11, 7, 6, 45), to: Date.UTC(2026, 11, 7, 7, 1), minutes: 15, added: 15 };
    const screen = render(<TimedSittingSheet sitting={sitting} onClose={jest.fn()} onSave={jest.fn()} onDelete={jest.fn()} />);
    await flush();
    // A number pad with a return key gets React Native's own bar with a Done, see-through on iOS 26, between the sheet and the keys.
    expect(screen.getByTestId('timed-sitting-minutes').props.returnKeyType).toBeUndefined();
    expect(screen.queryByTestId('timed-sitting-sheet-under-keyboard')).toBeNull();
    expect(StyleSheet.flatten(screen.getByTestId('timed-sitting-sheet').props.style).paddingBottom).toBe(34);

    keyboard('keyboardWillShow', KEYBOARD);
    // The sheet's colour runs down behind the keyboard, so nothing of the journal shows between them or round its corners.
    const under = StyleSheet.flatten(screen.getByTestId('timed-sitting-sheet-under-keyboard').props.style);
    expect(under).toMatchObject({ position: 'absolute', top: '100%', left: 0, right: 0, backgroundColor: paletteDark.sheet });
    expect(under.height).toBeGreaterThanOrEqual(KEYBOARD);
    // The home indicator is under the keys: the sheet keeps only its gutter at its foot.
    expect(StyleSheet.flatten(screen.getByTestId('timed-sitting-sheet').props.style).paddingBottom).toBe(layoutV2.gutter);

    keyboard('keyboardWillHide', 0);
    expect(screen.queryByTestId('timed-sitting-sheet-under-keyboard')).toBeNull();
  });

  it('[SHEET-3] the Timer sheet scrolls, so on an SE at the largest text its Delete is never under the keys', async () => {
    // Majd's 15-minute timer on CI's SE at Dynamic Type's largest (run 47773071741): "Delete this timer" lay under the number pad.
    const sitting = { id: 't1', from: Date.UTC(2026, 11, 7, 6, 45), to: Date.UTC(2026, 11, 7, 7, 1), minutes: 15, added: 15 };
    const screen = render(<TimedSittingSheet sitting={sitting} onClose={jest.fn()} onSave={jest.fn()} onDelete={jest.fn()} />);
    await flush();
    let node = screen.getByTestId('timed-sitting-delete').parent;
    let scrolls = false;
    for (; node && !scrolls; node = node.parent) scrolls = node.props?.keyboardShouldPersistTaps === 'handled' && node.props?.bounces === false;
    expect(scrolls).toBe(true);
    // Its lines stop growing at 1.4 times, as a sheet's rows do.
    expect(screen.getByText('Delete this timer').props.maxFontSizeMultiplier).toBe(1.4);
  });
});
