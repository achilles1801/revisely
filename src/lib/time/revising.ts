// The time revised today, as this phone has counted it (SESS-10, SESS-11): the clock's, in seconds, and the timer's, until each is in
// the day's session. Kept on the phone through the day, so twenty short openings add up to their time and not to twenty roundings.
// A whole minute at a time is queued (the session's own, `session.time`), with the pages it went into and how long each was in front
// (SESS-12); what is left waits.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { logger } from '../logger';
import type { OutboxOp } from '../offline/ops';
import { madeBeforeReset, madeNow, type Made } from '../offline/reset';
import type { TimedReading } from '../memorizing/timed';
import { anyPageSecs, pageSecsFromMs } from './pageSecs';
import { thisPhone } from './phone';
import { minutesShown, takeMinutes } from './minutes';
import type { TimedSitting } from '../../types/firestore';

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
  /** How long each page was in front today, on this phone (ms): all of it, queued or not (SESS-12). */
  pageMs: Record<string, number>;
  /** What the clock counted while a timer ran: the timer's number replaces it, or, the timer discarded, it counts. */
  under: { ms: number; pages: number[]; pageMs: Record<string, number>; spans?: Span[] };
  /**
   * The stretches today's time on this phone came from (SESS-11): the clock's, each timer's runs, each take made in the revision (`take:`).
   * Each moment counts once: the clock adds what no take covers; a timer or a take, its minutes less those already given.
   */
  spans?: Span[];
  /** Timers ended in the revision, waiting to go with the day's time as its rows (ACT-64). */
  timed?: TimedSitting[];
  /**
   * The whole minutes each row of the revision today adds (a timer by its id, a take by `take:<id>`), so the revision's minutes are its
   * rows' added up (ACT-64, Majd, Dec 7 2026: "idk what numbers on there to add up to give me 24"). Not in `ms`, which is the clock's.
   */
  rows?: Record<string, number>;
  /** Takes made in the revision from Dec 7 to Dec 8 2026, when they were Recited's alone: by id, so none is counted now. */
  takes?: string[];
  /** On its way to the outbox: written before it is queued, so closing on it neither loses it nor sends it as another. */
  sending: SessionTime | null;
  /** Timers ended before a page of the day was marked (their time is in `ms`): a reading each if none is. Any day's. */
  held: TimedReading[];
  /** What it was counted for (offline/reset), as of its last change. */
  made: Made;
}

/** A stretch of time (ms), and what it was: 'clock', a timer's reading id, or a take's id. */
export interface Span {
  id: string;
  from: number;
  to: number;
}
const CLOCK = 'clock';
/** A take's stretch is named `take:<its id>`. */
export const TAKE = 'take:';
/** How long the stretches cover together (ms), each moment once. */
export function covered(spans: readonly Span[]): number {
  const sorted = spans.filter((x) => x.to > x.from).sort((a, b) => a.from - b.from);
  let total = 0;
  let end = -Infinity;
  for (const x of sorted) {
    if (x.to <= end) continue;
    total += x.to - Math.max(x.from, end);
    end = x.to;
  }
  return total;
}
/** How much of `a` lies under `b` (ms). */
const overlap = (a: readonly Span[], b: readonly Span[]): number => (a.length === 0 || b.length === 0 ? 0 : covered(a) + covered(b) - covered([...a, ...b]));
const isTake = (x: Span) => x.id.startsWith(TAKE);

/**
 * The stretches with `more` added (the clock's run on from where it was, as one), and how much more time that is (ms). The clock and a
 * timer never run together (under a timer the clock's count is set aside, SESS-11), so they add their own time, less what a take covers;
 * a take adds what nothing covers yet.
 */
export function withSpans(spans: readonly Span[], more: readonly Span[]): { spans: Span[]; added: number } {
  const fresh = more.filter((x) => x.to > x.from);
  const against = fresh.some(isTake) ? spans : spans.filter(isTake);
  const added = Math.max(0, covered(fresh) - overlap(fresh, against));
  const next = [...spans];
  for (const x of fresh) {
    const last = next[next.length - 1];
    if (x.id === CLOCK && last?.id === CLOCK && x.from <= last.to + 1000 && x.from >= last.from) next[next.length - 1] = { ...last, to: Math.max(last.to, x.to) };
    else next.push({ ...x });
  }
  return { spans: next, added };
}
const nothingUnder = (): Kept['under'] => ({ ms: 0, pages: [], pageMs: {}, spans: [] });
const fresh = (day: string, held: TimedReading[] = [], sending: SessionTime | null = null): Kept => ({ day, ms: 0, added: 0, pages: [], pageMs: {}, under: nothingUnder(), sending, held, made: { at: 0 }, spans: [] });
const union = (a: readonly number[], b: readonly number[]) => [...new Set([...a, ...b])];
const together = (a: Record<string, number>, b: Record<string, number>) => {
  const out = { ...a };
  for (const [page, ms] of Object.entries(b)) out[page] = (out[page] ?? 0) + ms;
  return out;
};
const msOf = (r: TimedReading) => r.session.durationSeconds * 1000;
/** The whole minutes today's rows in the revision add (timers' and takes'). */
const rowMinutes = (k: Kept): number => Object.values(k.rows ?? {}).reduce((n, m) => n + m, 0);

