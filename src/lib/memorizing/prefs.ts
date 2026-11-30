// What an account keeps about memorizing (MEM-17): `users/{uid}.memorizing`, whose shape firestore.rules holds
// (isValidMemorizingPrefs). Absent, null, or with a null goal: no goal, and nothing of memorizing on Home; a null goal keeps what
// went with it for a goal set again. A goal the rules would refuse is read as none, so a half-written or newer map never shows one
// that can't be saved back.

import { previousIsoDay } from '../streak';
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
  /** Off Home, the goal kept. */
  hidden: boolean;
  /** The revision day the break they're on began; null: none. */
  pausedOn: string | null;
  /** What held before now, oldest first, at most PAST_MAX. */
  past: Held[];
}

/** What is kept, while there is a goal: the only form Home, the page and the streak are given. */
export type MemorizingPrefs = MemorizingKept & { goal: MemorizingGoal };

export const hasGoal = (kept: MemorizingKept | null | undefined): kept is MemorizingPrefs => kept?.goal != null;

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

/**
 * The past with what held until yesterday in it, before today changes it. Changed already today, it stays: what was tried in
 * between held for no day. The same as the last entry, that one grows.
 */
function pastUntil(prefs: MemorizingKept, today: string): Held[] {
  const to = previousIsoDay(today);
  const last = prefs.past[prefs.past.length - 1];
  if (last && last.to >= to) return prefs.past;
  const held: Held = { to, rest: prefs.rest, paused: prefs.pausedOn != null };
  const before = last && last.paused === held.paused && sameDays(last.rest, held.rest) ? prefs.past.slice(0, -1) : prefs.past;
  return [...before, held].slice(-PAST_MAX);
}

/**
 * The prefs with this goal and these days off, from today on; what else is kept stays. A first goal, and one set again after it was
 * taken away, shows on Home.
 */
export function withGoal(kept: MemorizingKept | null, goal: MemorizingGoal, rest: readonly Weekday[], today: string): MemorizingPrefs {
  if (!kept) return { goal, rest: [...rest], hidden: false, pausedOn: null, past: [] };
  return { ...kept, goal, rest: [...rest], hidden: hasGoal(kept) && kept.hidden, past: sameDays(kept.rest, rest) ? kept.past : pastUntil(kept, today) };
}

/** The goal taken away, and everything else as it is kept. */
export const withoutGoal = (kept: MemorizingKept): MemorizingKept => ({ ...kept, goal: null });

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
