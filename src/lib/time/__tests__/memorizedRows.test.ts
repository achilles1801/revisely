import { dayMemorizingMinutes, entryRest, memorizedTotal, memorizingByDay, pagesOn, underMemorized } from '../memorizedRows';
import type { MemorizingSession } from '../../memorizing/session';

const MARKED = [17019, 17020, 17021];
const session = (more: Partial<MemorizingSession>): MemorizingSession => ({
  v: 1,
  id: 's',
  day: '2026-12-08',
  startedAt: 0,
  endedAt: 1,
  timedSecs: 0,
  heldSecs: 0,
  pages: [],
  ayahs: [],
  recordings: [],
  takes: [],
  listened: null,
  ...more,
});

describe('[MEM-19] [ACT-64] Memorized’s rows and what they add up to', () => {
  it('a session’s pages: those held a minute, and any its time went to', () => {
    expect(pagesOn(session({ pages: [284] }))).toEqual([284]);
    expect(pagesOn(session({ pages: [], pageSecs: { 284: 44 } }))).toEqual([284]);
    expect(pagesOn(session({ pages: [285], pageSecs: { 284: 920, 285: 2 } }))).toEqual([284, 285]);
  });

  it('under Memorized: it marked what the entry holds, or it was on a page the entry has', () => {
    const entry = new Set(MARKED);
    const pages = new Set([284]);
    expect(underMemorized(session({ ayahs: MARKED }), entry, pages)).toBe(true);
    expect(underMemorized(session({ pages: [], pageSecs: { 284: 44 } }), entry, pages)).toBe(true);
    expect(underMemorized(session({ pages: [285] }), entry, pages)).toBe(false);
    // Nowhere known: Worked on keeps it.
    expect(underMemorized(session({ listened: { secs: 30, reciter: 'x' } }), entry, pages)).toBe(false);
  });

  it('the entry’s rest: less a timer’s minutes a mark brought and a sitting’s, never below none', () => {
    expect(entryRest(12, [session({ ayahs: MARKED, timedSecs: 720 })], 0)).toBe(0);
    expect(entryRest(10, [session({ ayahs: MARKED, heldSecs: 300 })], 0)).toBe(10);
    expect(entryRest(20, [], 20)).toBe(0);
    expect(entryRest(5, [], 20)).toBe(0);
    expect(entryRest(0, [session({ ayahs: MARKED, timedSecs: 720 })], 0)).toBe(0);
    // Undone (the entry holds none of what it marked) and the entry still as much as the timers gave: in it all the same.
    expect(entryRest(12, [session({ ayahs: [1], timedSecs: 720 })], 0)).toBe(0);
  });

  it('Majd’s Dec 8: 1 + 1 + 2 + 5 + 15 make 24', () => {
    const rows = [79, 44, 143, 304, 922].map((heldSecs) => session({ heldSecs }));
    expect(memorizedTotal(rows, 0, 0)).toBe(24);
    expect(memorizedTotal([session({ heldSecs: 300 })], 0, 10)).toBe(15);
    expect(memorizedTotal([], 20, 0)).toBe(20);
  });

  it('[ACT-64] a day’s memorizing for its card: every session’s, Memorized’s and Worked on’s, and the entry’s rest; not its sittings’', () => {
    // Majd’s Dec 8: 15 + 1 + 1 + 2 + 5, the entry with no minutes.
    const dec8 = [922, 79, 44, 143, 304].map((heldSecs, k) => session({ id: `s${k}`, heldSecs, ayahs: k === 0 ? MARKED : [] }));
    expect(dayMemorizingMinutes(0, dec8, 0)).toBe(24);
    // A timer's 12 a mark brought to the entry: once.
    expect(dayMemorizingMinutes(12, [session({ ayahs: MARKED, timedSecs: 720 })], 0)).toBe(12);
    // Typed in the entry beside a session on screen 5 minutes: 5 + 10.
    expect(dayMemorizingMinutes(10, [session({ ayahs: MARKED, heldSecs: 300 })], 0)).toBe(15);
    // A sitting's 20 in the entry: the card has it as a reading.
    expect(dayMemorizingMinutes(20, [], 20)).toBe(0);
    // What the year keeps of a session: its minutes and what its mark brought (absent in one kept before: maybe in the entry).
    expect(dayMemorizingMinutes(12, [{ id: 'y', day: '2026-12-08', pages: [284], minutes: 12, markTimed: 12 }], 0)).toBe(12);
    expect(dayMemorizingMinutes(10, [{ id: 'y', day: '2026-12-08', pages: [284], minutes: 5, markTimed: 0 }], 0)).toBe(15);
    expect(dayMemorizingMinutes(12, [{ id: 'y', day: '2026-12-08', pages: [284], minutes: 12 }], 0)).toBe(12);
  });

  it('[ACT-64] each day’s memorizing: a sitting whose pages were all memorized that day is the reading’s, another day’s nothing', () => {
    const entries = [
      { day: '2026-12-07', pages: [283], minutes: 30 },
      { day: '2026-12-08', pages: [284], minutes: null },
    ];
    const sessions = [{ id: 'a', day: '2026-12-08', pages: [284], minutes: 15, markTimed: 0 }];
    const reads = [
      { day: '2026-12-07', pages: [283], minutes: 30 },
      { day: '2026-12-07', pages: [10], minutes: 5 },
    ];
    expect([...memorizingByDay(entries, sessions, reads)]).toEqual([['2026-12-08', 15]]);
    expect([...memorizingByDay(entries, sessions, [])]).toEqual([
      ['2026-12-07', 30],
      ['2026-12-08', 15],
    ]);
  });
});
