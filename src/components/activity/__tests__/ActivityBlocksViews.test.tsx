// The Activity calendar (gap audit §3) and Insights (§5): the Overview | Insights tabs, the month with its totals and
// stepping, and Week | Month as a chip beside the title (Majd, Nov 8 2026: not a second row of tabs; ACT-18).
import React from 'react';
import { Dimensions, Modal, Text } from 'react-native';
import { act, fireEvent, render as rtlRender, screen, waitFor, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ActivityBlocksViews } from '../ActivityBlocksViews';
import { plainText } from '../../../lib/passages';
import * as insightsGaps from '../../../lib/insightsGaps';
import * as gapsCycle from '../../../lib/gapsCycle';
import { storeAppBefore105 } from '../../../lib/release/testing';

// Written for the store app's screens before 1.0.5: they stay tested, switched off (lib/release/testing).
beforeEach(() => storeAppBefore105(true));
afterEach(() => storeAppBefore105(false));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(() => Promise.resolve(null)),
  setItem: jest.fn(() => Promise.resolve()),
}));
let mockPages: { pageNumber: number; status: string; weaknessRating: number; lastRevisedDate?: string }[] = [];
// Smart Tracking on unless a test turns it off: Weak spots needs it (ACT-12).
let mockUser: { smartTrackingEnabled: boolean } = { smartTrackingEnabled: true };
jest.mock('../../../context/AppContext', () => ({ useApp: () => ({ pages: mockPages, user: mockUser, logs: [] }) }));
const mockPalette = new Proxy({}, { get: () => '#000000' });
jest.mock('../../../context/ThemeContext', () => ({ useTheme: () => ({ palette: mockPalette, theme: mockPalette, isDark: false }) }));
jest.mock('../../../services/firestoreService', () => ({
  getActivityItemsBetween: jest.fn(() => Promise.resolve({ revisions: [], memorized: [], reads: [] })),
  getMemorizationsBetween: jest.fn(() => Promise.resolve([])),
}));
jest.mock('../../../lib/revo/open', () => ({ openRevo: jest.fn() }));
jest.mock('../../../lib/logger', () => ({ logger: { warn: jest.fn(), error: jest.fn() } }));
jest.mock('../../../lib/recordings', () => ({
  listRecordings: jest.fn(() =>
    Promise.resolve([
      { id: 'r1', day: '2026-11-05', kind: 'revision' },
      { id: 'r2', day: '2026-11-05', kind: 'revision' },
    ]),
  ),
  onRecordingsChanged: jest.fn(() => () => undefined),
}));
jest.mock('../useActivityReload', () => {
  const mockReact = jest.requireActual('react');
  return { useActivityReload: (load: () => void) => mockReact.useEffect(() => { load(); }, []) };
});
jest.mock('../DayParts', () => ({ ProgressRing: () => null }));

const METRICS = { frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 59, left: 0, right: 0, bottom: 34 } };
// The calendar holds a sheet (Week | Month), which reads the safe area.
const render = (ui: React.ReactElement) => rtlRender(<SafeAreaProvider initialMetrics={METRICS}>{ui}</SafeAreaProvider>);
// An ActionSheet's action runs once it has gone (iOS: the Modal's onDismiss).
const closeSheets = () =>
  act(() => {
    screen.UNSAFE_getAllByType(Modal).forEach((m: { props: { onDismiss?: () => void } }) => m.props.onDismiss?.());
  });

const TODAY = '2026-11-05';
const props = { today: TODAY, noteDays: new Set<string>(), onOpenDay: jest.fn(), onReviseTomorrow: jest.fn(), onPlanIt: jest.fn(), onOpenPage: jest.fn() };

beforeEach(() => {
  jest.clearAllMocks();
  mockPages = [];
  mockUser = { smartTrackingEnabled: true };
});

