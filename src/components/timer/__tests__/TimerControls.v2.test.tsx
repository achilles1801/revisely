import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { formatStopwatch, type ActiveReadingTimer } from '../../../lib/readingTimer';

jest.mock('@expo/vector-icons', () => {
  const { Text: T } = require('react-native');
  return { Ionicons: ({ name, color }: { name: string; color?: string }) => <T testID={`icon-${name}`} style={{ color }} /> };
});
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined),
  selectionAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'l', Medium: 'm', Heavy: 'h' },
  NotificationFeedbackType: { Success: 's', Warning: 'w' },
}));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
// Any glass card the controls render shows up as this.
jest.mock('../../../navigation/navigationRef', () => ({ navigateToActivityDay: jest.fn() }));
let mockDev = false;
jest.mock('../../../lib/variant', () => ({ ...jest.requireActual('../../../lib/variant'), isDevVariant: () => mockDev }));

const mockTimer: { timer: ActiveReadingTimer | null } = { timer: null };
const mockActions = {
  start: jest.fn(),
  pause: jest.fn(),
  resume: jest.fn(),
  finish: jest.fn(async () => true),
  discard: jest.fn(),
};
jest.mock('../../../context/ReadingTimerContext', () => ({
  useReadingTimer: () => ({
    timer: mockTimer.timer,
    ...mockActions,
    notePage: jest.fn(),
    noteRevisedPages: jest.fn(),
  }),
  useNow: () => 1_000_000 + 65_000,
}));

import * as Haptics from 'expo-haptics';
import { DesignProvider } from '../../../design/DesignContext';
import { ThemeProvider } from '../../../context/ThemeContext';
import { lengthLabel, parseMinutes, stepLength, TimerControls } from '../TimerControls';
import { TimerChip } from '../TimerChip';
import { paletteV2, DEFAULT_ACCENT } from '../../../theme/v2';

// The new design starts on Indigo (no account here to say otherwise).
const palette = paletteV2(false, DEFAULT_ACCENT);

const v2 = (ui: React.ReactElement) =>
  render(
    <DesignProvider initial={{}}>
      <ThemeProvider>{ui}</ThemeProvider>
    </DesignProvider>,
  );

const flat = (style: unknown) => Object.assign({}, ...[style].flat(5).filter(Boolean));

const running = (over: Partial<ActiveReadingTimer> = {}): ActiveReadingTimer => ({
  mode: 'stopwatch',
  targetSeconds: null,
  startedAt: 1_000_000,
  runningSince: 1_000_000,
  accumulatedMs: 0,
  date: '2026-10-26',
  pagesVisited: [],
  ...over,
});

beforeEach(async () => {
  jest.clearAllMocks();
  mockTimer.timer = null;
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@revisely_theme_v2', 'light');
});

