// Where a day's takes are (ACT-64, SESS-11, RMEM-5; Majd, Dec 8 2026: "don't u think the way time spent revising total is kinda
// confusing? this was a mix of doing recorded sessions and later doing (on its own) timer sessions"): one made in the revision is a row
// of Revised, in time order with its timers; one made memorizing is under its session; Recited has the rest.
import React from 'react';
import { act, render, within } from '@testing-library/react-native';
import { Text } from 'react-native';
import { DayBlocks } from '../DayBlocks';

jest.mock('@react-navigation/native', () => {
  const mockReact = require('react');
  return { useFocusEffect: (cb: () => void | (() => void)) => mockReact.useEffect(cb, [cb]) };
});
jest.mock('../../../context/ReadingTimerContext', () => ({ useReadingTimer: () => ({ timer: null }) }));
jest.mock('../../../context/AppContext', () => ({ useApp: () => ({ pages: [], user: { id: 'u1' }, logs: [] }) }));
jest.mock('../../../context/ThemeContext', () => ({
  useTheme: () => ({ palette: new Proxy({}, { get: () => '#000000' }), theme: new Proxy({}, { get: () => '#000000' }) }),
}));
const mockSession = { v: 1, id: 'm1', day: '2026-12-07', startedAt: 0, endedAt: 1, timedSecs: 0, heldSecs: 600, pages: [582], ayahs: [], recordings: [], takes: ['t-mem'], listened: null };
jest.mock('../../../services/firestoreService', () => ({
  getActivityItemsForDay: jest.fn(async () => ({
    revisions: [{ id: '2026-12-07', day: '2026-12-07', countsFor: '2026-12-07', pages: [247, 248], skipped: [], assigned: [247, 248], minutes: 23 }],
    memorized: [],
    reads: [],
    doneAhead: [],
    sessions: [mockSession],
  })),
}));
jest.mock('../../v2/ContextMenu', () => ({ ContextMenu: () => null }));
jest.mock('../TimedSittingSheet', () => ({ TimedSittingSheet: () => null }));
jest.mock('../../v2/ActionSheet', () => ({ ActionSheet: () => null }));
jest.mock('../../reciteMemory/RecitedSheet', () => ({ RecitedSheet: () => null }));
jest.mock('../../../lib/recordings', () => ({ listRecordings: jest.fn(async () => []) }));
jest.mock('../../../lib/reciteLive/availability', () => ({
  ...jest.requireActual('../../../lib/reciteLive/availability'),
  reciteLiveForAccount: () => true,
}));
jest.mock('../../../lib/release/journalDesign', () => ({ journalDesignEnabled: () => true }));
jest.mock('../../../lib/reciteMemory/takeAudio', () => ({ useTakeRecordings: () => new Set() }));
const mockRecords: unknown[] = [];
jest.mock('../../../lib/reciteMemory/store', () => ({
  ...jest.requireActual('../../../lib/reciteMemory/store'),
  useMemoryRecords: () => mockRecords,
}));
// Each take row: its id, and its menu's actions kept for the test.
const mockActions: Record<string, { key: string; onPress: () => void }[]> = {};
jest.mock('../../reciteMemory/TakeRows', () => {
  const actual = jest.requireActual('../../reciteMemory/TakeRows');
  const { Text: MockText } = require('react-native');
  return {
    ...actual,
    useQuranWordsWhen: () => require('../../../lib/recite/__fixtures__/quranWords').quranWords(),
    TakeDayRow: ({ take, actions, note }: { take: { id: string }; actions: { key: string; onPress: () => void }[]; note?: string }) => {
      mockActions[take.id] = actions;
      return <MockText testID={`take-row-${take.id}`}>{note ? `${take.id} · ${note}` : take.id}</MockText>;
    },
  };
});

const DAY = '2026-12-07';
const at = (h: number, m: number) => Date.UTC(2026, 11, 8, h, m);
const take = (id: string, createdAt: number, secs: number) => ({ id, kind: 'take', createdAt, rev: 1, day: DAY, from: 31413, to: 31458, secs, marks: [], passed: [] });

async function flush() {
  for (let i = 0; i < 5; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}
const noop = jest.fn();

function day(timed: { id: string; from: number; to: number; minutes: number; added: number }[]) {
  const log = { id: DAY, date: DAY, assignedPages: [247, 248], pagesRevised: [247, 248], pagesSkipped: [], weaknessUpdates: [], durationMinutes: 23, timed };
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
        revisedLog={log as never}
        onDeleteRevised={noop}
        onDeleteMemorized={noop}
        onOpenRecording={noop}
        onDeleteReading={noop}
      />
    ) as never,
  );
}