let kept = new Map<string, Kept>();
/** One change at a time for an account, in the order asked. */
let writes = new Map<string, Promise<unknown>>();

async function read(uid: string): Promise<Kept | null> {
  const k = await readKept(uid);
  if (!k || !madeBeforeReset(uid, k.made)) return k;
  kept.delete(uid);
  await AsyncStorage.removeItem(key(uid)).catch((err) => logger.warn('Could not forget the time revised before a reset', err));
  return null;
}

async function readKept(uid: string): Promise<Kept | null> {
  const here = kept.get(uid);
  if (here) return here;
  try {
    const raw = await AsyncStorage.getItem(key(uid));
    const v = raw ? (JSON.parse(raw) as Partial<Kept> & Partial<Made>) : null;
    if (v && typeof v.day === 'string' && Number.isFinite(v.ms) && Number.isFinite(v.added) && Array.isArray(v.pages) && Array.isArray(v.held)) {
      const k = { ...fresh(v.day), ...v, under: { ...nothingUnder(), ...v.under }, made: v.made ?? { at: v.at ?? 0, ...(v.mark === undefined ? {} : { mark: v.mark }) } } as Kept;
      kept.set(uid, k);
      return k;
    }
  } catch (err) {
    logger.warn('Could not read the time revised today', err);
  }
  return null;
}

