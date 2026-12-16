// What the memorizing streak needs from before the year (BEHAVIOUR.md MEM-18, Revisely Dev): read back only while a streak goes on into
// it, a year at a time, and no further than it has to; and the longest once worked out never shrinks by what isn't read any more.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';
import { shiftDay } from '../../dayKeys';
import { nextIsoDay } from '../../streak';

const mockDays = new Set<string>();
const mockReads: string[] = [];
jest.mock('../../offline/sync', () => {
  const listeners: unknown[] = [];
  return {
    listeners,
    onApplied: (l: unknown) => {
      listeners.push(l);
      return () => undefined;
    },
  };
});
jest.mock('../../../services/firestoreService', () => ({
  getMemorizationsBetween: jest.fn(async (from: string, to: string) => {
    mockReads.push(`${from}..${to}`);
    return [...mockDays].filter((d) => d >= from && d <= to).sort().map((day) => ({ id: day, day, pages: [1] }));
  }),
  getMemorizingSessionsBetween: jest.fn(async () => []),
  getMemorizationsBefore: jest.fn(async (day: string) => {
    mockReads.push(`<${day}`);
    return [...mockDays].filter((d) => d < day).sort().reverse().slice(0, 1).map((d) => ({ id: d, day: d, pages: [1] }));
  }),
}));

import { keepLongest, longestOf, readBefore, resetStreakKeptForTests, useStreakKept } from '../streakKept';
import type { MemorizingPrefs } from '../prefs';

const PREFS: MemorizingPrefs = { goal: { kind: 'pages', n: 0.5 }, rest: [], hidden: false, pausedOn: null, past: [] };
const TODAY = '2026-11-30';
const FROM = shiftDay(TODAY, -400);
const marks = (from: string, to: string) => {
  for (let d = from; d <= to; d = nextIsoDay(d)) mockDays.add(d);
};
const inYear = (from = FROM) => new Set([...mockDays].filter((d) => d >= from));
const read = (from = FROM, today = TODAY, prefs = PREFS) => act(async () => readBefore('u', from, today, prefs, inYear(from), new Set()));
const kept = () => renderHook(() => useStreakKept('u')).result.current;

beforeEach(async () => {
  await AsyncStorage.clear();
  mockDays.clear();
  mockReads.length = 0;
  resetStreakKeptForTests();
});

describe('[MEM-18] before the year', () => {
  it('430 days: a year back is read, where it ends, and no further', async () => {
    marks(shiftDay(TODAY, -430), TODAY);
    await read();
    const before = kept()!.before!;
    expect([before.from, before.to, before.begun]).toEqual([shiftDay(FROM, -400), shiftDay(FROM, -1), false]);
    expect(before.items).toHaveLength(30);
    expect(mockReads).toEqual([`<${FROM}`, `${shiftDay(FROM, -400)}..${shiftDay(FROM, -1)}`]);
  });
  it('a thousand days: on and on until it ends, and to the very first mark where it never does', async () => {
    marks(shiftDay(TODAY, -1000), TODAY);
    await read();
    expect(kept()!.before!.items).toHaveLength(600);
    expect(kept()!.before!.from).toBe(shiftDay(FROM, -800));
    // From the first reading to the last, each begins where the one before ended.
    expect(mockReads.filter((r) => r.includes('..'))).toHaveLength(2);
    mockDays.clear();
    mockReads.length = 0;
    resetStreakKeptForTests();
    marks(shiftDay(FROM, -400), TODAY);
    await read();
    expect(kept()!.before!).toMatchObject({ from: shiftDay(FROM, -400), begun: true });
  });
  it('the next day reads only the day that fell off the year', async () => {
    marks(shiftDay(TODAY, -430), TODAY);
    await read();
    mockReads.length = 0;
    const next = nextIsoDay(FROM);
    mockDays.add(nextIsoDay(TODAY));
    await read(next, nextIsoDay(TODAY));
    expect(mockReads).toEqual([`${FROM}..${FROM}`]);
    expect(kept()!.before).toMatchObject({ to: FROM });
    expect(kept()!.before!.items).toHaveLength(31);
  });
  it('a first mark at the year’s edge with nothing before it costs one document, once', async () => {
    marks(FROM, TODAY);
    await read();
    expect(mockReads).toEqual([`<${FROM}`]);
    expect(kept()!.before).toMatchObject({ from: FROM, items: [], begun: true });
    mockReads.length = 0;
    await read();
    expect(mockReads).toEqual([]);
  });
  it('is kept on the phone, for its own account alone', async () => {
    marks(shiftDay(TODAY, -430), TODAY);
    await read();
    expect(JSON.parse((await AsyncStorage.getItem('@revisely_memorizing_streak:v1'))!)).toMatchObject({ uid: 'u', before: { begun: false } });
    expect(renderHook(() => useStreakKept('someone')).result.current).toBeNull();
    act(() => keepLongest('someone', { from: TODAY, to: TODAY, days: 1 }));
    expect(kept()).toBeNull();
  });
  it('offline, nothing is kept of what couldn’t be read, and it is read the next time', async () => {
    const service = jest.requireMock('../../../services/firestoreService');
    service.getMemorizationsBefore.mockRejectedValueOnce(new Error('offline'));
    marks(shiftDay(TODAY, -430), TODAY);
    await read();
    expect(kept()).toBeNull();
    await read();
    expect(kept()!.before!.items).toHaveLength(30);
  });
});

describe('[MEM-18] a change the server takes while it is being read', () => {
  it('is in what it brings, read before it or not', async () => {
    marks(shiftDay(TODAY, -430), TODAY);
    const service = jest.requireMock('../../../services/firestoreService');
    const gone = shiftDay(TODAY, -420);
    service.getMemorizationsBetween.mockImplementationOnce(async (from: string, to: string) => {
      const found = [...mockDays].filter((d) => d >= from && d <= to).map((day) => ({ id: day, day, pages: [1] }));
      // Taken by the server as its answer is on the way.
      jest.requireMock('../../offline/sync').listeners.forEach((l: (u: string, e: unknown) => void) => l('u', { id: 'x', op: { kind: 'memorization.delete', day: gone, id: gone } }));
      return found;
    });
    await read();
    expect(kept()!.before!.items.map((i) => i.day)).not.toContain(gone);
    expect(kept()!.before!.items).toHaveLength(29);
  });
});

describe('[MEM-18] the longest', () => {
  const run = (from: string, days: number) => ({ from, to: shiftDay(from, days - 1), days });
  it('older than what is read, it is kept and can’t shrink; a longer one takes its place', () => {
    const old = run('2025-01-01', 90);
    expect(longestOf(old, run('2026-11-01', 20), FROM)).toBe(old);
    expect(longestOf(old, null, FROM)).toBe(old);
    expect(longestOf(old, run('2026-06-01', 91), FROM)?.days).toBe(91);
  });
  it('inside what is read, it is worked out again: an entry taken away there takes it back', () => {
    expect(longestOf(run('2026-06-01', 90), run('2026-06-01', 40), FROM)?.days).toBe(40);
    expect(longestOf(run('2026-06-01', 90), null, FROM)).toBeNull();
    expect(longestOf(null, null, FROM)).toBeNull();
  });
});
