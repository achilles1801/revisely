// What each row of the one Activity tab shows (ACT-35, ACT-45): its figure and a few words after it at the end, short enough to
// stay on one line on a zoomed SE at the largest text the row allows (ACT-37; Majd, Nov 27 2026: "the consistency text on
// the right ... is too much and starts to break the formatting -- this should never happen for any of them"). The longer story
// (since when, after how long a gap) is the section's own page.
// src/components/activity/__tests__/rowValuesFit.test.tsx measures them in English and Arabic, and flow 27 draws them.

import { t } from '../i18n';
import { formatAccuracy } from './reciteLive/score';
import { formatPace } from './insightsView';
import { NATURAL_FROM_DAYS } from './insightsGaps';
import type { ShelfSays } from './shelf/books';
import { saidMinutes } from './howLong/times';

export interface RowValue {
  /** The number or word in bold ("91%", "7", "Today"). */
  figure: string;
  /** Its words after it ("of 7 days"), or none. */
  unit: string | null;
  /** The figure in red (Gaps: days away from 3). */
  red?: boolean;
}

/**
 * A count as a row's figure: its digits, but two in a language with a word for it («أسبوعان», «صفحتان»): the word alone,
 * never the digit and the word («٢ أسبوعان»; the Arabic glossary: 0, 1 and 2 are words).
 */
export function countFigure(n: number, of: 'days' | 'weeks' | 'months' | 'years' | 'pages' | 'juz'): string {
  return n === 2 ? t(`activity.oneTab.two.${of}`) : String(n);
}

/**
 * Coverage: what its page's title says, in short, so the number tapped is the number the page opens on (ACT-60): "3" "juz late",
 * "None" "late", the first time round "12" "of 43 pages". Null, the name alone, with nothing in the plan or nothing memorized. From the
 * account's pages alone: no range, no items. Never red: it says how they stand, it doesn't scold.
 */
export function shelfRow(says: ShelfSays): RowValue | null {
  switch (says.kind) {
    case 'late':
      return { figure: countFigure(says.books.length, 'juz'), unit: t('activity.oneTab.juzLate', { count: says.books.length }) };
    case 'first':
      return { figure: String(says.done), unit: t('activity.oneTab.ofPages', { count: says.of }) };
    case 'one':
    case 'onTime':
      return says.plan ? { figure: t('activity.oneTab.none'), unit: t('activity.oneTab.late') } : null;
    case 'empty':
      return null;
  }
}

/** Consistency: the days revised or read of the days counted ("7" "of 7 days"); since when is on its page. */
export function consistencyRow(done: number, of: number): RowValue {
  return { figure: String(done), unit: t('activity.oneTab.ofDays', { count: of }) };
}

/** How long since the last revision, in whole days under 2 weeks, then weeks, months or years ("6" "days away", "3" "weeks away"). */
export function awayRow(sinceLast: number): RowValue {
  if (sinceLast < NATURAL_FROM_DAYS) return { figure: countFigure(sinceLast, 'days'), unit: t('activity.oneTab.daysAway', { count: sinceLast }) };
  if (sinceLast < 42) {
    const weeks = Math.floor(sinceLast / 7);
    return { figure: countFigure(weeks, 'weeks'), unit: t('activity.oneTab.weeksAway', { count: weeks }) };
  }
  if (sinceLast < 365) {
    const months = Math.max(1, Math.floor(sinceLast / 30.44));
    return { figure: countFigure(months, 'months'), unit: t('activity.oneTab.monthsAway', { count: months }) };
  }
  const years = Math.floor(sinceLast / 365);
  return { figure: countFigure(years, 'years'), unit: t('activity.oneTab.yearsAway', { count: years }) };
}

/** Weak spots and Memorization: pages ("12 pages"). */
export function pagesRow(pages: number): RowValue {
  const figure = countFigure(pages, 'pages');
  // The word for two pages says the pages too.
  return { figure, unit: pages === 2 && figure !== '2' ? null : t('activity.insights.pagesWord', { count: pages }) };
}

/** Pace: minutes a page ("1.8" "min a page"). */
export function paceRow(minutesPerPage: number): RowValue {
  return { figure: formatPace(minutesPerPage), unit: t('activity.insights.minAPage') };
}

/** Pace on the one tab (ACT-63): a usual day's minutes ("25" "min a day"; from an hour "1 h 5" "a day"). */
export function paceDayRow(minutes: number): RowValue {
  const said = saidMinutes(minutes);
  const [h, m] = [Math.floor(said / 60), said % 60];
  if (h === 0) return { figure: String(m), unit: t('activity.oneTab.minADay') };
  return { figure: m === 0 ? t('activity.oneTab.hours', { n: h }) : t('activity.oneTab.hoursMinutes', { h, m }), unit: t('activity.oneTab.aDay') };
}

/** Recitation: the score by the page ("98.8%"), or nothing before a take has one. */
export function recitationRow(score: number | null): RowValue | null {
  return score === null ? null : { figure: formatAccuracy(score), unit: null };
}

// ── The room ────────────────────────────────────────────────────────────────

/**
 * A screen's width over its text size under which every row's words go under its figure (ACT-37): the longest name, the longest
 * figure and its words are 227 pt at the usual size, with 69 pt that don't grow around them, so side by side fits from 300 whatever the
 * text size (rowValuesFit.test measures them).
 */
export const ROW_SIDE_BY_SIDE = 300;
/** Whether the rows' words go under their figures on a screen `width` wide at this text size (a row stops growing at 1.4×). */
export const rowStacks = (width: number, fontScale: number): boolean => width / Math.max(1, Math.min(fontScale, ROW_MAX_SCALE)) < ROW_SIDE_BY_SIDE;
/** Chrome stops growing here (components/activity/ChromeText). */
export const ROW_MAX_SCALE = 1.4;

/** Between the name and the figure, the figure and the ›, and the ›'s own width (an icon: it doesn't grow with the text). */
export const ROW_GAP = 14;
export const ROW_CHEVRON_GAP = 8;
export const ROW_CHEVRON = 15;
/** The figure and its words, side by side. */
export const FIGURE_GAP = 5;
/** How little of its size a name may be drawn at before it would be cut: an Arabic name on a zoomed SE at its largest text needs 0.93. */
export const NAME_MIN_SCALE = 0.9;
/** Before the Ramadan row's name, the crescent and the space after it; and its figure's size, a point over the others'. */
export const RAMADAN_CRESCENT = { size: 15, gap: 7 } as const;
export const RAMADAN_FIGURE = 17;

/** A row's inside on a screen `width` wide: between its gutters. */
export function rowInside(width: number, gutter = 16): number {
  return width - 2 * gutter;
}

/** What is left for the name beside a figure `figure` wide (none: no figure). */
export function nameRoom(inside: number, figure: number): number {
  return inside - ROW_CHEVRON - ROW_CHEVRON_GAP - (figure > 0 ? figure + ROW_GAP : ROW_GAP);
}
