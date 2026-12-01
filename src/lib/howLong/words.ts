// What How long things take says (ACT-49, ACT-51, ACT-52, HOME-13): first the figures, large, each with what it is of, then one
// sentence about the kind shown. Nothing here praises being quick: slower isn't worse for the Qur'an. Every time is "about", since
// what is kept is no finer (lib/howLong/times).

import { formatDay, formatNumber, t } from '../../i18n';
import { amountMid, amountWords } from '../memorizing/goal';
import type { MemorizingGoal } from '../memorizing/goal';
import { did, ENOUGH, goalMinutes, hoursAndMinutes, TIME_KINDS, type DayTime, type TimeKind, type Usual } from './times';

/** "40 minutes", "1 hour 20 minutes". */
export function timeWords(minutes: number): string {
  const { hours, minutes: m } = hoursAndMinutes(minutes);
  if (hours === 0) return t('howLong.minutes', { count: m });
  const h = t('howLong.hour', { count: hours });
  return m === 0 ? h : t('howLong.both', { hours: h, minutes: t('howLong.minutes', { count: m }) });
}

/** "25 min", "1 h 20": where there is little room. */
export function timeShort(minutes: number): string {
  const { hours, minutes: m } = hoursAndMinutes(minutes);
  if (hours === 0) return t('howLong.shortMinutes', { minutes: formatNumber(m) });
  return m === 0 ? t('howLong.hours', { hours: formatNumber(hours) }) : t('howLong.hoursMinutes', { hours: formatNumber(hours), minutes: formatNumber(m) });
}

/** The same where it may be said in more or in less: "1 h 5 min", and where that has no room, "65 min". Under the hour there is one. */
export function timeLabels(minutes: number): string[] {
  const { hours, minutes: m } = hoursAndMinutes(minutes);
  const inMinutes = t('howLong.shortMinutes', { minutes: formatNumber(60 * hours + m) });
  if (hours === 0) return [inMinutes];
  return [m === 0 ? timeShort(minutes) : t('howLong.shortBoth', { hours: formatNumber(hours), minutes: formatNumber(m) }), inMinutes];
}

export interface Figure {
  kind: TimeKind;
  /** "2", "45"; from an hour "1 h 20", with no unit. */
  value: string;
  unit: string | null;
  /** "to revise a page", "to memorize half a page". */
  of: string;
  spoken: string;
}

/** Each kind there is enough of, in order: revising a page, reading one, memorizing one or the goal's amount. */
export function figures(usuals: Record<TimeKind, Usual>, goal: MemorizingGoal | null): Figure[] {
  return TIME_KINDS.flatMap((kind): Figure[] => {
    const forGoal = kind === 'memorize' ? goalMinutes(goal, usuals.memorize) : null;
    const minutes = forGoal ?? usuals[kind].aPage;
    if (minutes == null || !(minutes > 0)) return [];
    const { hours, minutes: m } = hoursAndMinutes(minutes);
    const of =
      kind === 'revise' ? t('howLong.toRevise') : kind === 'read' ? t('howLong.toRead') : forGoal != null && goal ? t('howLong.toMemorizeGoal', { amount: amountMid(goal) }) : t('howLong.toMemorize');
    return [{ kind, value: hours === 0 ? formatNumber(m) : timeShort(minutes), unit: hours === 0 ? t('howLong.min') : null, of, spoken: t('howLong.spoken', { time: timeWords(minutes), what: of }) }];
  });
}

/** With no figure yet: what is missing, in a sentence. */
export function notYet(usuals: Record<TimeKind, Usual>): string {
  const { revise } = usuals;
  if (revise.of > 0) return t('howLong.soonRevise', { count: ENOUGH.revise, done: formatNumber(revise.of) });
  return revise.days > 0 ? t('howLong.noMinutes') : t('howLong.none');
}