describe('<TimerControls /> in the new design', () => {
  it('idle: Stopwatch and Timer as pills, Start a solid pill in the primary colour, no glass', async () => {
    v2(<TimerControls onClose={jest.fn()} />);
    await act(async () => {});
    expect(screen.getByTestId('timer-controls-v2')).toBeTruthy();
    expect(screen.getByTestId('pill-stopwatch')).toBeTruthy();
    expect(screen.getByTestId('pill-timer')).toBeTruthy();
    // The clock in ink.
    expect(screen.getByTestId('timer-clock').props.children).toBe(formatStopwatch(0));
    expect(flat(screen.getByTestId('timer-clock').props.style).color).toBe(palette.text);
    const start = screen.getByTestId('timer-start');
    expect(flat(start.props.style).backgroundColor).toBe(palette.primary);
    fireEvent.press(screen.getByLabelText('Start timer'));
    expect(mockActions.start).toHaveBeenCalledWith('stopwatch', null);
  });

  it('small: the kind, the clock and one line under it, and Start; nothing else', async () => {
    v2(<TimerControls onClose={jest.fn()} />);
    await act(async () => {});
    expect(screen.getByTestId('timer-caption').props.children).toBe('Runs until you end it');
    // Light and large, but not the old 54pt in a 220pt ring.
    const clock = flat(screen.getByTestId('timer-clock').props.style);
    expect(clock.fontWeight).toBe('200');
    // Large and light: the one big thing on the card.
    expect(clock.fontSize).toBeLessThanOrEqual(64);
    expect(clock.fontWeight).toBe('200');
    expect(screen.queryByTestId('timer-ring')).toBeNull();
    expect(screen.queryByTestId('timer-setup')).toBeNull();
    expect(screen.queryByText(/Sessions are saved to Activity/)).toBeNull();
  });

  it('a timer: one row with the length (− and +) and the direction; Start passes them on', async () => {
    v2(<TimerControls onClose={jest.fn()} />);
    await act(async () => {});
    fireEvent.press(screen.getByTestId('pill-timer'));
    expect(screen.getByTestId('timer-setup')).toBeTruthy();
    // 30 minutes to begin with, counting down.
    expect(screen.getByTestId('timer-minutes').props.children).toBe('30 min');
    expect(screen.getByTestId('timer-clock').props.children).toBe('30:00');
    expect(screen.getByTestId('timer-caption').props.children).toBe('Ends by itself and is saved');
    expect(flat(screen.getByTestId('timer-plus').props.style).borderColor).toBe(palette.outline);
    for (let i = 0; i < 6; i++) fireEvent.press(screen.getByLabelText('Longer'));
    expect(screen.getByTestId('timer-minutes').props.children).toBe('1 h');
    fireEvent.press(screen.getByLabelText('Longer'));
    expect(screen.getByTestId('timer-minutes').props.children).toBe('1 h 15 min');
    fireEvent.press(screen.getByLabelText('Shorter'));
    fireEvent.press(screen.getByLabelText('Shorter'));
    expect(screen.getByTestId('timer-minutes').props.children).toBe('55 min');
    fireEvent.press(screen.getByTestId('pill-countUp'));
    fireEvent.press(screen.getByLabelText('Start timer'));
    expect(mockActions.start).toHaveBeenCalledWith('countUp', 55 * 60);
  });

  it('a timer’s length can be typed: tap the clock (or the length), type the minutes, Set', async () => {
    v2(<TimerControls onClose={jest.fn()} />);
    await act(async () => {});
    fireEvent.press(screen.getByTestId('pill-timer'));
    fireEvent.press(screen.getByLabelText('30 min. Type the length'));
    const input = screen.getByTestId('timer-minutes-input');
    expect(input.props.keyboardType).toBe('number-pad');
    // Empty, the length so far as a hint: typing starts afresh.
    expect(input.props.value).toBe('');
    expect(input.props.placeholder).toBe('30');
    expect(screen.getByTestId('timer-caption').props.children).toBe('Type the minutes');
    fireEvent.changeText(input, '4a5');
    expect(screen.getByTestId('timer-minutes-input').props.value).toBe('45');
    fireEvent.press(screen.getByTestId('timer-minutes-set'));
    expect(screen.queryByTestId('timer-minutes-input')).toBeNull();
    expect(screen.getByTestId('timer-minutes').props.children).toBe('45 min');
    expect(screen.getByTestId('timer-clock').props.children).toBe('45:00');
    // The steppers still work from there.
    fireEvent.press(screen.getByLabelText('Longer'));
    expect(screen.getByTestId('timer-minutes').props.children).toBe('50 min');
  });

  it('out of range (0, over 480): it says so and keeps the field; leaving it puts back the last length', async () => {
    v2(<TimerControls onClose={jest.fn()} />);
    await act(async () => {});
    fireEvent.press(screen.getByTestId('pill-timer'));
    fireEvent.press(screen.getByTestId('timer-minutes-tap'));
    fireEvent.changeText(screen.getByTestId('timer-minutes-input'), '0');
    fireEvent.press(screen.getByTestId('timer-minutes-set'));
    expect(screen.getByTestId('timer-caption').props.children).toBe('1 to 480 minutes');
    expect(screen.getByTestId('timer-minutes-input')).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('timer-minutes-input'), '600'.slice(0, 3));
    fireEvent.press(screen.getByTestId('timer-minutes-set'));
    expect(screen.getByTestId('timer-caption').props.children).toBe('1 to 480 minutes');
    fireEvent(screen.getByTestId('timer-minutes-input'), 'blur');
    expect(screen.queryByTestId('timer-minutes-input')).toBeNull();
    expect(screen.getByTestId('timer-minutes').props.children).toBe('30 min');
    // Nothing typed: Set says so; leaving keeps the length.
    fireEvent.press(screen.getByTestId('timer-minutes-tap'));
    fireEvent.press(screen.getByTestId('timer-minutes-set'));
    expect(screen.getByTestId('timer-caption').props.children).toBe('1 to 480 minutes');
  });

  it('Start while typing starts with what was typed', async () => {
    v2(<TimerControls onClose={jest.fn()} />);
    await act(async () => {});
    fireEvent.press(screen.getByTestId('pill-timer'));
    fireEvent.press(screen.getByTestId('timer-clock-tap'));
    fireEvent.changeText(screen.getByTestId('timer-minutes-input'), '12');
    fireEvent.press(screen.getByLabelText('Start timer'));
    expect(mockActions.start).toHaveBeenCalledWith('countDown', 12 * 60);
  });

  it('typed minutes: whole numbers from 1 to 480', () => {
    expect(parseMinutes('1')).toBe(1);
    expect(parseMinutes(' 90 ')).toBe(90);
    expect(parseMinutes('480')).toBe(480);
    expect(parseMinutes('0')).toBeNull();
    expect(parseMinutes('481')).toBeNull();
    expect(parseMinutes('')).toBeNull();
    expect(parseMinutes('1.5')).toBeNull();
  });

  it('lengths: 5 minutes at a time to an hour, then 15, then 30; 5 min to 8 h', () => {
    expect(stepLength(30, 1)).toBe(35);
    expect(stepLength(60, 1)).toBe(75);
    expect(stepLength(120, 1)).toBe(150);
    expect(stepLength(480, 1)).toBe(480);
    expect(stepLength(150, -1)).toBe(120);
    expect(stepLength(75, -1)).toBe(60);
    expect(stepLength(5, -1)).toBe(5);
    expect(lengthLabel(90)).toBe('1 h 30 min');
    expect(lengthLabel(45)).toBe('45 min');
  });

  it('a running timer: how much is left under the clock, and a thin line of progress', async () => {
    mockTimer.timer = running({ mode: 'countDown', targetSeconds: 30 * 60 });
    v2(<TimerControls onClose={jest.fn()} />);
    await act(async () => {});
    expect(screen.getByTestId('timer-caption').props.children).toBe('remaining of 30 min');
    expect(screen.getByTestId('timer-progress')).toBeTruthy();
  });

  it('[SESS-14] Revisely Dev: ended too short to keep, End says so the first time only, and nothing else is said', async () => {
    mockDev = true;
    await AsyncStorage.clear();
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const onSaved = jest.fn();
    for (let i = 0; i < 2; i++) {
      mockTimer.timer = running();
      mockActions.finish.mockResolvedValueOnce({ sessionId: null, into: 'none' } as never);
      const view = v2(<TimerControls onClose={jest.fn()} onSaved={onSaved} onOpenQuran={jest.fn()} />);
      await act(async () => {});
      await act(async () => {
        fireEvent.press(screen.getByLabelText('Stop and save timer'));
      });
      await act(async () => {});
      view.unmount();
    }
    // Said once (Majd, Dec 5 2026: "just seeing it once is enough"); the second time, quietly not kept.
    expect(alert.mock.calls.map((c) => c.slice(0, 2))).toEqual([['Not saved', 'Under 15 seconds isn’t kept.']]);
    expect(onSaved).not.toHaveBeenCalled();
    alert.mockRestore();
    mockDev = false;
  });

  it('running: Pause (outline) and End (solid); End saves, marks it with a haptic and closes', async () => {
    mockTimer.timer = running();
    const onClose = jest.fn();
    const onSaved = jest.fn();
    v2(<TimerControls onClose={onClose} onSaved={onSaved} onOpenQuran={jest.fn()} />);
    await act(async () => {});
    // No kind tabs once it runs.
    expect(screen.queryByTestId('pill-stopwatch')).toBeNull();
    expect(flat(screen.getByTestId('timer-end').props.style).backgroundColor).toBe(palette.primary);
    expect(flat(screen.getByTestId('timer-pause').props.style).backgroundColor).toBeUndefined();
    expect(screen.getByText('Open the Quran')).toBeTruthy();
    // Discard is a small red bin in the same row.
    expect(flat(screen.getByTestId('icon-trash-outline').props.style).color).toBe(palette.red);
    fireEvent.press(screen.getByLabelText('Pause timer'));
    expect(mockActions.pause).toHaveBeenCalled();
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Stop and save timer'));
    });
    expect(mockActions.finish).toHaveBeenCalled();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith('s');
    expect(onClose).toHaveBeenCalled();
    expect(onSaved).toHaveBeenCalledWith('2026-10-26', expect.any(Number), { pages: [], sessionId: null });
  });

  it('[REC-1] End tells the screen the session it saved (for its note’s Undo); a failed save tells nothing', async () => {
    mockTimer.timer = running();
    const onSaved = jest.fn();
    mockActions.finish.mockImplementationOnce(async () => ({ sessionId: 's1' }) as never);
    v2(<TimerControls onClose={jest.fn()} onSaved={onSaved} onOpenQuran={jest.fn()} />);
    await act(async () => {});
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Stop and save timer'));
    });
    expect(onSaved).toHaveBeenCalledWith('2026-10-26', expect.any(Number), { pages: [], sessionId: 's1' });
    onSaved.mockClear();
    mockActions.finish.mockImplementationOnce(async () => null as never);
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Stop and save timer'));
    });
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('[REC-1] End waits for what runs before it (the reader’s recording), then tells the pages the sitting held', async () => {
    const order: string[] = [];
    mockActions.finish.mockImplementationOnce(async () => {
      order.push('finish');
      return true;
    });
    const beforeEnd = jest.fn(async () => {
      order.push('recording saved');
    });
    const now = Date.now();
    // Al-Mulk's first page 20 minutes, its second 15, the third a glance.
    mockTimer.timer = running({
      pagesVisited: [562, 563, 564],
      pageTimes: { '562': 20 * 60_000, '563': 15 * 60_000 },
      onPage: { page: 564, since: now - 20_000 },
      runningSince: now - 40 * 60_000,
    });
    const onSaved = jest.fn();
    v2(<TimerControls onClose={jest.fn()} onSaved={onSaved} beforeEnd={beforeEnd} />);
    await act(async () => {});
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Stop and save timer'));
    });
    expect(order).toEqual(['recording saved', 'finish']);
    expect(onSaved).toHaveBeenCalledWith('2026-10-26', expect.any(Number), { pages: [562, 563], sessionId: null });
  });

  it('paused: Resume, and "Paused" under the clock', async () => {
    mockTimer.timer = running({ runningSince: null, accumulatedMs: 65_000 });
    v2(<TimerControls onClose={jest.fn()} />);
    await act(async () => {});
    expect(screen.getByText('Paused')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Resume timer'));
    expect(mockActions.resume).toHaveBeenCalled();
  });

  it('Discard asks first, then discards and closes', async () => {
    mockTimer.timer = running();
    const onClose = jest.fn();
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
      buttons?.find((b) => b.style === 'destructive')?.onPress?.();
    });
    v2(<TimerControls onClose={onClose} />);
    await act(async () => {});
    fireEvent.press(screen.getByLabelText('Discard timer'));
    expect(alert).toHaveBeenCalledWith('Discard this session?', expect.any(String), expect.any(Array));
    expect(mockActions.discard).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
    alert.mockRestore();
  });
});

