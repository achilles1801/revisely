// One Activity tab (ACT-35, Revisely Dev; Majd's version A, Nov 25 2026): the calendar and the picked day first, with no
// Overview | Insights switch and no note on the day; the sections as quiet rows under them, those with nothing to say left
// out; the range and Edit sections on the list; a row opens its section on a page of its own.
import React from 'react';
import { Modal } from 'react-native';
import { act, fireEvent, render as rtlRender, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ActivityBlocksViews } from '../ActivityBlocksViews';
import { resetInsightsRangeForTests, useInsightsRange } from '../InsightsRangeChip';
import { resetActivityKeptForTests } from '../../../lib/activityKept';
import { setActivityOneTabForTests } from '../../../lib/release/activityOneTab';
import { setJournalDesignReleasedForTests } from '../../../lib/release/journalDesign';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(() => Promise.resolve(null)),
  setItem: jest.fn(() => Promise.resolve()),
}));
let mockPages: { pageNumber: number; status: string; weaknessRating: number; lastRevisedDate?: string }[] = [];
let mockUser: { id: string; smartTrackingEnabled: boolean } = { id: 'u1', smartTrackingEnabled: true };
let mockOffline = false;
jest.mock('../../../context/AppContext', () => ({ useApp: () => ({ pages: mockPages, user: mockUser, logs: [], offline: mockOffline }) }));
const mockPalette = new Proxy({}, { get: () => '#000000' });
jest.mock('../../../context/ThemeContext', () => ({ useTheme: () => ({ palette: mockPalette, theme: mockPalette, isDark: false }) }));
jest.mock('../../../services/firestoreService', () => ({
  getActivityItemsBetween: jest.fn(() => Promise.resolve({ revisions: [], memorized: [], reads: [] })),
  getMemorizationsBetween: jest.fn(() => Promise.resolve([])),
}));
let mockNet: ((s: { isConnected: boolean; isInternetReachable: boolean }) => void) | null = null;
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    addEventListener: (l: typeof mockNet) => {
      mockNet = l;
      return () => {
        mockNet = null;
      };
    },
  },
}));
jest.mock('../../../lib/revo/open', () => ({ openRevo: jest.fn() }));
jest.mock('../../../lib/logger', () => ({ logger: { warn: jest.fn(), error: jest.fn() } }));
jest.mock('../../../lib/recordings', () => ({
  listRecordings: jest.fn(() => Promise.resolve([])),
  onRecordingsChanged: jest.fn(() => () => undefined),
}));
jest.mock('../useActivityReload', () => {
  const mockReact = jest.requireActual('react');
  return {
    useActivityReload: (load: () => void) =>
      mockReact.useEffect(() => {
        load();
      }, []),
  };
});
jest.mock('../DayParts', () => ({ ProgressRing: () => null }));

const METRICS = { frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 59, left: 0, right: 0, bottom: 34 } };
const render = (ui: React.ReactElement) => rtlRender(<SafeAreaProvider initialMetrics={METRICS}>{ui}</SafeAreaProvider>);
// An ActionSheet's action runs once it has gone (iOS: the Modal's onDismiss).
const closeSheets = () =>
  act(() => {
    screen.UNSAFE_getAllByType(Modal).forEach((m: { props: { onDismiss?: () => void } }) => m.props.onDismiss?.());
  });

const TODAY = '2026-11-05';
const props = () => ({
  today: TODAY,
  noteDays: new Set<string>([TODAY]),
  noteOf: (day: string) => (day === TODAY ? 'Slow down at the second one.' : null),
  onAddNote: jest.fn(),
  onOpenDay: jest.fn(),
  onReviseTomorrow: jest.fn(),
  onPlanIt: jest.fn(),
  onOpenPage: jest.fn(),
  onOpenSection: jest.fn(),
  onOpenMonth: jest.fn(),
});
// Juz 30 memorized and revised yesterday: Coverage and Consistency have something to say.
const memorized = (rating = 4) =>
  Array.from({ length: 23 }, (_, i) => ({ pageNumber: 582 + i, status: 'memorized', weaknessRating: rating, lastRevisedDate: '2026-11-04T09:00:00.000Z' }));

// Both Revisely Dev's: the one tab, and the day as one entry (ACT-34).
beforeAll(() => {
  setActivityOneTabForTests(true);
  setJournalDesignReleasedForTests(true);
});
afterAll(() => {
  setActivityOneTabForTests(undefined);
  setJournalDesignReleasedForTests(undefined);
});
beforeEach(() => {
  jest.clearAllMocks();
  resetInsightsRangeForTests();
  mockPages = memorized();
  mockUser = { id: 'u1', smartTrackingEnabled: true };
});

