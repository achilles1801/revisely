/**
 * How many pages a revision's minutes went into (SESS-10): those it was counting or a timer running while they were marked, where that
 * is known; else all of them. Five pages timed of a day's twenty aren't a quarter of the time each.
 */
export const timedPageCount = (r: { pages: readonly number[]; timedPages?: readonly number[] }): number =>
  r.timedPages && r.timedPages.length > 0 ? r.timedPages.length : r.pages.length;

/**
 * Each session's own item with the pages its minutes also went into: those it revised ahead or caught up, which its credit
 * items for other days hold, with no minutes of their own (AHEAD-2, SESS-7). Without them, a session that went on with
 * Keep going read as twice as long a page in Pace. Where its timed pages are known (SESS-10), they already say.
 */
export function withCreditPages<T extends { day: string; countsFor?: string; pages: number[]; timedPages?: number[]; minutes: number | null }>(
  revised: readonly T[],
): T[] {
  const credit = new Map<string, Set<number>>();
  for (const r of revised) {
    if (r.countsFor == null || r.countsFor === r.day || r.minutes != null) continue;
    const set = credit.get(r.day) ?? new Set<number>();
    for (const p of r.pages) set.add(p);
    credit.set(r.day, set);
  }
  if (credit.size === 0) return [...revised];
  return revised.map((r) => {
    const own = r.countsFor == null || r.countsFor === r.day;
    const more = credit.get(r.day);
    if (!own || !more || r.minutes == null || r.minutes <= 0 || (r.timedPages && r.timedPages.length > 0)) return r;
    return { ...r, timedPages: [...new Set([...r.pages, ...more])] };
  });
}
