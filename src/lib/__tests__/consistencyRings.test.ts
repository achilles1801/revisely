// Consistency, "Week rings" (BEHAVIOUR.md ACT-70): the weeks' rings, the days in a row, the usual week.
import { arcMiddle, inARow, lastDone, ringWeek, ringWeeks, usualWeek, weeksFor } from '../consistencyRings';

const set = (...d: string[]) => new Set(d);

describe('[ACT-70] Consistency, Week rings', () => {
  // Monday 7 December 2026; its week starts Sunday 6 December.
  const today = '2026-12-07';

  it('nothing counted yet: this week alone, today and before it missed only from the first day, the rest to come', () => {
    const weeks = ringWeeks(set(), today, null, 5);
    expect(weeks).toHaveLength(1);
    expect(weeks[0]).toMatchObject({ start: '2026-12-06', done: 0, current: true });
    expect(weeks[0].states).toEqual(['missed', 'missed', 'later', 'later', 'later', 'later', 'later']);
    expect(inARow(set(), today)).toBe(0);
    expect(lastDone(set(), today)).toBeNull();
    expect(usualWeek(weeks)).toBeNull();
  });

  it('his account (reset 4 December, revising from 5 December): two weeks, the days before he began not missed', () => {
    const done = set('2026-12-05', '2026-12-06');
    const weeks = ringWeeks(done, today, '2026-12-05', 5);
    expect(weeks.map((w) => w.start)).toEqual(['2026-11-29', '2026-12-06']);
    expect(weeks[0].states).toEqual(['before', 'before', 'before', 'before', 'before', 'before', 'done']);
    expect(weeks[1].states.slice(0, 2)).toEqual(['done', 'missed']);
    // Yesterday and the day before: two in a row, alive until today ends.
    expect(inARow(done, today)).toBe(2);
    expect(usualWeek(weeks)).toBeNull();
  });

  it('a few weeks with a break: the empty weeks are there, and the usual week is the middle of the whole ones', () => {
    const done = set('2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-09', '2026-11-10', '2026-11-11', '2026-12-07');
    const weeks = ringWeeks(done, today, '2026-11-01', 52);
    expect(weeks.map((w) => w.done)).toEqual([5, 3, 0, 0, 0, 1]);
    expect(usualWeek(weeks)).toBe(0);
    expect(inARow(done, today)).toBe(1);
    expect(lastDone(done, today)).toBe('2026-12-07');
    expect(usualWeek(ringWeeks(done, today, '2026-11-01', 52).slice(0, 2).concat(weeks.slice(-1)))).toBe(3);
  });

  it('never more weeks than the range asks, four at least', () => {
    expect(weeksFor(7)).toBe(4);
    expect(weeksFor(30)).toBe(5);
    expect(weeksFor(90)).toBe(13);
    expect(weeksFor('all')).toBe(Infinity);
    expect(ringWeeks(set(), today, '2025-01-01', 4)).toHaveLength(4);
  });

  it('a day after today is still to come, whatever is marked on it', () => {
    expect(ringWeek('2026-12-06', set('2026-12-09'), today, null).states[3]).toBe('later');
  });

  it('the arcs: Sunday at the top right of twelve o’clock, clockwise; right to left, the other way', () => {
    expect(arcMiddle(0)).toBeCloseTo(25.7, 1);
    expect(arcMiddle(6)).toBeCloseTo(334.3, 1);
    expect(arcMiddle(0, true)).toBeCloseTo(334.3, 1);
  });
});
