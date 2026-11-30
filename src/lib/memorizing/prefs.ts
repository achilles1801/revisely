// What an account keeps about memorizing (MEM-17): `users/{uid}.memorizing`, whose shape firestore.rules holds
// (isValidMemorizingPrefs). Absent, null, or with a null goal: no goal, and nothing of memorizing on Home; a null goal keeps what
// went with it for a goal set again. A goal the rules would refuse is read as none, so a half-written or newer map never shows one
// that can't be saved back.

import { nextIsoDay, previousIsoDay } from '../streak';
import { readGoal, readRest, type MemorizingGoal, type Weekday } from './goal';

/** What held before, up to and with its day `to`: from the day after the entry before it (the first: from always). */
export interface Held {
  to: string;
  /** The weekdays off, then. */
  rest: Weekday[];
  /** On a break, then. */
  paused: boolean;
}

/** What is kept, with or without a goal. */
export interface MemorizingKept {
  /** Null: taken away. */
  goal: MemorizingGoal | null;
  /** The weekdays off now, Sunday 0. */
  rest: Weekday[];
  /** Off Home, the goal kept; with no goal, the line that sets one is off Home (HOME-12). */
  hidden: boolean;
  /** The revision day the break they're on began; null: none. */
  pausedOn: string | null;
  /** What held before now, oldest first, at most PAST_MAX. */
  past: Held[];
}

/** What is kept, while there is a goal: the only form Home, the page and the streak are given. */
export type MemorizingPrefs = MemorizingKept & { goal: MemorizingGoal };

export const hasGoal = (kept: MemorizingKept | null | undefined): kept is MemorizingPrefs => kept?.goal != null;

/**
 * Home's "Set a memorizing goal" dismissed (HOME-12): nothing kept but that. A goal removed while hidden, with no days off and
 * nothing before, is kept the same; either way they don't want it on Home.
 */
export const DISMISSED: MemorizingKept = { goal: null, rest: [], hidden: true, pausedOn: null, past: [] };
export const isDismissed = (kept: MemorizingKept): boolean => !hasGoal(kept) && kept.hidden && kept.rest.length === 0 && kept.pausedOn == null && kept.past.length === 0;

/** Home has its line (HOME-12) while nothing was ever kept: no goal set, and not dismissed. */
export const offeredOnHome = (kept: MemorizingKept | null): boolean => kept == null;

/** As many as the rules take: at the next one the oldest goes, and its days are read with the oldest left. */
export const PAST_MAX = 60;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isDay = (v: unknown): v is string => typeof v === 'string' && DAY.test(v);

function readPast(value: unknown): Held[] {
  if (!Array.isArray(value)) return [];
  const out: Held[] = [];
  for (const v of value) {
    if (!v || typeof v !== 'object' || !isDay((v as Held).to)) continue;
    const { to, rest, paused } = v as Record<string, unknown> & { to: string };
    // In order, one to a day: a list out of order is read up to where it is.
    if (out.length > 0 && to <= out[out.length - 1].to) continue;
    out.push({ to, rest: readRest(rest), paused: paused === true });
  }
  return out.slice(-PAST_MAX);
}

/** The field as it is kept, or null for nothing kept. */
export function readMemorizing(value: unknown): MemorizingKept | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  return { goal: readGoal(v.goal), rest: readRest(v.rest), hidden: v.hidden === true, pausedOn: isDay(v.pausedOn) ? v.pausedOn : null, past: readPast(v.past) };
}

const sameDays = (a: readonly Weekday[], b: readonly Weekday[]) => a.length === b.length && a.every((d) => b.includes(d));

/** One more entry at the past's end; the same as the last, that one grows. */
function grown(past: readonly Held[], held: Held): Held[] {
  const last = past[past.length - 1];
  return [...(last && last.paused === held.paused && sameDays(last.rest, held.rest) ? past.slice(0, -1) : past), held].slice(-PAST_MAX);
}

/** The past with the days before the break they are on said to be none of it, however it was written. */
function pastBeforeBreak(kept: MemorizingKept): Held[] {
  if (kept.pausedOn == null) return kept.past;
  const to = previousIsoDay(kept.pausedOn);
  const last = kept.past[kept.past.length - 1];
  return last && last.to >= to ? kept.past : grown(kept.past, { to, rest: kept.rest, paused: false });
}

