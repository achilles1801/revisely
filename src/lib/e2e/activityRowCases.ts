// The longest each of Activity's rows can show (BEHAVIOUR.md ACT-37), in the app's language, from the rows' own words
// (lib/activityRowValues and the sections'). Two things read it: the E2E board (ActivityRowsBoard, flow 27), which draws them
// with the real rows, and src/components/activity/__tests__/rowValuesFit.test.tsx, which checks nothing a row can show is
// longer and measures them. E2E builds and tests only.

import { formatNumeral, t } from '../../i18n';
import { ramadanRowValue } from '../../components/ramadan/RamadanRow';
import type { RamadanMonth } from '../../components/ramadan/useRamadanMonth';
import type { SunSays } from '../sunView';
import {
  consistencyRow,
  FIGURE_GAP,
  NAME_MIN_SCALE,
  nameRoom,
  pagesRow,
  paceRow,
  RAMADAN_CRESCENT,
  recitationRow,
  rowInside,
  rowStacks,
  sunRow,
  type RowValue,
} from '../activityRowValues';

export type RowName = 'coverage' | 'consistency' | 'weak' | 'recitation' | 'memorization' | 'pace' | 'ramadan';

export interface RowCase {
  row: RowName;
  name: string;
  /** As drawn (SectionRow puts the figure in the language's digits), or none. */
  figure: string | null;
  unit: string | null;
  red?: boolean;
  /** The Ramadan row's month (it draws itself from it). */
  month?: RamadanMonth;
}

/** The rows' text styles: the name, the figure (the Ramadan row's its own) and its words. */
export type RowStyle = 'row@15' | 'gold@16' | 'figure@16' | 'figure@17' | 'meta@13';
export const nameStyle = (c: RowCase): RowStyle => (c.row === 'ramadan' ? 'gold@16' : 'row@15');
export const figureStyle = (c: RowCase): RowStyle => (c.row === 'ramadan' ? 'figure@17' : 'figure@16');

export interface RowFit {
  /** The figure and its words, side by side or stacked. */
  figure: number;
  /** The whole name on one line, against the room left beside the figure. */
  name: number;
  room: number;
}

/**
 * How a row's parts fit on a screen `width` wide, with its text `scale` times the usual size. `w` is a text's width at that
 * size: measured (the test) or drawn (the board).
 */
export function rowFit(c: RowCase, width: number, scale: number, w: (text: string, style: RowStyle) => number): RowFit {
  const figure = c.figure ? w(c.figure, figureStyle(c)) : 0;
  const unit = c.unit ? w(c.unit, 'meta@13') : 0;
  const value = rowStacks(width, scale) || !c.figure ? Math.max(figure, unit) : figure + (c.unit ? FIGURE_GAP + unit : 0);
  const crescent = c.row === 'ramadan' ? RAMADAN_CRESCENT.size + RAMADAN_CRESCENT.gap : 0;
  return { figure: value, name: crescent + w(c.name, nameStyle(c)), room: nameRoom(rowInside(width), value) };
}

/**
 * What of a row would be cut or wrap, in words; none when it all fits (`slack` pt allowed, for a phone's rounding). On a 320 pt
 * screen a name may shrink a little before it would be (NAME_MIN_SCALE); on an SE and wider never.
 */
export function rowCuts(c: RowCase, f: RowFit, width: number, slack = 0): string[] {
  return f.name * (width < 375 ? NAME_MIN_SCALE : 1) > f.room + slack ? [`"${c.name}" ${f.name.toFixed(1)} of ${f.room.toFixed(1)} beside "${c.figure}" "${c.unit ?? ''}"`] : [];
}

const RAMADAN = { start: '2027-02-08', eid: '2027-03-10' };
const month = (phase: RamadanMonth['phase'], revised: number, covered = 0): RamadanMonth => ({
  today: RAMADAN.start,
  dates: RAMADAN,
  phase,
  stats: {
    revisedDays: Array.from({ length: revised }, (_, i) => i + 1),
    daysSoFar: revised,
    pagesRevised: 0,
    minutesRevised: 0,
    pagesRead: 0,
    minutesRead: 0,
    covered,
  },
});
const ramadanCase = (m: RamadanMonth): RowCase => {
  const v = ramadanRowValue(m);
  return { row: 'ramadan', name: v.title, figure: formatNumeral(v.figure), unit: v.unit, month: m };
};

const NAMES = {
  coverage: () => t('activity.insights.coverage'),
  consistency: () => t('activity.insights.consistency'),
  weak: () => t('activity.insights.weakSpots'),
  recitation: () => t('activity.recitation.title'),
  memorization: () => t('activity.insights.memorization'),
  pace: () => t('activity.insights.pace'),
} as const;

const at = (row: keyof typeof NAMES, value: RowValue | null, unit?: string): RowCase => ({
  row,
  name: NAMES[row](),
  figure: value ? formatNumeral(value.figure) : null,
  unit: unit ?? value?.unit ?? null,
  red: value?.red,
});

