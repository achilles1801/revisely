// The time revised today, as this phone has counted it (SESS-10, SESS-11): the clock's, in seconds, and the timer's, until each is in
// the day's session. Kept on the phone through the day, so twenty short openings add up to their time and not to twenty roundings.
// A whole minute at a time is queued (the session's own, `session.time`), with the pages it went into; what is left waits.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { logger } from '../logger';
import type { OutboxOp } from '../offline/ops';
import { adoptedResetMark } from '../offline/reset';
import type { TimedReading } from '../memorizing/timed';

const MINUTE = 60_000;
const key = (uid: string) => `@revisely_revising_time:v1:${uid}`;

export type SessionTime = Extract<OutboxOp, { kind: 'session.time' }>;

interface Kept {
  day: string;
  /** Counted today on this phone (ms), and the whole minutes of it that are queued. */
  ms: number;
  added: number;
  /** The pages it went into, not queued yet. */
  pages: number[];
  /** What the clock counted while a timer ran: the timer's number replaces it, or, the timer discarded, it counts. */
  under: { ms: number; pages: number[] };
  /** On its way to the outbox: written before it is queued, so closing on it neither loses it nor sends it as another. */
  sending: SessionTime | null;
  /** Timers ended before a page of the day was marked (their time is in `ms`): a reading each if none is. Any day's. */
  held: TimedReading[];
  /** The reset mark of the account it was counted for (offline/reset), where that was known, and when it was last counted. */
  mark?: number | null;
  at: number;
}

const fresh = (day: string, held: TimedReading[] = [], sending: SessionTime | null = null): Kept => ({ day, ms: 0, added: 0, pages: [], under: { ms: 0, pages: [] }, sending, held, at: 0 });
const union = (a: readonly number[], b: readonly number[]) => [...new Set([...a, ...b])];
const msOf = (r: TimedReading) => r.session.durationSeconds * 1000;

let kept = new Map<string, Kept>();
/** One change at a time for an account, in the order asked. */
let writes = new Map<string, Promise<unknown>>();

/** Counted for data the account no longer has: it was reset since, here or on another phone (RESET-1, RESET-2). */
function ofBefore(k: Kept, mark: number | null | undefined): boolean {
  if (mark == null) return false;
  return k.mark === undefined ? k.at < mark : k.mark !== mark;
}

async function read(uid: string): Promise<Kept | null> {
  const k = await readKept(uid);
  if (!k || !ofBefore(k, adoptedResetMark(uid))) return k;
  kept.delete(uid);
  await AsyncStorage.removeItem(key(uid)).catch((err) => logger.warn('Could not forget the time revised before a reset', err));
  return null;
}

async function readKept(uid: string): Promise<Kept | null> {
  const here = kept.get(uid);
  if (here) return here;
  try {
    const raw = await AsyncStorage.getItem(key(uid));
    const v = raw ? (JSON.parse(raw) as Partial<Kept>) : null;
    if (v && typeof v.day === 'string' && Number.isFinite(v.ms) && Number.isFinite(v.added) && Array.isArray(v.pages) && Array.isArray(v.held)) {
      const k = { ...fresh(v.day), ...v } as Kept;
      kept.set(uid, k);
      return k;
    }
  } catch (err) {
    logger.warn('Could not read the time revised today', err);
  }
  return null;
}

async function write(uid: string, next: Kept): Promise<void> {
  const mark = adoptedResetMark(uid);
  const k: Kept = { ...next, at: Date.now(), ...(mark === undefined ? {} : { mark }) };
  kept.set(uid, k);
  await AsyncStorage.setItem(key(uid), JSON.stringify(k)).catch((err) => logger.warn('Could not keep the time revised today', err));
}

function inOrder<T>(uid: string, run: () => Promise<T>): Promise<T> {
  const next = (writes.get(uid) ?? Promise.resolve()).then(run, run);
  writes.set(
    uid,
    next.catch(() => undefined),
  );
  return next;
}

/** Another day's count is over: what it hadn't made a minute of goes, its timers wait for their reading. */
const on = (k: Kept | null, day: string): Kept =>
  k == null ? fresh(day) : k.day === day ? k : { ...fresh(day, k.held, k.sending), ...(k.mark === undefined ? {} : { mark: k.mark }) };

const change = (uid: string, day: string, to: (k: Kept) => Kept): Promise<void> =>
  inOrder(uid, async () => write(uid, to(on(await read(uid), day))));

/** The clock's (ms); `underTimer`: while a timer ran. */
export const addCounted = (uid: string, day: string, ms: number, underTimer: boolean): Promise<void> =>
  ms > 0 ? change(uid, day, (k) => (underTimer ? { ...k, under: { ...k.under, ms: k.under.ms + ms } } : { ...k, ms: k.ms + ms })) : Promise.resolve();