describe('the Activity calendar (gap audit §3)', () => {
  it('shows the Overview and Insights tabs only; Week | Month is a chip beside the title (Majd, Nov 8 2026)', async () => {
    render(<ActivityBlocksViews {...props} />);
    expect(await screen.findByTestId('calendar-month')).toBeTruthy();
    expect(screen.getAllByRole('tab')).toHaveLength(2);
    expect(screen.getByText('Overview')).toBeTruthy();
    expect(screen.getByText('Insights')).toBeTruthy();
    expect(screen.getByLabelText('Month view')).toBeTruthy();
    expect(screen.queryByTestId('pill-week')).toBeNull();
  });

  it('Week (from the chip’s menu) shows the seven days of the week, each with its summary', async () => {
    const storage = jest.requireMock('@react-native-async-storage/async-storage') as { setItem: jest.Mock };
    render(<ActivityBlocksViews {...props} />);
    fireEvent.press(await screen.findByTestId('calendar-span'));
    expect(await screen.findByText('Show the calendar by')).toBeTruthy();
    fireEvent.press(screen.getByTestId('sheet-action-week'));
    closeSheets();
    expect(await screen.findByTestId('calendar-week')).toBeTruthy();
    expect(screen.getAllByText('Nothing logged')).toHaveLength(7);
    expect(screen.getByLabelText('Week view')).toBeTruthy();
    expect(screen.getByLabelText('Previous week')).toBeTruthy();
    expect(storage.setItem).toHaveBeenCalledWith('activity.calendarSpan', 'week');
  });

  it('Today shows only away from today’s month, and brings it back', async () => {
    render(<ActivityBlocksViews {...props} />);
    await screen.findByText('November 2026');
    expect(screen.queryByLabelText('Today')).toBeNull();
    fireEvent.press(screen.getByLabelText('Next month'));
    expect(await screen.findByText('December 2026')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Today'));
    expect(await screen.findByText('November 2026')).toBeTruthy();
    expect(screen.queryByLabelText('Today')).toBeNull();
  });

  it('shows the month’s title and its four totals', async () => {
    render(<ActivityBlocksViews {...props} />);
    expect(await screen.findByText('November 2026')).toBeTruthy();
    // Each label is in the totals and in the legend: at least one of each.
    for (const label of ['Revised', 'Memorized', 'Read', 'Notes']) expect(screen.getAllByText(label).length).toBeGreaterThan(0);
  });

  it('the picked day’s preview shows its recordings beside Revised (mock d3)', async () => {
    const service = jest.requireMock('../../../services/firestoreService') as { getActivityItemsBetween: jest.Mock };
    const empty = { revisions: [], memorized: [], reads: [] };
    service.getActivityItemsBetween.mockResolvedValue({
      revisions: [{ id: TODAY, day: TODAY, countsFor: TODAY, pages: [1, 2], skipped: [], assigned: [1, 2], minutes: 12, occurredAt: null }],
      memorized: [],
      reads: [],
    });
    try {
      render(<ActivityBlocksViews {...props} />);
      expect(await screen.findByTestId('preview-recordings-revised')).toBeTruthy();
      expect(screen.getByLabelText('2 recordings')).toBeTruthy();
    } finally {
      service.getActivityItemsBetween.mockResolvedValue(empty);
    }
  });

  // At the largest text the date pushed "Open" off the screen's edge and the rows clipped into each
  // other (iOS, Nov 2026): the date gives way, the preview's chrome stops at 1.4×, rows may grow.
  it('the picked day’s preview keeps Open on screen at the largest text', async () => {
    render(<ActivityBlocksViews {...props} />);
    await screen.findByLabelText('Open the day');
    expect(screen.getByText('Open').props.maxFontSizeMultiplier).toBe(1.4);
    const flat = (st: unknown): Record<string, unknown> => (Array.isArray(st) ? Object.assign({}, ...st.map(flat)) : ((st as Record<string, unknown>) ?? {}));
    const head = screen.getByTestId('preview-open');
    expect(flat(head.props.style).height).toBeUndefined();
    expect(flat(head.props.style).minHeight).toBeGreaterThan(0);
    const date = screen.getByTestId('preview-date');
    expect(date.props.maxFontSizeMultiplier).toBe(1.4);
    expect(flat(date.props.style).flexShrink).toBe(1);
  });

  // At the largest text the pills clipped, the month's title pushed the chevrons off, the totals broke
  // mid-word and ran off the edge, and the day numbers spilled out of their discs (iOS, Nov 2026). Every
  // piece of the Overview is chrome: it stops at 1.4×; numbers shrink to fit; the totals go two by two.
  describe('at the largest text', () => {
    const flat = (st: unknown): Record<string, unknown> => (Array.isArray(st) ? Object.assign({}, ...st.map(flat)) : ((st as Record<string, unknown>) ?? {}));
    let dims: jest.SpyInstance;
    const atScale = (fontScale: number) => {
      dims = jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 375, height: 667, scale: 2, fontScale });
    };
    afterEach(() => dims?.mockRestore());

    it('every text in the Overview stops growing at 1.4×', async () => {
      atScale(3.1);
      render(<ActivityBlocksViews {...props} />);
      await screen.findByText('November 2026');
      // Words and numbers only: an icon is a Text holding its glyph (a private-use character).
      const words = (c: unknown): string =>
        Array.isArray(c) ? c.map(words).join('') : typeof c === 'string' || typeof c === 'number' ? String(c).replace(/[\uE000-\uF8FF]/g, '') : '';
      const texts = screen.UNSAFE_getAllByType(Text).filter((t) => words(t.props.children).trim() !== '');
      expect(texts.length).toBeGreaterThan(40);
      const uncapped = texts.filter((t) => !(typeof t.props.maxFontSizeMultiplier === 'number' && t.props.maxFontSizeMultiplier <= 1.4)).map((t) => words(t.props.children));
      expect(uncapped).toEqual([]);
    });

    it('the pills grow with their label rather than clip it', async () => {
      atScale(3.1);
      render(<ActivityBlocksViews {...props} />);
      await screen.findByText('November 2026');
      for (const id of ['pill-calendar', 'pill-insights', 'calendar-span']) {
        const style = flat(screen.getByTestId(id).props.style);
        expect(style.height).toBeUndefined();
        expect(style.minHeight).toBeGreaterThan(0);
      }
    });

    it('Today and the arrows take a line of their own; at the default size the header is one line', async () => {
      atScale(3.1);
      const big = render(<ActivityBlocksViews {...props} />);
      expect(flat((await screen.findByTestId('calendar-head')).props.style).flexWrap).toBe('wrap');
      big.unmount();
      dims.mockRestore();
      atScale(1);
      render(<ActivityBlocksViews {...props} />);
      expect(flat((await screen.findByTestId('calendar-head')).props.style).flexWrap).toBeUndefined();
    });

    it('the title gives way to the chevrons and shrinks to fit', async () => {
      atScale(3.1);
      render(<ActivityBlocksViews {...props} />);
      const title = await screen.findByTestId('calendar-month-title');
      expect(title.props).toMatchObject({ numberOfLines: 1, adjustsFontSizeToFit: true });
      expect(flat(title.props.style).flexShrink).toBe(1);
      expect(flat(screen.getByTestId('calendar-head').props.style).height).toBeUndefined();
    });

    it('the totals go two by two, their values on one line, shrinking to fit', async () => {
      atScale(3.1);
      render(<ActivityBlocksViews {...props} />);
      await screen.findByTestId('calendar-totals');
      for (const label of ['revised', 'memorized', 'read', 'notes']) {
        const total = screen.getByTestId(`calendar-total-${label}`);
        expect(flat(total.props.style)).toMatchObject({ flexBasis: '40%', flexGrow: 1 });
      }
      const value = screen.getByText('+0 pages');
      expect(value.props).toMatchObject({ numberOfLines: 1, adjustsFontSizeToFit: true });
    });

    it('the picked day’s values shrink to fit rather than lose their minutes', async () => {
      atScale(3.1);
      const service = jest.requireMock('../../../services/firestoreService') as { getActivityItemsBetween: jest.Mock };
      service.getActivityItemsBetween.mockResolvedValue({ revisions: [], memorized: [], reads: [{ id: 'r', day: TODAY, pages: [562], minutes: 18, occurredAt: null }] });
      try {
        render(<ActivityBlocksViews {...props} />);
        const value = await screen.findByTestId('preview-value-read');
        expect(value.props).toMatchObject({ numberOfLines: 1, adjustsFontSizeToFit: true });
      } finally {
        service.getActivityItemsBetween.mockResolvedValue({ revisions: [], memorized: [], reads: [] });
      }
    });

    it('at the default size the four totals stay in one row', async () => {
      atScale(1);
      render(<ActivityBlocksViews {...props} />);
      await screen.findByTestId('calendar-totals');
      expect(flat(screen.getByTestId('calendar-total-memorized').props.style)).toMatchObject({ flexGrow: 1, flexBasis: 'auto' });
    });

    it('a day’s number shrinks inside its disc rather than spill out', async () => {
      atScale(3.1);
      render(<ActivityBlocksViews {...props} />);
      const day = await screen.findByTestId('calendar-day-2026-11-28');
      const number = within(day).getByText('28');
      expect(number.props).toMatchObject({ numberOfLines: 1, adjustsFontSizeToFit: true });
    });
  });

  it('the preview names what was memorized and read by surah, not pages (Majd, Nov 7 2026)', async () => {
    const service = jest.requireMock('../../../services/firestoreService') as { getActivityItemsBetween: jest.Mock };
    service.getActivityItemsBetween.mockResolvedValue({
      revisions: [],
      memorized: [{ id: TODAY, day: TODAY, pages: [562] }],
      reads: [{ id: 'r', day: TODAY, pages: [562, 563, 564], minutes: 22, occurredAt: null }],
    });
    try {
      render(<ActivityBlocksViews {...props} />);
      expect(await screen.findByText('Al-Mulk, 1st page', { normalizer: plainText })).toBeTruthy();
      expect(screen.getByText('Al-Mulk to Al-Qalam · 22 min', { normalizer: plainText })).toBeTruthy();
    } finally {
      service.getActivityItemsBetween.mockResolvedValue({ revisions: [], memorized: [], reads: [] });
    }
  });

  it('steps to the next month and shows its title', async () => {
    render(<ActivityBlocksViews {...props} />);
    await screen.findByText('November 2026');
    fireEvent.press(screen.getByLabelText('Next month'));
    await waitFor(() => expect(screen.getByText('December 2026')).toBeTruthy());
  });
});

