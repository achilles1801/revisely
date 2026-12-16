// How long something was really in front of them (SESS-10). Pure: a clock that runs while its page is in front, and no longer than
// MAX_STILL after the last sign that someone is there (a touch, a page turned, a sound playing or being recorded). The screen is kept
// awake while a page is in front, so a phone put down on one would otherwise count until someone came back.

/** What is counted so far, and since when it runs: `since` of nothing is paused. */
export interface Clock {
  /** Counted and banked (ms). */
  ms: number;
  /** Running, and counted up to here. */
  since: number | null;
  /** The last sign that someone is there. */
  sign: number;
}

const MINUTE = 60_000;
/**
 * The longest it counts with no sign (ms). Revising, 10 minutes: a page said slowly takes about 4, a weak one said three times over
 * about 8. Memorizing, 20: a page is worked on for 20 to 40, with long spells of saying it over with no touch.
 */
export const MAX_STILL = { revise: 10 * MINUTE, memorize: 20 * MINUTE } as const;

export const startClock = (now: number): Clock => ({ ms: 0, since: now, sign: now });

/** Up to when it counts, at `now`: not past MAX_STILL after the last sign. A phone's clock set back counts nothing. */
const upTo = (c: Clock, now: number, still: number): number => Math.max(c.since ?? now, Math.min(now, c.sign + still));

/** Up to when it has counted, at `now` (for the stretch it counted: SESS-11's overlaps). Paused, `now`. */
export const countedUpTo = (c: Clock, now: number, still: number): number => (c.since == null ? now : upTo(c, now, still));

/** How long in all (ms). */
export const counted = (c: Clock, now: number, still: number): number => (c.since == null ? c.ms : c.ms + (upTo(c, now, still) - c.since));

/** A sign: what came before it is counted, as far as it may be, and it runs on from here. Paused, nothing. */
export const signOn = (c: Clock, now: number, still: number): Clock => (c.since == null ? c : { ms: counted(c, now, still), since: now, sign: now });

/** The app away, or the page under another screen. */
export const pauseClock = (c: Clock, now: number, still: number): Clock => (c.since == null ? c : { ms: counted(c, now, still), since: null, sign: c.sign });

/** In front again: being there is a sign. */
export const resumeClock = (c: Clock, now: number): Clock => (c.since != null ? c : { ms: c.ms, since: now, sign: now });

/** What it has counted is taken (ms), and it goes on from nothing: between takes nothing is lost or counted twice. */
export function takeFrom(c: Clock, now: number, still: number): { clock: Clock; ms: number } {
  const ms = counted(c, now, still);
  return { ms, clock: c.since == null ? { ...c, ms: 0 } : { ms: 0, since: upTo(c, now, still), sign: c.sign } };
}