/**
 * The past with what held until yesterday in it, before today changes it. Changed already today, it stays: what was tried in
 * between held for no day. A break that begins today or tomorrow held for none of them yet.
 */
function pastUntil(prefs: MemorizingKept, today: string): Held[] {
  const to = previousIsoDay(today);
  const began = prefs.pausedOn != null && prefs.pausedOn <= to;
  const past = began ? pastBeforeBreak(prefs) : prefs.past;
  const last = past[past.length - 1];
  return last && last.to >= to ? past : grown(past, { to, rest: prefs.rest, paused: began });
}

/**
 * The prefs with this goal and these days off, from today on; what else is kept stays. A first goal, and one set again after it was
 * taken away, shows on Home, and ends the break they were on when it was.
 */
export function withGoal(kept: MemorizingKept | null, goal: MemorizingGoal, rest: readonly Weekday[], today: string): MemorizingPrefs {
  if (!kept || isDismissed(kept)) return { goal, rest: [...rest], hidden: false, pausedOn: null, past: [] };
  const from = hasGoal(kept) ? kept : withoutBreak(kept, today);
  return { ...from, goal, rest: [...rest], hidden: hasGoal(kept) && kept.hidden, past: sameDays(kept.rest, rest) ? from.past : pastUntil(from, today) };
}

/** The goal taken away, and everything else as it is kept. */
export const withoutGoal = (kept: MemorizingKept): MemorizingKept => ({ ...kept, goal: null });

/**
 * What is kept, with a break ended by the first day marked since it began (MEM-18). Nothing is written for that: a mark taken back,
 * they are on the break again. What is written next is written from here, so the days since they came back aren't kept as a break.
 */
export function sinceBack<K extends MemorizingKept>(kept: K, marked: Iterable<string>): K {
  const from = kept.pausedOn;
  if (from == null) return kept;
  let back: string | null = null;
  for (const day of marked) if (day >= from && (back == null || day < back)) back = day;
  if (back == null) return kept;
  // A change of the days off since they came back is in the past already, as a break: from the day they came back it wasn't one.
  const until = previousIsoDay(back);
  let past: Held[] = [];
  let reached = '';
  for (const h of pastBeforeBreak(kept)) {
    if (!h.paused || h.to < back) past = grown(past, h);
    else {
      if (reached < until && from <= until) past = grown(past, { ...h, to: until });
      past = grown(past, { ...h, paused: false });
    }
    reached = h.to;
  }
  if (reached < until && from <= until) past = grown(past, { to: until, rest: kept.rest, paused: true });
  return { ...kept, pausedOn: null, past };
}

/**
 * On a break from today (MEM-18); already on one, as it is. With something marked today it begins tomorrow, or today's own mark would
 * end it: today stays the marked day it is.
 */
export function withBreak<K extends MemorizingKept>(kept: K, today: string, markedToday: boolean): K {
  if (kept.pausedOn) return kept;
  return markedToday ? { ...kept, pausedOn: nextIsoDay(today) } : { ...kept, pausedOn: today, past: pastUntil(kept, today) };
}

/** A break taken on a marked day: it begins tomorrow, and is on from now. */
export const beginsTomorrow = (kept: MemorizingKept, today: string): boolean => kept.pausedOn != null && kept.pausedOn > today;

/** Back today: the break held until yesterday. Begun today, or beginning tomorrow, it never was one. */
export const withoutBreak = <K extends MemorizingKept>(kept: K, today: string): K =>
  kept.pausedOn == null ? kept : { ...kept, pausedOn: null, past: kept.pausedOn >= today ? kept.past : pastUntil(kept, today) };

/** What held on a day: its weekdays off, and whether they were on a break. */
export function heldOn(prefs: MemorizingKept, day: string): { rest: readonly Weekday[]; paused: boolean } {
  const then = prefs.past.find((h) => day <= h.to);
  return then ?? { rest: prefs.rest, paused: prefs.pausedOn != null && day >= prefs.pausedOn };
}

/**
 * Who is never offered a goal, and never sees memorizing on Home with one kept from before: a beginner's Home (its Learn next is
 * what they memorize next), and someone with the whole Qur'an memorized.
 */
export function memorizingApplies(input: { beginnerHome: boolean; memorizedPages: number }): boolean {
  return !input.beginnerHome && input.memorizedPages < 604;
}