describe('[ACT-35] one Activity tab', () => {
  it('this week and the picked day first (Majd’s T1), with no Overview | Insights switch; the day shows no note', async () => {
    const p = props();
    render(<ActivityBlocksViews {...p} />);
    // The week in one line, not the month: seven days, a grey line, and Month ›.
    expect(await screen.findByTestId('calendar-strip')).toBeTruthy();
    expect(screen.queryByTestId('calendar-month')).toBeNull();
    expect(screen.getByTestId('calendar-strip-title')).toHaveTextContent('This week');
    for (const d of ['2026-11-01', '2026-11-05', '2026-11-07']) expect(screen.getByTestId(`calendar-day-${d}`)).toBeTruthy();
    expect(screen.queryByTestId('calendar-day-2026-11-08')).toBeNull();
    expect(screen.getByTestId('calendar-week-line')).toHaveTextContent('0 of 5 days revised');
    fireEvent.press(screen.getByTestId('calendar-month-link'));
    expect(p.onOpenMonth).toHaveBeenCalledTimes(1);
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    expect(screen.queryByText('Overview')).toBeNull();
    expect(screen.getByTestId('calendar-preview')).toBeTruthy();
    // The day has a note, and the entry neither shows it nor offers another.
    expect(screen.queryByTestId('preview-row-notes')).toBeNull();
    expect(screen.queryByText('Slow down at the second one.')).toBeNull();
    expect(screen.queryByTestId('preview-add-note')).toBeNull();
  });

  it('under the day: "Your revision" with the range chip, the sections as rows, and Edit sections last', async () => {
    const p = props();
    render(<ActivityBlocksViews {...p} />);
    const list = await screen.findByTestId('activity-sections-list');
    expect(within(list).getByText('Your revision')).toBeTruthy();
    expect(within(list).getByTestId('insights-range')).toBeTruthy();
    const coverage = await screen.findByTestId('insights-row-coverage');
    expect(within(coverage).getByText('Coverage')).toBeTruthy();
    expect(screen.getByTestId('insights-row-consistency')).toBeTruthy();
    // Rows, not the sections drawn in full.
    expect(screen.queryByTestId('insights-coverage')).toBeNull();
    expect(screen.queryByTestId('juz-tile-30')).toBeNull();
    expect(screen.getByTestId('activity-edit-sections')).toHaveTextContent(/Edit sections/);
    fireEvent.press(coverage);
    expect(p.onOpenSection).toHaveBeenCalledWith('coverage');
  });

  it('a section with nothing to say has no row, and one grey line says the others come', async () => {
    render(<ActivityBlocksViews {...props()} />);
    await screen.findByTestId('insights-row-coverage');
    // No page rated weak, nothing memorized in the year, nothing timed, no takes.
    for (const id of ['weak', 'memorization', 'pace', 'recitation']) expect(screen.queryByTestId(`insights-row-${id}`)).toBeNull();
    expect(screen.getByTestId('insights-rows-later')).toHaveTextContent('The other sections show here once they have something to say.');
  });

  it('Weak spots has a row once a page is rated weak, with how many, on one line (ACT-45: where is its page’s)', async () => {
    mockPages = memorized(2);
    render(<ActivityBlocksViews {...props()} />);
    const weak = await screen.findByTestId('insights-row-weak');
    expect(within(weak).getByText('Weak spots')).toBeTruthy();
    expect(screen.getByTestId('insights-row-weak-figure')).toHaveTextContent(/^\d+\s*pages$/);
    expect(screen.queryByTestId('insights-row-weak-line')).toBeNull();
  });

  it('without Smart Tracking, Weak spots has no row (it has no ratings), and no invite either', async () => {
    mockPages = memorized(2);
    mockUser = { id: 'u1', smartTrackingEnabled: false };
    render(<ActivityBlocksViews {...props()} />);
    await screen.findByTestId('insights-row-coverage');
    expect(screen.queryByTestId('insights-row-weak')).toBeNull();
    expect(screen.queryByTestId('insights-smart-tracking')).toBeNull();
  });

  it('a section’s own page draws that section in full, with no calendar and no rows', async () => {
    render(<ActivityBlocksViews {...props()} section="consistency" />);
    expect(await screen.findByTestId('consistency-page')).toBeTruthy();
    expect(screen.queryByTestId('calendar-month')).toBeNull();
    expect(screen.queryByTestId('insights-rows')).toBeNull();
    expect(screen.queryByTestId('insights-coverage')).toBeNull();
    // The page's top bar names it: the section starts at its figure, with no title of its own (board A4).
    expect(screen.queryByText('Consistency')).toBeNull();
  });

  it('[ACT-47] Coverage’s own page is the sun: no juz tiles, no views, no range, no title of its own', async () => {
    render(<ActivityBlocksViews {...props()} section="coverage" />);
    expect(await screen.findByTestId('quran-sun')).toBeTruthy();
    expect(screen.getByTestId('insights-coverage')).toBeTruthy();
    for (const id of ['juz-tile-30', 'coverage-views', 'insights-coverage-figure', 'insights-range', 'insights-rows', 'calendar-month']) expect(screen.queryByTestId(id)).toBeNull();
    expect(screen.queryByText('Coverage')).toBeNull();
  });

  it('[ACT-47] Gaps has no row, though the account has Gaps, and the grey line doesn’t promise it', async () => {
    render(<ActivityBlocksViews {...props()} />);
    await screen.findByTestId('insights-row-coverage');
    expect(screen.queryByTestId('insights-row-gaps')).toBeNull();
    screen.unmount();
    // Every other section off: with Coverage and Consistency shown, nothing is still to come.
    const storage = jest.requireMock('@react-native-async-storage/async-storage') as { getItem: jest.Mock };
    storage.getItem.mockImplementation((key: string) =>
      Promise.resolve(key.startsWith('@revisely_activity_sections') ? JSON.stringify({ insights: { order: [], hidden: ['weak', 'recitation', 'memorization', 'pace'] } }) : null),
    );
    try {
      render(<ActivityBlocksViews {...props()} />);
      await screen.findByTestId('insights-row-consistency');
      await act(async () => undefined);
      expect(screen.queryByTestId('insights-rows-later')).toBeNull();
      expect(screen.getAllByTestId(/^insights-row-[a-z]+$/).map((r) => r.props.testID)).toEqual(['insights-row-coverage', 'insights-row-consistency']);
    } finally {
      storage.getItem.mockImplementation(() => Promise.resolve(null));
    }
  });

  it('[ACT-45] the day’s card: its ring and “N of M revised”, where, then the time and the other kinds in one quiet line with the calendar’s marks', async () => {
    const service = jest.requireMock('../../../services/firestoreService') as { getActivityItemsBetween: jest.Mock };
    service.getActivityItemsBetween.mockResolvedValue({
      revisions: [{ id: TODAY, day: TODAY, countsFor: TODAY, pages: [582, 583, 584], skipped: [], assigned: [582, 583, 584, 585], minutes: 12, occurredAt: null }],
      memorized: [{ id: 'm', day: TODAY, pages: [600] }],
      reads: [{ id: 'r', day: TODAY, pages: [1, 2], minutes: 22, occurredAt: null }],
    });
    try {
      render(<ActivityBlocksViews {...props()} />);
      expect(await screen.findByTestId('preview-ring-figure')).toHaveTextContent('3 of 4 revised');
      expect(screen.getByTestId('preview-place')).toHaveTextContent(/^An.Naba to An.Nazi.at$/);
      expect(screen.getByTestId('preview-time-text')).toHaveTextContent('12 min');
      expect(screen.getByTestId('preview-extra-memorized-text')).toHaveTextContent('1 page memorized');
      expect(screen.getByTestId('preview-extra-read-text')).toHaveTextContent('22 min read');
      // No chip backgrounds: plain lines, and no note or Add a note.
      expect(screen.queryByTestId('preview-add-note')).toBeNull();
      expect(screen.getByTestId('calendar-week-line')).toHaveTextContent('1 of 5 days revised · 22 min read');
    } finally {
      service.getActivityItemsBetween.mockResolvedValue({ revisions: [], memorized: [], reads: [] });
    }
  });

  it('“Month ›” opens the full calendar: the month, its arrows and totals, the picked day in C2’s form', async () => {
    render(<ActivityBlocksViews {...props()} monthPage />);
    expect(await screen.findByTestId('calendar-month')).toBeTruthy();
    expect(screen.getByText('November 2026')).toBeTruthy();
    expect(screen.queryByTestId('calendar-strip')).toBeNull();
    expect(screen.queryByTestId('insights-rows')).toBeNull();
    expect(screen.queryByTestId('preview-row-notes')).toBeNull();
  });

  it('one range for all of Activity: a choice on the list is the one a section’s page reads', async () => {
    render(<ActivityBlocksViews {...props()} />);
    const chip = await screen.findByTestId('insights-range');
    expect(chip).toHaveTextContent(/30 days/);
    fireEvent.press(chip);
    fireEvent.press(await screen.findByTestId('sheet-action-range-90'));
    closeSheets();
    expect(screen.getByTestId('insights-range')).toHaveTextContent(/3 months/);
    screen.unmount();
    render(<ActivityBlocksViews {...props()} section="consistency" />);
    // The range is in the figure's words: the days since the account's first revision, or the range's.
    await screen.findByTestId('consistency-page');
    expect(screen.getByTestId('consistency-revising-hero-line')).toHaveTextContent(/3 months/);
  });
});