/** Coverage's row, every kind of title its page has (ACT-47), over the counts that change its length. */
const SUN: SunSays[] = [
  { kind: 'empty' },
  ...[1, 2, 3, 10, 11, 88, 100, 114].map((n): SunSays => ({ kind: 'late', surahs: Array.from({ length: n }, (_, i) => ({ surah: i + 1, days: 1, state: 'dated', next: null })), late: [], by: null, outside: [] })),
  ...[null, 0, 2, 3, 10, 11, 13, 14, 21, 41, 42, 61, 100, 304, 340, 364, 365, 730, 1100, 3650].map((days): SunSays => ({ kind: 'away', days, surahs: [], late: Array.from({ length: 604 - 288 }, (_, i) => i + 1), of: 604, by: null, outside: [] })),
  ...[1, 2, 3, 11, 43, 100, 604].flatMap((of) => [0, 1, 2, Math.floor(of * 0.8)].map((done): SunSays => ({ kind: 'first', done: Math.min(done, of), of, ends: null }))),
  ...[true, false].map((plan): SunSays => ({ kind: 'onTime', plan, longest: { surah: 2, days: 1, state: 'dated', next: null } })),
];

/** Everything the rows can show, over the values that change their length. */
export function everyRowCase(): RowCase[] {
  const out: RowCase[] = [];
  for (const says of SUN) out.push(at('coverage', sunRow(says)));
  for (const of of [1, 2, 3, 7, 11, 30, 90, 365, 1826, 1888]) for (const done of new Set([0, 1, 2, of])) out.push(at('consistency', consistencyRow(done, of)));
  for (const n of [0, 1, 2, 3, 11, 88, 100, 403, 604]) out.push(at('weak', pagesRow(n)));
  for (const score of [0, 0.888, 0.988, 1]) out.push(at('recitation', recitationRow(score)));
  out.push(at('recitation', null, t('reciteInsights.noTakesShort')));
  for (const n of [0.1, 1, 1.2, 2, 2.4, 3, 5, 11, 88, 150, 200, 302, 403, 403.5, 453, 488.8, 604]) out.push(at('memorization', pagesRow(n)));
  for (const pace of [0.8, 8.8, 88, 888]) out.push(at('pace', paceRow(pace)));
  for (const days of [1, 2, 3, 11, 75, 88, 100, 355]) out.push(ramadanCase(month({ kind: 'before', daysTo: days }, 0)));
  for (let d = 1; d <= 30; d++) for (const done of new Set([0, 1, 2, d])) out.push(ramadanCase(month({ kind: 'during', day: d, length: 30, lastTen: d > 20 }, done)));
  for (const done of [0, 1, 2, 11, 28, 29, 30]) out.push(ramadanCase(month({ kind: 'eid', day: 1 }, done, 604)));
  return out;
}

/** The few the board draws, the longest of each part among them (rowValuesFit.test checks that), and Majd's own rows. */
export function longestRowCases(): RowCase[] {
  return [
    // "114 surahs late", "None late", the longest away, back, and the first time round.
    ...SUN.filter((x) => (x.kind === 'late' && [2, 11, 114].includes(x.surahs.length)) || (x.kind === 'away' && [0, 2, 13, 14, 41, 340, 1100].includes(x.days ?? -1)) || (x.kind === 'first' && x.of === 604 && x.done === 483) || (x.kind === 'onTime' && x.plan)).map((x) => at('coverage', sunRow(x))),
    at('consistency', consistencyRow(1888, 1888)),
    at('consistency', consistencyRow(2, 2)),
    at('weak', pagesRow(604)),
    at('weak', pagesRow(2)),
    at('recitation', recitationRow(1)),
    at('recitation', recitationRow(0.888)),
    at('recitation', null, t('reciteInsights.noTakesShort')),
    // A partly memorized page counts by its share (MEM-2), so the figure can have a decimal.
    at('memorization', pagesRow(488.8)),
    at('memorization', pagesRow(2)),
    at('memorization', pagesRow(5)),
    at('weak', pagesRow(5)),
    at('pace', paceRow(888)),
    at('pace', paceRow(0.8)),
    // Majd's own rows over All time (Nov 29 2026).
    at('consistency', consistencyRow(85, 91)),
    at('weak', pagesRow(14)),
    at('recitation', recitationRow(0.99)),
    at('memorization', pagesRow(451.6)),
    at('pace', paceRow(2.1)),
    ramadanCase(month({ kind: 'before', daysTo: 355 }, 0)),
    ramadanCase(month({ kind: 'before', daysTo: 2 }, 0)),
    ramadanCase(month({ kind: 'during', day: 1, length: 30, lastTen: false }, 1)),
    ramadanCase(month({ kind: 'during', day: 23, length: 30, lastTen: true }, 23)),
    ramadanCase(month({ kind: 'during', day: 30, length: 30, lastTen: true }, 28)),
    ramadanCase(month({ kind: 'eid', day: 1 }, 30, 604)),
    ramadanCase(month({ kind: 'eid', day: 1 }, 28, 604)),
  ];
}