describe('Insights (gap audit §5)', () => {
  it('has the five sections in order, no captions and no "Ask the coach"', async () => {
    render(<ActivityBlocksViews {...props} />);
    fireEvent.press(await screen.findByText('Insights'));
    expect(await screen.findByTestId('activity-insights')).toBeTruthy();
    expect(screen.getByText('Coverage')).toBeTruthy();
    expect(screen.getByText("Which juz you've revised lately")).toBeTruthy();
    expect(screen.getByText('Consistency')).toBeTruthy();
    expect(screen.getByText('Weak spots')).toBeTruthy();
    expect(screen.getByText('Memorization')).toBeTruthy();
    // Pace hides under ten timed items; the coach's entry is gone (Revo's Ask replaces it).
    expect(screen.queryByText('Pace')).toBeNull();
    expect(screen.queryByText('Ask the coach')).toBeNull();
    expect(screen.queryByText(/as a share of all memorized pages/)).toBeNull();
    expect(screen.getAllByTestId(/^juz-tile-/)).toHaveLength(30);
  });

  it('lists a weak page and sends its pages to tomorrow', async () => {
    mockPages = [
      { pageNumber: 546, status: 'memorized', weaknessRating: 2 },
      { pageNumber: 547, status: 'memorized', weaknessRating: 2 },
      { pageNumber: 550, status: 'memorized', weaknessRating: 4 },
    ];
    render(<ActivityBlocksViews {...props} />);
    fireEvent.press(await screen.findByText('Insights'));
    // By surah and its pages, the mushaf's numbers a quiet detail after.
    expect(await screen.findByText('Al-Hashr, 2nd to 3rd page  pp. 546–547', { normalizer: plainText })).toBeTruthy();
    expect(screen.getByText('Weak now')).toBeTruthy();
    fireEvent.press(screen.getByText('Revise Al-Hashr, 2nd to 3rd page first tomorrow', { normalizer: plainText }));
    expect(props.onReviseTomorrow).toHaveBeenCalledWith([546, 547]);
    fireEvent.press(screen.getByTestId('weak-spot-546'));
    expect(props.onOpenPage).toHaveBeenCalledWith(546);
  });

  it('names the juz untouched the longest and plans its pages', async () => {
    const juz30 = Array.from({ length: 23 }, (_, i) => 582 + i);
    mockPages = juz30.map((pageNumber) => ({ pageNumber, status: 'memorized', weaknessRating: 4 }));
    render(<ActivityBlocksViews {...props} />);
    fireEvent.press(await screen.findByText('Insights'));
    expect(await screen.findByText('Juz 30, untouched the longest')).toBeTruthy();
    fireEvent.press(screen.getByTestId('insights-plan-it'));
    expect(props.onPlanIt).toHaveBeenCalledWith(juz30);
  });

  it('a juz with one page memorized is being learned, never the one untouched the longest [ACT-4]', async () => {
    mockPages = [{ pageNumber: 590, status: 'memorized', weaknessRating: 4 }];
    render(<ActivityBlocksViews {...props} />);
    fireEvent.press(await screen.findByText('Insights'));
    expect(await screen.findByLabelText('Juz 30, not memorized, learning')).toBeTruthy();
    expect(screen.queryByTestId('insights-untouched')).toBeNull();
  });

  it('Weak spots ends in "See all pages by strength", which opens every page by strength (ACT-12)', async () => {
    const onSeeAllPages = jest.fn();
    render(<ActivityBlocksViews {...props} onSeeAllPages={onSeeAllPages} onTurnOnSmartTracking={jest.fn()} />);
    fireEvent.press(await screen.findByText('Insights'));
    expect(await screen.findByText('Weak spots')).toBeTruthy();
    // With Smart Tracking on there is nothing to turn on.
    expect(screen.queryByTestId('insights-smart-tracking')).toBeNull();
    fireEvent.press(screen.getByText('See all pages by strength'));
    expect(onSeeAllPages).toHaveBeenCalledTimes(1);
  });

  it('without Smart Tracking one line in Weak spots’ place turns it on: a link, capped as chrome (ACT-12)', async () => {
    mockUser = { smartTrackingEnabled: false };
    const onTurnOnSmartTracking = jest.fn();
    render(<ActivityBlocksViews {...props} onSeeAllPages={jest.fn()} onTurnOnSmartTracking={onTurnOnSmartTracking} />);
    fireEvent.press(await screen.findByText('Insights'));
    const line = await screen.findByRole('link', { name: 'Turn on Smart Tracking to see your weak spots' });
    expect(screen.getByText('Turn on Smart Tracking to see your weak spots').props.maxFontSizeMultiplier).toBe(1.4);
    // Between Consistency and Memorization, where Weak spots would be.
    const order = ['Consistency', 'Turn on Smart Tracking to see your weak spots', 'Memorization'].map((t) =>
      JSON.stringify(screen.toJSON()).indexOf(`"${t}"`),
    );
    expect(order).toEqual([...order].sort((x, y) => x - y));
    expect(order.every((i) => i >= 0)).toBe(true);
    fireEvent.press(line);
    expect(onTurnOnSmartTracking).toHaveBeenCalledTimes(1);
  });

  it('without Smart Tracking no page is rated: no Weak spots, no Ask, no "See all"; the rest stays (ACT-12)', async () => {
    mockUser = { smartTrackingEnabled: false };
    mockPages = [{ pageNumber: 546, status: 'memorized', weaknessRating: 2 }];
    render(<ActivityBlocksViews {...props} onSeeAllPages={jest.fn()} />);
    fireEvent.press(await screen.findByText('Insights'));
    expect(await screen.findByText('Coverage')).toBeTruthy();
    expect(screen.getByText('Consistency')).toBeTruthy();
    expect(screen.getByText('Memorization')).toBeTruthy();
    expect(screen.queryByText('Weak spots')).toBeNull();
    expect(screen.queryByTestId('weak-spot-546')).toBeNull();
    expect(screen.queryByText(/Al-Hashr/, { normalizer: plainText })).toBeNull();
    expect(screen.queryByTestId('insights-see-all-pages')).toBeNull();
    expect(screen.queryByTestId('insights-ask-revo')).toBeNull();
  });
});

