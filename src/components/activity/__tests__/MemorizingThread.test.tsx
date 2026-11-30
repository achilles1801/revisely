// The timeline's line as it draws itself (BEHAVIOUR.md MEM-14, Revisely Dev): up to today once, from the bottom; with Reduce Motion,
// there at once, even when that is known only after it began.
import React from 'react';
import { AccessibilityInfo, Animated } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
jest.mock('../../../context/ThemeContext', () => {
  const { paletteV2 } = require('../../../theme/v2');
  return { useTheme: () => ({ palette: paletteV2(true, 'crimson'), theme: {}, isDark: true }) };
});
import { MemorizingThread } from '../MemorizingThread';

const PARTS = [{ key: 'a', kind: 'whole' as const, path: 'M13 0 L13 100' }];
const HIDDEN = { includeHiddenElements: true } as const;
/** How far down its window still is: the line's height, not drawn; 0, all of it. */
const down = () => {
  const [win] = (screen.getByTestId('memorizing-thread', HIDDEN) as any).findAll((n: any) => typeof n.type === 'string' && n.props.style && JSON.stringify(n.props.style).includes('translateY'));
  return Object.assign({}, ...[win.props.style].flat(9)).transform[0].translateY as number;
};
let answer: (on: boolean) => void = () => undefined;
beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockImplementation(() => new Promise((r) => (answer = r)));
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('[MEM-14] nothing until it is laid out; then it comes up from the bottom, once', async () => {
  const timing = jest.spyOn(Animated, 'timing');
  const { rerender } = render(<MemorizingThread parts={[]} height={0} />);
  expect(screen.queryByTestId('memorizing-thread', HIDDEN)).toBeNull();
  rerender(<MemorizingThread parts={PARTS} height={300} />);
  expect(down()).toBe(300);
  expect(timing).toHaveBeenCalledTimes(1);
  await act(async () => answer(false));
  // More of it shown: it doesn't draw itself again.
  rerender(<MemorizingThread parts={[...PARTS, { key: 'b', kind: 'loose', path: 'M13 100 L13 200' }]} height={500} />);
  expect(timing).toHaveBeenCalledTimes(1);
});

it('[MEM-14] with Reduce Motion it is there at once, whenever that is known', async () => {
  // The value is the native driver's by then, so what it is told is read, not what is rendered.
  const stop = jest.spyOn(Animated.Value.prototype, 'stopAnimation');
  const set = jest.spyOn(Animated.Value.prototype, 'setValue');
  render(<MemorizingThread parts={PARTS} height={300} />);
  expect(down()).toBe(300);
  expect(set).not.toHaveBeenCalledWith(0);
  await act(async () => answer(true));
  expect(stop).toHaveBeenCalled();
  expect(set).toHaveBeenLastCalledWith(0);
});
