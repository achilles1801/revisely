// Activity's rows (BEHAVIOUR.md ACT-37; Majd, Nov 27 2026: "the consistency text on the right ... is too much and starts
// to break the formatting -- this should never happen for any of them"): whatever the numbers, a row's figure and its
// words fit half the row on an iPhone SE, side by side at the usual text size and stacked at the largest the row allows,
// measured with the system font's own widths (jest/textWidth, from scripts/measure-sf-advances.swift).
import fc from 'fast-check';
// The grey line under the name is one line, always (Majd, Nov 29 2026: "theres sentences that get cut off to the new line like gaps
// and memorization, please make sure this can never happen"): for every row, any range, any figure beside any line, in English and
// Arabic, on a zoomed SE, an SE and wider, at any text size, the phrase the row picks is whole and fits.
import { arabicWidth } from '../../../jest/arabicWidth';
import { textWidth } from '../../../jest/textWidth';
import {
  consistencyLines,
  consistencyRow,
  coverageLines,
  coverageRow,
  FIGURE_GAP,
  FIGURE_MOST,
  fittingLine,
  gapsRow,
  type Ladder,
  memorizationLines,
  nameRoom,
  pagesRow,
  paceLines,
  paceRow,
  recitationLines,
  recitationRow,
  ROW_STACK_AT,
  rowInside,
  type RowValue,
  weakLines,
} from '../../../src/lib/activityRowValues';
import { gapsRowLines, type GapsView } from '../../../src/lib/insightsGaps';
import { rangeSpan } from '../../../src/lib/insightsRange';
import { describePassage, pageSurahName } from '../../../src/lib/passages';
import { formatNumeral, i18n } from '../../../src/i18n';
import { ramadanRowValue } from '../../../src/components/ramadan/RamadanRow';
import { CHROME_MAX_SCALE } from '../../../src/components/activity/ChromeText';
import { runs } from './fixtures';

/** The figure's share of the row on a 320 pt screen; the Ramadan row's is its band's, narrower (135 pt, not 144). */
const ROOM = rowInside(320, false) * FIGURE_MOST;
const RAMADAN_ROOM = rowInside(320, true) * FIGURE_MOST;

// In English; Arabic, the names and the grey lines: src/components/activity/__tests__/rowValuesFit.test.tsx.
function fits(v: Pick<RowValue, 'figure' | 'unit'>, room = ROOM): boolean {
  const figure = textWidth(v.figure, 'figure@20');
  const unit = v.unit ? textWidth(v.unit, 'meta@13') : 0;
  const inline = (figure + (v.unit ? 4 + unit : 0)) * ROW_STACK_AT;
  const stacked = Math.max(figure, unit) * CHROME_MAX_SCALE;
  return inline <= room && stacked <= room;
}

