// The phone's text size changed while the app runs (WORD-3): iOS lays text out at its new size with the styles it has, so what
// is drawn with the theme asks for them again, whatever is between it and the theme.
import React, { memo } from 'react';
import { Dimensions, PixelRatio, Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { ThemeProvider, useTheme } from '../ThemeContext';
import { arabicFullV2 } from '../../theme/v2';

jest.mock('../../design/DesignContext', () => ({ useDesign: () => ({ accent: 'indigo' }) }));

const size = (fontScale: number, width = 440) => {
  const window = { width, height: 956, scale: 3, fontScale };
  Dimensions.set({ window, screen: window });
};
let drawn = 0;
/** Deep in a screen: nothing above it is drawn again but the theme. */
const Deep = memo(function Deep() {
  const { palette } = useTheme();
  drawn += 1;
  return (
    <Text style={[arabicFullV2(16), { color: palette.text }]} testID="deep">
      قُلْ
    </Text>
  );
});
const padding = () => Object.assign({}, ...screen.getByTestId('deep').props.style.flat()).paddingBottom;

beforeEach(() => {
  size(1);
  drawn = 0;
});

it('[WORD-3] a larger text asked for while the app runs: what is drawn asks for its style again, and again when it is put back', async () => {
  expect([PixelRatio.get(), PixelRatio.getFontScale()]).toEqual([3, 1]);
  render(
    <ThemeProvider>
      <Deep />
    </ThemeProvider>,
  );
  await act(async () => undefined);
  expect(padding()).toBeUndefined();
  act(() => size(1.353));
  expect(padding()).toBe(0.1);
  act(() => size(1));
  expect(padding()).toBeUndefined();
});

it('[WORD-3] a change of the screen alone draws nothing again', async () => {
  render(
    <ThemeProvider>
      <Deep />
    </ThemeProvider>,
  );
  await act(async () => undefined);
  const before = drawn;
  act(() => size(1, 375));
  expect(drawn).toBe(before);
});
