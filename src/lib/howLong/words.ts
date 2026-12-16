// What is said of how long things take (ACT-49): the times, in more or in fewer words, and under the goal being chosen, that time
// isn't counted (ACT-53). Every time is "about", since what is kept is no finer (lib/howLong/times); Pace (ACT-63) says them.

import { formatNumber, t } from '../../i18n';
import type { MemorizingGoal } from '../memorizing/goal';
import { hoursAndMinutes } from './times';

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

/** Under the goal being chosen: for a goal in minutes while time isn't counted, that it isn't and how to have it (ACT-53). */
export function goalNote(goal: MemorizingGoal, counted: boolean): string | null {
  return goal.kind === 'minutes' && !counted ? t('howLong.notCounted') : null;
}
