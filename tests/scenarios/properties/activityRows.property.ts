// Activity's rows (BEHAVIOUR.md ACT-37; Majd, Nov 27 2026: "the consistency text on the right ... is too much and starts
// to break the formatting -- this should never happen for any of them"): whatever the numbers, a row's name, its figure and the
// figure's words are whole and one line each, on a zoomed SE, an SE and wider, at any text size, in English and Arabic, measured
// with the system font's own widths (jest/textWidth, jest/arabicWidth).
import fc from 'fast-check';
import type { SunSays } from '../../../src/lib/sunView';
import { arabicWidth } from '../../../jest/arabicWidth';
import { textWidth } from '../../../jest/textWidth';
import { consistencyRow, pagesRow, paceRow, recitationRow, ROW_MAX_SCALE, sunRow, type RowValue } from '../../../src/lib/activityRowValues';
import { rowCuts, rowFit, type RowCase, type RowName } from '../../../src/lib/e2e/activityRowCases';
import { formatNumeral, i18n, t } from '../../../src/i18n';
import { ramadanRowValue } from '../../../src/components/ramadan/RamadanRow';
import { runs } from './fixtures';

const DATES = { start: '2027-02-08', eid: '2027-03-10' };
type Value = Pick<RowValue, 'figure' | 'unit'>;
/** What a row can show: in the language of the moment, so each is a function. */
const ROWS: Record<RowName, { name: () => string; value: fc.Arbitrary<() => Value> }> = {
  coverage: {
    name: () => t('activity.insights.coverage'),
    value: fc.oneof(
      fc.integer({ min: 1, max: 114 }).map((n): SunSays => ({ kind: 'late', surahs: Array.from({ length: n }, (_, i) => ({ surah: i + 1, days: 1, state: 'dated', next: null })), late: [], by: null, outside: [] })),
      fc.record({ days: fc.integer({ min: 0, max: 3650 }), of: fc.integer({ min: 1, max: 604 }) }).map(({ days, of }): SunSays => ({ kind: 'away', days, of, surahs: [], late: Array.from({ length: Math.ceil((of + 1) / 2) }, (_, i) => i + 1), by: null, outside: [] })),
      fc.record({ of: fc.integer({ min: 1, max: 604 }), share: fc.double({ min: 0, max: 0.8, noNaN: true }) }).map(({ of, share }): SunSays => ({ kind: 'first', of, done: Math.floor(of * share), ends: null })),
      fc.constant<SunSays>({ kind: 'onTime', plan: true, longest: { surah: 2, days: 1, state: 'dated', next: null } }),
    ).map((says) => () => sunRow(says)!),
  },
  consistency: {
    name: () => t('activity.insights.consistency'),
    value: fc.record({ of: fc.integer({ min: 1, max: 3650 }), share: fc.double({ min: 0, max: 1, noNaN: true }) }).map(({ of, share }) => () => consistencyRow(Math.round(of * share), of)),
  },
  weak: { name: () => t('activity.insights.weakSpots'), value: fc.integer({ min: 0, max: 604 }).map((n) => () => pagesRow(n)) },
  recitation: {
    name: () => t('activity.recitation.title'),
    value: fc.oneof(fc.constant(null), fc.double({ min: 0, max: 1, noNaN: true })).map((score) => () => recitationRow(score) ?? { figure: '', unit: t('reciteInsights.noTakesShort') }),
  },
  // A partly memorized page counts by its share (MEM-2): tenths.
  memorization: { name: () => t('activity.insights.memorization'), value: fc.integer({ min: 0, max: 6040 }).map((n) => () => pagesRow(n / 10)) },
  pace: { name: () => t('activity.insights.pace'), value: fc.double({ min: 0.1, max: 99, noNaN: true }).map((p) => () => paceRow(p)) },
  ramadan: {
    name: () => t('ramadan.row.eid'),
    value: fc.record({ kind: fc.constantFrom('before', 'during', 'eid'), n: fc.integer({ min: 1, max: 355 }) }).map(({ kind, n }) => () => {
      const day = ((n - 1) % 30) + 1;
      const stats = { revisedDays: Array.from({ length: kind === 'before' ? 0 : n % 2 ? day : Math.floor(day / 2) }, (_, i) => `d${i}`), covered: 0 };
      const phase = kind === 'before' ? { kind, daysTo: n } : kind === 'during' ? { kind, day, lastTen: day > 20 } : { kind, day: 1 };
      return ramadanRowValue({ phase, stats, dates: DATES } as never);
    }),
  },
};

describe('[ACT-37] a row’s name, figure and words are whole, one line each', () => {
  const sizes = fc.constantFrom(1, 1.04, 1.12, 1.24, 1.35, ROW_MAX_SCALE);
  const widths = fc.constantFrom(320, 375, 390, 402, 430, 440);
  for (const language of ['en', 'ar'] as const)
    describe(language === 'en' ? 'in English' : 'in Arabic', () => {
      beforeAll(() => i18n.changeLanguage(language));
      afterAll(() => i18n.changeLanguage('en'));
      const w = language === 'ar' ? arabicWidth : textWidth;

      it.each(Object.keys(ROWS) as RowName[])('[ACT-37] %s: any value, phone and text size', (row) => {
        fc.assert(
          fc.property(ROWS[row].value, widths, sizes, (value, width, scale) => {
            const v = value();
            const c: RowCase = { row, name: ROWS[row].name(), figure: v.figure ? formatNumeral(v.figure) : null, unit: v.unit };
            // A figure at 1.4 times is spaced a little wider than 1.4 times its usual width (rowValuesFit.test).
            const cuts = rowCuts(c, rowFit(c, width, scale, (text, style) => w(text, style, scale) * (style.startsWith('figure') && scale > 1 ? 1.02 : 1)), width);
            expect(cuts).toEqual([]);
          }),
          { numRuns: runs(300) },
        );
      });
    });
});