/** "About 40 minutes on a day you revise."; null with no minutes. */
export function dayLine(u: Usual): string | null {
  if (u.aDay == null) return null;
  const time = timeWords(u.aDay);
  return u.kind === 'revise' ? t('howLong.reviseDay', { time }) : u.kind === 'read' ? t('howLong.readDay', { time }) : t('howLong.memorizeDay', { time });
}

/** One day: its date, and how long that day. */
export function dayWords(d: DayTime, kind: TimeKind): { date: string; line: string } {
  const date = formatDay(d.day, { weekday: 'long', day: 'numeric', month: 'long' }, 'en-GB');
  const minutes = d[kind].minutes;
  // A day's own number is said as it is kept, not rounded: it isn't an average of anything.
  const time = minutes > 0 ? exactWords(minutes) : null;
  if (time == null) return { date, line: did(d, kind) ? t('howLong.byHand') : t('howLong.nothingOn') };
  return { date, line: kind === 'revise' ? t('howLong.reviseOn', { time }) : kind === 'read' ? t('howLong.readOn', { time }) : t('howLong.memorizeOn', { time }) };
}

function exactWords(minutes: number): string {
  const [h, m] = [Math.floor(Math.round(minutes) / 60), Math.round(minutes) % 60];
  if (h === 0) return t('howLong.minutes', { count: Math.max(1, m) });
  const hours = t('howLong.hour', { count: h });
  return m === 0 ? hours : t('howLong.both', { hours, minutes: t('howLong.minutes', { count: m }) });
}

/** Under the hour: today's pages, and what is left of them. */
export function todayLine(pages: number, left: number, minutes: number, minutesLeft: number): string {
  if (pages === 0) return t('howLong.todayNothing');
  const all = t('howLong.today', { count: pages, time: timeWords(minutes) });
  if (left === 0) return t('howLong.todayDone', { count: pages, all });
  return left < pages ? t('howLong.todayLeft', { all, time: timeWords(minutesLeft) }) : all;
}

/** Home, beside the juz: "about 25 min left"; beside the goal: "about 25 min". */
export const leftWords = (minutes: number): string => t('howLong.left', { time: timeShort(minutes) });
export const aboutWords = (minutes: number): string => t('howLong.about', { time: timeShort(minutes) });

/**
 * Under the goal being chosen (HOME-13): "Half a page takes you about 25 minutes."; for a goal in minutes, how much of a page that
 * usually is. Null until it is known.
 */
export function goalTakes(goal: MemorizingGoal, memorize: Usual): string | null {
  const minutes = goalMinutes(goal, memorize);
  if (minutes != null) return t('howLong.goalTakes', { count: goal.n > 1 ? 2 : 1, amount: amountWords(goal), time: timeWords(minutes) });
  if (goal.kind !== 'minutes' || memorize.aPage == null) return null;
  const share = goal.n / memorize.aPage;
  // To a quarter of a page: what is known is no finer. Under that, how many lines of the page's fifteen.
  if (share >= 0.2) return t('howLong.timeGives', { amount: pagesWords(Math.max(0.25, Math.round(share * 4) / 4)) });
  return t('howLong.timeLines', { count: Math.max(1, Math.round(share * 15)) });
}

/**
 * Under the goal being chosen: what it usually takes, where that is said (HOME-13); for a goal in minutes while time isn't counted,
 * that it isn't and how to have it (ACT-53). Null for nothing to say.
 */
export function goalNote(goal: MemorizingGoal, memorize: Usual | null, counted: boolean): string | null {
  if (goal.kind === 'minutes' && !counted) return t('howLong.notCounted');
  return memorize ? goalTakes(goal, memorize) : null;
}

const pagesWords = (n: number): string =>
  n === 0.25 ? t('howLong.quarterPage') : n === 0.5 ? t('howLong.halfPage') : n === 0.75 ? t('howLong.threeQuarters') : t('howLong.pages', { count: n, n: formatNumber(n) });
