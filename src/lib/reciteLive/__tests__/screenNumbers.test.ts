import { screenNumbersFrom, screenNumbersOf, SCREEN_MAX } from '../screenNumbers';
import type { TakeStats } from '../takeStats';

const stats = (over: Partial<TakeStats> = {}): TakeStats => ({
  secs: 366,
  stallMax: 612.4,
  stalls: 7,
  events: 1090,
  beats: 40,
  applyMax: 1890.6,
  applyAvg: 141.2,
  lagMax: 0.31,
  lagLast: 0.12,
  quietMax: 900,
  heapStart: 80,
  heapMax: 120,
  heapEnd: 100,
  ...over,
});

describe('[RECITE-50] how well the screen kept up, as a take keeps it', () => {
  it('whole numbers: event-to-screen ms, stalls, events, the checker’s lag in ms; nothing else', () => {
    expect(screenNumbersOf(stats())).toEqual({ applyAvg: 141, applyMax: 1891, stallMax: 612, stalls: 7, events: 1090, lagMax: 310 });
  });

  it('a lag never measured is left out; a take with no events keeps none', () => {
    expect(screenNumbersOf(stats({ lagMax: null }))).not.toHaveProperty('lagMax');
    expect(screenNumbersOf(stats({ events: 0 }))).toBeNull();
  });

  it('never past an hour of ms, never negative', () => {
    expect(screenNumbersOf(stats({ applyMax: 10 * SCREEN_MAX }))?.applyMax).toBe(SCREEN_MAX);
    expect(screenNumbersOf(stats({ stallMax: -5 }))).not.toHaveProperty('stallMax');
  });

  it('read back: whole numbers in range only, anything else dropped', () => {
    expect(screenNumbersFrom({ applyAvg: 141, stalls: 2, words: 'x', applyMax: 1.5, events: -1, lagMax: SCREEN_MAX + 1 })).toEqual({ applyAvg: 141, stalls: 2 });
    expect(screenNumbersFrom({})).toBeUndefined();
    expect(screenNumbersFrom(null)).toBeUndefined();
  });
});