describe('[ACT-36] until the items are in, nothing is said of them', () => {
  const service = () => jest.requireMock('../../../services/firestoreService') as { getActivityItemsBetween: jest.Mock };
  afterEach(() => {
    service().getActivityItemsBetween.mockImplementation(() => Promise.resolve({ revisions: [], memorized: [], reads: [] }));
    resetActivityKeptForTests();
  });
  const never = () => new Promise(() => undefined);
  const words = (id: string) => {
    const node = screen.queryByTestId(id);
    return node ? (within(node).queryAllByText(/\d/) as unknown[]).length : -1;
  };

  it('the rows have their names alone (but Coverage’s, which needs none), the week has no count, the day no “nothing”, and no line says the others come later', async () => {
    service().getActivityItemsBetween.mockImplementation(never);
    mockUser = { ...mockUser, dailyPageCapacity: 5, scheduleMode: 'pages', scheduleAnchorDate: '2026-10-01T12:00:00.000Z', createdAt: '2026-09-01T12:00:00.000Z' } as never;
    const p = props();
    render(<ActivityBlocksViews {...p} />);
    const row = await screen.findByTestId('insights-row-coverage');
    expect(within(row).getByText('Coverage')).toBeTruthy();
    // Coverage's says what its page does, from the account's pages alone (ACT-47); the others wait.
    expect(words('insights-row-consistency')).toBe(0);
    expect(screen.getByTestId('insights-row-coverage-figure')).toHaveTextContent(/late$/);
    expect(screen.queryByTestId('insights-rows-later')).toBeNull();
    expect(screen.getByTestId('calendar-week-line')).toHaveTextContent('');
    expect(screen.queryByTestId('preview-nothing')).toBeNull();
    expect(screen.getByTestId('preview-waiting')).toBeTruthy();
    // A row still opens its page.
    fireEvent.press(row);
    expect(p.onOpenSection).toHaveBeenCalledWith('coverage');
  });

  it('[ACT-47] Coverage’s page doesn’t wait: every ray and the sentence, and only the number in the middle is still to come', async () => {
    service().getActivityItemsBetween.mockImplementation(never);
    render(<ActivityBlocksViews {...props()} section="coverage" />);
    expect(await screen.findByTestId('quran-sun')).toBeTruthy();
    expect(screen.getByTestId('sun-words')).toBeTruthy();
    expect(screen.queryByTestId('quran-sun-number', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByTestId('insights-waiting')).toBeNull();
  });

  it.each(['consistency', 'pace'] as const)('%s’s page is blank, never “every section is hidden” or a zero', async (section) => {
    service().getActivityItemsBetween.mockImplementation(never);
    render(<ActivityBlocksViews {...props()} section={section} />);
    expect(await screen.findByTestId('insights-waiting')).toHaveTextContent('');
    expect(screen.queryByTestId('insights-nothing-shown')).toBeNull();
    expect(words('activity-blocks-views')).toBe(0);
  });

  it('with no connection the page says so', async () => {
    service().getActivityItemsBetween.mockImplementation(() => Promise.reject(new Error('unavailable')));
    render(<ActivityBlocksViews {...props()} section="consistency" />);
    expect(await screen.findByText('Check your connection and try again.')).toBeTruthy();
    // Back online: read again, and the figures are there.
    service().getActivityItemsBetween.mockImplementation(() => Promise.resolve({ revisions: [], memorized: [], reads: [] }));
    await act(async () => mockNet?.({ isConnected: true, isInternetReachable: true }));
    expect(await screen.findByTestId('consistency-page')).toBeTruthy();
    expect(screen.queryByTestId('insights-waiting')).toBeNull();
    expect(mockNet).toBeNull();
  });

  it('with no connection and a read that hangs, the page says so too', async () => {
    mockOffline = true;
    service().getActivityItemsBetween.mockImplementation(never);
    render(<ActivityBlocksViews {...props()} section="consistency" />);
    expect(await screen.findByText('Check your connection and try again.')).toBeTruthy();
    mockOffline = false;
  });

  it('a longer range chosen: no figure from the shorter one’s items', async () => {
    mockUser = { ...mockUser, createdAt: '2025-01-01T12:00:00.000Z' } as never;
    let change: ReturnType<typeof useInsightsRange>[1] = () => undefined;
    function Range() {
      change = useInsightsRange()[1];
      return null;
    }
    render(
      <>
        <Range />
        <ActivityBlocksViews {...props()} />
      </>,
    );
    await screen.findByTestId('insights-row-consistency-figure');
    service().getActivityItemsBetween.mockImplementation(never);
    await act(async () => change('all'));
    expect(screen.queryByTestId('insights-row-consistency-figure')).toBeNull();
    expect(screen.getByTestId('insights-row-consistency')).toBeTruthy();
  });
});
