import { entryRest, memorizedTotal, pagesOn, underMemorized } from '../memorizedRows';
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
    const entry = new Set(MARKED);
    expect(entryRest(12, [session({ ayahs: MARKED, timedSecs: 720 })], entry, 0)).toBe(0);
    expect(entryRest(10, [session({ ayahs: MARKED, heldSecs: 300 })], entry, 0)).toBe(10);
    expect(entryRest(20, [], entry, 20)).toBe(0);
    expect(entryRest(5, [], entry, 20)).toBe(0);
    expect(entryRest(0, [session({ ayahs: MARKED, timedSecs: 720 })], entry, 0)).toBe(0);
    // Undone (the entry holds none of what it marked) and the entry still as much as the timers gave: in it all the same.
    expect(entryRest(12, [session({ ayahs: [1], timedSecs: 720 })], entry, 0)).toBe(0);
  });

  it('Majd’s Dec 8: 1 + 1 + 2 + 5 + 15 make 24', () => {
    const rows = [79, 44, 143, 304, 922].map((heldSecs) => session({ heldSecs }));
    expect(memorizedTotal(rows, 0, 0)).toBe(24);
    expect(memorizedTotal([session({ heldSecs: 300 })], 0, 10)).toBe(15);
    expect(memorizedTotal([], 20, 0)).toBe(20);
  });
});