describe('[ACT-37] a row’s figure and its words fit half the row on an SE, whatever the numbers', () => {
  it('Consistency: any days revised of up to five years counted', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 1826 }), fc.double({ min: 0, max: 1, noNaN: true }), (of, share) => fits(consistencyRow(Math.round(of * share), of))),
      { numRuns: runs(300) },
    );
  });

  it('Gaps: from today to ten years since the last revision', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 3650 }), (days) => fits(gapsRow(days))), { numRuns: runs(300) });
  });

  it('Coverage, Weak spots, Memorization, Pace and Recitation at any value they can show', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 100 }),
        fc.integer({ min: 0, max: 999 }),
        fc.integer({ min: 0, max: 604 }),
        fc.double({ min: 0.1, max: 99, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (pct, tenths, pages, pace, score) =>
          fits(coverageRow(pct, null)) && fits(coverageRow(0, (tenths / 10).toFixed(1))) && fits(pagesRow(pages)) && fits(pagesRow(Math.max(1, tenths * 6) / 10)) && fits(paceRow(pace)) && fits(recitationRow(score)!),
      ),
      { numRuns: runs(300) },
    );
  });

  it('Ramadan: before the month, any day of it, and Eid', () => {
    const dates = { start: '2027-02-08', eid: '2027-03-10' };
    const stats = (n: number) => ({ revisedDays: Array.from({ length: n }, (_, i) => `d${i}`), covered: 0 });
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 400 }), fc.integer({ min: 1, max: 30 }), fc.double({ min: 0, max: 1, noNaN: true }), (daysTo, day, share) => {
        const done = Math.round(day * share);
        return (
          fits(ramadanRowValue({ phase: { kind: 'before', daysTo }, stats: stats(0), dates } as never), RAMADAN_ROOM) &&
          fits(ramadanRowValue({ phase: { kind: 'during', day, lastTen: day > 20 }, stats: stats(done), dates } as never), RAMADAN_ROOM) &&
          fits(ramadanRowValue({ phase: { kind: 'eid', day: 1 }, stats: stats(done), dates } as never), RAMADAN_ROOM)
        );
      }),
      { numRuns: runs(200) },
    );
  });

  it('the old words are what broke it: Consistency’s and Gaps’ longer forms don’t fit', () => {
    expect(fits({ figure: '7', unit: 'of the last 7 days · 8 of 9 since 19 November' })).toBe(false);
    expect(fits({ figure: 'Today', unit: 'you revised, after a 12-day gap' })).toBe(false);
    expect(fits({ figure: 'Over 3 weeks', unit: 'since your last revision, on 24 Oct' })).toBe(false);
  });
});

// ── The grey line ───────────────────────────────────────────────────────────

