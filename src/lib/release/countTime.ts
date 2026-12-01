// Counting time (SET-9, SESS-10, SESS-11, ACT-53; Majd, Nov 30 2026, of automatic with one switch to turn it off, or only with the timer:
// "Automatic, with one switch to turn it off: Chosen. Note: this but the default should be that the switch is turned off by
// default"). Revisely Dev only: Settings, Revision, Count my time, kept with the account.
//
//   before  the store app: a revision's minutes are the time between its saves, as they always were
//   off     nothing counts by itself; the timer does, for what they are doing (the default)
//   on      a revision and memorizing count by themselves, the time their pages are in front

import { isDevVariant } from '../variant';

/** The pages a day's minutes went into (timedPages) mean something only where they are written: the store app reads none of it yet. */
export const readsTimedPages = (): boolean => isDevVariant();

export type Counting = 'before' | 'on' | 'off';

export function counting(user: { countTime?: boolean | null } | null | undefined): Counting {
  if (!isDevVariant()) return 'before';
  return user?.countTime === true ? 'on' : 'off';
}
