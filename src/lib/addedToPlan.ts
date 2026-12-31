// Pages added to a custom plan in the schedule editor (MEM-6): when they come up once it is saved, and "Also revise them
// tomorrow". Both are read from the user as Save would keep it, so the sheet, the switch and the saved plan agree.

import type { User, UserPage } from '../types';
import { carryOverOn, getPagesForDay } from './algorithm';
import { dateToLocalISODay } from './schedulePlans';
import { carryForTomorrow } from './weakSpotActions';

interface Context {
  /** Today's revision day. */
  revisionDate: Date;
  memorized: UserPage[];
}

const dayAfter = (date: Date, n: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);

/**
 * Whether today holds pages the plan doesn't give it: leftovers of earlier days, or pages from Insights. Its carry-over then
 * says the day each was missed, so it can't also hold today for pages added inside it (planBuilder InsideToday).
 */
export function todayHoldsOtherPages(user: User, revisionDate: Date): boolean {
  const carry = carryOverOn(user, dateToLocalISODay(revisionDate));
  return carry != null && carry.pages.length > 0 && (carry.from != null || carry.source === 'insights');
}

/** Days from today until the first and the last of `added` come up in the plan of `saved`; null when it holds none of them. */
export function comesUpIn(saved: User, added: readonly number[], { revisionDate, memorized }: Context): { first: number; last: number } | null {
  const wait = new Set(added);
  let first: number | null = null;
  let last = 0;
  // Today's day can hold them from its next turn: one day past the cycle.
  for (let n = 0; n <= (saved.customPlan?.days.length ?? 0) && wait.size > 0; n++) {
    for (const p of getPagesForDay(saved, dayAfter(revisionDate, n), memorized)) {
      if (!wait.delete(p)) continue;
      first ??= n;
      last = n;
    }
  }
  return first == null ? null : { first, last };
}

/** Those of `added` in the plan of `saved` that come up neither today nor tomorrow: the ones "Also revise them tomorrow" is for. */
export function waitingPastTomorrow(saved: User, added: readonly number[], { revisionDate, memorized }: Context): number[] {
  const planned = new Set(saved.customPlan?.days.flat() ?? []);
  const soon = new Set([0, 1].flatMap((n) => getPagesForDay(saved, dayAfter(revisionDate, n), memorized)));
  return [...new Set(added)].filter((p) => planned.has(p) && !soon.has(p));
}

/** `saved` with the added pages that would wait first tomorrow, once, as "Revise them tomorrow" puts pages (ACT-24). */
export function alsoTomorrow(saved: User, added: readonly number[], context: Context): User {
  const waiting = waitingPastTomorrow(saved, added, context);
  if (waiting.length === 0) return saved;
  return { ...saved, carryOver: carryForTomorrow(dateToLocalISODay(dayAfter(context.revisionDate, 1)), waiting, saved.carryOver) };
}

/** How many pages tomorrow has on `user`. */
export const tomorrowCount = (user: User, { revisionDate, memorized }: Context) => getPagesForDay(user, dayAfter(revisionDate, 1), memorized).length;
