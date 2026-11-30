// The memorizing goal (MEM-17): an amount or a time a day, and the days it's for. Pure: what it is, how it reads, and the sheet's
// choices. Boards: ~/Documents/revisely-today-mocks/memorization-nov30/round2 (o-goal).

import { formatNumber, t, weekdayName } from '../../i18n';

export type GoalKind = 'ayahs' | 'pages' | 'minutes';

export interface MemorizingGoal {
  kind: GoalKind;
  n: number;
}

/** A weekday, Sunday 0, as the rules keep the days off. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export const WEEK: readonly Weekday[] = [0, 1, 2, 3, 4, 5, 6];

/** The sheet's two tabs and what each offers. */
export const AMOUNTS: readonly MemorizingGoal[] = [
  { kind: 'ayahs', n: 3 },
  { kind: 'pages', n: 0.5 },
  { kind: 'pages', n: 1 },
  { kind: 'pages', n: 2 },
];
export const TIMES: readonly MemorizingGoal[] = [5, 10, 20, 30].map((n) => ({ kind: 'minutes', n }));

/**
 * Whether a goal in minutes is offered: only once a session is timed for memorizing (MEM-19). Before, one would show 0 of 20
 * after 20 minutes that marked nothing.
 */
export const GOALS_IN_MINUTES = false;

/** What a sheet opened with no goal starts on. */
export const FIRST_GOAL: MemorizingGoal = { kind: 'pages', n: 0.5 };

export const sameGoal = (a: MemorizingGoal | null, b: MemorizingGoal | null): boolean => a?.kind === b?.kind && a?.n === b?.n;

/** The goal as the rules take it (firestore.rules isValidMemorizingGoal); null for anything else. */
export function readGoal(value: unknown): MemorizingGoal | null {
  if (!value || typeof value !== 'object') return null;
  const { kind, n } = value as { kind?: unknown; n?: unknown };
  if (typeof n !== 'number' || !Number.isFinite(n)) return null;
  if (kind === 'ayahs' && Number.isInteger(n) && n >= 1 && n <= 100) return { kind, n };
  if (kind === 'pages' && n >= 0.25 && n <= 20) return { kind, n };
  if (kind === 'minutes' && Number.isInteger(n) && n >= 1 && n <= 480) return { kind, n };
  return null;
}

/** The days off, each once and in order, never all seven (an account that has all seven has none). */
export function readRest(value: unknown): Weekday[] {
  if (!Array.isArray(value)) return [];
  const days = WEEK.filter((d) => value.includes(d));
  return days.length === 7 ? [] : days;
}

/** "Half a page", "3 ayahs", "20 minutes". */
export function amountWords(goal: MemorizingGoal): string {
  const n = formatNumber(goal.n);
  if (goal.kind === 'minutes') return t('activity.memorizing.goal.minutes', { count: goal.n, n });
  if (goal.kind === 'ayahs') return t('activity.memorizing.goal.ayahs', { count: goal.n, n });
  if (goal.n === 0.5) return t('activity.memorizing.goal.halfPage');
  return t('activity.memorizing.goal.pages', { count: goal.n, n });
}

/** The amount inside a sentence: "half a page". */
export function amountMid(goal: MemorizingGoal): string {
  return goal.kind === 'pages' && goal.n === 0.5 ? t('activity.memorizing.goal.halfPageMid') : amountWords(goal);
}

/** A chip's words: "½ page", "20 min". */
export function chipWords(goal: MemorizingGoal): string {
  if (goal.kind === 'minutes') return t('activity.memorizing.goal.min', { n: formatNumber(goal.n) });
  if (goal.kind === 'pages' && goal.n === 0.5) return t('activity.memorizing.goal.halfShort');
  return amountWords(goal);
}

// 1 November 2026 was a Sunday.
export const weekdayWord = (day: Weekday): string => weekdayName(new Date(Date.UTC(2026, 10, 1 + day)), 'long', 'UTC');

/** "Half a page a day", "Half a page a day, not Fridays", "Half a page, 3 days a week" from three days off on; `mid`: in a sentence. */
export function goalWords(goal: MemorizingGoal, rest: readonly Weekday[], mid = false): string {
  const amount = mid ? amountMid(goal) : amountWords(goal);
  if (rest.length === 0) return t('activity.memorizing.goal.everyDay', { amount });
  if (rest.length === 1) return t('activity.memorizing.goal.notOne', { amount, day: weekdayWord(rest[0]) });
  if (rest.length === 2) return t('activity.memorizing.goal.notTwo', { amount, first: weekdayWord(rest[0]), second: weekdayWord(rest[1]) });
  return t('activity.memorizing.goal.daysAWeek', { amount, count: 7 - rest.length, n: formatNumber(7 - rest.length) });
}

/** The days off with this one turned on or off; the last day left on can't be. */
export function toggleDay(rest: readonly Weekday[], day: Weekday): Weekday[] {
  const next = rest.includes(day) ? rest.filter((d) => d !== day) : WEEK.filter((d) => d === day || rest.includes(d));
  return next.length === 7 ? [...rest] : next;
}
