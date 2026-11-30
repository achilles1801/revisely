// The Activity page's one panel (BEHAVIOUR.md ACT-45, ACT-46; Majd's pick of the hierarchy mocks, Nov 29 2026: "The week opens
// into the day"): the weeks it pages through, the day a swipe lands on, and its lines, each the longest of whole phrases that
// fits (lib/fittingLine). Pure. Days are YYYY-MM-DD revision days; a week starts on Sunday, as the calendar's does.

import { between, dayMonth, t } from '../i18n';
import { weekStart } from './activityHeatmap';
import { weekDays } from './activityCalendar';
import { formatDayLong, formatMinutesLong } from './activityFormat';
import { daysBetween, shiftDay } from './dayKeys';
import { ladder, type Ladder } from './fittingLine';
import { suraOf } from './ayahKeys';
import { fewPlaces, pageSurahName, placeOfPageToRevise, surahNameIn, type PartialPages } from './passages';
import { juzSpan } from './todayLines';

/** The week `back` weeks before today's, Sunday first. */
export function weekBack(today: string, back: number): string[] {
  return weekDays(shiftDay(weekStart(today), -7 * back));
}

/** How many weeks back `day`'s is from today's (0: this week; never negative). */
export function weeksBack(day: string, today: string): number {
  return Math.max(0, Math.round(daysBetween(weekStart(day), weekStart(today)) / 7));
}

/**
 * The day picked as a swipe lands `back` weeks before today's: the same weekday (Majd, Nov 29 2026: "After a swipe: the same
 * weekday is picked"), or today where that weekday is still to come.
 */
export function landedDay(picked: string, today: string, back: number): string {
  const weekday = daysBetween(weekStart(picked), picked);
  const day = weekBack(today, back)[weekday];
  return day > today ? today : day;
}

const at = (day: string) => new Date(`${day}T12:00:00`);

/** The week's name: "This week", "22–28 November", "29 November – 5 December" (with the year when it isn't this one's), "29 Nov – 5 Dec". */
export function weekNames(today: string, back: number): Ladder {
  if (back === 0) return [t('activity.oneTab.thisWeek')];
  const days = weekBack(today, back);
  const [from, to] = [days[0], days[6]];
  const year = to.slice(0, 4) !== today.slice(0, 4);
  const name = (month: 'long' | 'short', withYear: boolean) =>
    from.slice(0, 7) === to.slice(0, 7)
      ? t('activity.oneTab.weekIn', { from: Number(from.slice(8, 10)), to: dayMonth(at(to), { month, year: withYear }) })
      : t('activity.oneTab.weekOver', { from: dayMonth(at(from), { month }), to: dayMonth(at(to), { month, year: withYear }) });
  // The last, its first day alone, is a zoomed SE's at its largest text.
  return ladder(name('long', year), name('short', year), name('short', false), dayMonth(at(from), { month: 'short' }));
}

/** The day in full, with its month shortened, with its weekday too: "Wednesday 30 September", "Wed 30 September", "Wed 30 Sep". */
export function dateNames(day: string): Ladder {
  return ladder(formatDayLong(day), dayMonth(at(day), { weekday: 'short' }), dayMonth(at(day), { weekday: 'short', month: 'short' }));
}

/** The week's grey line: "5 of 7 days revised · 1 h 5 min read", then without the reading. */
export function weekLines(done: number, of: number, readMinutes: number): Ladder {
  const revised = t('activity.oneTab.weekRevised', { done, count: of });
  return ladder(readMinutes > 0 ? `${revised}${between()}${t('activity.oneTab.weekRead', { time: formatMinutesLong(readMinutes) })}` : null, revised);
}

/** The same with the week's time of every kind, where it opens how long today takes (ACT-52, Revisely Dev). */
export function weekTimeLines(done: number, of: number, minutes: number): Ladder {
  const revised = t('activity.oneTab.weekRevised', { done, count: of });
  return ladder(minutes > 0 ? `${revised}${between()}${formatMinutesLong(minutes)}` : null, revised);
}

/** Where the day's pages are: "Al-Mutaffifin to Al-Inshiqaq", "Juz 30", "9 pages". */
export function placeNames(pages: readonly number[]): Ladder {
  const list = [...new Set(pages)];
  if (list.length === 0) return [];
  return ladder(fewPlaces(list), juzSpan(list), t('common.pages', { count: list.length }));
}

/** Where today starts, before anything is revised: "Starts at Al-Hadid, 2nd page", "Starts at Al-Hadid", "Al-Hadid". */
export function startNames(page: number, partial: PartialPages): Ladder {
  const mine = partial.get(page);
  const surah = mine && mine.length > 0 ? surahNameIn(suraOf(mine[0])) : pageSurahName(page);
  const starts = (place: string) => t('lib.today.startsAt', { place });
  return ladder(starts(placeOfPageToRevise(page, partial)), starts(surah), surah);
}

/** The days of a week that count: up to today, and none before the first revision (ACT-31). */
export function countedDays(week: readonly string[], today: string, from: string | null | undefined): string[] {
  return week.filter((d) => d <= today && (!from || d >= from.slice(0, 10)));
}
