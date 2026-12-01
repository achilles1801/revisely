// The shelf (lib/shelf; ACT-60), for any memorized pages, plan and history, on any phone and at any text size: every juz there is
// something of has one book, dated as Last revised dates it; late is by the plan; no book is over another or too thin for its words, and
// a finger finds the book it is on.

import fc from 'fast-check';
import { shiftDay } from '../../../src/lib/dayKeys';
import { lastRevisedRows } from '../../../src/lib/lastRevised';
import { getJuzForPage } from '../../../src/lib/quranData';
import { lateBooks, pickedPart, shelfAction, shelfOf, shelfSays, surahsIn, type ShelfInput } from '../../../src/lib/shelf/books';
import { bookAt, shelfLayout, shelfStep } from '../../../src/lib/shelf/layout';
import { pickedWords, restWords, spine, spineLetters } from '../../../src/lib/shelf/words';

const TODAY = '2026-12-01';
/** Runs of pages, as someone memorizes: each with how long since it was revised (null: never) and since it was memorized. */
const account = fc
  .record({
    runs: fc.array(
      fc.record({
        from: fc.integer({ min: 1, max: 604 }),
        pages: fc.integer({ min: 1, max: 60 }),
        wait: fc.option(fc.integer({ min: 0, max: 400 }), { nil: null, freq: 5 }),
        since: fc.integer({ min: 0, max: 500 }),
      }),
      { maxLength: 12 },
    ),
    cycleDays: fc.option(fc.integer({ min: 1, max: 60 }), { nil: null, freq: 8 }),
    held: fc.integer({ min: 1, max: 5 }),
  })
  .map(({ runs, cycleDays, held }): ShelfInput => {
    const wait = new Map<number, number | null>();
    const since = new Map<number, number>();
    for (const r of runs)
      for (let p = r.from; p < Math.min(605, r.from + r.pages); p++) {
        wait.set(p, r.wait);
        since.set(p, Math.max(r.since, r.wait ?? 0));
      }
    const memorized = [...wait.keys()];
    return {
      memorized,
      last: (p) => (wait.get(p) == null ? null : shiftDay(TODAY, -wait.get(p)!)),
      since: (p) => (since.has(p) ? shiftDay(TODAY, -since.get(p)!) : null),
      today: TODAY,
      cycleDays,
      comesRound: cycleDays == null ? undefined : new Map(memorized.filter((p) => p % held === 0).map((p) => [p, shiftDay(TODAY, p % (cycleDays + 1))])),
    };
  });
const phone = fc.record({ width: fc.integer({ min: 304, max: 600 }), height: fc.integer({ min: 120, max: 700 }), fontScale: fc.double({ min: 0.8, max: 3.2, noNaN: true }) });

describe('[ACT-60] [ACT-30] the books', () => {
  it('one for each juz there is something of, dated as Last revised dates it, and light only while it isn’t late', () => {
    fc.assert(
      fc.property(account, (input) => {
        const shelf = shelfOf(input);
        expect(shelf.books.map((b) => b.number)).toEqual([...new Set(input.memorized.map(getJuzForPage))].sort((a, b) => a - b));
        const rows = new Map(lastRevisedRows('juz', input).map((r) => [r.number, r.oldest]));
        for (const b of shelf.books) {
          expect(b.oldest).toEqual(rows.get(b.number));
          expect(b.light).toBeGreaterThanOrEqual(0);
          expect(b.light).toBeLessThanOrEqual(1);
          expect(b.late > 0).toBe(input.cycleDays != null && b.oldest.wait > input.cycleDays);
          if (b.late > 0) expect(b.light).toBe(0);
          expect(b.pages).toBeLessThanOrEqual(b.total);
        }
        expect(shelf.late.length).toBe(shelf.books.reduce((n, b) => n + b.late, 0));
        // Every surah of a book is there to pick, and says its own days.
        const surahs = new Map(lastRevisedRows('surah', input).map((r) => [r.number, r.oldest]));
        for (const b of shelf.books) {
          const mine = surahsIn(shelf, b.number);
          expect(mine.length).toBeGreaterThan(0);
          for (const s of mine) expect(pickedPart(shelf, { of: 'surah', number: s.number })?.oldest).toEqual(surahs.get(s.number));
        }
      }),
    );
  });

  it('what is said is one of them: late first, the longest wait named, and no action where nothing is late', () => {
    fc.assert(
      fc.property(account, fc.integer({ min: 0, max: 40 }), fc.boolean(), (input, perDay, todayLeft) => {
        const shelf = shelfOf(input);
        const says = shelfSays(shelf);
        const late = lateBooks(shelf);
        expect(says.kind === 'late').toBe(late.length > 0);
        const waits = late.map((b) => (b.oldest.state === 'never' ? Infinity : b.oldest.wait));
        expect(waits).toEqual([...waits].sort((a, b) => (a === b ? 0 : b - a)));
        const action = shelfAction(shelf, { perDay, todayLeft });
        if (late.length === 0) expect(action).toBeNull();
        if (action?.kind === 'first') expect(action.pages).toEqual(shelf.late);
        const words = [restWords(shelf, { today: TODAY, firstRoundUntil: null }), ...shelf.books.map((b) => pickedWords(b, { today: TODAY, plan: shelf.plan }))];
        for (const w of words) {
          expect(w.title).not.toBe('');
          expect([w.title, ...w.lines].join(' ')).not.toMatch(/undefined|NaN|Infinity|\{\{|null/);
          // With no plan nobody can say what is late, or when it comes round.
          if (!shelf.plan) expect(w.lines.join(' ')).not.toMatch(/late|comes round/);
        }
        for (const b of shelf.books) expect(spine(b.oldest)).not.toMatch(/Infinity|NaN/);
      }),
    );
  });
});

describe('[ACT-60] where they stand', () => {
  it('all of them, in order, none over another, none too thin for its words, and a finger finds the one it is on', () => {
    fc.assert(
      fc.property(account, phone, fc.double({ min: 0.01, max: 0.99, noNaN: true }), (input, o, at) => {
        const { books } = shelfOf(input);
        const l = shelfLayout(books, { ...o, letters: spineLetters(books) });
        const scale = Math.min(Math.max(1, o.fontScale), 1.4);
        expect(l.rows.flatMap((r) => r.places.map((p) => p.juz))).toEqual(books.map((b) => b.number));
        const step = shelfStep(l);
        for (const row of l.rows) {
          row.places.forEach((p, i) => {
            expect(p.start).toBeGreaterThanOrEqual(-1e-6);
            expect(p.start + p.slot).toBeLessThanOrEqual(o.width + 1e-6);
            if (i > 0) expect(p.start).toBeGreaterThanOrEqual(row.places[i - 1].start + row.places[i - 1].slot - 1e-6);
            expect(p.width).toBeGreaterThanOrEqual(15);
            expect(p.width).toBeLessThan(p.slot);
            expect(bookAt(l.rows, step, p.start + at * p.slot, row.top + at * step)).toBe(p.juz);
          });
        }
        if (books.length === 0) return;
        // The days are read: 13 points at the least, and their letters fit along the spine.
        expect(l.days).toBeGreaterThanOrEqual(13);
        expect(l.days).toBeLessThanOrEqual(22 * scale + 1e-6);
        expect(l.days * 0.6 * spineLetters(books)).toBeLessThanOrEqual(l.book - l.head - l.foot + 1e-6);
      }),
    );
  });
});
