// What the phone keeps of an account beside its copy, its unsent changes and its time, when it signs out here, is deleted, or its data
// is reset or replaced (BEHAVIOUR.md ACCOUNT-10). What each is and what becomes of it: tests/scenarios/fixtures/accountKeys, checked by
// its scenario. Each whatever becomes of the others; never thrown, so nothing of a sign-out, a deletion or a reset fails for it.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { forgetUsage } from '../appUsage';
import { forgetKahf } from '../kahfKnown';
import { logger } from '../logger';
import { forgetStreak } from '../memorizing/streakKept';
import { forgetMemorizedToday } from '../memorizing/todayKept';
import { forgetPagesRevised } from '../pagesRevised';
import { forgetPhoto } from '../photoOnPhone';
import { forgetPremium } from '../premium';
import { forgetReadingHistory } from '../readingHistory';
import { forgetTakes } from '../reciteMemory/store';
import { clearRecentSearches } from '../search/recentSearches';
import { forgetSessionPlace } from '../sessionPlace';
import { endStay } from './stay';

type Area = readonly [string, (uid: string) => Promise<unknown>];
/** What the account gives back by itself at its next sign-in. */
const GIVEN_BACK: readonly Area[] = [
  ['the picture', forgetPhoto],
  ['today’s memorized', forgetMemorizedToday],
  ['the memorizing streak', forgetStreak],
  ['the pages revised', forgetPagesRevised],
  ['the time in app', forgetUsage],
  ['Premium', forgetPremium],
];
/** What only this phone has of what they did. */
const ONLY_HERE: readonly Area[] = [
  ['Recent', forgetReadingHistory],
  ['the searches', clearRecentSearches],
  ['where a session was', forgetSessionPlace],
  ['the takes’ records', forgetTakes],
  ['Al-Kahf', forgetKahf],
];
/** Of it, what they did: the rest of GIVEN_BACK is the account's own. */
const DID: readonly Area[] = [...GIVEN_BACK.filter(([what]) => /memoriz|pages revised/.test(what)), ...ONLY_HERE];

async function forget(areas: readonly Area[], uid: string): Promise<void> {
  endStay(uid);
  await Promise.all(areas.map(([what, f]) => f(uid).catch((err) => logger.warn(`Could not forget ${what}`, err))));
}

/** Signed out: what it finds again when it signs in. Its choices and what only this phone has stay, shown to nobody else. */
export const forgetAtSignOut = (uid: string): Promise<void> => forget(GIVEN_BACK, uid);
/** Its data was reset or replaced: what they did goes, their choices don't. */
export const forgetWhatTheyDid = (uid: string): Promise<void> => forget(DID, uid);
/** Deleted: all of it, and then anything else kept by its id, whatever it is. */
export async function forgetEverything(uid: string): Promise<void> {
  await forget([...GIVEN_BACK, ...ONLY_HERE], uid);
  await sweepKeys(uid);
}

/** Every key with the account's id as a part of its name: its choices, what it has seen, a queue that couldn't be read. */
export async function sweepKeys(uid: string): Promise<void> {
  try {
    const its = (await AsyncStorage.getAllKeys()).filter((k) => k.split(/[:.]/).includes(uid));
    if (its.length > 0) await AsyncStorage.multiRemove(its);
  } catch (err) {
    logger.warn('Could not remove what was left of the account', err);
  }
}
