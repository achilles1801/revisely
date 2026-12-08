// Full cycles (BEHAVIOUR.md ACT-71, Revisely Dev): a cycle runs from its first day until every memorized page it needs has been
// revised once, and the next begins the day after; the plan's days for one say whether it was on time. Coverage's page says the
// one under way, else the last, in one line (ACT-71). Until Dec 7 2026 these were Consistency's "Full cycles" (ACT-43), a page
// Majd let go ("yes ur pick"): its month went to the streak's sheet on Home (HOME-18).
//
// Pure: the screen passes the data in. Days are YYYY-MM-DD revision days.

import { formatNumber, t } from '../i18n';
import { daysBetween, shiftDay } from './dayKeys';

const dayOf = (day: string | null | undefined) => (day ? day.slice(0, 10) : null);

export interface Cycle {
  /** The first day of the cycle: the first day read, then the day after the last cycle ended. */
  from: string;
  /** The day its last page was revised; null while it is under way. */
  to: string | null;
  /** Days from `from` to `to` (or today), both counted. */
  days: number;
  /** Pages revised in it, of the pages it needs (the memorized pages memorized by its first day). */
  covered: number;
  of: number;
}

/**
 * The full cycles in the items: each runs from its first day until every page it needs has been revised once (pages
 * memorized after it began join the next one), and the next begins the day after. The last is the one under way.
 */
export function fullCycles(input: {
  revised: readonly { day: string; pages: readonly number[] }[];
  memorized: ReadonlySet<number>;
  /** The day each memorized page counts from (memorized, or the account's first day); unknown counts as always. */
  since?: ReadonlyMap<number, string>;
  today: string;
}): Cycle[] {
  const { revised, memorized, since, today } = input;
  if (memorized.size === 0) return [];
  const byDay = new Map<string, number[]>();
  for (const r of revised) {
    if (r.day > today) continue;
    const list = byDay.get(r.day);
    if (list) list.push(...r.pages);
    else byDay.set(r.day, [...r.pages]);
  }
  const days = [...byDay.keys()].sort();
  if (days.length === 0) return [];
  const needed = (start: string) => {
    const need = new Set<number>();
    for (const p of memorized) {
      const s = dayOf(since?.get(p));
      if (s == null || s <= start) need.add(p);
    }
    // Every page memorized after it began: the whole of them, rather than a cycle of nothing.
    return need.size > 0 ? need : new Set(memorized);
  };
  const out: Cycle[] = [];
  let start = days[0];
  let need = needed(start);
  let seen = new Set<number>();
  for (const day of days) {
    for (const p of byDay.get(day) ?? []) if (need.has(p)) seen.add(p);
    if (seen.size >= need.size) {
      out.push({ from: start, to: day, days: daysBetween(start, day) + 1, covered: need.size, of: need.size });
      start = shiftDay(day, 1);
      need = needed(start);
      seen = new Set();
    }
  }
  if (start <= today) out.push({ from: start, to: null, days: daysBetween(start, today) + 1, covered: seen.size, of: need.size });
  return out;
}

/** The plan's days for one full cycle: how often it brings a page round (lib/gapsCycle), else the pages over a day's. */
export function planCycleDays(cycleDays: number | null | undefined, memorized: number, capacity: number): number {
  if (cycleDays != null && cycleDays > 0) return cycleDays;
  return Math.max(1, Math.ceil(memorized / Math.max(1, capacity)));
}

/** Days past the plan's (0 on time). */
export const lateBy = (c: Cycle, planDays: number) => Math.max(0, c.days - planDays);

/**
 * Coverage's line (ACT-71): the cycle under way against the plan's days ("This cycle: 120 of 305 pages · day 9 of 16", or
 * "· 3 days past 16"), else, the day after one ended, the last one ("Last cycle: 15 days, on time" / "…, 3 days late"). Null
 * with nothing memorized or nothing revised yet.
 */
export function cycleLine(cycles: readonly Cycle[], planDays: number): string | null {
  const now = cycles[cycles.length - 1];
  if (!now) return null;
  const last = [...cycles].reverse().find((c) => c.to != null) ?? null;
  // Under way with something revised: that one. Just begun (nothing of it yet) or none under way: the last one finished.
  if (now.to == null && (now.covered > 0 || last == null)) {
    const pages = { covered: formatNumber(now.covered), of: formatNumber(now.of) };
    const over = lateBy(now, planDays);
    return over === 0
      ? t('lib.cycles.underWay', { ...pages, day: formatNumber(now.days), plan: formatNumber(planDays) })
      : t('lib.cycles.underWayLate', { ...pages, count: over, over: formatNumber(over), plan: formatNumber(planDays) });
  }
  if (!last) return null;
  const late = lateBy(last, planDays);
  return late === 0
    ? t('lib.cycles.lastOnTime', { count: last.days, n: formatNumber(last.days) })
    : t('lib.cycles.lastLate', { count: late, n: formatNumber(last.days), late: formatNumber(late) });
}
