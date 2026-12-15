// Memorized's rows and its minutes (MEM-19, ACT-64; Majd, Dec 9 2026, of his Dec 8: four sessions on Al-Isra's 3rd page under "Worked on ·
// Nothing marked" beside the 15 minutes that marked it: "shouldn't we show a memorized time total (ensuring we don't count duplicates from
// worked on and memorized)"). A session worked on, on a page the day marked, is a row of Memorized; its minutes are its rows' added up.
import React from 'react';
import { act, render, within } from '@testing-library/react-native';
import { DayBlocks } from '../DayBlocks';
import { setMemorizedLineForTests } from '../../../lib/release/memorizedLine';
import { storeAppBefore105 } from '../../../lib/release/testing';

// Written for the store app's screens before 1.0.5: they stay tested, switched off (lib/release/testing).
beforeEach(() => storeAppBefore105(true));
afterEach(() => storeAppBefore105(false));

jest.mock('@react-navigation/native', () => {
  const mockReact = require('react');
  return { useFocusEffect: (cb: () => void | (() => void)) => mockReact.useEffect(cb, [cb]) };
});
jest.mock('../../../context/ReadingTimerContext', () => ({ useReadingTimer: () => ({ timer: null }) }));
jest.mock('../../../context/AppContext', () => ({ useApp: () => ({ pages: [], user: { id: 'u1' }, logs: [] }) }));
jest.mock('../../../context/ThemeContext', () => ({
  useTheme: () => ({ palette: new Proxy({}, { get: () => '#000000' }), theme: new Proxy({}, { get: () => '#000000' }) }),
}));
const mockDay: { memorized: unknown[]; sessions: unknown[] } = { memorized: [], sessions: [] };
jest.mock('../../../services/firestoreService', () => ({
  getActivityItemsForDay: jest.fn(async () => ({ revisions: [], memorized: mockDay.memorized, reads: [], doneAhead: [], sessions: mockDay.sessions })),
}));
// The header's menu, kept for the test.
const mockMenus: { title: string; actions: { key: string; label: string }[] }[] = [];
jest.mock('../../v2/ContextMenu', () => ({
  ContextMenu: ({ visible, preview, actions }: { visible: boolean; preview?: { label: string }; actions: { key: string; label: string }[] }) => {
    if (visible) mockMenus.push({ title: preview?.label ?? '', actions });
    return null;
  },
}));
jest.mock('../../v2/ActionSheet', () => ({ ActionSheet: () => null }));
jest.mock('../TimedSittingSheet', () => ({ TimedSittingSheet: () => null }));
jest.mock('../../reciteMemory/RecitedSheet', () => ({ RecitedSheet: () => null }));
jest.mock('../../../lib/recordings', () => ({ listRecordings: jest.fn(async () => []) }));
jest.mock('../../../lib/release/journalDesign', () => ({ journalDesignEnabled: () => true }));
jest.mock('../../../lib/reciteMemory/takeAudio', () => ({ useTakeRecordings: () => new Set() }));
jest.mock('../../../lib/reciteMemory/store', () => ({ ...jest.requireActual('../../../lib/reciteMemory/store'), useMemoryRecords: () => [] }));

const DAY = '2026-12-08';
const AT = (h: number, m: number, s = 0) => Date.UTC(2026, 11, 9, h, m, s);
const session = (id: string, startedAt: number, heldSecs: number, more: Record<string, unknown> = {}) => ({
  v: 1,
  id,
  day: DAY,
  startedAt,
  endedAt: startedAt + heldSecs * 1000,
  timedSecs: 0,
  heldSecs,
  pages: [284],
  ayahs: [],
  recordings: [],
  takes: [],
  listened: null,
  pageSecs: { 284: heldSecs },
  ...more,
});
// Al-Isra 17:19–27, the end of its 3rd page (284).
const MARKED = [17019, 17020, 17021, 17022, 17023, 17024, 17025, 17026, 17027];

