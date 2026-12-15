// Activity's full calendar (ACT-18) as 1.0.5 ships it: the one tab (ACT-35) shows this week, and "Month ›" opens the
// calendar on a page of its own. There Week or Month is the calendar's own choice (a chip beside its title), not a second row
// of tabs; Today brings back today's month or week; the picked day is one button that opens the day. (Majd, Nov 8 2026.)
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ActivityBlocksViews } from '../../../src/components/activity/ActivityBlocksViews';
import { DayBlocks } from '../../../src/components/activity/DayBlocks';

jest.mock('../../../src/context/ThemeContext', () => ({
  useTheme: () => ({ palette: new Proxy({}, { get: () => '#000000' }), theme: new Proxy({}, { get: () => '#000000' }), isDark: false }),
}));
jest.mock('../../../src/context/AppContext', () => ({ useApp: () => ({ pages: [], user: { smartTrackingEnabled: false }, logs: [] }) }));
const TODAY = '2026-11-05';
jest.mock('../../../src/services/firestoreService', () => ({
  getActivityItemsForDay: jest.fn(() =>
    Promise.resolve({
      revisions: [{ id: '2026-11-05', day: '2026-11-05', countsFor: '2026-11-05', pages: [1, 2], skipped: [], assigned: [1, 2], minutes: 12, occurredAt: null }],
      memorized: [],
      reads: [{ id: 'r', day: '2026-11-05', pages: [562], minutes: 8, occurredAt: null }],
    }),
  ),
  getActivityItemsBetween: jest.fn(() =>
    Promise.resolve({
      revisions: [{ id: '2026-11-05', day: '2026-11-05', countsFor: '2026-11-05', pages: [1, 2], skipped: [], assigned: [1, 2], minutes: 12, occurredAt: null }],
      memorized: [],
      reads: [{ id: 'r', day: '2026-11-05', pages: [562], minutes: 8, occurredAt: null }],
    }),
  ),
  getMemorizationsBetween: jest.fn(() => Promise.resolve([])),
}));
jest.mock('../../../src/lib/recordings', () => ({
  ...jest.requireActual('../../../src/lib/recordings'),
  listRecordings: jest.fn(() => Promise.resolve([])),
  onRecordingsChanged: jest.fn(() => () => undefined),
}));
jest.mock('../../../src/lib/revo/open', () => ({ openRevo: jest.fn() }));
// Loads once on mount (the screen's focus and the outbox's changes aren't part of this).
jest.mock('../../../src/components/activity/useActivityReload', () => {
  const mockReact = jest.requireActual('react');
  return { useActivityReload: (load: () => void) => mockReact.useEffect(() => { load(); }, []) };
});

const METRICS = { frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 59, left: 0, right: 0, bottom: 34 } };

function open(opts: { monthPage?: boolean } = {}) {
  const onOpenDay = jest.fn();
  const onOpenMonth = jest.fn();
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ActivityBlocksViews
        today={TODAY}
        noteDays={new Set()}
        onOpenDay={onOpenDay}
        onOpenMonth={onOpenMonth}
        onReviseTomorrow={jest.fn()}
        onPlanIt={jest.fn()}
        onOpenPage={jest.fn()}
        monthPage={opts.monthPage}
      />
    </SafeAreaProvider>,
  );
  return { onOpenDay, onOpenMonth };
}

