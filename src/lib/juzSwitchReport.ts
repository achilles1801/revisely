// How often accounts can't be moved to the mushaf's own ajzaʼ (SCHED-2), told to Sentry with nothing about whose account it is:
// no account id, no breadcrumbs, only why and how long. The one we know of: the fullest accounts, whose move the database's rules
// refuse for its size on some days. Once per account on a phone when it is first refused, and once more when it still hasn't moved
// a week on: the second is how many never manage to. (Someone with two phones counts twice.)

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Sentry from '@sentry/react-native';
import { isDevVariant } from './variant';

/** The server refused the write, or today has pages added to it that the move can't keep as they are. */
export type NotMovedWhy = 'refused' | 'today_added';
const A_WEEK_DAYS = 7;
const DAY_MS = 86_400_000;
const keptKey = (uid: string) => `@revisely_juz_switch_not_moved:v1:${uid}`;
type Kept = { since: string; toldRefused: boolean; toldWeek: boolean };

async function kept(uid: string): Promise<Kept | null> {
  try {
    const k = JSON.parse((await AsyncStorage.getItem(keptKey(uid))) ?? 'null') as Partial<Kept> | null;
    if (typeof k?.since !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(k.since)) return null;
    return { since: k.since, toldRefused: k.toldRefused === true, toldWeek: k.toldWeek === true };
  } catch {
    return null;
  }
}

function tell(event: 'refused' | 'not_moved_in_a_week', why: NotMovedWhy): void {
  Sentry.withScope((scope) => {
    // Last of all, after the SDK has put the signed-in account on the event.
    scope.addEventProcessor((e) => {
      delete e.user;
      delete e.breadcrumbs;
      return e;
    });
    Sentry.captureMessage('Juz days: an account could not be moved', {
      level: event === 'refused' ? 'info' : 'warning',
      fingerprint: ['juz-days-not-moved', event],
      tags: { juz_switch: event, juz_switch_why: why, app_variant: isDevVariant() ? 'dev' : 'store' },
    });
  });
}

/** The account wasn't moved on the revision day `day`. Never throws: only the count depends on it. */
export async function reportNotMoved(uid: string, day: string, why: NotMovedWhy): Promise<void> {
  try {
    const before = await kept(uid);
    const now: Kept = before && before.since <= day ? { ...before } : { since: day, toldRefused: false, toldWeek: false };
    const refused = why === 'refused' && !now.toldRefused;
    const week = !now.toldWeek && Date.parse(day) - Date.parse(now.since) >= A_WEEK_DAYS * DAY_MS;
    now.toldRefused ||= refused;
    now.toldWeek ||= week;
    // Kept first: an event that can't be kept as told would be told again every day.
    await AsyncStorage.setItem(keptKey(uid), JSON.stringify(now));
    if (refused) tell('refused', why);
    if (week) tell('not_moved_in_a_week', why);
  } catch {
    // Nothing of the app depends on it.
  }
}

/** Moved: nothing to count any more. */
export const forgetNotMoved = (uid: string): Promise<void> => AsyncStorage.removeItem(keptKey(uid));