describe('<TimerChip /> in the new design', () => {
  it('idle: a bare stopwatch in ink that opens the controls', async () => {
    v2(<TimerChip />);
    await act(async () => {});
    const chip = screen.getByTestId('timer-chip-idle');
    expect(flat(chip.props.style).backgroundColor).toBeUndefined();
    expect(flat(screen.getByTestId('icon-stopwatch-outline').props.style).color).toBe(palette.text);
    fireEvent.press(screen.getByLabelText('Open timer'));
    expect(await screen.findByTestId('timer-controls-v2')).toBeTruthy();
    expect(screen.getByLabelText('Start timer')).toBeTruthy();
  });

  it('running: the clock in the accent on its tint', async () => {
    mockTimer.timer = running();
    v2(<TimerChip />);
    expect(await screen.findByLabelText(/Timer running, 1:05/)).toBeTruthy();
    expect(flat(screen.getByTestId('timer-chip-running').props.style).backgroundColor).toBe(palette.accentSubtle);
    expect(flat(screen.getByTestId('timer-chip-clock').props.style).color).toBe(palette.accentText);
  });

  it('paused: the clock in ink on the quiet fill', async () => {
    mockTimer.timer = running({ runningSince: null, accumulatedMs: 65_000 });
    v2(<TimerChip />);
    expect(await screen.findByLabelText(/Timer paused/)).toBeTruthy();
    expect(flat(screen.getByTestId('timer-chip-paused').props.style).backgroundColor).toBe(palette.fill);
    expect(flat(screen.getByTestId('timer-chip-clock').props.style).color).toBe(palette.text);
  });
});

