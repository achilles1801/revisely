// Pace, "Answer first" (ACT-68): it opens on what they are doing now.
import { keptIn } from '../answer';
import { nowDoing } from '../answerFirst';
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
