// How well the screen kept up with a take (RECITE-50, Revisely Dev): from lib/reciteLive/takeStats, the numbers that say
// whether the phone's JavaScript fell behind the checker's events. Kept with the take's record beside `starts`, so a take's
// lag can be read from the account (the orchestrator, Dec 10 2026: Majd's build 34 take felt "almost 2 seconds" behind,
// the engine kept up within 0.31 s, and the event-to-screen numbers went only to Sentry, which no session could read).
// Numbers only: no words, audio or anything said. Pure.

import type { TakeStats } from './takeStats';

/** Whole numbers; absent: not measured in this take. */
export interface ScreenNumbers {
  /** From an event's arrival to the screen having drawn it (ms): the average, and the longest. */
  applyAvg?: number;
  applyMax?: number;
  /** The JavaScript thread's longest stall (ms past its 250 ms heartbeat), and how many of 250 ms or more. */
  stallMax?: number;
  stalls?: number;
  /** The checker's events in the take (heartbeats aside). */
  events?: number;
  /** How far behind the checker was at most (ms): the audio sent minus the audio time of its latest cursor or heartbeat. */
  lagMax?: number;
}

export type ScreenKey = keyof ScreenNumbers;
export const SCREEN_KEYS: readonly ScreenKey[] = ['applyAvg', 'applyMax', 'stallMax', 'stalls', 'events', 'lagMax'];
/** The most any of them can be: an hour of milliseconds (a take is 15 minutes at most, RECITE-22's links aside). */
export const SCREEN_MAX = 60 * 60 * 1000;

const whole = (n: number | null | undefined): number | undefined =>
  n != null && Number.isFinite(n) && n >= 0 ? Math.min(SCREEN_MAX, Math.round(n)) : undefined;

/** A take's stats as kept: whole numbers, the checker's lag in ms; null when the take had no events. */
export function screenNumbersOf(stats: TakeStats): ScreenNumbers | null {
  if (!stats.events) return null;
  const all: ScreenNumbers = {
    applyAvg: whole(stats.applyAvg),
    applyMax: whole(stats.applyMax),
    stallMax: whole(stats.stallMax),
    stalls: whole(stats.stalls),
    events: whole(stats.events),
    lagMax: stats.lagMax == null ? undefined : whole(stats.lagMax * 1000),
  };
  return screenNumbersFrom(all) ?? null;
}

/** The numbers from a stored record: whole numbers in range only; undefined when none (or damaged). */
export function screenNumbersFrom(raw: unknown): ScreenNumbers | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const d = raw as Record<string, unknown>;
  let out: ScreenNumbers | undefined;
  for (const k of SCREEN_KEYS) {
    const v = d[k];
    if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= SCREEN_MAX) out = { ...out, [k]: v };
  }
  return out;
}