async function write(uid: string, next: Kept): Promise<void> {
  const k: Kept = { ...next, made: { ...next.made, ...madeNow(uid) } };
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
  k == null ? fresh(day) : k.day === day ? k : { ...fresh(day, k.held, k.sending), made: k.made };

const change = (uid: string, day: string, to: (k: Kept) => Kept): Promise<void> =>
  inOrder(uid, async () => write(uid, to(on(await read(uid), day))));

/**
 * The clock's (ms); `underTimer`: while a timer ran. `page`: the one that was in front. `counts`: time is counted by itself (SET-9);
 * not, only the timer's number counts, and what the clock has is how long each page was in front while it ran (SESS-12).
 */
export const addCounted = (
  uid: string,
  day: string,
  ms: number,
  underTimer: boolean,
  { page = null, counts = true, at = Date.now() }: { page?: number | null; counts?: boolean; at?: number } = {},
): Promise<void> => {
  if (ms <= 0 || (!counts && !underTimer)) return Promise.resolve();
  const pageMs = page == null ? {} : { [String(page)]: ms };
  const minutes = counts ? ms : 0;
  // The stretch it counted, up to now.
  const span: Span[] = [{ id: CLOCK, from: at - ms, to: at }];
  return change(uid, day, (k) => {
    if (underTimer) {
      return { ...k, under: { ...k.under, ms: k.under.ms + minutes, pageMs: together(k.under.pageMs, pageMs), spans: [...(k.under.spans ?? []), ...span] } };
    }
    // Not counting, nothing of the clock's is time: its stretch isn't kept either.
    const next = counts ? withSpans(k.spans ?? [], span) : { spans: k.spans ?? [], added: 0 };
    return { ...k, ms: k.ms + next.added, spans: next.spans, pageMs: together(k.pageMs, pageMs) };
  });
};

/** Pages marked while the clock counted. */
export const addTimedPages = (uid: string, day: string, pages: readonly number[], underTimer: boolean): Promise<void> =>
  pages.length > 0
    ? change(uid, day, (k) => (underTimer ? { ...k, under: { ...k.under, pages: union(k.under.pages, pages) } } : { ...k, pages: union(k.pages, pages) }))
    : Promise.resolve();

/** A timer's stretches: its runs, or, kept before runs were, its time up to its end. */
export const timerSpans = (reading: TimedReading, runs?: ReadonlyArray<readonly [number, number]> | null): Span[] =>
  runs && runs.length > 0
    ? runs.map(([from, to]) => ({ id: reading.id, from, to }))
    : [{ id: reading.id, from: reading.session.endedAt - msOf(reading), to: reading.session.endedAt }];

/** Whole minutes of a stretch (ms) that lies under others: what a row it is in doesn't add. */
const sharedMinutes = (ms: number): number => Math.round(ms / 60_000);

/**
 * A timer ended on a revision: its row in the day, with its minutes as timed, and the pages marked while it ran are its. What it adds is
 * its minutes less those a take made in the revision already gave (SESS-11, each moment once), so the revision's minutes are its rows'
 * added up, to the minute (ACT-64).
 */
export const timerEnded = (uid: string, day: string, reading: TimedReading, pages: readonly number[], runs?: ReadonlyArray<readonly [number, number]> | null): Promise<void> =>
  change(uid, day, (k) => {
    if (k.held.some((r) => r.id === reading.id)) return k;
    const own = timerSpans(reading, runs).filter((x) => x.to > x.from);
    const minutes = minutesShown(msOf(reading) / 1000);
    const takes = (k.spans ?? []).filter(isTake);
    const added = Math.max(0, minutes - sharedMinutes(overlap(own, takes)));
    const row: TimedSitting = {
      id: reading.id,
      from: Math.min(...timerSpans(reading, runs).map((x) => x.from)),
      to: Math.max(...timerSpans(reading, runs).map((x) => x.to)),
      minutes,
      added,
    };
    return {
      ...k,
      spans: [...(k.spans ?? []), ...own],
      rows: { ...k.rows, [reading.id]: added },
      pages: union(k.pages, pages),
      pageMs: together(k.pageMs, k.under.pageMs),
      under: nothingUnder(),
      held: [...k.held, reading],
      timed: row.minutes > 0 ? [...(k.timed ?? []), row] : k.timed,
    };
  });

/**
 * A take made in the revision is a row of it, beside its timers (SESS-11, ACT-64; Majd, Dec 8 2026: "don't u think the way time spent
 * revising total is kinda confusing? this was a mix of doing recorded sessions and later doing (on its own) timer sessions"): its whole
 * minutes, less those a timer or the clock already gave (each moment once). Its pages get their own seconds (SESS-12, `pageMs`:
 * takePages) for the part of it the clock wasn't giving them already, so a page's moment counts once.
 * From Dec 7 to Dec 8 2026 a take's minutes were Recited's alone (`takes` holds the takes of then).
 */
export const takeEnded = (uid: string, day: string, take: Span, pageMs: Record<string, number> = {}): Promise<void> =>
  change(uid, day, (k) => {
    const id = `${TAKE}${take.id}`;
    if ((k.takes ?? []).includes(take.id) || (k.spans ?? []).some((x) => x.id === id)) return k;
    const span = { ...take, id };
    const spans = k.spans ?? [];
    const clock = [...spans.filter((x) => x.id === CLOCK), ...(k.under.spans ?? [])];
    const length = Math.max(1, take.to - take.from);
    const share = Math.max(0, 1 - overlap([span], clock) / length);
    const own: Record<string, number> = {};
    for (const [page, ms] of Object.entries(pageMs)) if (ms * share >= 1) own[page] = Math.round(ms * share);
    const pages = Object.keys(own).map(Number);
    // Its minutes, as its row says them, less what lies under the clock's count or a timer ended. A timer still running takes the
    // overlap off its own minutes when it ends (timerEnded), so it comes off once.
    const minutes = takeMinutes(length / 1000);
    const counted = spans.filter((x) => !isTake(x));
    const added = Math.max(0, minutes - sharedMinutes(overlap([span], counted)));
    const row: TimedSitting = { id, from: take.from, to: take.to, minutes, added };
    return {
      ...k,
      spans: [...spans, span],
      rows: { ...k.rows, [id]: added },
      timed: [...(k.timed ?? []), row],
      pageMs: together(k.pageMs, own),
      pages: union(k.pages, pages),
    };
  });

/**
 * A take deleted (ACT-64): its row goes. Still waiting on the phone, it never reaches the revision; sent already, the day's session takes
 * it off (`session.timed`, queued by deleteTake), so it isn't taken off here as well.
 */
export const takeDeleted = (uid: string, day: string, takeId: string): Promise<void> =>
  change(uid, day, (k) => {
    const id = `${TAKE}${takeId}`;
    if (!(k.timed ?? []).some((x) => x.id === id)) return k;
    const { [id]: _gone, ...rows } = k.rows ?? {};
    return { ...k, rows, timed: (k.timed ?? []).filter((x) => x.id !== id), spans: (k.spans ?? []).filter((x) => x.id !== id) };
  });

/** Discarded: what the clock counted under it, if it was counting, counts. */
export const timerDiscarded = (uid: string, day: string): Promise<void> =>
  change(uid, day, (k) => {
    // Its milliseconds (some kept before stretches were), less what a take made meanwhile covers.
    const under = k.under.spans ?? [];
    // Not counting, the clock's stretches under it were no time: they don't join the day's.
    const next = { spans: k.under.ms > 0 ? withSpans(k.spans ?? [], under).spans : (k.spans ?? []), added: Math.max(0, k.under.ms - overlap(under, (k.spans ?? []).filter(isTake))) };
    return {
      ...k,
      ms: k.ms + next.added,
      spans: next.spans,
      pages: union(k.pages, k.under.pages),
      // Not counting, the pages' times were the timer's, and go with it.
      pageMs: k.under.ms > 0 ? together(k.pageMs, k.under.pageMs) : k.pageMs,
      under: nothingUnder(),
    };
  });

/**
 * Queues the whole minutes there are, and their pages, for the day's session. `minutesNow`: what it has (with what waits in the outbox), null
 * when nothing of the day is marked: then everything waits. Returns whether the day has a session for its time.
 */
export function flushTime(
  uid: string,
  day: string,
  minutesNow: (day: string) => number | null,
  queue: (op: SessionTime, at?: number) => Promise<void>,
): Promise<boolean> {
  return inOrder(uid, async () => {
    const was = await read(uid);
    // The app closed between writing it and queueing it. Queued already, it changes nothing: the session has that many minutes.
    if (was?.sending) {
      // When it was counted: the outbox drops what is from before a reset by that (staleEntries).
      await queue(was.sending, was.made.at);
      await write(uid, { ...was, sending: null });
    }
    const k = on(await read(uid), day);
    const has = minutesNow(day);
    if (has == null) return false;
    const minutes = Math.max(0, minutesShown(k.ms / 1000) + rowMinutes(k) - k.added);
    const rows = k.timed ?? [];
    if (minutes === 0 && k.pages.length === 0 && k.held.length === 0 && rows.length === 0) return true;
    // Another day's timers aren't this one's: they stay for their reading.
    const held = k.held.filter((r) => r.session.date !== day);
    const next: Kept = { ...k, added: k.added + minutes, pages: [], held, timed: [] };
    if (minutes === 0 && k.pages.length === 0 && rows.length === 0) {
      if (held.length !== k.held.length) await write(uid, next);
      return true;
    }
    const secs = pageSecsFromMs(k.pageMs);
    const phone = anyPageSecs(secs) ? await thisPhone(uid) : null;
    const op: SessionTime = {
      kind: 'session.time',
      id: day,
      minutes,
      atLeast: has + minutes,
      pages: k.pages,
      ...(phone ? { pageSecs: { phone, secs } } : {}),
      ...(rows.length > 0 ? { timed: rows } : {}),
    };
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
export function saveHeldReadings(uid: string, unmarked: (day: string) => boolean, queue: (op: Extract<OutboxOp, { kind: 'reading.add' }>, at?: number) => Promise<void>): Promise<void> {
  return inOrder(uid, async () => {
    for (let k = await read(uid); k; k = await read(uid)) {
      const reading = k.held.find((r) => unmarked(r.session.date));
      if (!reading) return;
      // Queued before it is let go: closed in between, it is queued again under the same id, which changes nothing.
      await queue({ kind: 'reading.add', ...reading }, reading.session.endedAt);
      // Its own stretches go, and its minutes with them (its row's); kept before rows were, what its stretches alone covered, or before
      // stretches were, its milliseconds.
      const spans = k.spans ?? [];
      const own = spans.filter((x) => x.id === reading.id);
      const left = spans.filter((x) => x.id !== reading.id);
      const { [reading.id]: itsRow, ...rows } = k.rows ?? {};
      const today = reading.session.date === k.day;
      const mine = !today || itsRow != null ? 0 : own.length > 0 ? Math.max(0, covered(own) - overlap(own, left.filter(isTake))) : msOf(reading);
      await write(uid, {
        ...k,
        ms: Math.max(0, k.ms - mine),
        rows: today ? rows : k.rows,
        spans: left,
        held: k.held.filter((r) => r.id !== reading.id),
        timed: (k.timed ?? []).filter((x) => x.id !== reading.id),
      });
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

type Bank = (underTimer?: boolean) => void;
const banks = new Set<Bank>();
/** A revision is on screen; the function it returns says it has gone. A timer started meanwhile is for it. */
export function revisionOpened(bank: Bank): () => void {
  banks.add(bank);
  return () => void banks.delete(bank);
}
export const revisionOpen = (): boolean => banks.size > 0;
/** What the clock has so far goes to the day's count: asked as a timer starts (its own) and as one ends (the timer's). */
export const bankRevising = (underTimer: boolean): void => banks.forEach((bank) => bank(underTimer));
/** What the clock has so far goes to the day's count now, as it stands (a timer running or not): before a take's time joins it. */
export const bankNow = (): void => banks.forEach((bank) => bank());

/** Tests only. */
export function resetRevisingForTests(): void {
  kept = new Map();
  writes = new Map();
  banks.clear();
}
