// Which phone this is, for a day's times by page (SESS-12): a number made up here the first time it is asked for, kept on the phone and
// nowhere else. It says nothing of the phone or of whose it is; a phone set up again is a new one.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { logger } from '../logger';

export const PHONE_KEY = '@revisely_phone:v1';

const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const newId = () => Array.from({ length: 20 }, () => CHARS.charAt(Math.floor(Math.random() * CHARS.length))).join('');

let asked: Promise<string | null> | null = null;

/** Null when it can't be kept: without it every start would be another phone. */
export function thisPhone(): Promise<string | null> {
  asked ??= (async () => {
    try {
      const kept = await AsyncStorage.getItem(PHONE_KEY);
      if (kept && /^[A-Za-z0-9]{10,40}$/.test(kept)) return kept;
      const made = newId();
      await AsyncStorage.setItem(PHONE_KEY, made);
      return made;
    } catch (err) {
      logger.warn('Could not read which phone this is', err);
      asked = null;
      return null;
    }
  })();
  return asked;
}

/** Tests only. */
export function resetPhoneForTests(): void {
  asked = null;
}
