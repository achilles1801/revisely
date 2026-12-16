import AsyncStorage from '@react-native-async-storage/async-storage';
import { currentAccount } from './offline/queue';
import { logger } from './logger';

// The pages read last ("Recent" in Read), per account and on this phone only. Until Dec 2026 there was one list for whoever was signed
// in, so the next account on a phone was shown the last one's pages.
const keyFor = (uid: string) => `@revisely_reading_history:v1:${uid}`;
const OLD_KEY = '@revisely_reading_history';
const MAX_ENTRIES = 50;

export interface ReadingHistoryEntry {
  pageNumber: number;
  lastReadAt: string;
}

/** One at a time, in the order asked: a page added while the list is forgotten can't put it back. */
let order: Promise<unknown> = Promise.resolve();
function inOrder<T>(f: () => Promise<T>): Promise<T> {
  const next = order.then(f, f);
  order = next.catch(() => undefined);
  return next;
}

/** The accounts this phone has kept anything for, by its keys' names (an account's id is 28 letters and digits). */
export const accountsSeen = (keys: readonly string[]): Set<string> =>
  new Set(keys.flatMap((k) => k.split(/[:.]/)).filter((part) => /^[A-Za-z0-9]{28}$/.test(part)));

/**
 * The one old list: this account's if it is the only one the phone has kept anything for (its settings and its copy say so; another that
 * was ever signed in here has left some). Otherwise whose it is can't be told, and it goes. Once, as the first account is known.
 */
async function takeOver(uid: string): Promise<void> {
  const old = await AsyncStorage.getItem(OLD_KEY);
  if (old == null) return;
  const seen = accountsSeen(await AsyncStorage.getAllKeys());
  if (seen.size === 1 && seen.has(uid) && (await AsyncStorage.getItem(keyFor(uid))) == null) await AsyncStorage.setItem(keyFor(uid), old);
  await AsyncStorage.removeItem(OLD_KEY);
}

async function readAll(uid: string): Promise<ReadingHistoryEntry[]> {
  try {
    await takeOver(uid);
    const raw = await AsyncStorage.getItem(keyFor(uid));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as ReadingHistoryEntry[]) : [];
  } catch (err) {
    logger.warn('readingHistory: failed to read', err);
    return [];
  }
}

export async function appendReadingHistory(pageNumber: number): Promise<void> {
  const uid = currentAccount();
  if (!uid) return;
  await inOrder(async () => {
    const without = (await readAll(uid)).filter((e) => e.pageNumber !== pageNumber);
    const next: ReadingHistoryEntry[] = [{ pageNumber, lastReadAt: new Date().toISOString() }, ...without].slice(0, MAX_ENTRIES);
    await AsyncStorage.setItem(keyFor(uid), JSON.stringify(next)).catch((err) => logger.warn('readingHistory: failed to write', err));
  });
}

export async function getRecentReadingPages(limit = 3): Promise<ReadingHistoryEntry[]> {
  const uid = currentAccount();
  return uid ? inOrder(async () => (await readAll(uid)).slice(0, limit)) : [];
}

/** The account's list goes from the phone; a list from before they were apart goes with it. */
export const forgetReadingHistory = (uid: string): Promise<void> =>
  inOrder(async () => {
    const mine = accountsSeen(await AsyncStorage.getAllKeys());
    await AsyncStorage.removeItem(keyFor(uid));
    if ([...mine].every((a) => a === uid)) await AsyncStorage.removeItem(OLD_KEY);
  });
