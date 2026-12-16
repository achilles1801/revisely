import { comparableTakes, passageTakes, progressLine } from '../progress';
import type { TakeRecord } from '../record';

const at = (d: number, h = 20) => new Date(2026, 10, d, h, 0).getTime();
const NOW = at(15, 21);
const take = (id: string, d: number, from: number, to: number, accuracy: number, over: Partial<TakeRecord> = {}): TakeRecord => ({
  id,
  kind: 'take',
  take: null,
  createdAt: at(d),
  rev: 1,
  day: `2026-11-${String(d).padStart(2, '0')}`,
  level: 'words',
  hidden: false,
  from,
  to,
  secs: 60,
  mistakes: 0,
  tajweed: 0,
  unclear: 0,
  accuracy,
  marks: [],
  passed: [],
  recordingId: null,
  ...over,
});

describe("a passage's progress", () => {
  it('counts the takes covering at least half of the passage, oldest first, forgotten ones left out', () => {
    const records = [
      take('whole-page', 9, 1000, 1124, 0.97),
      take('same', 2, 1000, 1040, 0.95),
      take('first-third', 5, 1000, 1013, 0.99),
      take('half', 11, 1020, 1060, 0.98),
      take('elsewhere', 12, 2000, 2040, 0.9),
      take('gone', 13, 1000, 1040, 0.5, { deleted: true }),
    ];
    expect(passageTakes(records, 1000, 1040).map((t) => t.id)).toEqual(['same', 'whole-page', 'half']);
  });

  it('[RECITE-11] a take kept without its final answer is no point on the progress: its end wasn’t checked', () => {
    const records = [take('a', 2, 1000, 1040, 0.95), take('cut', 3, 1000, 1040, 0.6, { unfinished: true }), take('b', 4, 1000, 1040, 0.97)];
    expect(passageTakes(records, 1000, 1040).map((t) => t.id)).toEqual(['a', 'b']);
  });

  it('says how it went: up, down or the same, since the first take', () => {
    expect(progressLine([take('a', 2, 1, 9, 0.951)], NOW)).toBeNull();
    expect(progressLine([take('a', 2, 1, 9, 0.951), take('b', 15, 1, 9, 0.991)], NOW)).toBe('Up from 95.1% on Mon 2 Nov · 2 takes');
    expect(progressLine([take('a', 14, 1, 9, 0.983), take('b', 15, 1, 9, 0.975)], NOW)).toBe('Down from 98.3% yesterday · 2 takes');
    expect(progressLine([take('a', 15, 1, 9, 1, { createdAt: at(15, 8) }), take('b', 15, 1, 9, 1)], NOW)).toBe('The same as earlier today · 2 takes');
  });

  it('[RMEM-7] compares like with like: only the takes sharing at least half of each one’s words', () => {
    const records = [take('whole-page', 9, 1000, 1124, 0.97), take('same', 2, 1000, 1040, 0.95), take('half', 11, 1020, 1060, 0.98)];
    const here = passageTakes(records, 1000, 1040);
    expect(here.map((t) => t.id)).toEqual(['same', 'whole-page', 'half']);
    expect(comparableTakes(here, 1000, 1040).map((t) => t.id)).toEqual(['same', 'half']);
    // The whole page's own progress keeps its own takes.
    expect(comparableTakes(passageTakes(records, 1000, 1124), 1000, 1124).map((t) => t.id)).toEqual(['whole-page']);
  });
});


// [RECITE-40] The passage's line under the summary, by its mistakes: the takes compared are of one stretch, so their counts compare.
describe('[RECITE-40] the progress line by its mistakes', () => {
  it('"From 4 mistakes on Mon 2 Nov", and "The same as …" when the counts are equal', () => {
    expect(progressLine([take('a', 2, 1, 9, 0.97, { mistakes: 4 }), take('b', 15, 1, 9, 0.99, { mistakes: 1 })], NOW, true)).toBe('From 4 mistakes on Mon 2 Nov · 2 takes');
    expect(progressLine([take('a', 14, 1, 9, 0.99, { mistakes: 1 }), take('b', 15, 1, 9, 0.98, { mistakes: 3 })], NOW, true)).toBe('From 1 mistake yesterday · 2 takes');
    expect(progressLine([take('a', 14, 1, 9, 0.99, { mistakes: 1 }), take('b', 15, 1, 9, 0.995, { mistakes: 1 })], NOW, true)).toBe('The same as yesterday · 2 takes');
  });
});
