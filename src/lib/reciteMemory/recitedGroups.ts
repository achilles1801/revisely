// Recited by passage (RMEM-10, Revisely Dev; Settings › Testing): a day's takes of one stretch are one row (pure). Before,
// three takes of one page were three rows that look alike, each with a value beside it (the after-the-take review, Dec 9
// 2026), where the question the day asks is "how did that passage go".

import type { TakeRecord } from './record';
import { samePassage } from './history';

/**
 * The day's takes (newest first) in groups of one stretch, each newest first and the groups by their newest take. A take is
 * of a group's stretch when it shares at least half of each one's words with the group's newest take (RMEM-7's rule), so a
 * whole page and two of its ayat stay apart.
 */
export function groupByPassage(takes: readonly TakeRecord[]): TakeRecord[][] {
  const groups: TakeRecord[][] = [];
  for (const take of takes) {
    const group = groups.find((g) => samePassage(g[0], take));
    if (group) group.push(take);
    else groups.push([take]);
  }
  return groups;
}

/** A group's key, the same as takes join it: its oldest take's id. */
export const groupKey = (group: readonly TakeRecord[]): string => group[group.length - 1].id;
