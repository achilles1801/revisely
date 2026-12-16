// Revo's glow (BEHAVIOUR.md LANG-3): in English drawn exactly as it was; in Arabic its mirror. Its box is 420 points wide, so on a
// wider sheet one of its sides is on screen, and it must have faded to nothing there. In Arabic the box moved to the right while
// what it draws didn't turn, and a Pro Max showed a hard edge 20 points from the left (Nov 30 2026).
import React from 'react';
import { I18nManager, StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import Svg, { RadialGradient, Rect, Stop } from 'react-native-svg';
import { paletteV2 } from '../../../theme/v2';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
let mockDark = false;
jest.mock('../../../context/ThemeContext', () => ({
  useTheme: () => ({ palette: require('../../../theme/v2').paletteV2(mockDark, 'indigo'), isDark: mockDark }),
}));
import { RevoSheetFrame } from '../RevoSheetFrame';

const was = I18nManager.isRTL;
afterEach(() => {
  (I18nManager as { isRTL: boolean }).isRTL = was;
});

function glow(rtl: boolean, dark: boolean) {
  (I18nManager as { isRTL: boolean }).isRTL = rtl;
  mockDark = dark;
  render(
    <RevoSheetFrame visible onClose={jest.fn()} full onFullChange={jest.fn()}>
      {null}
    </RevoSheetFrame>,
  );
  const svg = screen.UNSAFE_getByType(Svg).props;
  const gradient = screen.UNSAFE_getByType(RadialGradient).props;
  const stops = screen.UNSAFE_getAllByType(Stop).map((s) => ({ at: Number(s.props.offset), opacity: Number(s.props.stopOpacity) }));
  const style = StyleSheet.flatten(svg.style) as { left?: number; right?: number };
  const pct = (v: string) => parseFloat(v) / 100;
  /** The glow's opacity at the top of its box, `x` points from the box's left. */
  const at = (x: number) => {
    const d = Math.min(1, Math.abs(x - pct(gradient.cx) * svg.width) / (pct(gradient.rx) * svg.width));
    return stops[0].opacity + (stops[1].opacity - stops[0].opacity) * d;
  };
  return { svg, gradient, stops, style, at };
}

/** The box's left and right on a sheet this wide. React Native swaps left and right right to left. */
const sides = (g: ReturnType<typeof glow>, sheet: number, rtl: boolean) => {
  const left = rtl ? sheet - (g.style.left ?? 0) - g.svg.width : g.style.left ?? 0;
  return { left, right: left + g.svg.width };
};

it.each([false, true])('[LANG-3] English (dark: %s): drawn exactly as it was', (dark) => {
  const g = glow(false, dark);
  expect(g.style).toEqual({ position: 'absolute', top: 0, left: 0 });
  expect({ w: g.svg.width, h: g.svg.height }).toEqual({ w: 420, h: 260 });
  expect({ cx: g.gradient.cx, cy: g.gradient.cy, rx: g.gradient.rx, ry: g.gradient.ry }).toEqual({ cx: '20%', cy: '0%', rx: '80%', ry: '100%' });
  const sheet = paletteV2(dark, 'indigo').revo.sheetGlow!;
  expect(g.stops).toEqual([{ at: 0, opacity: sheet.opacity }, { at: 1, opacity: 0 }]);
  expect(screen.UNSAFE_getByType(Rect).props).toMatchObject({ x: '0', y: '0', width: 420, height: 260, fill: 'url(#revoGlow)' });
});

// An SE in Display Zoom, an SE, a Pro Max, an iPad.
describe.each([320, 375, 402, 440, 1024])('[LANG-3] on a sheet %i points wide', (sheet) => {
  it.each([
    ['English', false, false],
    ['English, dark', false, true],
    ['Arabic', true, false],
    ['Arabic, dark', true, true],
  ])('%s: no edge inside the sheet', (_, rtl, dark) => {
    const g = glow(rtl, dark);
    const { left, right } = sides(g, sheet, rtl);
    // A side of the box the sheet shows has nothing left of the glow to cut.
    if (left > 0) expect(g.at(0)).toBeLessThan(0.0005);
    if (right < sheet) expect(g.at(g.svg.width)).toBeLessThan(0.0005);
  });

  it('Arabic’s is English’s mirrored, point for point', () => {
    const en = glow(false, false);
    const seen = Array.from({ length: sheet + 1 }, (_, x) => {
      const { left, right } = sides(en, sheet, false);
      return x >= left && x <= right ? en.at(x - left) : 0;
    });
    screen.unmount();
    const ar = glow(true, false);
    const mirrored = Array.from({ length: sheet + 1 }, (_, x) => {
      const { left, right } = sides(ar, sheet, true);
      return x >= left && x <= right ? ar.at(x - left) : 0;
    }).reverse();
    mirrored.forEach((o, x) => expect(o).toBeCloseTo(seen[x], 6));
  });
});
