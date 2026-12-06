// Pace, "Answer first" (ACT-68): it opens on what they are doing now.
import { answer, keptIn } from '../answer';
import { answerSome, canAsk, nowDoing, timedParts } from '../answerFirst';
import type { TimeSources } from '../../howLong/times';

const at = (day: string, pages: number[], minutes: number) => ({ id: `${day}-${pages[0]}`, day, countsFor: day, pages, skipped: [], assigned: pages, minutes, occurredAt: null });
const sources = (revised: ReturnType<typeof at>[]): TimeSources => ({ revised, read: [], memorized: [], sessions: [] }) as unknown as TimeSources;
const period = { from: '2026-09-01', to: '2026-12-06' };

it('[ACT-68] the surah timed most lately; nothing timed: a page', () => {
  const s = sources([at('2026-12-01', [2, 3], 10), at('2026-12-05', [562, 563], 12)]);
  const k = keptIn(s, 'revise', period, [2, 3, 562, 563]);
  const now = nowDoing(k, null);
  expect(now.of).toBe('surah');
  expect((now as { n: number }).n).toBe(67);
  expect(nowDoing(keptIn(sources([]), 'revise', period, [2, 3]), null)).toEqual({ of: 'page' });
});

it('[ACT-68] a surah with under half of it timed still has a time, from the pages that were, always about', () => {
  // Al-Baqarah is pages 2 to 49: 48 pages memorized, 4 of them timed at 5 minutes each.
  const baqarah = Array.from({ length: 48 }, (_, i) => i + 2);
  const k = keptIn(sources([at('2026-12-05', [2, 3, 4, 5], 20)]), 'revise', period, baqarah);
  expect(answer(k, { of: 'surah', n: 2 }, null).minutes).toBeNull();
  const a = answerSome(k, { of: 'surah', n: 2 }, null);
  expect(a.some).toBe(true);
  expect(a.about).toBe(true);
  expect(a.minutes).toBeCloseTo(240, 5);
  expect(a.pages).toEqual({ have: 48, timed: 4 });
  expect(timedParts(k, 'surah')).toEqual([2]);
  expect(canAsk(k, null).surah).toEqual([2]);
  expect(canAsk(k, null).juz).toEqual([1]);
  expect(nowDoing(k, null)).toEqual({ of: 'surah', n: 2 });
});

it('[ACT-68] a surah none of whose pages were timed has none; one with half or more keeps the answer of lib/pace', () => {
  const k = keptIn(sources([at('2026-12-05', [582, 583], 10)]), 'revise', period, [2, 3, 582, 583]);
  expect(timedParts(k, 'surah')).not.toContain(2);
  expect(answerSome(k, { of: 'surah', n: 2 }, null).minutes).toBeNull();
  const whole = answerSome(k, { of: 'surah', n: 78 }, null);
  expect(whole.some).toBe(false);
  expect(whole.minutes).toBe(answer(k, { of: 'surah', n: 78 }, null).minutes);
});
