// Time kept on the memorizing page (MEM-16): a timer started there and ended there isn't a reading of its own yet. It is held, on
// the phone, for what they mark; left without marking, it is saved as a timed reading, as the reader saves it, so no time is lost.

import { minutesShown } from '../time/minutes';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { logger } from '../logger';
import type { OutboxOp } from '../offline/ops';
import { madeBeforeReset, madeNow, type Made } from '../offline/reset';
import { currentAccount, queueChange } from '../offline/queue';

export type TimedReading = Omit<Extract<OutboxOp, { kind: 'reading.add' }>, 'kind'>;

/** As it is kept: with what it was held for (offline/reset). One kept before that has only its own time. */
type Held = TimedReading & { made?: Made };
const bare = ({ id, session }: Held): TimedReading => ({ id, session });

const key = (uid: string) => `@revisely_memorizing_timed:v1:${uid}`;
/** Each account's own, once read from the phone. */
const held = new Map<string, Held[]>();
const loads = new Map<string, Promise<void>>();
/** The ids a mark is being written with. */
const claimed = new Set<string>();
let open = 0;
const listeners = new Set<(seconds: number) => void>();

/** What was held when the app closed: read once, before anything is added to it or taken from it. */
function load(uid: string): Promise<void> {
  let p = loads.get(uid);
  if (!p) {
    p = AsyncStorage.getItem(key(uid))
      .then((raw) => {
        const v = raw ? (JSON.parse(raw) as unknown) : null;
        if (Array.isArray(v)) held.set(uid, v as Held[]);
      })
      .catch((err) => logger.warn('Could not read the time held for memorizing', err));
    loads.set(uid, p);
  }
  return p;
}
async function keep(uid: string, readings: Held[]): Promise<void> {
  if (readings.length > 0) held.set(uid, readings);
  else held.delete(uid);
  await (readings.length > 0 ? AsyncStorage.setItem(key(uid), JSON.stringify(readings)) : AsyncStorage.removeItem(key(uid))).catch((err) =>
    logger.warn('Could not keep the time held for memorizing', err),
  );
}

/** A memorizing page is on screen; the function it returns says it has gone. */
export function memorizingPageOpened(): () => void {
  open++;
  let closed = false;
  return () => {
    if (!closed) open--;
    closed = true;
  };
}
export const memorizingPageOpen = (): boolean => open > 0;

export async function holdTimed(uid: string, reading: TimedReading): Promise<void> {
  await load(uid);
  await keep(uid, [...(held.get(uid) ?? []).filter((r) => r.id !== reading.id), { ...reading, made: madeNow(uid) }]);
  listeners.forEach((l) => l(reading.session.durationSeconds));
}

/** What is held and not being marked with now. It stays held: whoever uses it lets it go once it is safely in the outbox. */
export async function heldTimed(uid: string): Promise<TimedReading[]> {
  await load(uid);
  const all = held.get(uid) ?? [];
  // The account was reset since, here or on another phone: what was held for the old data goes with it (RESET-1, RESET-2).
  const now = all.filter((r) => !madeBeforeReset(uid, r.made ?? { at: r.session.endedAt }));
  if (now.length !== all.length) await keep(uid, now);
  return now.filter((r) => !claimed.has(r.id)).map(bare);
}

/** Nothing of it stays on the phone: the account deleted, or its data reset or replaced (Reset my data, a test scenario). */
export async function forgetTimed(uid: string): Promise<void> {
  await load(uid);
  await keep(uid, []);
}

/** Safely in the outbox, under any form: no longer held. */
export async function letGo(uid: string, ids: readonly string[]): Promise<void> {
  // Read first: let go of before this start had asked the phone, it stayed there and was saved a second time.
  await load(uid);
  ids.forEach((id) => claimed.delete(id));
  const left = (held.get(uid) ?? []).filter((r) => !ids.includes(r.id));
  if (left.length !== (held.get(uid) ?? []).length) await keep(uid, left);
}

/** While a mark is being written with it, leaving the page saves none of it as a reading. `release` when the mark failed. */
export function claim(ids: readonly string[]): () => void {
  ids.forEach((id) => claimed.add(id));
  return () => ids.forEach((id) => claimed.delete(id));
}

/**
 * Saves what is held as the timed readings it would have been. Each is let go only once it is in the outbox, and only while this
 * account is the one signed in (a change is queued for whoever that is): refused, or signed out by then, it stays held, and the
 * account's next start saves it. Queued and not yet let go when the app closes, it is queued again under the same id, which
 * changes nothing.
 */
export async function saveHeld(uid: string): Promise<void> {
  for (const r of await heldTimed(uid)) {
    if (currentAccount() !== uid || claimed.has(r.id)) return;
    try {
      // When it was timed: the outbox drops what is from before a reset by that.
      await queueChange({ kind: 'reading.add', ...r }, r.session.endedAt);
    } catch (err) {
      logger.warn('Could not save time held for memorizing; it stays held', err);
      return;
    }
    await letGo(uid, [r.id]);
  }
}

/** Held again, saying nothing: an Undo whose reading couldn't be queued. */
export async function holdAgain(uid: string, readings: readonly TimedReading[]): Promise<void> {
  if (readings.length === 0) return;
  await load(uid);
  const ids = new Set(readings.map((r) => r.id));
  await keep(uid, [...(held.get(uid) ?? []).filter((r) => !ids.has(r.id)), ...readings.map((r) => ({ ...bare(r), made: madeNow(uid) }))]);
}

/** Hears each time held, with its seconds. */
export function onTimedHeld(listener: (seconds: number) => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Whole minutes of it, a minute at least once there is any. */
export function timedMinutes(readings: readonly TimedReading[]): number {
  const seconds = readings.reduce((n, r) => n + r.session.durationSeconds, 0);
  // As a session's (lib/memorizing/session, lib/time/minutes): under 15 seconds go with a mark as no minutes.
  return minutesShown(seconds);
}

/** Tests only. */
export function resetTimedForTests(): void {
  held.clear();
  loads.clear();
  claimed.clear();
  open = 0;
  listeners.clear();
}