// [SESS-15] One clock on screen (Revisely Dev; Majd, Dec 7 2026: "now there's like essentially 2 timers going on"): ending either
// says what it ends. With a recording on, the timer's card says what End does to it.
describe('[SESS-15] the timer’s card with a recording on: what End does to it', () => {
  const { setOneClockForTests } = require('../../../lib/release/oneClock');
  afterEach(() => setOneClockForTests(undefined));

  it('where End ends both (the reader, REC-1): "Ending the timer stops your recording too."', async () => {
    setOneClockForTests(true);
    mockTimer.timer = running();
    v2(<TimerControls onClose={jest.fn()} recording beforeEnd={async () => undefined} />);
    expect((await screen.findByTestId('timer-recording-note')).props.children).toBe('Ending the timer stops your recording too.');
  });

  it('where End leaves it (a revision): "Ending the timer leaves your recording going."', async () => {
    setOneClockForTests(true);
    mockTimer.timer = running();
    v2(<TimerControls onClose={jest.fn()} recording />);
    expect((await screen.findByTestId('timer-recording-note')).props.children).toBe('Ending the timer leaves your recording going.');
  });

  it('no recording, no timer yet, or the App Store app: no line', async () => {
    setOneClockForTests(true);
    mockTimer.timer = running();
    v2(<TimerControls onClose={jest.fn()} />);
    await screen.findByTestId('timer-end');
    expect(screen.queryByTestId('timer-recording-note')).toBeNull();
    screen.unmount();
    mockTimer.timer = null;
    v2(<TimerControls onClose={jest.fn()} recording />);
    await screen.findByTestId('timer-start');
    expect(screen.queryByTestId('timer-recording-note')).toBeNull();
    screen.unmount();
    setOneClockForTests(false);
    mockTimer.timer = running();
    v2(<TimerControls onClose={jest.fn()} recording />);
    await screen.findByTestId('timer-end');
    expect(screen.queryByTestId('timer-recording-note')).toBeNull();
  });
});
