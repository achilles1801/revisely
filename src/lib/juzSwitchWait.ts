// How long an account's move to the mushaf's own ajzaʼ has waited on this phone for missed pages on offer (SCHED-2): the move
// ends that offer, so it waits for a day without one, a week at most.

import AsyncStorage from '@react-native-async-storage/async-storage';

export const LONGEST_WAIT_DAYS = 7;
const DAY_MS = 86_400_000;
const waitKey = (uid: string) => `@revisely_juz_switch_wait:v1:${uid}`;

/** Whether it has waited long enough on the revision day `day`. The first time it is asked is the first day of the wait. */
export async function waitedLongEnough(uid: string, day: string): Promise<boolean> {
  const since = await AsyncStorage.getItem(waitKey(uid));
  if (since == null || !/^\d{4}-\d{2}-\d{2}$/.test(since) || since > day) {
    await AsyncStorage.setItem(waitKey(uid), day);
    return false;
  }
  return Date.parse(day) - Date.parse(since) >= LONGEST_WAIT_DAYS * DAY_MS;
}

/** Moved: nothing waits any more. */
export const forgetWait = (uid: string): Promise<void> => AsyncStorage.removeItem(waitKey(uid));
