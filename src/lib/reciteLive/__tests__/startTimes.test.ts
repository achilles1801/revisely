// What a reciter sees in a take's first seconds (RECITE-50): each moment once, the first time, in whole milliseconds.

import { noteStarts, START_MAX_MS, startTimesFrom } from '../startTimes';

describe('[RECITE-50] noteStarts', () => {
  it('each moment the first time it is seen, never moved later; nothing new, the same object', () => {
    let t = noteStarts({}, { mic: true }, 180.4);
    expect(t).toEqual({ mic: 180 });
    t = noteStarts(t, { mic: true, listening: true }, 420.6);
    expect(t).toEqual({ mic: 180, listening: 421 });
    t = noteStarts(t, { mic: true, listening: true, cursor: true, locked: true }, 3100);
    t = noteStarts(t, { mic: true, listening: true, cursor: true, word: true, locked: true }, 3400);
    expect(t).toEqual({ mic: 180, listening: 421, cursor: 3100, locked: 3100, word: 3400 });
    expect(noteStarts(t, { mic: true, word: true }, 9000)).toBe(t);
  });

  it('a time that can’t be the take’s start is never kept', () => {
    expect(noteStarts({}, { mic: true }, -1)).toEqual({});
    expect(noteStarts({}, { mic: true }, START_MAX_MS + 1)).toEqual({});
    expect(noteStarts({}, { mic: true }, Number.NaN)).toEqual({});
  });
});

describe('[RECITE-50] startTimesFrom', () => {
  it('whole milliseconds in range only, the five moments only; none, undefined', () => {
    expect(startTimesFrom({ mic: 0, listening: 420, cursor: 1.5, word: -1, locked: START_MAX_MS + 1, other: 3 })).toEqual({ mic: 0, listening: 420 });
    expect(startTimesFrom({ word: '3400' })).toBeUndefined();
    expect(startTimesFrom(null)).toBeUndefined();
    expect(startTimesFrom([1, 2])).toBeUndefined();
  });
});
