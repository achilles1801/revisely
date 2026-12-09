// A passage's progress over the takes of it (pure): which takes count, the trend, and how to say it.

import type { MemoryRecord, TakeRecord } from './record';
import { takeDaysAgo, takeWhen } from './describe';
import { samePassage } from './history';
import { formatAccuracy, mistakesLabel } from '../reciteLive/score';
import { t } from '../../i18n';

/**
 * The takes that count for a passage (words `from`..`to`): those covering at least half of it, oldest first. A take of
 * the whole page counts for a passage on it, and a take of the passage's first lines alone doesn't.
 */
export function passageTakes(records: readonly MemoryRecord[], from: number, to: number): TakeRecord[] {
  const length = to - from + 1;
  if (length <= 0) return [];
  return records
    // A take kept without its final answer (RECITE-11) isn't a point on a passage's progress: its end wasn't checked.
    .filter((r): r is TakeRecord => r.kind === 'take' && !r.deleted && !r.unfinished)
    .filter((t) => Math.min(to, t.to) - Math.max(from, t.from) + 1 >= length / 2)
    .sort((a, b) => a.createdAt - b.createdAt);
}

/**
 * The takes a passage's score, line and chart compare (RMEM-7, Revisely Dev): those of the same stretch, sharing at least
 * half of each one's words. A longer take's score holds its mistakes in ayat this passage doesn't have, so comparing with
 * it would credit (or blame) the passage for ayat it never recited. "Your takes here" still lists every take of it.
 */
export function comparableTakes(takes: readonly TakeRecord[], from: number, to: number): TakeRecord[] {
  return takes.filter((take) => samePassage(take, { from, to }));
}

/**
 * "Up from 95.1% on Mon 2 Nov · 6 takes", "Down from 98.3% yesterday · 2 takes", "The same as …"; null with fewer than two.
 * Shown by its mistakes (RECITE-40): "From 4 mistakes on Mon 2 Nov · 6 takes" (the takes compared are of one stretch, so their
 * counts compare), or "The same as …" when the counts are.
 */
export function progressLine(takes: readonly TakeRecord[], now: number, byMistakes = false): string | null {
  if (takes.length < 2) return null;
  const first = takes[0];
  const last = takes[takes.length - 1];
  const a = byMistakes ? mistakesLabel(first.mistakes) : formatAccuracy(first.accuracy);
  const b = byMistakes ? mistakesLabel(last.mistakes) : formatAccuracy(last.accuracy);
  const days = takeDaysAgo(first.createdAt, now);
  // "earlier today", "yesterday", "on Mon 2 Nov".
  const on =
    days === 0
      ? t('reciteMemory.earlierToday')
      : days === 1
        ? t('reciteMemory.yesterday')
        : t('reciteMemory.onDate', { date: takeWhen(first.createdAt, now) });
  const lead =
    b === a
      ? t('reciteMemory.sameAs', { on })
      : byMistakes
        ? t('reciteMemory.fromMistakes', { mistakes: a, on })
        : last.accuracy > first.accuracy
        ? t('reciteMemory.upFrom', { from: a, on })
        : t('reciteMemory.downFrom', { from: a, on });
  return t('reciteMemory.progress', { lead, count: takes.length });
}
