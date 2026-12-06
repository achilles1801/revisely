// Pace, "Answer first" (ACT-68): what it says of a surah or juz with only a few of its pages timed.
jest.mock('../../../context/ThemeContext', () => {
  const palette = jest.requireActual('../../../theme/v2').paletteV2(true, 'crimson');
  return { useTheme: () => ({ palette, theme: palette, isDark: true }) };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

import { keptIn } from '../../../lib/pace/answer';
import { answerSome } from '../../../lib/pace/answerFirst';
import type { TimeSources } from '../../../lib/howLong/times';
import { periods } from '../../../lib/pace/periods';
import { answerWords, whereFrom } from '../AnswerFirst';

const at = (day: string, pages: number[], minutes: number) => ({ id: `${day}-${pages[0]}`, day, countsFor: day, pages, skipped: [], assigned: pages, minutes, occurredAt: null });
const sources = (revised: ReturnType<typeof at>[]): TimeSources => ({ revised, read: [], memorized: [], sessions: [] }) as unknown as TimeSources;
const period = periods('2026-12-06', '2026-09-01')[0];
const o = { period, today: '2026-12-06', plan: null, rate: 1 };

it('[ACT-68] a surah with 4 of its pages timed: about, and from how many', () => {
  // All of Al-Baqarah (pages 2 to 49) memorized; 4 pages revised in 20 minutes.
  const all = keptIn(sources([at('2026-12-05', [2, 3, 4, 5], 20)]), 'revise', period, Array.from({ length: 48 }, (_, i) => i + 2));
  const a = answerSome(all, { of: 'surah', n: 2 }, null);
  expect(answerWords(a)).toBe('about 4 h');
  expect(whereFrom({ of: 'surah', n: 2 }, a, o)).toBe('From 4 of its 48 pages timed\non 5 December in the last 3 months');
  // 20 of its pages memorized: "your".
  const some = keptIn(sources([at('2026-12-05', [2, 3, 4, 5], 20)]), 'revise', period, Array.from({ length: 20 }, (_, i) => i + 2));
  const b = answerSome(some, { of: 'surah', n: 2 }, null);
  expect(answerWords(b)).toBe('about 1 h 40 min');
  expect(whereFrom({ of: 'surah', n: 2 }, b, o).split('\n')[0]).toBe('From 4 of your 20 pages timed');
});

it('[ACT-68] a surah timed whole says nothing of how many', () => {
  const k = keptIn(sources([at('2026-12-05', [582, 583], 10)]), 'revise', period, [582, 583]);
  const a = answerSome(k, { of: 'surah', n: 78 }, null);
  expect(a.some).toBe(false);
  expect(whereFrom({ of: 'surah', n: 78 }, a, o)).not.toMatch(/^From/);
});
