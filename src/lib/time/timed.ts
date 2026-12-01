/**
 * How many pages a revision's minutes went into (SESS-10): those it was counting or a timer running while they were marked, where that
 * is known; else all of them. Five pages timed of a day's twenty aren't a quarter of the time each.
 */
export const timedPageCount = (r: { pages: readonly number[]; timedPages?: readonly number[] }): number =>
  r.timedPages && r.timedPages.length > 0 ? r.timedPages.length : r.pages.length;