describe('[ACT-64] where a day’s takes are', () => {
  it('Majd’s Dec 7: the takes made revising are Revised’s rows, in time order with its timer; one memorizing is its session’s; Recited has the rest', async () => {
    mockRecords.splice(0, mockRecords.length, take('t1', at(9, 7), 315), take('t2', at(9, 13), 438), take('t-mem', at(10, 0), 60), take('t-other', at(11, 0), 120));
    const screen = day([
      { id: 'take:t1', from: at(9, 7), to: at(9, 7) + 315_000, minutes: 5, added: 5 },
      { id: 'take:t2', from: at(9, 13), to: at(9, 13) + 438_000, minutes: 7, added: 7 },
      { id: 'timer1', from: at(9, 23), to: at(9, 34), minutes: 11, added: 11 },
    ]);
    await flush();
    const revised = screen.getByTestId('activity-block-revised');
    const order = within(revised)
      .getAllByTestId(/^(take-row-|activity-timer-)/)
      .map((n) => n.props.testID);
    expect(order).toEqual(['take-row-t1', 'take-row-t2', 'activity-timer-timer1']);
    expect(within(revised).getByText(/23 min/)).toBeTruthy();
    // The memorizing take is under its session, not Recited.
    expect(within(screen.getByTestId('activity-session-m1')).getByTestId('take-row-t-mem')).toBeTruthy();
    const recited = screen.getByTestId('activity-block-recited');
    expect(within(recited).queryByTestId('take-row-t1')).toBeNull();
    expect(within(recited).queryByTestId('take-row-t-mem')).toBeNull();
    expect(within(recited).getByTestId('take-row-t-other')).toBeTruthy();
    expect(within(recited).getByText(/2 min/)).toBeTruthy();
  });

  it('with Count my time, what the clock counted besides the takes is a row of its own after them: the rows add up to Revised', async () => {
    // Majd's Dec 8: the clock ran through his takes, so they added nothing, and Revised said more than its rows.
    mockRecords.splice(0, mockRecords.length, take('t1', at(9, 7), 180), take('t2', at(9, 13), 720));
    const screen = day([
      { id: 'take:t1', from: at(9, 7), to: at(9, 7) + 180_000, minutes: 3, added: 0 },
      { id: 'take:t2', from: at(9, 13), to: at(9, 13) + 720_000, minutes: 12, added: 0 },
    ]);
    await flush();
    const revised = screen.getByTestId('activity-block-revised');
    const order = within(revised)
      .getAllByTestId(/^(take-row-|activity-revision-rest)/)
      .map((n) => n.props.testID);
    expect(order).toEqual(['take-row-t1', 'take-row-t2', 'activity-revision-rest']);
    const rest = within(revised).getByTestId('activity-revision-rest');
    expect(within(rest).getByText('Rest of the revision')).toBeTruthy();
    // 3 + 12 + 8 = Revised's 23.
    expect(within(rest).getByText('8 min')).toBeTruthy();
  });

  it('no rest row when the rows are all of it (Dec 7: 5 + 7 + 11 = 23)', async () => {
    mockRecords.splice(0, mockRecords.length, take('t1', at(9, 7), 315), take('t2', at(9, 13), 438));
    const screen = day([
      { id: 'take:t1', from: at(9, 7), to: at(9, 7) + 315_000, minutes: 5, added: 5 },
      { id: 'take:t2', from: at(9, 13), to: at(9, 13) + 438_000, minutes: 7, added: 7 },
      { id: 'timer1', from: at(9, 23), to: at(9, 34), minutes: 11, added: 11 },
    ]);
    await flush();
    expect(screen.queryByTestId('activity-revision-rest')).toBeNull();
  });

  it('a take during a timer says so: its moments count once, in the timer’s', async () => {
    mockRecords.splice(0, mockRecords.length, take('t1', at(9, 10), 300));
    const screen = day([
      { id: 'timer1', from: at(9, 0), to: at(9, 30), minutes: 30, added: 25 },
      { id: 'take:t1', from: at(9, 10), to: at(9, 15), minutes: 5, added: 5 },
    ]);
    await flush();
    expect(screen.getByTestId('take-row-t1').props.children).toBe('t1 · during the timer');
    expect(screen.queryByTestId('activity-block-recited')).toBeNull();
    expect(Text).toBeTruthy();
  });
});