/** Pages marked while the clock counted. */
export const addTimedPages = (uid: string, day: string, pages: readonly number[], underTimer: boolean): Promise<void> =>
  pages.length > 0
    ? change(uid, day, (k) => (underTimer ? { ...k, under: { ...k.under, pages: union(k.under.pages, pages) } } : { ...k, pages: union(k.pages, pages) }))
    : Promise.resolve();

/** A timer ended on a revision: its number is the one kept, and the pages marked while it ran are its. */
export const timerEnded = (uid: string, day: string, reading: TimedReading, pages: readonly number[]): Promise<void> =>
  change(uid, day, (k) =>
    k.held.some((r) => r.id === reading.id)
      ? k
      : { ...k, ms: k.ms + msOf(reading), pages: union(k.pages, pages), under: { ms: 0, pages: [] }, held: [...k.held, reading] },
  );

/** Discarded: what the clock counted under it, if it was counting, counts. */
export const timerDiscarded = (uid: string, day: string): Promise<void> =>
  change(uid, day, (k) => ({ ...k, ms: k.ms + k.under.ms, pages: union(k.pages, k.under.pages), under: { ms: 0, pages: [] } }));

/**
 * Queues the whole minutes there are, and their pages, for the day's session. `minutesNow`: what it has (with what waits in the outbox), null
 * when nothing of the day is marked: then everything waits. Returns whether the day has a session for its time.
 */
export function flushTime(
  uid: string,
  day: string,
  minutesNow: (day: string) => number | null,
  queue: (op: SessionTime) => Promise<void>,
): Promise<boolean> {
  return inOrder(uid, async () => {
    const was = await read(uid);
    // The app closed between writing it and queueing it. Queued already, it changes nothing: the session has that many minutes.
    if (was?.sending) {
      await queue(was.sending);
      await write(uid, { ...was, sending: null });
    }
    const k = on(await read(uid), day);
    const has = minutesNow(day);
    if (has == null) return false;
    const minutes = Math.max(0, Math.round(k.ms / MINUTE) - k.added);
    if (minutes === 0 && k.pages.length === 0 && k.held.length === 0) return true;
    // Another day's timers aren't this one's: they stay for their reading.
    const held = k.held.filter((r) => r.session.date !== day);
    const next: Kept = { ...k, added: k.added + minutes, pages: [], held };
    if (minutes === 0 && k.pages.length === 0) {
      if (held.length !== k.held.length) await write(uid, next);
      return true;
    }
    const op: SessionTime = { kind: 'session.time', id: day, minutes, atLeast: has + minutes, pages: k.pages };
    await write(uid, { ...next, sending: op });
    await queue(op);
    await write(uid, { ...next, sending: null });
    return true;
  });
}

/**
 * Nothing of their day was marked: the timers held are saved as the readings they would have been, and their time is theirs. `days`: only
 * those of a day for which it says so (its session took the others').
 */
export function saveHeldReadings(uid: string, unmarked: (day: string) => boolean, queue: (op: Extract<OutboxOp, { kind: 'reading.add' }>) => Promise<void>): Promise<void> {
  return inOrder(uid, async () => {
    for (let k = await read(uid); k; k = await read(uid)) {
      const reading = k.held.find((r) => unmarked(r.session.date));
      if (!reading) return;
      // Queued before it is let go: closed in between, it is queued again under the same id, which changes nothing.
      await queue({ kind: 'reading.add', ...reading });
      const mine = reading.session.date === k.day ? msOf(reading) : 0;
      await write(uid, { ...k, ms: Math.max(0, k.ms - mine), held: k.held.filter((r) => r.id !== reading.id) });
    }
  });
}

/** Nothing of it stays on the phone: the account deleted, or its data reset or replaced (Reset my data, a test scenario). */
export const forgetRevising = (uid: string): Promise<void> =>
  inOrder(uid, async () => {
    kept.delete(uid);
    await AsyncStorage.removeItem(key(uid));
  });

// ── The revision that is open ────────────────────────────────────────────

type Bank = (underTimer: boolean) => void;
const banks = new Set<Bank>();
/** A revision is on screen; the function it returns says it has gone. A timer started meanwhile is for it. */
export function revisionOpened(bank: Bank): () => void {
  banks.add(bank);
  return () => void banks.delete(bank);
}
export const revisionOpen = (): boolean => banks.size > 0;
/** What the clock has so far goes to the day's count: asked as a timer starts (its own) and as one ends (the timer's). */
export const bankRevising = (underTimer: boolean): void => banks.forEach((bank) => bank(underTimer));

/** Tests only. */
export function resetRevisingForTests(): void {
  kept = new Map();
  writes = new Map();
  banks.clear();
}
