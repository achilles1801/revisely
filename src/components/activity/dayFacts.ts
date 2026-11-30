// What the picked day's card says (ACT-35, ACT-45), for the Activity page's panel and the month page's C2 form alike: the
// revision as a share, a figure, its pages and its time, and the other kinds.

import { formatMinutesLong } from '../../lib/activityFormat';
import { dayPreview, type Memorized, type Read, type Revised } from '../../lib/activityInsights';
import { spotTestsTail, type SpotTestsDay } from '../../lib/spotTests';
import type { Ladder } from '../../lib/fittingLine';
import { between, t } from '../../i18n';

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
}

export interface DayFactsInput {
  revised: Revised[];
  memorized: Memorized[];
  read: Read[];
  noteDays: Set<string>;
  /** Days worked on with nothing marked, with their minutes (MEM-19). */
  worked?: ReadonlyMap<string, number>;
}

export const minutesText = (n: number | null | undefined) => (n != null && n > 0 ? formatMinutesLong(n) : undefined);

/** "Worked on · 7 min", and "Worked on" where that doesn't fit, or with no time to say. */
export function workedLines(minutes: number): [string, ...string[]] {
  const time = minutesText(minutes);
  return time ? [t('activity.oneTab.workedTime', { time }), t('activity.oneTab.worked')] : [t('activity.oneTab.worked')];
}

export function dayFacts(day: string, data: DayFactsInput, takes: number, tests: SpotTestsDay | undefined): DayFacts {
  const preview = dayPreview(day, data);
  const r = preview.revised;
  const planned = r != null && r.assigned > 0;
  const extras: DayExtra[] = [];
  const add = (key: DayExtra['key'], ...lines: string[]) => extras.push({ key, text: lines[0], lines });
  if (preview.memorizedPages > 0) add('memorized', t('activity.oneTab.memorizedPages', { count: preview.memorizedPages }), t('activity.calendar.summaryMemorized', { n: preview.memorizedPages }));
  if (preview.workedMinutes != null) add('worked', ...workedLines(preview.workedMinutes));
  if (preview.readPages > 0) {
    const time = minutesText(preview.readMinutes) ?? t('common.pages', { count: preview.readPages });
    add('read', t('activity.oneTab.readTime', { time }), time);
  }
  if (takes > 0) add('recited', t('activity.day.takes', { count: takes }));
  if (tests && tests.tests > 0) add('spot', `${t('activity.day.spotTest')}${between()}${spotTestsTail(tests)}`, t('activity.day.spotTest'));
  return {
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
