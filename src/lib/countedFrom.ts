// The day Gaps and Consistency count from (BEHAVIOUR.md ACT-31): the days before the first revision aren't missed days. An
// account made on 1 March and first revised on 9 March had eight days in a row marked "One day missed" and "187 of 248 days"
// (Nov 29 2026, Gaps' page). Where a read counts too (the store app's Consistency, and Reading on its page), it is the first
// day with either. Pure; days are YYYY-MM-DD revision days.

import { revisionDays } from './insightsGaps';

export interface CountedFromInput {
  /** Activity's revisions and reads, as read: every day from `itemsFrom`. */
  revised: { day: string; pages: number[] }[];
  read: { day: string }[];
  itemsFrom: string;
  today: string;
  /** The account's first day (journalFirstDay). */
  firstDay: string | null;
  /** The sessions the app holds, and the most it reads: fewer than that is every session of the account's. */
  logs: readonly { date: string }[];
  logsRead: number;
  /** Each page's last revision on record, all time. */
  lastRevisedOn: ReadonlyMap<number, string>;
}

export interface CountedFrom {
  /** The first day revised; today with nothing on record; null when a day before the items read may hold one. */
  revised: string | null;
  /** The same with the reads. */
  active: string | null;
}

export function countedFrom(input: CountedFromInput): CountedFrom {
  const { today, itemsFrom, firstDay, logs, logsRead, lastRevisedOn } = input;
  const firstRevised = revisionDays(input.revised, today)[0] ?? null;
  const firstRead = input.read.reduce<string | null>((min, r) => (r.day <= today && (min == null || r.day < min) ? r.day : min), null);
  if (firstDay != null && itemsFrom <= firstDay) {
    // Every item the account has. With none, a session or a page revised on record is older than its items: not known.
    const none = logs.length === 0 && lastRevisedOn.size === 0 ? today : null;
    const either = [firstRevised, firstRead].filter((d): d is string => d != null).sort()[0];
    return { revised: firstRevised ?? none, active: either ?? none };
  }
  // The account is older than the items read: the first of them is the first revision only when every session is here and
  // none of them, nor a page's last revision, is older. The reads before them aren't known.
  const older = logs.some((l) => l.date < itemsFrom) || [...lastRevisedOn.values()].some((d) => d.slice(0, 10) < itemsFrom);
  const allSessions = logs.length > 0 && logs.length < logsRead;
  return { revised: allSessions && !older ? firstRevised : null, active: null };
}