async function flush() {
  for (let i = 0; i < 5; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}
const noop = jest.fn();
function day() {
  return render(
    (
      <DayBlocks
        day={DAY}
        revisionNotes={[]}
        memorizationNotes={[]}
        readings={[]}
        notes={[]}
        onEditReading={noop}
        onEditNote={noop}
        onDeleteNote={noop}
        onDeleteAllNotes={noop}
        revisedLog={null}
        onDeleteRevised={noop}
        onDeleteMemorized={noop}
        onOpenRecording={noop}
        onDeleteReading={noop}
      />
    ) as never,
  );
}
const sessionOrder = (block: ReturnType<typeof render>['getByTestId'] extends (id: string) => infer E ? E : never) =>
  within(block as never)
    .getAllByTestId(/^activity-session-/)
    .map((n) => n.props.testID);

beforeEach(() => {
  setMemorizedLineForTests(true);
  mockMenus.length = 0;
});
afterEach(() => setMemorizedLineForTests(undefined));

describe('[MEM-19] [ACT-64] Memorized’s rows and its minutes', () => {
  it('Majd’s Dec 8: the four sessions worked on the page he then marked are Memorized’s rows, in time order; 1 + 1 + 2 + 5 + 15 make 24', async () => {
    mockDay.memorized = [{ id: DAY, day: DAY, pages: [284], minutes: null, verses: MARKED }];
    mockDay.sessions = [
      session('marked', AT(6, 19, 56), 922, { ayahs: MARKED, pageSecs: { 284: 920, 285: 2 } }),
      session('w1', AT(5, 44, 38), 79),
      // 44 seconds: no page held a minute, but its time went to 284.
      session('w2', AT(5, 46, 9), 44, { pages: [] }),
      session('w3', AT(5, 47, 3), 143),
      session('w4', AT(6, 13, 35), 304),
    ];
    const screen = day();
    await flush();
    expect(screen.queryByTestId('activity-block-worked')).toBeNull();
    const memorized = screen.getByTestId('activity-block-memorized');
    expect(sessionOrder(memorized)).toEqual(['activity-session-w1', 'activity-session-w2', 'activity-session-w3', 'activity-session-w4', 'activity-session-marked']);
    expect(screen.getByTestId('activity-block-memorized-subline').props.children).toBe('24 min');
    // The one that marked says what it marked; those worked on, on the day's one page, say only their time.
    expect(screen.getByTestId('session-passage-marked')).toBeTruthy();
    expect(screen.queryByTestId('session-passage-w1')).toBeNull();
    expect(screen.queryByTestId('activity-memorized-rest')).toBeNull();
  });

  it('one worked on another page stays under Worked on, and its minutes aren’t Memorized’s', async () => {
    mockDay.memorized = [{ id: DAY, day: DAY, pages: [284], minutes: null, verses: MARKED }];
    mockDay.sessions = [session('marked', AT(6, 19), 900, { ayahs: MARKED }), session('next', AT(7, 0), 300, { pages: [285], pageSecs: { 285: 300 } })];
    const screen = day();
    await flush();
    expect(sessionOrder(screen.getByTestId('activity-block-memorized'))).toEqual(['activity-session-marked']);
    expect(sessionOrder(screen.getByTestId('activity-block-worked'))).toEqual(['activity-session-next']);
    expect(screen.getByTestId('activity-block-memorized-subline').props.children).toBe('15 min');
  });

  it('a timer’s minutes a mark brought to the entry count once, in its row', async () => {
    mockDay.memorized = [{ id: DAY, day: DAY, pages: [284], minutes: 12, verses: MARKED }];
    mockDay.sessions = [session('timed', AT(6, 0), 760, { ayahs: MARKED, timedSecs: 720 })];
    const screen = day();
    await flush();
    expect(screen.getByTestId('activity-block-memorized-subline').props.children).toBe('12 min');
    expect(screen.queryByTestId('activity-memorized-rest')).toBeNull();
  });

  it('minutes typed in the entry that no row has are a row of their own, after the sessions', async () => {
    mockDay.memorized = [{ id: DAY, day: DAY, pages: [284], minutes: 10, verses: MARKED }];
    mockDay.sessions = [session('held', AT(6, 0), 300, { ayahs: MARKED })];
    const screen = day();
    await flush();
    const memorized = screen.getByTestId('activity-block-memorized');
    const rest = within(memorized).getByTestId('activity-memorized-rest');
    expect(within(rest).getByText('Added by hand')).toBeTruthy();
    expect(within(rest).getByText('10 min')).toBeTruthy();
    // 5 + 10.
    expect(screen.getByTestId('activity-block-memorized-subline').props.children).toBe('15 min');
  });

  it('with no session, the entry’s minutes are Memorized’s, and no row repeats them', async () => {
    mockDay.memorized = [{ id: DAY, day: DAY, pages: [284], minutes: 25, verses: MARKED }];
    mockDay.sessions = [];
    const screen = day();
    await flush();
    expect(screen.getByTestId('activity-block-memorized-subline').props.children).toBe('25 min');
    expect(screen.queryByTestId('activity-memorized-rest')).toBeNull();
  });

  it('Memorized’s menu deletes one it holds that marked nothing, by its time', async () => {
    mockDay.memorized = [{ id: DAY, day: DAY, pages: [284], minutes: null, verses: MARKED }];
    mockDay.sessions = [session('marked', AT(6, 19), 900, { ayahs: MARKED }), session('w1', AT(5, 44), 79)];
    const screen = day();
    await flush();
    await act(async () => {
      const { fireEvent } = require('@testing-library/react-native');
      fireEvent(screen.getByTestId('activity-block-memorized-header'), 'longPress');
    });
    const labels = mockMenus[mockMenus.length - 1].actions.map((a) => a.label);
    expect(mockMenus[mockMenus.length - 1].title).toBe('Memorized');
    expect(labels).toContain('Delete');
    expect(labels.some((l) => /^Delete \d{1,2}:44/.test(l))).toBe(true);
  });
});
