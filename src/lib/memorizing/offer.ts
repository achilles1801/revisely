// The one quiet offer of a goal (MEM-17): under a day's Memorized entry the first time they mark something, shown once for an
// account on this phone and never again, whatever became of it.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { logger } from '../logger';

const key = (uid: string) => `@revisely_memorizing_offer:v1:${uid}`;

/** True the first time it's asked for an account on this phone (and kept then); false ever after, or when it can't be kept. */
export async function takeGoalOffer(uid: string): Promise<boolean> {
  try {
    if ((await AsyncStorage.getItem(key(uid))) != null) return false;
    await AsyncStorage.setItem(key(uid), '1');
    return true;
  } catch (err) {
    // Not kept, it could come back every day: better none.
    logger.warn('Could not keep the goal offer', err);
    return false;
  }
}