const TODAY = '2026-11-30';
const rangeArb = fc.oneof(
  fc.constantFrom(7 as const, 30 as const, 90 as const).map((r) => rangeSpan(r, TODAY)),
  // All time, and a young account in a longer range: "since 28 September".
  fc.integer({ min: 1, max: 12 }).map((m) => rangeSpan('all', TODAY, `2021-${String(m).padStart(2, '0')}-28`)),
  fc.constant(rangeSpan('all', TODAY, null)),
);
const DATES = { start: '2027-02-08', eid: '2027-03-10' };
/** What a row can show, of everything it can show: its figure and its line each on its own (any of one beside any of the other). */
const ROWS: Record<string, { value: fc.Arbitrary<() => Pick<RowValue, 'figure' | 'unit'> | null>; lines: fc.Arbitrary<() => Ladder>; ramadan?: boolean }> = {
  Coverage: {
    value: fc.oneof(fc.integer({ min: 0, max: 100 }).map((pct) => () => coverageRow(pct, null)), fc.integer({ min: 10, max: 999 }).map((c) => () => coverageRow(0, (c / 10).toFixed(1)))),
    lines: fc.oneof(
      fc.record({ juz: fc.integer({ min: 1, max: 30 }), daysSince: fc.oneof(fc.constant(null), fc.integer({ min: 31, max: 3650 })) }).map((left) => () => coverageLines(left, 0, 0, '')),
      fc.record({ of: fc.integer({ min: 1, max: 604 }), share: fc.double({ min: 0, max: 1, noNaN: true }), month: fc.integer({ min: 1, max: 12 }), range: fc.constantFrom(7 as const, 30 as const, 90 as const, 'all' as const) }).map(
        ({ of, share, month, range }) =>
          () =>
            coverageLines(null, Math.round(of * share), of, rangeSpan(range, TODAY, `2021-${String(month).padStart(2, '0')}-28`).inWords),
      ),
    ),
  },
  Consistency: {
    value: fc.record({ of: fc.integer({ min: 1, max: 3650 }), share: fc.double({ min: 0, max: 1, noNaN: true }) }).map(({ of, share }) => () => consistencyRow(Math.round(of * share), of)),
    lines: fc.array(fc.integer({ min: 0, max: 60 }), { minLength: 24, maxLength: 24 }).map((hours) => () => consistencyLines(hours)),
  },
  Gaps: {
    value: fc.integer({ min: 0, max: 3650 }).map((days) => () => gapsRow(days)),
    lines: fc.record({ n: fc.integer({ min: 0, max: 400 }), usual: fc.oneof(fc.constant(null), fc.double({ min: 1, max: 400, noNaN: true })), revisedDays: fc.integer({ min: 1, max: 400 }), inDays: fc.boolean(), m: fc.integer({ min: 0, max: 15 }) }).map(
      ({ n, usual, revisedDays, inDays, m }) =>
        () =>
          gapsRowLines({ gaps: Array.from({ length: n }, () => ({ days: 2 })), usual, revisedDays } as unknown as GapsView, spanOf(m), inDays),
    ),
  },
  'Weak spots': {
    value: fc.integer({ min: 0, max: 604 }).map((n) => () => pagesRow(n)),
    lines: fc.record({ from: fc.integer({ min: 1, max: 604 }), length: fc.integer({ min: 1, max: 40 }) }).map(({ from, length }) => () => {
      const pages = Array.from({ length: Math.min(length, 605 - from) }, (_, k) => from + k);
      return weakLines(describePassage(pages), pageSurahName(pages[0]));
    }),
  },
  Recitation: {
    value: fc.oneof(fc.constant(null), fc.double({ min: 0, max: 1, noNaN: true })).map((score) => () => recitationRow(score)),
    lines: fc.record({ takes: fc.integer({ min: 0, max: 9999 }), score: fc.double({ min: 0, max: 1, noNaN: true }), earlier: fc.oneof(fc.constant(null), fc.double({ min: 0, max: 1, noNaN: true })), m: fc.integer({ min: 0, max: 15 }) }).map(
      ({ takes, score, earlier, m }) =>
        () =>
          recitationLines({ takes, score, earlierScore: earlier }, spanOf(m)),
    ),
  },
  Memorization: {
    // A partly memorized page counts by its share (MEM-2): tenths.
    value: fc.integer({ min: 0, max: 6040 }).map((n) => () => pagesRow(n / 10)),
    lines: fc.record({ pages: fc.integer({ min: 0, max: 6040 }), added: fc.oneof(fc.constant(0), fc.integer({ min: 1, max: 6040 })), m: fc.integer({ min: 0, max: 15 }) }).map(
      ({ pages, added, m }) =>
        () =>
          memorizationLines(added / 10, spanOf(m), pages / 10),
    ),
  },
  Pace: {
    value: fc.double({ min: 0.1, max: 99, noNaN: true }).map((p) => () => paceRow(p)),
    lines: fc.record({ now: fc.double({ min: 0.1, max: 99, noNaN: true }), before: fc.oneof(fc.constant(null), fc.double({ min: 0.1, max: 99, noNaN: true })), span: rangeArb }).map(
      ({ now, before, span }) =>
        () =>
          paceLines(now, before, { before: span.before ? rangeSpan(span.window as 7 | 30 | 90, TODAY).before : null, lastWords: span.all ? spanOf(9) : rangeSpan(span.window as 7 | 30 | 90, TODAY).lastWords }),
    ),
  },
  Ramadan: {
    value: fc.record({ kind: fc.constantFrom('before', 'during', 'eid'), n: fc.integer({ min: 1, max: 355 }) }).map(({ kind, n }) => () => ramadanOf(kind, n, 0)),
    lines: fc.record({ kind: fc.constantFrom('before', 'during', 'eid'), n: fc.integer({ min: 1, max: 355 }), covered: fc.constantFrom(0, 604) }).map(({ kind, n, covered }) => () => ramadanOf(kind, n, covered).lines),
    ramadan: true,
  },
};
function ramadanOf(kind: string, n: number, covered: number) {
  const day = ((n - 1) % 30) + 1;
  const stats = { revisedDays: Array.from({ length: kind === 'before' ? 0 : n % 2 ? day : Math.floor(day / 2) }, (_, i) => `d${i}`), covered };
  const phase = kind === 'before' ? { kind, daysTo: n } : kind === 'during' ? { kind, day, lastTen: day > 20 } : { kind, day: 1 };
  return ramadanRowValue({ phase, stats, dates: DATES } as never);
}
/** A range's words, in the language of the moment: 7, 30 or 90 days, or since a month's 28th. */
function spanOf(m: number): string {
  return m < 3 ? rangeSpan(([7, 30, 90] as const)[m], TODAY).inWords : m === 15 ? rangeSpan('all', TODAY, null).inWords : rangeSpan('all', TODAY, `2021-${String(m - 2).padStart(2, '0')}-28`).inWords;
}

