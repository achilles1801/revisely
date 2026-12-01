// What the sun's page stands on, from the account (ACT-47): its pages and its plan, nothing read from the server, so it draws at
// once and offline. Only the number in the middle waits for the items (ACT-36).

import { generateDailyAssignment } from './algorithm';
import { shiftDay } from './dayKeys';
import { pushBack } from './gapsCycle';
import { journalFirstDay } from './journal';
import { lastRevisedInput } from './lastRevised';
import { revisablePages } from './memorizedAyahs';
import { getQuranData } from './quranData';
import type { SunInput } from './sunView';
import { dayProgress } from './todaySnapshot';
import type { RevisionLog, User, UserPage } from '../types';

export interface SunData {
  /** The account: which way its sun is cut is kept for it (ACT-54). */
  uid: string;
  input: SunInput;
  /** The pages the plan gives a day, about. */
  perDay: number;
  /** The account's first day. */
  since: string | null;
  /** The last day of the account's first time round; null with no plan. */
  firstRoundUntil: string | null;
  /** Today has pages still to revise. */
  todayLeft: boolean;
}

export function sunData(user: User, pages: readonly UserPage[], logs: readonly RevisionLog[], today: string): SunData {
  const read = lastRevisedInput(user, pages, today);
  const plan = revisablePages([...pages]);
  const round = pushBack({ user, memorized: plan, today, lastRevised: read.last, since: read.since });
  const cycleDays = round?.cycleDays ?? null;
  const since = journalFirstDay(user, []);
  const [y, m, d] = today.split('-').map(Number);
  const assignment = generateDailyAssignment([...pages], getQuranData(), user, new Date(y, m - 1, d)).pages;
  const progress = dayProgress({ user, pages, logs, day: today, assignment, history: null });
  return {
    uid: user.id,
    input: { ...read, cycleDays, comesRound: round?.comesRound },
    perDay: cycleDays ? Math.ceil(plan.length / cycleDays) : 0,
    since,
    firstRoundUntil: since && cycleDays ? shiftDay(since, cycleDays - 1) : null,
    // Revised today some other way (logged by hand, ahead) is done too: the page's own record says so before the items are in.
    todayLeft: progress.status !== 'completed' && progress.pages.some((p) => !progress.done.has(p) && read.last(p) !== today),
  };
}
