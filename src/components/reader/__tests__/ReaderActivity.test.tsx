// [SESS-15] One clock on screen (Revisely Dev; Majd, Dec 7 2026: "now there's like essentially 2 timers going on"): with the
// controls put away, the sign beside the page number shows one time. With a timer, it is the timer's: the recording keeps its red
// dot and its bars, not a time of its own.
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { ReaderActivity } from '../ReaderActivity';
import { setOneClockForTests } from '../../../lib/release/oneClock';
import type { ActiveReadingTimer } from '../../../lib/readingTimer';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../../../context/ThemeContext', () => {
  const { paletteV2 } = jest.requireActual('../../../theme/v2');
  return { useTheme: () => ({ palette: paletteV2(true, 'indigo'), isDark: true }) };
});
let mockTimer: ActiveReadingTimer | null = null;
jest.mock('../../../context/ReadingTimerContext', () => ({ useReadingTimer: () => ({ timer: mockTimer }), useNow: () => Date.now() }));

const timer = (ms: number) =>
  ({ mode: 'stopwatch', targetSeconds: null, startedAt: Date.now() - ms, runningSince: null, accumulatedMs: ms, date: '2026-12-07', pagesVisited: [] }) as unknown as ActiveReadingTimer;
const recorder = { phase: 'paused' as const, baseMs: 546_000, segmentStartedAt: null };
const idle = { status: 'idle', verse: null } as never;

afterEach(() => {
  setOneClockForTests(undefined);
  mockTimer = null;
});

describe('[SESS-15] the sign beside the page with the controls put away', () => {
  it('a recording beside the timer: the timer’s time alone, the recording its dot', () => {
    setOneClockForTests(true);
    mockTimer = timer(591_000);
    render(<ReaderActivity recorder={recorder} playback={idle} onPress={jest.fn()} />);
    expect(screen.getByTestId('reader-activity-recording')).toBeTruthy();
    expect(screen.queryByTestId('reader-activity-recording-time')).toBeNull();
    expect(screen.getByText('9:51')).toBeTruthy();
    expect(screen.queryByText('9:06')).toBeNull();
  });

  it('a recording alone: its own time', () => {
    setOneClockForTests(true);
    render(<ReaderActivity recorder={recorder} playback={idle} onPress={jest.fn()} />);
    expect(screen.getByTestId('reader-activity-recording-time')).toBeTruthy();
    expect(screen.getByText('9:06')).toBeTruthy();
  });

  it('the App Store app, until it ships: both times', () => {
    setOneClockForTests(false);
    mockTimer = timer(591_000);
    render(<ReaderActivity recorder={recorder} playback={idle} onPress={jest.fn()} />);
    expect(screen.getByText('9:06')).toBeTruthy();
    expect(screen.getByText('9:51')).toBeTruthy();
  });
});
