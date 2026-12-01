// What the time tab says of what is lit, and at rest (ACT-58, ACT-59). The number first; "about" wherever it is a division, and never
// anything of fast or slow.

import { formatNumber, t } from '../../i18n';
import { amountMid, type MemorizingGoal } from '../memorizing/goal';
import { surahName } from '../passages';
import { getPageCountForJuz } from '../quranData';
import { surahPages, type Part, type Whole } from './parts';
import { goalMinutes, type DayTime, type TimeKind, type Usual } from './times';
import { dayWords, goalTakes, timeWords } from './words';

/** A title and the lines under it. */
export interface Said {
  title: string;
  lines: string[];
}

const pagesOf = (n: number) => Math.max(1, Math.round(n));
const pagesWords = (n: number) => t('howLong.partPages', { count: pagesOf(n), n: formatNumber(pagesOf(n)) });

export const partTitle = (p: Pick<Part, 'cut' | 'n'>): string => (p.cut === 'juz' ? t('common.juzN', { n: formatNumber(p.n) }) : surahName(p.n));

/** "About 40 minutes to revise"; a day that was exactly it: "45 minutes to revise". */
export function partLine(p: Pick<Part, 'minutes' | 'about'>, kind: TimeKind): string {
  const time = p.about ? t('howLong.aboutTime', { time: timeWords(p.minutes) }) : timeWords(p.minutes);
  return kind === 'revise' ? t('howLong.partRevise', { time }) : kind === 'read' ? t('howLong.partRead', { time }) : t('howLong.partMemorize', { time });
}

/** What the time is of: "20 pages, timed on 3 days"; of a part they have part of, "7 of its 20 pages, …"; under a page, the days. */
export function partOf(p: Pick<Part, 'cut' | 'n' | 'pages' | 'days'>): string {
  const all = p.cut === 'juz' ? getPageCountForJuz(p.n) : surahPages(p.n);
  if (all < 1) return t('howLong.partDaysOnly', { count: p.days });
  const days = t('howLong.partDays', { count: p.days });
  return pagesOf(p.pages) < pagesOf(all)
    ? t('howLong.partOfSome', { n: formatNumber(pagesOf(p.pages)), count: pagesOf(all), days })
    : t('howLong.partOf', { pages: pagesWords(p.pages), days });
}

export const partSaid = (p: Part, kind: TimeKind): Said => ({ title: partTitle(p), lines: [partLine(p, kind), partOf(p)] });

/** A day: its date, its minutes, and the pages they went into. */
export function daySaid(d: DayTime, kind: TimeKind): Said {
  const { date, line } = dayWords(d, kind);
  return { title: date, lines: kind !== 'memorize' && d[kind].minutes > 0 && d[kind].pages >= 1 ? [line, pagesWords(d[kind].pages)] : [line] };
}

/** A whole round's time, to the hour from three: what it is made of is no finer. */
const roundly = (minutes: number): number => (minutes < 180 ? minutes : 60 * Math.round(minutes / 60));

/** Where what they set is raised or lowered. */
export type RestAction = 'schedule' | 'goal' | null;
export interface Rest extends Said {
  action: RestAction;
}

/**
 * At rest: what everything they set takes, and where it is changed. Revising, the day's pages and the whole round of them; memorizing,
 * the goal. Until that is known, a usual day of it. Null with no minutes of it at all.
 */
export function restSaid(kind: TimeKind, u: Usual, set: { whole: Whole | null; perDay: number; goal: MemorizingGoal | null }): Rest | null {
  const about = (minutes: number) => t('howLong.aboutTime', { time: timeWords(minutes) });
  if (kind === 'revise' && set.whole) {
    const { whole } = set;
    const lines: string[] = [t('howLong.restSet', { count: set.perDay })];
    // A round of a day is the day, said already.
    if (whole.days > 1) lines.push(t('howLong.restRound', { count: whole.days, pages: formatNumber(whole.pages), time: timeWords(roundly(whole.round)) }));
    return { title: about(whole.day), lines, action: 'schedule' };
  }
  if (kind === 'memorize' && set.goal) {
    const minutes = goalMinutes(set.goal, u);
    if (minutes != null) return { title: about(minutes), lines: [t('howLong.restGoal', { amount: amountMid(set.goal) })], action: 'goal' };
    if (set.goal.kind === 'minutes') {
      const takes = goalTakes(set.goal, u);
      return { title: timeWords(set.goal.n), lines: [t('howLong.restGoalMinutes'), ...(takes ? [takes] : [])], action: 'goal' };
    }
  }
  if (u.aDay == null) return null;
  const of = kind === 'revise' ? t('howLong.restRevise') : kind === 'read' ? t('howLong.restRead') : t('howLong.restMemorize');
  return { title: about(u.aDay), lines: [of], action: kind === 'revise' ? 'schedule' : kind === 'memorize' ? 'goal' : null };
}