describe('Gaps in Activity (ACT-28)', () => {
  afterEach(() => jest.restoreAllMocks());

  describe('a gap on the calendar', () => {
    // Revised on 30 October and 4 November: a 4-day gap without revising, 31 October to 3 November (one day in October,
    // three in November).
    const items = {
      revisions: ['2026-10-30', '2026-11-04'].map((day) => ({ id: day, day, countsFor: day, pages: [582], skipped: [], assigned: [582], minutes: 10, occurredAt: null })),
      memorized: [],
      reads: [],
    };
    const storage = () => jest.requireMock('@react-native-async-storage/async-storage') as { getItem: jest.Mock };
    const service = () => jest.requireMock('../../../services/firestoreService') as { getActivityItemsBetween: jest.Mock };
    const empty = () => Promise.resolve({ revisions: [], memorized: [], reads: [] });
    beforeEach(() => {
      jest.spyOn(insightsGaps, 'gapsInsightsEnabled').mockReturnValue(true);
      jest.spyOn(gapsCycle, 'pushBack').mockReturnValue(null);
      service().getActivityItemsBetween.mockImplementation(() => Promise.resolve(items));
    });
    afterEach(() => {
      service().getActivityItemsBetween.mockImplementation(empty);
      storage().getItem.mockImplementation(() => Promise.resolve(null));
    });
    const openGap = async (onShowTop?: () => void) => {
      render(<ActivityBlocksViews {...props} onShowTop={onShowTop} />);
      fireEvent.press(await screen.findByText('Insights'));
      fireEvent.press(await screen.findByTestId('insights-gap-2026-10-31'));
    };
    // Layout doesn't run in Jest: the grid's width is given, as a phone's would be.
    const lay = (testID: string) => fireEvent(screen.getByTestId(testID), 'layout', { nativeEvent: { layout: { width: 393 } } });

    it('[ACT-28] opens Overview at the month holding most of it, its days without a revision marked; a day picked clears it', async () => {
      await openGap();
      expect(await screen.findByText('November 2026')).toBeTruthy();
      expect(screen.getByTestId('calendar-gap-cue')).toHaveTextContent('Gap, 31 Oct – 3 Nov · 4 days');
      lay('calendar-grid');
      // November's first week holds 1–4 November; the band carries on from October, so it begins flat there.
      expect(screen.getByTestId('calendar-gap-band-2026-11-01')).toBeTruthy();
      expect(screen.queryByTestId('calendar-gap-band-2026-11-08')).toBeNull();
      // Stepping back follows it into October.
      fireEvent.press(screen.getByLabelText('Previous month'));
      expect(await screen.findByText('October 2026')).toBeTruthy();
      expect(screen.getByTestId('calendar-gap-band-2026-10-25')).toBeTruthy();
      // A touch on the calendar: it goes (fading out: CalendarMonth.test).
      fireEvent.press(screen.getByTestId('calendar-day-2026-10-12'));
      expect(screen.queryByTestId('calendar-gap-cue')).toBeNull();
      expect(screen.queryByTestId('calendar-gap-band-2026-10-25')).toBeNull();
    });

    it('[ACT-28] asks the screen to start Overview at its top, where the month and the band show (they share one scroll)', async () => {
      const onShowTop = jest.fn();
      await openGap(onShowTop);
      expect(await screen.findByText('November 2026')).toBeTruthy();
      expect(onShowTop).toHaveBeenCalledTimes(1);
    });

    it('[ACT-28] in Week, the week it begins in, and › carries the band on into the next', async () => {
      storage().getItem.mockImplementation((key: string) => Promise.resolve(key === 'activity.calendarSpan' ? 'week' : null));
      await openGap();
      expect(await screen.findByText('Oct 25 – 31')).toBeTruthy();
      expect(screen.getByTestId('calendar-gap-cue')).toBeTruthy();
      lay('calendar-week');
      expect(screen.getByTestId('calendar-gap-band-2026-10-25')).toBeTruthy();
      fireEvent.press(screen.getByLabelText('Next week'));
      expect(await screen.findByText('Nov 1 – 7')).toBeTruthy();
      expect(screen.getByTestId('calendar-gap-band-2026-11-01')).toBeTruthy();
      expect(screen.getByTestId('calendar-gap-cue')).toBeTruthy();
    });

    it('Consistency’s figure opens a month with nothing marked', async () => {
      render(<ActivityBlocksViews {...props} />);
      fireEvent.press(await screen.findByText('Insights'));
      fireEvent.press(await screen.findByTestId('insights-gap-2026-10-31'));
      expect(await screen.findByTestId('calendar-gap-cue')).toBeTruthy();
      // Back to Insights and out again by a month: no mark comes with it.
      fireEvent.press(screen.getByText('Insights'));
      await screen.findByTestId('insights-gaps');
      fireEvent.press(screen.getByText('Overview'));
      expect(await screen.findByTestId('calendar-month')).toBeTruthy();
      expect(screen.queryByTestId('calendar-gap-cue')).toBeNull();
    });
  });

  it('[ACT-28] waits for Activity’s items: never drawn from the pages’ last revisions alone while they load', async () => {
    // Revisely Dev's gate, and no plan to read forwards (the full revision line isn't what this checks).
    jest.spyOn(insightsGaps, 'gapsInsightsEnabled').mockReturnValue(true);
    jest.spyOn(gapsCycle, 'pushBack').mockReturnValue(null);
    // The page says it was revised today, before the items have come.
    mockPages = [{ pageNumber: 582, status: 'memorized', weaknessRating: 4, lastRevisedDate: `${TODAY}T15:00:00.000Z` }];
    const service = jest.requireMock('../../../services/firestoreService') as { getActivityItemsBetween: jest.Mock };
    let arrive!: (items: unknown) => void;
    service.getActivityItemsBetween.mockReturnValue(new Promise((resolve) => (arrive = resolve)));
    try {
      render(<ActivityBlocksViews {...props} />);
      fireEvent.press(await screen.findByText('Insights'));
      expect(await screen.findByTestId('activity-insights')).toBeTruthy();
      // Before: "Today you revised" from the page alone, with nothing read to say what came before.
      expect(screen.queryByTestId('insights-gaps')).toBeNull();
      await act(async () => {
        arrive({
          revisions: [{ id: TODAY, day: TODAY, countsFor: TODAY, pages: [582], skipped: [], assigned: [582], minutes: 10, occurredAt: null }],
          memorized: [],
          reads: [],
        });
      });
      expect(await screen.findByTestId('insights-gaps')).toBeTruthy();
      expect(screen.getByTestId('insights-gaps-figure').props.accessibilityLabel).toBe('Today you revised');
      expect(screen.getByTestId('insights-gaps-summary').props.children).toBe('No gaps yet');
    } finally {
      service.getActivityItemsBetween.mockImplementation(() => Promise.resolve({ revisions: [], memorized: [], reads: [] }));
    }
  });
});
