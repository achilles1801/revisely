// The longest each of Activity's rows can show (BEHAVIOUR.md ACT-37), in the app's language, from the rows' own words
// (lib/activityRowValues and the sections'). Two things read it: the E2E board (ActivityRowsBoard, flow 27), which draws them
// with the real rows, and src/components/activity/__tests__/rowValuesFit.test.tsx, which checks nothing a row can show is
// longer and measures them. E2E builds and tests only.

import { formatNumeral, t } from '../../i18n';
import { gapsRowLines, type GapsView } from '../insightsGaps';
import { rangeSpan, type RangeSpan } from '../insightsRange';
import { describePassage, pageSurahName } from '../passages';
import { ramadanRowValue } from '../../components/ramadan/RamadanRow';
import type { RamadanMonth } from '../../components/ramadan/useRamadanMonth';
import {
  consistencyLines,
  consistencyRow,
  FIGURE_GAP,
  FIGURE_MOST,
  nameRoom,
  RAMADAN_CRESCENT,
  ROW_STACK_AT,
  rowInside,
  coverageLines,
  coverageRow,
  gapsRow,
  memorizationLines,
  pagesRow,
  paceLines,
  paceRow,
  recitationLines,
  recitationRow,
  weakLines,
  type Ladder,
  type RowValue,
} from '../activityRowValues';

export type RowName = 'coverage' | 'consistency' | 'gaps' | 'weak' | 'recitation' | 'memorization' | 'pace' | 'ramadan';

export interface RowCase {
  row: RowName;
  name: string;
  /** As drawn (SectionRow puts the figure in the language's digits), or none. */
  figure: string | null;
  unit: string | null;
  /** The grey line's phrases, the longest first; none without a line. */
  lines: Ladder;
  red?: boolean;
  /** The Ramadan row's month (it draws itself from it). */
  month?: RamadanMonth;
}

/** The rows' text styles: the name, the figure, its words and the grey line. */
export type RowStyle = 'title@17' | 'figure@20' | 'meta@13';

export interface RowFit {
  /** The figure and its words, side by side or stacked, against their share of the row. */
  figure: number;
  share: number;
  /** The widest word of the name, and the grey line's last phrase (the shortest), against the room left beside the figure. */
  name: number;
  line: number;
  room: number;
  /** The whole name on one line. */
  whole: number;
}

/** What a line may break at (a no-break space or hyphen holds its words together). */
export const rowWords = (text: string): string[] => text.split(' ').filter(Boolean);

/**
 * How a row's parts fit on a screen `width` wide, with its text `scale` times the usual size. `w` is a text's width at that
 * size: measured (the test) or drawn (the board).
 */
export function rowFit(c: RowCase, width: number, scale: number, w: (text: string, style: RowStyle) => number): RowFit {
  const inside = rowInside(width, c.row === 'ramadan');
  const figure = c.figure ? w(c.figure, 'figure@20') : 0;
  const unit = c.unit ? w(c.unit, 'meta@13') : 0;
  const value = scale >= ROW_STACK_AT ? Math.max(figure, unit) : figure + (c.unit ? FIGURE_GAP + unit : 0);
  const crescent = c.row === 'ramadan' ? RAMADAN_CRESCENT.size + RAMADAN_CRESCENT.gap : 0;
  const widest = (text: string | null, style: RowStyle) => Math.max(0, ...(text ? rowWords(text).map((x) => w(x, style)) : []));
  return {
    figure: value,
    share: inside * FIGURE_MOST,
    name: crescent + widest(c.name, 'title@17'),
    line: c.lines.length > 0 ? w(c.lines[c.lines.length - 1], 'meta@13') : 0,
    room: nameRoom(inside, value),
    whole: crescent + w(c.name, 'title@17'),
  };
}

