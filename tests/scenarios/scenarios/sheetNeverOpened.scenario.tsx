// A sheet never opened costs nothing (BEHAVIOUR.md SHEET-5). A screen holds a sheet for everything it can open:
// Settings about twenty on every one of its pages. Until Dec 19 2026 each closed sheet still made its modal's turn, its
// drag gesture, its shared values and animated styles when the screen was pushed (about 3 ms each on an Android phone,
// 80 to 130 ms of a tap on a Settings row on CI's emulator; Majd: "clicking things other than the tabs for example
// anything in the activity page or even settings is still slow and laggy"). Now its insides are made the first time
// it is shown, and from then on it is the sheet it always was.
import React from 'react';
import { Text } from 'react-native';
import { act, render, waitFor } from '@testing-library/react-native';
import { Gesture } from 'react-native-gesture-handler';
import { Sheet } from '../../../src/components/v2/Sheet';
import { modalShowing, resetModalTurnsForTests } from '../../../src/components/v2/modalTurn';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }),
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('../../../src/context/ThemeContext', () => {
  const { paletteDark, v2ThemeColors } = require('../../../src/theme/v2');
  return { useTheme: () => ({ theme: v2ThemeColors(true), isDark: true, palette: paletteDark }) };
});

let bodies = 0;
function Body({ name }: { name: string }) {
  bodies++;
  return <Text>{`Body ${name}`}</Text>;
}

const NAMES = Array.from({ length: 20 }, (_, i) => `s${i}`);
function Screen({ open, onHidden }: { open: string | null; onHidden?: (name: string) => void }) {
  return (
    <>
      <Text>The screen</Text>
      {NAMES.map((name) => (
        <Sheet key={name} visible={open === name} onClose={() => undefined} onHidden={() => onHidden?.(name)} title={`Sheet ${name}`} testID={name}>
          <Body name={name} />
        </Sheet>
      ))}
    </>
  );
}

beforeEach(() => {
  bodies = 0;
  resetModalTurnsForTests();
});

describe('a sheet never opened (SHEET-5)', () => {
  it('[SHEET-5] twenty closed sheets make nothing; the one opened is made then, shows, closes and opens again as before', async () => {
    const pan = jest.spyOn(Gesture, 'Pan');
    const hidden: string[] = [];
    const screen = render(<Screen open={null} onHidden={(n) => hidden.push(n)} />);
    await act(async () => {});
    // Nothing of any sheet: no gesture made, no body rendered, no modal taking a turn.
    expect(pan).not.toHaveBeenCalled();
    expect(bodies).toBe(0);
    expect(modalShowing()).toBe(false);
    expect(screen.toJSON()).toMatchObject({ type: 'Text' });

    // Rendering the screen again (anything it holds changed) still makes nothing.
    screen.rerender(<Screen open={null} onHidden={(n) => hidden.push(n)} />);
    expect(pan).not.toHaveBeenCalled();

    // Opened: that one sheet is made, and only that one.
    screen.rerender(<Screen open="s7" onHidden={(n) => hidden.push(n)} />);
    await waitFor(() => expect(screen.queryByText('Body s7')).not.toBeNull());
    expect(screen.queryByText('Sheet s7')).not.toBeNull();
    expect(pan).toHaveBeenCalled();
    expect(screen.queryByText('Body s3')).toBeNull();
    expect(modalShowing()).toBe(true);

    // Closed: it slides away, reports it has gone, and gives its turn back.
    screen.rerender(<Screen open={null} onHidden={(n) => hidden.push(n)} />);
    await waitFor(() => expect(hidden).toEqual(['s7']), { timeout: 4000 });
    expect(screen.queryByText('Body s7')).toBeNull();
    await waitFor(() => expect(modalShowing()).toBe(false), { timeout: 4000 });

    // Another opens after it, then the first again: each as before, the first with the insides it already has.
    screen.rerender(<Screen open="s3" onHidden={(n) => hidden.push(n)} />);
    await waitFor(() => expect(screen.queryByText('Body s3')).not.toBeNull());
    screen.rerender(<Screen open="s7" onHidden={(n) => hidden.push(n)} />);
    await waitFor(() => expect(screen.queryByText('Body s7')).not.toBeNull(), { timeout: 4000 });
    expect(screen.queryByText('Body s3')).toBeNull();
    pan.mockRestore();
    screen.unmount();
  });

  it('[SHEET-5] a sheet that starts open is made at once', async () => {
    const screen = render(<Screen open="s0" />);
    await waitFor(() => expect(screen.queryByText('Body s0')).not.toBeNull());
    expect(bodies).toBeGreaterThan(0);
    screen.unmount();
  });
});
