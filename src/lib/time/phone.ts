// Which phone this is, for a day's times by page (SESS-12): a number made up here the first time it is asked for, kept on the phone and
// with those times alone. It says nothing of the phone or of whose it is, and each account on a phone has its own, so that nothing says
// two are one person's. A phone set up again is a new one.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { logger } from '../logger';

export const phoneKey = (uid: string) => `@revisely_phone:v1:${uid}`;

const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const newId = () => Array.from({ length: 20 }, () => CHARS.charAt(Math.floor(Math.random() * CHARS.length))).join('');

const asked = new Map<string, Promise<string | null>>();

/** Null when it can't be kept: without it every start would be another phone. */
export function thisPhone(uid: string): Promise<string | null> {
  const here = asked.get(uid);
  if (here) return here;
  const it = (async () => {
    try {
      const kept = await AsyncStorage.getItem(phoneKey(uid));
      if (kept && /^[A-Za-z0-9]{20}$/.test(kept)) return kept;
      const made = newId();
      await AsyncStorage.setItem(phoneKey(uid), made);
      return made;
    } catch (err) {
      logger.warn('Could not read which phone this is', err);
      asked.delete(uid);
      return null;
    }
  })();
  asked.set(uid, it);
  return it;
}

/** The account is deleted, or its data reset or replaced: what it called this phone goes too. */
export async function forgetPhone(uid: string): Promise<void> {
  asked.delete(uid);
  await AsyncStorage.removeItem(phoneKey(uid));
}

/** Tests only. */
export function resetPhoneForTests(): void {
  asked.clear();
}
