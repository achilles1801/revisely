// The clock on the page (SESS-16): what was counted, quiet while it counts, ❚❚ while paused, a tap to pause and go on; and Testing's One
// clock turning Count my time on until it is turned off.
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ClockChip } from '../ClockChip';
import { setClockForTests } from '../../../lib/release/clockOnPage';
import { counting } from '../../../lib/release/countTime';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../../../context/ReadingTimerContext', () => ({ useNow: () => 0 }));
jest.mock('../../../context/ThemeContext', () => {
  const { paletteLight, v2ThemeColors } = require('../../../theme/v2');
  return { useTheme: () => ({ theme: v2ThemeColors(false), isDark: false, palette: paletteLight }) };
});
jest.mock('../../../lib/variant', () => ({ ...jest.requireActual('../../../lib/variant'), isDevVariant: () => true }));

afterEach(() => setClockForTests(undefined));

describe('[SESS-16] the clock on the page', () => {
  it('says what was counted; a tap pauses it, and paused it says so', () => {
    const toggle = jest.fn();
    const { rerender } = render(<ClockChip clock={{ ms: () => 252_000, paused: false, toggle }} />);
    expect(screen.getByTestId('clock-chip-clock').props.children).toBe('4:12');
    expect(screen.getByTestId('clock-chip-running').props.accessibilityLabel).toBe('Your time, 4:12, counting. Double-tap to pause');
    fireEvent.press(screen.getByTestId('clock-chip-running'));
    expect(toggle).toHaveBeenCalledTimes(1);
    rerender(<ClockChip clock={{ ms: () => 252_000, paused: true, toggle }} />);
    expect(screen.getByTestId('clock-chip-paused').props.accessibilityLabel).toBe('Your time, 4:12, paused. Double-tap to go on');
  });

  it('caps its text where the timer’s does, so it fits the controls at the largest text', () => {
    render(<ClockChip clock={{ ms: () => 3_725_000, paused: false, toggle: jest.fn() }} />);
    const clock = screen.getByTestId('clock-chip-clock');
    expect(clock.props.children).toBe('1:02:05');
    expect(clock.props.maxFontSizeMultiplier).toBe(1.2);
  });

  it('One clock: Count my time is on until it is turned off; Current, as before', () => {
    setClockForTests('clock');
    expect([counting({}), counting({ countTime: true }), counting({ countTime: false })]).toEqual(['on', 'on', 'off']);
    setClockForTests('current');
    expect([counting({}), counting({ countTime: true }), counting({ countTime: false })]).toEqual(['off', 'on', 'off']);
  });
});