/** The room a row leaves its line beside a figure, as the row lays them out. */
function roomFor(v: Pick<RowValue, 'figure' | 'unit'> | null, width: number, scale: number, ramadan: boolean, w: typeof textWidth): number {
  // The figure's 28 pt letters are spaced a little wider than 1.4 times its 20 pt ones (rowValuesFit.test).
  const figure = v ? w(formatNumeral(v.figure), 'figure@20', scale) * (scale > 1 ? 1.02 : 1) : 0;
  const unit = v?.unit ? w(v.unit, 'meta@13', scale) : 0;
  return nameRoom(rowInside(width, ramadan), scale >= ROW_STACK_AT ? Math.max(figure, unit) : figure + (unit ? FIGURE_GAP + unit : 0));
}

describe('[ACT-37] the line under a row’s name is one line, always', () => {
  const sizes = fc.constantFrom(1, 1.04, ROW_STACK_AT, 1.12, 1.24, 1.35, CHROME_MAX_SCALE);
  const widths = fc.constantFrom(320, 375, 390, 402, 430, 440);

  for (const language of ['en', 'ar'] as const)
    describe(language === 'en' ? 'in English' : 'in Arabic', () => {
      beforeAll(() => i18n.changeLanguage(language));
      afterAll(() => i18n.changeLanguage('en'));
      const w = language === 'ar' ? arabicWidth : textWidth;

      it.each(Object.keys(ROWS))('[ACT-37] %s: any figure beside any line, any range, phone and text size', (name) => {
        const row = ROWS[name];
        fc.assert(
          fc.property(row.value, row.lines, widths, sizes, (value, lines, width, scale) => {
            const ladder = lines();
            if (ladder.length === 0) return;
            const room = roomFor(value(), width, scale, row.ramadan === true, w);
            const said = fittingLine(ladder, room, (line) => w(line, 'meta@13', scale))!;
            // One of its whole phrases, and it fits: no second line, no "…".
            expect(ladder).toContain(said);
            expect(w(said, 'meta@13', scale)).toBeLessThanOrEqual(room);
            // The longest that does.
            for (const longer of ladder.slice(0, ladder.indexOf(said))) expect(w(longer, 'meta@13', scale)).toBeGreaterThan(room);
          }),
          { numRuns: runs(300) },
        );
      });
    });

  it('[ACT-37] Majd’s own rows, over All time on a Pro Max: Gaps and Memorization no longer run on to a second line', () => {
    const since = rangeSpan('all', TODAY, '2026-08-31').inWords;
    const said = (lines: Ladder, v: Pick<RowValue, 'figure' | 'unit'>) => fittingLine(lines, roomFor(v, 440, 1, false, textWidth), (line) => textWidth(line, 'meta@13'));
    const gaps = gapsRowLines({ gaps: [], usual: 1, revisedDays: 85 } as unknown as GapsView, since);
    expect(gaps[0]).toBe('No gaps since 31 August · usually every day');
    expect(said(gaps, gapsRow(0))).toBe('No gaps since 31 August');
    const memorized = memorizationLines(16.6, since, 451.6);
    expect(memorized[0]).toBe('+16.6 since 31 August · three quarters of the Quran');
    expect(said(memorized, pagesRow(451.6))).toBe('+16.6 since 31 August');
    expect(said(coverageLines(null, 451, 451, since), coverageRow(0, '3.5'))).toBe('451 of 451 memorized pages since 31 August');
  });
});

