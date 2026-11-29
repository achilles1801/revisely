// What each row of the one Activity tab shows (ACT-35): its figure and a few words after it at the end, short enough to stay
// on one line on an SE-wide screen at the largest text the row allows (ACT-37; Majd, Nov 27 2026: "the consistency text on
// the right ... is too much and starts to break the formatting -- this should never happen for any of them"), and its grey
// line under the name. The longer story (since when, after how long a gap) is the section's own page.
// src/components/activity/__tests__/rowValuesFit.test.tsx measures them in English and Arabic, and flow 27 draws them.

import { formatNumber, formatPercentage, t } from '../i18n';
import { formatAccuracy } from './reciteLive/score';
import { formatPace } from './insightsView';
import type { RangeSpan } from './insightsRange';
import { NATURAL_FROM_DAYS, RED_FROM_DAYS } from './insightsGaps';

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
export function countFigure(n: number, of: 'days' | 'weeks' | 'months' | 'years' | 'pages'): string {
  return n === 2 ? t(`activity.oneTab.two.${of}`) : String(n);
}

/** Coverage: the share of what's memorized revised in the range ("91%"), or at All time the cycles ("3.1 cycles"). */
export function coverageRow(pct: number, cycles: string | null): RowValue {
  return cycles ? { figure: cycles, unit: t('activity.oneTab.cycles', { count: Number(cycles) }) } : { figure: formatPercentage(pct), unit: null };
}

/** Consistency: the days revised or read of the days counted ("7" "of 7 days"); since when is on its page. */
export function consistencyRow(done: number, of: number): RowValue {
  return { figure: String(done), unit: t('activity.oneTab.ofDays', { count: of }) };
}

/**
 * Gaps: revised today ("Today" "revised"), else how long since the last revision, in whole days under 2 weeks, then
 * weeks, months or years ("6" "days away", "3" "weeks away"); red from 3 days and under 2 weeks, as the section's own
 * figure is.
 */
export function gapsRow(sinceLast: number): RowValue {
  if (sinceLast <= 0) return { figure: t('insights.gaps.today'), unit: t('activity.oneTab.revisedToday') };
  const red = sinceLast >= RED_FROM_DAYS && sinceLast < NATURAL_FROM_DAYS;
  if (sinceLast < NATURAL_FROM_DAYS) return { figure: countFigure(sinceLast, 'days'), unit: t('activity.oneTab.daysAway', { count: sinceLast }), red };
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

/** Recitation: the score by the page ("98.8%"), or nothing before a take has one. */
export function recitationRow(score: number | null): RowValue | null {
  return score === null ? null : { figure: formatAccuracy(score), unit: null };
}

// ── The grey lines ──────────────────────────────────────────────────────────
// Gaps' is lib/insightsGaps `gapsRowLine`, Consistency's lib/insightsView `busiestHours`, Recitation's
// lib/reciteInsights/describe `scoreLine`.

/**
 * Coverage: the juz left longest and for how long ("Juz 4 untouched the longest, 41 days"), one never revised ("Juz 4 not
 * revised yet"), else how much of what's memorized came round.
 */
export function coverageLine(left: { juz: number; daysSince: number | null } | null, revised: number, of: number, inWords: string): string {
  return left
    ? left.daysSince == null
      ? t('activity.oneTab.untouchedNever', { juz: left.juz })
      : t('activity.oneTab.untouched', { juz: left.juz, count: left.daysSince })
    : t('activity.insights.revisedOfMemorized', { n: revised, pages: t('activity.insights.memorizedPages', { count: of }), span: inWords });
}

/** Weak spots: the first ("Al-Hashr, last page first"). */
export const weakLine = (label: string): string => t('activity.oneTab.weakFirst', { label });

/** Memorization: the pages added in the range and the share of the Quran ("+9 in 30 days · half the Quran"). */
export function memorizationLine(added: number, inWords: string, share: string | null): string | null {
  return [added > 0 ? `+${formatNumber(added)} ${inWords}` : null, share].filter(Boolean).join(' · ') || null;
}

/**
 * Pace: against the same length before ("Down from 2.1 the month before"), "The same as the month before" when the two
 * read the same, as its page says no trend then (ACT-40); with nothing before, its span.
 */
export function paceLine(perPage: number, earlier: number | null, span: Pick<RangeSpan, 'before' | 'lastWords'>): string {
  if (earlier == null || !span.before) return t('activity.oneTab.paceSpan', { span: span.lastWords });
  if (formatPace(earlier) === formatPace(perPage)) return t('activity.insights.sameAs', { before: span.before });
  return t(perPage < earlier ? 'activity.insights.downFrom' : 'activity.insights.upFrom', { pace: formatPace(earlier), before: span.before });
}

// ── The room ────────────────────────────────────────────────────────────────

/**
 * Above the usual text size a row's words go under its figure (ACT-37): xLarge (iOS 1.12, Android 1.15) and up. Side by
 * side they fit half the row at the usual size, and stacked up to the row's largest (CHROME_MAX_SCALE).
 */
export const ROW_STACK_AT = 1.05;

/** The figure's most, of the row's own width (SectionRow's and RamadanRow's `maxWidth`). */
export const FIGURE_MOST = 0.5;
/** Between the name, the figure and the ›, and the ›'s own width (an icon: it doesn't grow with the text). */
export const ROW_GAP = 10;
export const ROW_CHEVRON = 16;
/** The figure and its words, side by side. */
export const FIGURE_GAP = 4;
/** The Ramadan row's inset and edge, each side, beyond a row's own margin: its band is narrower than a row (ACT-37). */
export const RAMADAN_BAND = { margin: 12, padding: 12, edge: 1 } as const;
/** Before the Ramadan row's name, the crescent and the space after it. */
export const RAMADAN_CRESCENT = { size: 15, gap: 6 } as const;

/** A row's inside on a screen `width` wide: between its gutters, or inside the Ramadan row's band. */
export function rowInside(width: number, ramadan: boolean, gutter = 16): number {
  return ramadan ? width - 2 * (RAMADAN_BAND.margin + RAMADAN_BAND.padding + RAMADAN_BAND.edge) : width - 2 * gutter;
}

/** What is left for the name and the grey line beside a figure `figure` wide (none: no figure). */
export function nameRoom(inside: number, figure: number): number {
  return inside - ROW_CHEVRON - ROW_GAP - (figure > 0 ? figure + ROW_GAP : 0);
}