/** What of a row would be cut, in words; none when it all fits (`slack` pt allowed, for a phone's rounding). */
export function rowCuts(c: RowCase, f: RowFit, slack = 0): string[] {
  const out: string[] = [];
  if (f.figure > f.share + slack) out.push(`"${c.figure}" "${c.unit ?? ''}" ${f.figure.toFixed(1)} of ${f.share}`);
  if (f.name > f.room + slack) out.push(`the name "${c.name}" ${f.name.toFixed(1)} of ${f.room.toFixed(1)} beside "${c.figure}" "${c.unit ?? ''}"`);
  if (f.line > f.room + slack) out.push(`the line's shortest "${c.lines[c.lines.length - 1]}" ${f.line.toFixed(1)} of ${f.room.toFixed(1)} beside "${c.figure}" "${c.unit ?? ''}"`);
  return out;
}

const TODAY = '2026-11-30';
/** A five-year account, so counts have four digits; the months are the longest "since" in English and in Arabic. */
const spans = (): RangeSpan[] => [
  rangeSpan(7, TODAY),
  rangeSpan(30, TODAY),
  rangeSpan(90, TODAY),
  ...Array.from({ length: 12 }, (_, i) => rangeSpan('all', TODAY, `2021-${String(i + 1).padStart(2, '0')}-28`)),
  rangeSpan('all', TODAY, null),
];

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
  return { row: 'ramadan', name: v.title, figure: formatNumeral(v.figure), unit: v.unit, lines: v.lines, month: m };
};

const at = (row: RowName, name: string, value: RowValue | null, lines: Ladder | null): RowCase => ({
  row,
  name,
  figure: value ? formatNumeral(value.figure) : null,
  unit: value?.unit ?? null,
  lines: lines ?? [],
  red: value?.red,
});

const hours = (a: number, b: number): Ladder => consistencyLines(Array.from({ length: 24 }, (_, h) => (h === a ? 10 : h === b ? 9 : 0)));
const gapsLine = (count: number, usual: number | null, inWords: string): Ladder =>
  gapsRowLines({ gaps: Array.from({ length: count }, () => ({ days: 2 })), usual, revisedDays: 5 } as unknown as GapsView, inWords);
const recited = (takes: number, score: number | null, earlier: number | null, inWords: string): Ladder =>
  recitationLines({ takes, score, earlierScore: earlier }, inWords);
const weak = (pages: number[]): Ladder => weakLines(describePassage(pages), pageSurahName(pages[0]));

