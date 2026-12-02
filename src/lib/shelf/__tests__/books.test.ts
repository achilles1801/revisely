// What each book is and what the page says of them (ACT-60): late by the plan and not by days, dated as Last revised has it.
import { shiftDay } from '../../dayKeys';
import { getJuzForPage, getPagesForJuz } from '../../quranData';
import { lastRevisedRows } from '../../lastRevised';
import { lateBooks, pickedPart, shelfAction, shelfOf, shelfSays, surahsIn, type ShelfInput } from '../books';

const TODAY = '2026-12-01';
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
/** `wait`: days since a page was revised; null never. `since`: days since it was memorized. */
function input(memorized: number[], wait: (p: number) => number | null, o: Partial<ShelfInput> = {}, since = 60): ShelfInput {
  return {
    memorized,
    last: (p) => (wait(p) == null ? null : shiftDay(TODAY, -wait(p)!)),
    since: () => shiftDay(TODAY, -since),
    today: TODAY,
    cycleDays: 23,
    comesRound: new Map(memorized.map((p) => [p, shiftDay(TODAY, p % 20)])),
    ...o,
  };
}
const ALL = range(1, 604);
const juz = (...n: number[]) => n.flatMap(getPagesForJuz);

it('a book for each juz there is something of, dated by its least recently revised page, as Last revised has it', () => {
  const of = input([...juz(30), ...juz(1).slice(0, 5)], (p) => (p === 590 ? 12 : p > 400 ? 2 : 7));
  const shelf = shelfOf(of);
  expect(shelf.books.map((b) => [b.number, b.pages, b.total, b.oldest.wait, b.late])).toEqual([
    [1, 5, 21, 7, 0],
    [30, 23, 23, 12, 0],
  ]);
  const rows = new Map(lastRevisedRows('juz', of).map((r) => [r.number, r.oldest]));
  for (const b of shelf.books) expect(b.oldest).toEqual(rows.get(b.number));
  // When the page that dates it comes round, not the juz's first.
  expect(shelf.books[1].next).toBe(shiftDay(TODAY, 590 % 20));
});

it('a surah in two juz is in both books, with one set of days: its own', () => {
  const shelf = shelfOf(input(juz(1, 2), (p) => (p === 30 ? 9 : 1)));
  expect(shelf.surahs.get(2)).toMatchObject({ juz: [1, 2], pages: 40, oldest: { page: 30, wait: 9 } });
  expect(surahsIn(shelf, 1).map((s) => s.number)).toEqual([1, 2]);
  expect(surahsIn(shelf, 2).map((s) => s.number)).toEqual([2]);
  // Only the juz it is memorized in.
  expect(shelfOf(input(juz(2), () => 1)).surahs.get(2)!.juz).toEqual([2]);
});

it('late is by the plan and not by days: three days on a 2-day plan, and never with no plan', () => {
  expect(lateBooks(shelfOf(input(juz(30), () => 3, { cycleDays: 2 })))).toHaveLength(1);
  expect(lateBooks(shelfOf(input(juz(30), () => 59, { cycleDays: 60 })))).toEqual([]);
  expect(lateBooks(shelfOf(input(juz(30), () => 900, { cycleDays: null })))).toEqual([]);
  // The day it comes round it isn't late yet.
  expect(lateBooks(shelfOf(input(juz(30), () => 23)))).toEqual([]);
});

it('the longest wait first; never revised waits longest, and equals keep the mushaf’s order', () => {
  const waits: Record<number, number | null> = { 1: 30, 2: null, 3: 40, 4: 30 };
  const shelf = shelfOf(input(juz(1, 2, 3, 4), (p) => waits[getJuzForPage(p)]));
  expect(lateBooks(shelf).map((b) => b.number)).toEqual([2, 3, 1, 4]);
  const even = shelfOf(input(juz(1, 2), () => 30));
  expect(lateBooks(even).map((b) => b.number)).toEqual([1, 2]);
});

it('its light: full today, half way through the plan half, none when it has waited all of it, whatever the plan', () => {
  const light = (wait: number, cycleDays: number | null) => shelfOf(input(juz(30), () => wait, { cycleDays })).books[0].light;
  expect([light(0, 2), light(1, 2), light(2, 2), light(9, 2)]).toEqual([1, 0.5, 0, 0]);
  expect([light(0, 60), light(30, 60), light(60, 60)]).toEqual([1, 0.5, 0]);
  // With no plan, against the longest wait there is.
  const none = shelfOf(input(juz(29, 30), (p) => (p >= 582 ? 40 : 10), { cycleDays: null }));
  expect(none.books.map((b) => b.light)).toEqual([0.75, 0]);
});

describe('what it says', () => {
  const kind = (of: ShelfInput) => shelfSays(shelfOf(of)).kind;
  it('nothing memorized, one juz, nothing late, some late, the first time round', () => {
    expect(kind(input([], () => null))).toBe('empty');
    expect(kind(input(juz(30), () => 3))).toBe('one');
    expect(kind(input(ALL, (p) => p % 20))).toBe('onTime');
    expect(kind(input(ALL, (p) => (p < 22 ? 30 : 3)))).toBe('late');
    // Over a fifth not revised yet, and under 30 days on record: the first time round, not late.
    expect(shelfSays(shelfOf(input(juz(29, 30), (p) => (p < 582 ? 1 : null), {}, 5)))).toEqual({ kind: 'first', done: 20, of: 43, until: shiftDay(TODAY, 19) });
  });
  it('the one that has waited longest: the first of equals, and one not revised yet only when nothing was', () => {
    expect(shelfSays(shelfOf(input(ALL, (p) => (p > 400 && p < 480 ? 14 : 3))))).toMatchObject({ kind: 'onTime', plan: true, longest: { number: 20 } });
    const some = shelfSays(shelfOf(input(juz(28, 29, 30), (p) => (p === 604 ? null : 5), {}, 8)));
    expect(some).toMatchObject({ kind: 'onTime', longest: { number: 28 } });
    expect(shelfSays(shelfOf(input(ALL, () => 400, { cycleDays: null })))).toMatchObject({ kind: 'onTime', plan: false });
  });
});

describe('the one action', () => {
  const act = (of: ShelfInput, o: Partial<{ perDay: number; todayLeft: boolean }> = {}) => shelfAction(shelfOf(of), { perDay: 20, todayLeft: true, ...o });
  it('the late pages first tomorrow, exactly those, while they are two days’ worth or 20', () => {
    expect(act(input(ALL, (p) => (p <= 40 ? 30 : 3)))).toEqual({ kind: 'first', pages: range(1, 40) });
    expect(act(input(ALL, (p) => (p <= 41 ? 30 : 3)))).toBeNull();
    expect(act(input(juz(30), (p) => (p < 602 ? 30 : 1)), { perDay: 2 })).toEqual({ kind: 'first', pages: range(582, 601) });
  });
  it('over half late: today’s pages, while today has some', () => {
    expect(act(input(ALL, () => 36))).toEqual({ kind: 'today' });
    expect(act(input(ALL, () => 36), { todayLeft: false })).toBeNull();
  });
  it('nothing late: none', () => expect(act(input(ALL, () => 3))).toBeNull());
});

it('what is picked is gone when it is no longer memorized', () => {
  const shelf = shelfOf(input(juz(30), () => 3));
  expect(pickedPart(shelf, { of: 'juz', number: 30 })?.pages).toBe(23);
  expect(pickedPart(shelf, { of: 'surah', number: 78 })?.pages).toBe(2);
  expect(pickedPart(shelf, { of: 'juz', number: 1 })).toBeNull();
  expect(pickedPart(shelf, null)).toBeNull();
});
