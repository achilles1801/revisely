// The memorized items of many days with the changes still waiting on this phone laid over them (ACT-13): what the timeline (MEM-14)
// and the streak (MEM-18) read. Pure; each day as that day's own screen lays it (lib/offline/dayItems).

import { overlayDayItems, touchesDay } from '../offline/dayItems';
import type { OutboxEntry } from '../offline/ops';

export interface YearItem {
  id: string;
  day: string;
  pages: number[];
  verses?: number[];
  /** How long it took, when it was kept (ACT-49). */
  minutes?: number;
}

const KINDS = new Set<string>(['memorization.mark', 'memorization.delete', 'memorization.edit', 'memorization.unmark']);
export const changesMemorized = (e: OutboxEntry): boolean => KINDS.has(e.op.kind);

export function itemsWith(items: readonly YearItem[], entries: readonly OutboxEntry[], uid: string): YearItem[] {
  let out = [...items];
  for (const entry of entries) {
    if (!changesMemorized(entry)) continue;
    const { op } = entry;
    // Pages un-memorized with no day named leave every day's item; the others name theirs.
    const days = 'day' in op && typeof op.day === 'string' ? [op.day] : [...new Set(out.map((i) => i.day))];
    for (const day of days) {
      if (!touchesDay(op, day)) continue;
      const { memorized } = overlayDayItems({ revisions: [], memorized: out.filter((i) => i.day === day), reads: [], doneAhead: [] }, [entry], day, uid);
      out = [...out.filter((i) => i.day !== day), ...memorized.map(({ id, day: on, pages, verses, minutes }) => ({ id, day: on, pages, ...(verses ? { verses } : {}), ...(minutes ? { minutes } : {}) }))];
    }
  }
  return out;
}

/** The days something is marked on. */
export const markedDays = (items: readonly Pick<YearItem, 'day' | 'pages'>[]): Set<string> => new Set(items.filter((i) => i.pages.length > 0).map((i) => i.day));