/** Everything the rows can show, over the values that change their length. */
export function everyRowCase(): RowCase[] {
  const out: RowCase[] = [];
  const all = spans();
  const names = {
    coverage: t('activity.insights.coverage'),
    consistency: t('activity.insights.consistency'),
    gaps: t('insights.gaps.title'),
    weak: t('activity.insights.weakSpots'),
    recitation: t('activity.recitation.title'),
    memorization: t('activity.insights.memorization'),
    pace: t('activity.insights.pace'),
  };
  for (const juz of [1, 2, 11, 28, 30])
    for (const days of [null, 31, 33, 88, 100, 365, 1826]) out.push(at('coverage', names.coverage, coverageRow(88, null), coverageLines({ juz, daysSince: days }, 0, 0, '')));
  for (const s of all) for (const n of [1, 2, 3, 11, 305, 604]) out.push(at('coverage', names.coverage, coverageRow(100, null), coverageLines(null, n, n, s.inWords)));
  for (const c of ['1', '2', '3', '11', '28.8', '88.8', '99.9']) out.push(at('coverage', names.coverage, coverageRow(0, c), null));

  for (let a = 0; a < 24; a++) for (let b = 0; b < 24; b++) out.push(at('consistency', names.consistency, consistencyRow(88, 90), hours(a, b)));
  for (const of of [1, 2, 3, 7, 11, 30, 90, 365, 1826, 1888]) for (const done of new Set([0, 1, 2, of])) out.push(at('consistency', names.consistency, consistencyRow(done, of), null));

  for (const s of all)
    for (const n of [0, 1, 2, 3, 11, 88])
      for (const usual of [null, 1, 1.5, 2, 6, 13, 14, 21, 35, 60, 75, 100]) out.push(at('gaps', names.gaps, gapsRow(6), gapsLine(n, usual, s.inWords)));
  for (const days of [0, 1, 2, 3, 10, 11, 13, 14, 21, 41, 42, 61, 100, 304, 340, 364, 365, 730, 1100, 3650]) out.push(at('gaps', names.gaps, gapsRow(days), null));

  for (let p = 1; p <= 604; p++)
    for (const run of [[p], [p, p + 1], [p, p + 1, p + 2]]) if (run[run.length - 1] <= 604) out.push(at('weak', names.weak, pagesRow(88), weak(run)));
  for (const n of [0, 1, 2, 3, 11, 88, 100, 403, 604]) out.push(at('weak', names.weak, pagesRow(n), null));

  for (const s of all) {
    out.push(at('recitation', names.recitation, recitationRow(null), recited(0, null, null, s.inWords)));
    for (const n of [1, 2, 3, 11, 88, 888])
      for (const [now, then] of [[0.988, 0.888], [0.888, 0.988], [0.888, 0.888], [0.988, null], [1, 0.888]] as const) out.push(at('recitation', names.recitation, recitationRow(now), recited(n, now, then, s.inWords)));
  }

  for (const s of all)
    for (const n of [0.1, 1, 1.2, 2, 2.4, 3, 5, 11, 88, 150, 200, 302, 403, 403.5, 453, 488.8, 604]) for (const added of [0, 0.1, 1, 88, 88.5, 604]) out.push(at('memorization', names.memorization, pagesRow(n), memorizationLines(added, s.inWords, n)));

  for (const s of all) for (const [now, then] of [[0.8, 8.8], [8.8, 0.8], [8.8, 8.8], [88, 8.8], [8.8, 88], [8.8, null]] as const) out.push(at('pace', names.pace, paceRow(now), paceLines(now, then, s)));

  for (const days of [1, 2, 3, 11, 75, 88, 100, 355]) out.push(ramadanCase(month({ kind: 'before', daysTo: days }, 0)));
  for (let d = 1; d <= 30; d++)
    for (const lastTen of [d > 20]) for (const done of new Set([0, 1, 2, d])) out.push(ramadanCase(month({ kind: 'during', day: d, length: 30, lastTen }, done)));
  for (const covered of [0, 604]) for (const done of [0, 1, 2, 11, 28, 29, 30]) out.push(ramadanCase(month({ kind: 'eid', day: 1 }, done, covered)));
  return out;
}

/**
 * The few the board draws, the longest of each part among them (rowValuesFit.test checks that): a row's longest figure and
 * words, its longest grey line, and the words that read differently (one, two, a few, many).
 */
