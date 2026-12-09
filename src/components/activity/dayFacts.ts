// What the picked day's card says (ACT-35, ACT-45), for the Activity page's panel and the month page's C2 form alike: the
// revision as a share, a figure, its pages and its time, and the other kinds.

import { formatMinutesLong } from '../../lib/activityFormat';
import { dayPreview, type Memorized, type Read, type Revised } from '../../lib/activityInsights';
import { spotTestsTail, type SpotTestsDay } from '../../lib/spotTests';
import type { Ladder } from '../../lib/fittingLine';
import { between, formatNumber, t } from '../../i18n';

/** One of the other kinds, as the calendar marks it: memorized and read a dot, worked on an outlined one, recited a mic, a spot test its icon. */
export interface DayExtra {
  key: 'memorized' | 'worked' | 'read' | 'recited' | 'spot';
  text: string;
  /** Its words, the longest first, where the whole of it may not fit (a zoomed SE at its largest text). */
  lines: Ladder;
}

export interface DayFacts {
  /** The revision, or none: of the day's plan 0–1 (1 for pages logged with no plan), "20 of 20" (or "5 pages"), its pages. */
  revised: { share: number; figure: string; pages: number[]; minutes: string | null } | null;
  extras: DayExtra[];
  /**
   * The day's time, by the clock (ACT-64): the revision's (its timers'), the timed readings', the memorizing (Memorized's and Worked on's) and the takes' (less
   * what of them a timer counted already), added up. Null with none, or when it is only the reading's or the memorizing's, whose lines say
   * their own time.
   */
  time: string | null;
}

export interface DayFactsInput {
  revised: Revised[];
  memorized: Memorized[];
  read: Read[];
  noteDays: Set<string>;
  /** Days worked on with nothing marked, with their minutes (MEM-19). */
  worked?: ReadonlyMap<string, number>;
  /** Each day's memorizing minutes, Memorized's and Worked on's, each moment once (lib/time/memorizedRows memorizingByDay). */
  memorizing?: ReadonlyMap<string, number>;
}

export const minutesText = (n: number | null | undefined) => (n != null && n > 0 ? formatMinutesLong(n) : undefined);

/** "Worked on · 7 min", and "Worked on" where that doesn't fit, or with no time to say. */
export function workedLines(minutes: number): [string, ...string[]] {
  const time = minutesText(minutes);
  return time ? [t('activity.oneTab.workedTime', { time }), t('activity.oneTab.worked')] : [t('activity.oneTab.worked')];
}

/**
 * A day's memorized amount: ayahs under a page's worth, else pages to a tenth (MEM-2): "1 ayah memorized", "1.4 pages memorized".
 * `amount` is the number alone, for the shortest form where the line doesn't fit ("Memorized 604", as before).
 */
export function memorizedWords(m: { ayahs: number; share: number }): { line: string; amount: string } {
  if (m.share < 1) return { line: t('activity.oneTab.memorizedAyahs', { count: m.ayahs, n: formatNumber(m.ayahs) }), amount: formatNumber(m.ayahs) };
  const pages = Math.round(m.share * 10) / 10;
  return { line: t('activity.oneTab.memorizedPages', { count: pages, n: formatNumber(pages) }), amount: formatNumber(pages) };
}

/** `takesAdd`: the minutes the day's takes add to its time (lib/time/dayTime), with Count my time off. */
export function dayFacts(day: string, data: DayFactsInput, takes: number, tests: SpotTestsDay | undefined, takesAdd = 0): DayFacts {
  const preview = dayPreview(day, data);
  const r = preview.revised;
  const planned = r != null && r.assigned > 0;
  const extras: DayExtra[] = [];
  const add = (key: DayExtra['key'], ...lines: string[]) => extras.push({ key, text: lines[0], lines });
  if (preview.memorizedPages > 0 && preview.memorized) {
    const { line, amount } = memorizedWords(preview.memorized);
    add('memorized', line, t('activity.calendar.summaryMemorized', { n: amount }));
  }
  if (preview.workedMinutes != null) add('worked', ...workedLines(preview.workedMinutes));
  if (preview.readPages > 0) {
    const time = minutesText(preview.readMinutes) ?? t('common.pages', { count: preview.readPages });
    add('read', t('activity.oneTab.readTime', { time }), time);
  }
  if (takes > 0) add('recited', t('activity.day.takes', { count: takes }));
  if (tests && tests.tests > 0) add('spot', `${t('activity.day.spotTest')}${between()}${spotTestsTail(tests)}`, t('activity.day.spotTest'));
  // The day's time: every kind that has minutes, added up (Majd, Dec 5 2026: "it'd be additive so it'd just add up all the time spent
  // from today's journal and it'd be mindful of duplicates"): each kind's figure in the day, the takes' less what a timer counted already.
  // Memorizing's is Memorized's and Worked on's on every day, marked or not (Dec 9 2026; before, a marked day's had none).
  const memorizing = data.memorizing?.get(day) ?? preview.workedMinutes ?? 0;
  const parts = [r?.minutes ?? 0, preview.readMinutes ?? 0, memorizing, takesAdd];
  const total = parts.reduce((a, b) => a + b, 0);
  const kinds = parts.filter((m) => m > 0).length;
  // Alone, a reading's or a day worked on says it on its own line ("Worked on · 7 min"); a marked day's line has no time.
  const saysOwn = kinds === 1 && ((preview.readMinutes ?? 0) > 0 || (preview.workedMinutes != null && memorizing > 0));
  const time = total > 0 && !saysOwn ? (minutesText(total) ?? null) : null;
  return {
    time,
    revised: r
      ? {
          share: planned ? r.done / r.assigned : 1,
          figure: planned ? t('common.nOfTotal', { n: r.done, total: r.assigned }) : t('common.pages', { count: r.pages.length }),
          pages: r.pages,
          minutes: minutesText(r.minutes) ?? null,
        }
      : null,
    extras,
  };
}
