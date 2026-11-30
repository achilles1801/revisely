// Overview's calendar with Insights' longest gap marked on it (ACT-28): the band behind the gap's days and the words
// above the grid; when the mark goes, they fade out and are hidden from VoiceOver at once.
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CalendarMonth } from '../CalendarMonth';
import type { CalendarGap } from '../../../lib/activityCalendar';

const mockPalette = new Proxy({}, { get: () => '#000000' });
jest.mock('../../../context/ThemeContext', () => ({ useTheme: () => ({ palette: mockPalette, theme: mockPalette, isDark: false }) }));

const METRICS = { frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 59, left: 0, right: 0, bottom: 34 } };
const GAP: CalendarGap = { from: '2026-10-30', to: '2026-11-04', cue: 'Longest gap, 30 Oct – 4 Nov · 5 days', key: 1 };
const DATA = { revised: [], memorized: [], read: [], noteDays: new Set<string>() };

function calendar(gap: CalendarGap | null, span: 'month' | 'week' = 'month') {
  return (
    <SafeAreaProvider initialMetrics={METRICS}>
      <CalendarMonth
        month="2026-11"
        week="2026-10-25"
        span={span}
        onSpan={jest.fn()}
        today="2026-11-05"
        picked={null}
        data={DATA}
        onStep={jest.fn()}
        onPick={jest.fn()}
        onOpen={jest.fn()}
        gap={gap}
      />
    </SafeAreaProvider>
  );
}

describe('the longest gap on the calendar (ACT-28)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('marks the gap’s days in the rows that hold them, with its words above the grid', () => {
    render(calendar(GAP));
    expect(screen.getByText('Longest gap, 30 Oct – 4 Nov · 5 days')).toBeTruthy();
    // No band before the grid's width is known.
    expect(screen.queryByTestId('calendar-gap-band-2026-11-01')).toBeNull();
    fireEvent(screen.getByTestId('calendar-grid'), 'layout', { nativeEvent: { layout: { width: 393 } } });
    expect(screen.getByTestId('calendar-gap-band-2026-11-01')).toBeTruthy();
    expect(screen.queryByTestId('calendar-gap-band-2026-11-08')).toBeNull();
  });

  it('when the mark goes, it is hidden from VoiceOver at once and gone once faded', () => {
    const view = render(calendar(GAP));
    fireEvent(screen.getByTestId('calendar-grid'), 'layout', { nativeEvent: { layout: { width: 393 } } });
    view.rerender(calendar(null));
    // Still drawn while it fades, but not there for VoiceOver (nor for queries that leave hidden elements out).
    const hidden = { includeHiddenElements: true };
    expect(screen.queryByTestId('calendar-gap-cue-leaving')).toBeNull();
    expect(screen.getByTestId('calendar-gap-cue-leaving', hidden).props.accessibilityElementsHidden).toBe(true);
    expect(screen.getByTestId('calendar-gap-band-leaving-2026-11-01', hidden)).toBeTruthy();
    act(() => {
      jest.advanceTimersByTime(400);
    });
    expect(screen.queryByTestId('calendar-gap-cue-leaving', hidden)).toBeNull();
    expect(screen.queryByTestId('calendar-gap-band-leaving-2026-11-01', hidden)).toBeNull();
  });

  it('in a week, the band is in the week’s one row', () => {
    render(calendar(GAP, 'week'));
    fireEvent(screen.getByTestId('calendar-week'), 'layout', { nativeEvent: { layout: { width: 393 } } });
    expect(screen.getByTestId('calendar-gap-band-2026-10-25')).toBeTruthy();
  });
});

describe('[MEM-19] a day worked on with nothing marked, in the calendar', () => {
  const HIDDEN = { includeHiddenElements: true };
  const month = (data: Partial<React.ComponentProps<typeof CalendarMonth>['data']>, over: object = {}) => (
    <SafeAreaProvider initialMetrics={METRICS}>
      <CalendarMonth month="2026-11" week="2026-11-01" span="month" onSpan={jest.fn()} today="2026-11-05" picked={null} data={{ ...DATA, ...data }} onStep={jest.fn()} onPick={jest.fn()} onOpen={jest.fn()} {...over} />
    </SafeAreaProvider>
  );
  const marks = () => screen.queryAllByTestId('calendar-worked', HIDDEN).length;
  const label = (day: string) => screen.getByTestId(`calendar-day-${day}`).props.accessibilityLabel as string;
  const done = (day: string) => ({ day, countsFor: day, pages: [1], assigned: [1], minutes: null });
  it('has the timeline’s outline on its number, is heard, and is in the key; without one nothing of it is there', () => {
    render(month({ worked: new Map([['2026-11-02', 7]]) }));
    expect(marks()).toBe(1);
    expect(label('2026-11-02')).toBe('2026-11-02, worked on');
    expect(screen.getByText('Worked on')).toBeTruthy();
    screen.unmount();
    render(month({}));
    expect([marks(), screen.queryByText('Worked on')]).toEqual([0, null]);
  });
  it('a day with a revision’s ring keeps it, a small ring of dots under it; one with something marked has its dot alone', () => {
    const dots = () => screen.queryAllByTestId('calendar-worked-dot', HIDDEN).length;
    render(month({ worked: new Map([['2026-11-02', 7], ['2026-11-03', 7]]), revised: [done('2026-11-02')], memorized: [{ day: '2026-11-03', pages: [1] }] } as never));
    expect([marks(), dots()]).toEqual([0, 1]);
    screen.unmount();
    // With the outline on its number there is no second mark, and with nothing worked on none at all.
    render(month({ worked: new Map([['2026-11-02', 7]]) }));
    expect([marks(), dots()]).toEqual([1, 0]);
    screen.unmount();
    render(month({ revised: [done('2026-11-02')] } as never));
    expect([marks(), dots()]).toEqual([0, 0]);
    screen.unmount();
    render(month({ worked: new Map([['2026-11-02', 7], ['2026-11-03', 7]]), revised: [done('2026-11-02')], memorized: [{ day: '2026-11-03', pages: [1] }] } as never));
    expect(label('2026-11-02')).toBe('2026-11-02, revised 100 percent, worked on');
    expect(label('2026-11-03')).toBe('2026-11-03, memorized');
  });
  it('the picked day’s card says it with its time (the month page), and a week’s row does', () => {
    render(month({ worked: new Map([['2026-11-02', 7]]) }, { picked: '2026-11-02', showNote: false }));
    expect(screen.queryByTestId('preview-nothing')).toBeNull();
    screen.unmount();
    render(month({ worked: new Map([['2026-11-02', 7]]) }, { span: 'week' }));
    expect(screen.getByText('Worked on · 7 min')).toBeTruthy();
  });
});
