// The shelf as it stood on an earlier day (ACT-62; Majd, Dec 1 2026: "it's hard to navigate to a specific time period too"). Only from
// what was really revised: each page's latest revision up to that day, and the pages memorized by then. What the plan was then isn't on
// record, so an earlier day has no late and nothing that comes round. Pure.

import { daysBetween, shiftDay } from '../dayKeys';
import type { ShelfInput } from './books';

export interface RevisedOn {
  day: string;
  pages: readonly number[];
}

/** A week ago, and the first of this month and of the ones before. */
export interface PastDay {
  day: string;
  kind: 'week' | 'date';
}

const MOST_MONTHS = 12;

/** The days there are to look back to: none before anything was revised. */
export function pastDays(today: string, first: string | null): PastDay[] {
  if (first == null) return [];
  const out: PastDay[] = [];
  const week = shiftDay(today, -7);
  if (week >= first) out.push({ day: week, kind: 'week' });
  let [y, m] = today.split('-').map(Number);
  for (let i = 0; i < MOST_MONTHS; i++) {
    const day = `${y}-${String(m).padStart(2, '0')}-01`;
    if (day < first) break;
    if (day < today && day !== week) out.push({ day, kind: 'date' });
    m -= 1;
    if (m === 0) [y, m] = [y - 1, 12];
  }
  return out;
}

/** The first day anything was revised. */
export const firstRevised = (revised: readonly RevisedOn[]): string | null =>
  revised.reduce<string | null>((a, r) => (r.pages.length > 0 && (a == null || r.day < a) ? r.day : a), null);

/**
 * Whether what was revised, as read, is all of it: each page's own latest day is there. One that isn't (a page whose record is older than
 * the items, or not in them) and no earlier day can be told, so none is offered. A day either side is the same revision: a page keeps the
 * moment, an item the day it was counted for.
 */
export function knowsThePast(input: Pick<ShelfInput, 'memorized' | 'last'>, revised: readonly RevisedOn[]): boolean {
  const latest = new Map<number, string>();
  for (const r of revised) for (const p of r.pages) if ((latest.get(p) ?? '') < r.day) latest.set(p, r.day);
  return input.memorized.every((p) => {
    const last = input.last(p);
    const known = latest.get(p);
    return last == null ? known == null : known != null && Math.abs(daysBetween(known, last)) <= 1;
  });
}

/** The account as it stood at the end of that day. */
export function shelfOn(input: ShelfInput, revised: readonly RevisedOn[], day: string): ShelfInput {
  const latest = new Map<number, string>();
  for (const r of revised) if (r.day <= day) for (const p of r.pages) if ((latest.get(p) ?? '') < r.day) latest.set(p, r.day);
  return {
    memorized: input.memorized.filter((p) => latest.has(p) || (input.since(p) ?? '9') <= day),
    last: (p) => latest.get(p) ?? null,
    since: input.since,
    today: day,
    cycleDays: null,
    // Which surahs a shared page is (MEM-24), as today: what was memorized of it then isn't kept.
    partial: input.partial,
  };
}
