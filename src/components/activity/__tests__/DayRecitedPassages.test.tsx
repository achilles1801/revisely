// [RMEM-10] Recited by passage (Revisely Dev; Settings › Testing, off unless turned on): a day's takes of one stretch are one
// row, "3 takes · 9:41 PM–10:05 PM · 2, 1, 0 mistakes", its takes a tap away (the after-the-take review, Dec 9 2026: three
// takes of one page were three rows that looked alike).
import React from 'react';
import { Dimensions } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { DayBlocks } from '../DayBlocks';
import { i18n } from '../../../i18n';
import { find, tooWide, type HostNode } from '../../../../jest/staticFit';
import { takeClock } from '../../../lib/reciteMemory/describe';

jest.mock('@react-navigation/native', () => {
  const mockReact = require('react');
  return { useFocusEffect: (cb: () => void | (() => void)) => mockReact.useEffect(cb, [cb]) };
});
jest.mock('../../../context/ReadingTimerContext', () => ({ useReadingTimer: () => ({ timer: null }) }));
jest.mock('../../../context/AppContext', () => ({ useApp: () => ({ pages: [], user: { id: 'u1' }, logs: [] }) }));
jest.mock('../../../context/ThemeContext', () => {
  const { paletteV2 } = require('../../../theme/v2');
  return { useTheme: () => ({ palette: paletteV2(false, 'indigo'), theme: {}, isDark: false }) };
});
jest.mock('../../../services/firestoreService', () => ({
  getActivityItemsForDay: jest.fn(async () => ({ revisions: [], memorized: [], reads: [], doneAhead: [], sessions: [] })),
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
let mockByPassage = true;
jest.mock('../../../lib/reciteCheck/settings', () => ({
  ...jest.requireActual('../../../lib/reciteCheck/settings'),
  useRecitedByPassage: () => mockByPassage,
}));
// Each take row as its id (and whether it is set in under its passage); the passage row is the real one.
jest.mock('../../reciteMemory/TakeRows', () => {
  const actual = jest.requireActual('../../reciteMemory/TakeRows');
  const { Text: MockText } = require('react-native');
  return {
    ...actual,
    useQuranWordsWhen: () => require('../../../lib/recite/__fixtures__/quranWords').quranWords(),
    TakeDayRow: ({ take, nested }: { take: { id: string }; nested?: boolean }) => <MockText testID={`take-row-${take.id}`}>{nested ? `${take.id} (in)` : take.id}</MockText>,
  };
});

const DAY = '2026-12-10';
// The day's clock in the tests' zone (UTC).
const at = (h: number, m: number) => Date.UTC(2026, 11, 10, h, m);
const PAGE = { from: 31413, to: 31458 };
const OTHER = { from: 31600, to: 31640 };
const take = (id: string, createdAt: number, where: { from: number; to: number }, mistakes: number, over: Record<string, unknown> = {}) => ({
  id, kind: 'take', take: `k-${id}`, createdAt, rev: 1, day: DAY, ...where, secs: 120, mistakes, tajweed: 0, unclear: 0,
  accuracy: 1 - mistakes / 124, marks: [], passed: [], level: 'words', hidden: false, recordingId: null, ...over,
});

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
const ids = (root: ReturnType<typeof within>) => root.queryAllByTestId(/^(take-row-|activity-passage-head)/).map((n) => n.props.testID as string);
const line = () => ([screen.getByTestId('activity-passage-line').props.children].flat() as unknown[]).join('');

beforeEach(() => {
  mockByPassage = true;
  mockRecords.splice(
    0,
    mockRecords.length,
    take('t1', at(21, 41), PAGE, 2),
    take('t2', at(21, 52), PAGE, 1),
    take('o1', at(21, 58), OTHER, 0),
    take('t3', at(22, 5), PAGE, 0),
  );
});
afterEach(async () => {
  await i18n.changeLanguage('en');
  jest.restoreAllMocks();
});

describe('[RMEM-10] Recited by passage', () => {
  it('a passage’s takes are one row where the newest is: how many, when, their mistakes oldest first, and the newest take’s figure', async () => {
    day();
    await flush();
    const recited = within(screen.getByTestId('activity-block-recited'));
    expect(ids(recited)).toEqual(['activity-passage-head', 'take-row-o1']);
    expect(screen.getByTestId('activity-passage-count').props.children).toBe('3');
    expect(line()).toBe(`3 takes · ${takeClock(at(21, 41))}–${takeClock(at(22, 5))} · 2, 1, 0 mistakes`);
    expect(screen.getByTestId('activity-passage-score').props.children).toBe('100%');
    // The block still counts every take.
    expect(recited.getByText('4 takes')).toBeTruthy();
  });

  it('a tap opens it to its takes under it, set in, newest first; again closes it', async () => {
    day();
    await flush();
    const head = () => screen.getByTestId('activity-passage-head');
    expect(head().props.accessibilityState).toMatchObject({ expanded: false });
    fireEvent.press(head());
    const recited = within(screen.getByTestId('activity-block-recited'));
    expect(ids(recited)).toEqual(['activity-passage-head', 'take-row-t3', 'take-row-t2', 'take-row-t1', 'take-row-o1']);
    expect(screen.getByTestId('take-row-t3').props.children).toBe('t3 (in)');
    expect(screen.getByTestId('take-row-o1').props.children).toBe('o1');
    expect(head().props.accessibilityState).toMatchObject({ expanded: true });
    expect(head().props.accessibilityHint).toBe('Hides its takes');
    fireEvent.press(head());
    expect(ids(recited)).toEqual(['activity-passage-head', 'take-row-o1']);
  });

  it('a take never checked says “–” in the list', async () => {
    mockRecords.splice(0, mockRecords.length, take('t1', at(21, 41), PAGE, 0, { take: null, marks: [], unfinished: true }), take('t2', at(21, 52), PAGE, 1));
    day();
    await flush();
    expect(line()).toMatch(/ · –, 1 mistakes$/);
  });

  it('off (the default): a take a row, as before', async () => {
    mockByPassage = false;
    day();
    await flush();
    const recited = within(screen.getByTestId('activity-block-recited'));
    expect(ids(recited)).toEqual(['take-row-t3', 'take-row-o1', 'take-row-t2', 'take-row-t1']);
  });

  it('in Arabic, its numbers in Arabic-Indic digits', async () => {
    await i18n.changeLanguage('ar');
    day();
    await flush();
    expect(screen.getByTestId('activity-passage-count').props.children).toBe('٣');
    expect(line()).toMatch(/الأخطاء: ٢، ١، ٠$/);
  });
});

const PHONES = { SE: 375, 'Pro Max': 440 } as const;
const SIZES = { usual: 1, largest: 3.12 } as const;
/** The day's column (DayBlockFrame): 64 to the left, 16 to the right. */
const COLUMN = 80;
describe.each(Object.keys(PHONES) as (keyof typeof PHONES)[])('[RMEM-10] its row on an %s', (phone) => {
  describe.each(['en', 'ar'] as const)('in %s', (lang) => {
    it.each(Object.keys(SIZES) as (keyof typeof SIZES)[])('at the %s text no word is wider than the column, with the most takes there are', async (size) => {
      await i18n.changeLanguage(lang);
      jest.spyOn(Dimensions, 'get').mockReturnValue({ width: PHONES[phone], height: 667, scale: 3, fontScale: SIZES[size] });
      mockRecords.splice(0, mockRecords.length, ...Array.from({ length: 12 }, (_, i) => take(`t${i}`, at(10, i * 4), PAGE, 12 - i)));
      day();
      await flush();
      const tree = screen.toJSON() as unknown as HostNode | HostNode[];
      const row = (Array.isArray(tree) ? tree : [tree]).map((n) => find(n, 'activity-passage-head')).find((n) => n != null) ?? null;
      expect(row).not.toBeNull();
      expect(tooWide(row!, PHONES[phone] - COLUMN, SIZES[size])).toEqual([]);
      screen.unmount();
    });
  });
});