export function longestRowCases(): RowCase[] {
  const all = spans();
  const since = (m: number) => all[3 + m - 1];
  const sep = since(9);
  const aug = since(8);
  const n = (key: RowName) =>
    ({
      coverage: t('activity.insights.coverage'),
      consistency: t('activity.insights.consistency'),
      gaps: t('insights.gaps.title'),
      weak: t('activity.insights.weakSpots'),
      recitation: t('activity.recitation.title'),
      memorization: t('activity.insights.memorization'),
      pace: t('activity.insights.pace'),
      ramadan: '',
    })[key];
  return [
    at('coverage', n('coverage'), coverageRow(100, null), coverageLines({ juz: 28, daysSince: 1826 }, 0, 0, '')),
    at('coverage', n('coverage'), coverageRow(0, '88.8'), coverageLines(null, 604, 604, sep.inWords)),
    at('coverage', n('coverage'), coverageRow(0, '3'), coverageLines(null, 305, 305, aug.inWords)),
    at('consistency', n('consistency'), consistencyRow(1888, 1888), hours(11, 23)),
    at('consistency', n('consistency'), consistencyRow(2, 2), hours(23, 11)),
    at('gaps', n('gaps'), gapsRow(0), gapsLine(0, 75, sep.inWords)),
    at('gaps', n('gaps'), gapsRow(2), gapsLine(2, 75, aug.inWords)),
    at('gaps', n('gaps'), gapsRow(13), gapsLine(1, 14, aug.inWords)),
    at('gaps', n('gaps'), gapsRow(14), gapsLine(88, 1.5, sep.inWords)),
    at('gaps', n('gaps'), gapsRow(41), gapsLine(0, 100, sep.inWords)),
    at('gaps', n('gaps'), gapsRow(340), gapsLine(88, 100, sep.inWords)),
    at('gaps', n('gaps'), gapsRow(1100), gapsLine(3, 35, sep.inWords)),
    at('weak', n('weak'), pagesRow(604), weak([574, 575])),
    at('weak', n('weak'), pagesRow(2), weak([549, 550, 551])),
    at('weak', n('weak'), pagesRow(403), weak([72, 73, 74])),
    at('recitation', n('recitation'), recitationRow(1), recited(888, 0.988, 0.988, '')),
    at('recitation', n('recitation'), recitationRow(0.888), recited(888, 0.888, 0.988, '')),
    at('recitation', n('recitation'), recitationRow(null), recited(0, null, null, sep.inWords)),
    at('memorization', n('memorization'), pagesRow(604), memorizationLines(604, sep.inWords, 604)),
    at('memorization', n('memorization'), pagesRow(453), memorizationLines(88.5, sep.inWords, 453)),
    // A partly memorized page counts by its share (MEM-2), so the figure can have a decimal.
    at('memorization', n('memorization'), pagesRow(488.8), memorizationLines(88.5, aug.inWords, 403)),
    at('memorization', n('memorization'), pagesRow(2), memorizationLines(88.5, aug.inWords, 2)),
    at('pace', n('pace'), paceRow(8.8), paceLines(8.8, 88, all[2])),
    at('pace', n('pace'), paceRow(0.8), paceLines(0.8, 8.8, all[2])),
    at('pace', n('pace'), paceRow(88), paceLines(88, 8.8, all[2])),
    at('pace', n('pace'), paceRow(8.8), paceLines(8.8, null, sep)),
    // Majd's own rows over All time (Nov 29 2026): Gaps and Memorization ran on to a second line.
    ...[rangeSpan('all', TODAY, '2026-08-31')].flatMap((s) => [
      at('coverage', n('coverage'), coverageRow(0, '3.5'), coverageLines(null, 451, 451, s.inWords)),
      at('consistency', n('consistency'), consistencyRow(85, 91), hours(5, 20)),
      at('gaps', n('gaps'), gapsRow(0), gapsLine(0, 1, s.inWords)),
      at('weak', n('weak'), pagesRow(14), weak([322])),
      at('recitation', n('recitation'), recitationRow(0.99), recited(132, 0.99, null, s.inWords)),
      at('memorization', n('memorization'), pagesRow(451.6), memorizationLines(16.6, s.inWords, 451.6)),
      at('pace', n('pace'), paceRow(2.1), paceLines(2.1, null, s)),
    ]),
    ramadanCase(month({ kind: 'before', daysTo: 355 }, 0)),
    ramadanCase(month({ kind: 'before', daysTo: 2 }, 0)),
    ramadanCase(month({ kind: 'during', day: 1, length: 30, lastTen: false }, 1)),
    ramadanCase(month({ kind: 'during', day: 23, length: 30, lastTen: true }, 23)),
    ramadanCase(month({ kind: 'during', day: 20, length: 30, lastTen: false }, 20)),
    ramadanCase(month({ kind: 'during', day: 30, length: 30, lastTen: true }, 30)),
    ramadanCase(month({ kind: 'eid', day: 1 }, 30, 604)),
    ramadanCase(month({ kind: 'eid', day: 1 }, 28, 604)),
  ];
}