describe('Activity: the calendar', () => {
  // A sheet's closing animation ends on a timer: let it end while the test's world still stands.
  afterEach(async () => {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 400));
    });
  });

  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('[ACT-18] [ACT-35] one tab, no tabs: this week on top, and Month › opens the full calendar', async () => {
    const { onOpenMonth } = open();
    expect(await screen.findByText('This week')).toBeTruthy();
    expect(screen.queryAllByRole('tab')).toEqual([]);
    expect(screen.queryByTestId('calendar-month')).toBeNull();
    fireEvent.press(screen.getByTestId('calendar-month-link'));
    expect(onOpenMonth).toHaveBeenCalledTimes(1);
  });

  it('[ACT-18] the month page: Week or Month is a chip beside the title, kept on the phone', async () => {
    open({ monthPage: true });
    expect(await screen.findByText('November 2026')).toBeTruthy();
    expect(screen.queryAllByRole('tab')).toEqual([]);
    // No second row of pills: Week and Month are in the chip's menu.
    expect(screen.queryByTestId('pill-week')).toBeNull();
    expect(screen.queryByTestId('pill-month')).toBeNull();
    fireEvent.press(screen.getByTestId('calendar-span'));
    fireEvent.press(await screen.findByTestId('sheet-action-week'));
    expect(await screen.findByTestId('calendar-week')).toBeTruthy();
    // The week holding today (Sun 1 – Sat 7 November).
    expect(screen.getByText('Nov 1 – 7')).toBeTruthy();
    await waitFor(async () => expect(await AsyncStorage.getItem('activity.calendarSpan')).toBe('week'));
  });

  it('[ACT-18] away from today’s month, Today brings it back with today picked and highlighted', async () => {
    open({ monthPage: true });
    await screen.findByText('November 2026');
    expect(screen.queryByTestId('calendar-today')).toBeNull();
    fireEvent.press(screen.getByLabelText('Previous month'));
    fireEvent.press(screen.getByLabelText('Previous month'));
    expect(await screen.findByText('September 2026')).toBeTruthy();
    fireEvent.press(screen.getByTestId('calendar-day-2026-09-10'));
    expect(screen.getByTestId('preview-date').props.children).toBe('Thursday 10 September');
    fireEvent.press(screen.getByTestId('calendar-today'));
    expect(await screen.findByText('November 2026')).toBeTruthy();
    expect(screen.queryByTestId('calendar-today')).toBeNull();
    expect(screen.getByTestId('preview-date').props.children).toBe('Thursday 5 November');
    // Today is picked as a tapped day is: its cell highlighted (Majd, Nov 8 2026).
    const flat = (st: unknown): Record<string, unknown> => (Array.isArray(st) ? Object.assign({}, ...st.map(flat)) : ((st as Record<string, unknown>) ?? {}));
    expect(flat(screen.getByTestId('calendar-day-2026-11-05').props.style).backgroundColor).toBeDefined();
    expect(flat(screen.getByTestId('calendar-day-2026-11-04').props.style).backgroundColor).toBeUndefined();
  });

  it('[ACT-18] [ACT-34] the month page’s picked day is one button that opens the day, with no rows of its own and no note', async () => {
    const { onOpenDay } = open({ monthPage: true });
    // C2's form: the revision as a ring with its figure, the reading in the grey line under it.
    await waitFor(() => expect(screen.getByTestId('preview-ring-figure')).toBeTruthy());
    expect(screen.getByTestId('preview-extra-read')).toBeTruthy();
    expect(screen.queryByTestId('preview-row-revised')).toBeNull();
    expect(screen.queryByTestId('preview-row-read')).toBeNull();
    expect(screen.queryByTestId('preview-add-note')).toBeNull();
    fireEvent.press(screen.getByTestId('preview-open'));
    expect(onOpenDay.mock.calls).toEqual([[TODAY]]);
  });

  it('[ACT-18] the day opened at a block tells where that block is, once, to scroll to', async () => {
    const onFocusBlockLayout = jest.fn();
    const noop = jest.fn();
    render(
      <DayBlocks
        day={TODAY}
        revisionNotes={[]}
        memorizationNotes={[]}
        readings={[]}
        notes={[]}
        onEditReading={noop}
        onEditNote={noop} onDeleteNote={noop} onDeleteAllNotes={noop}
        revisedLog={null}
        onDeleteRevised={noop}
        onDeleteMemorized={noop}
        onOpenRecording={noop}
        onDeleteReading={noop}
        focusBlock="read"
        onFocusBlockLayout={onFocusBlockLayout}
      />,
    );
    const read = await screen.findByTestId('activity-block-read');
    const layout = (y: number) => ({ nativeEvent: { layout: { x: 0, y, width: 393, height: 120 } } });
    fireEvent(screen.getByTestId('activity-block-revised'), 'layout', layout(0));
    fireEvent(read, 'layout', layout(240));
    fireEvent(read, 'layout', layout(260));
    expect(onFocusBlockLayout.mock.calls).toEqual([[240]]);
  });
});
