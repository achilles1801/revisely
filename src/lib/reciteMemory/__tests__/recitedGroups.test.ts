// [RMEM-10] Recited by passage: a day's takes of one stretch (sharing at least half of each one's words) are one row.
import { groupByPassage, groupKey } from '../recitedGroups';
import type { TakeRecord } from '../record';

const take = (id: string, from: number, to: number): TakeRecord =>
  ({ id, kind: 'take', from, to, createdAt: 0, rev: 0, day: '2026-12-10', marks: [], passed: [] }) as unknown as TakeRecord;

describe('[RMEM-10] groupByPassage', () => {
  it('takes of one stretch together, newest first; groups by their newest take', () => {
    // Newest first, as the day lists them: page 246 three times, with a take of page 247 between.
    const groups = groupByPassage([take('c', 100, 220), take('x', 300, 420), take('b', 100, 220), take('a', 102, 220)]);
    expect(groups.map((g) => g.map((t) => t.id))).toEqual([['c', 'b', 'a'], ['x']]);
  });

  it('a whole page and two of its ayat stay apart (each must share half of its own words)', () => {
    const groups = groupByPassage([take('page', 100, 220), take('ayat', 100, 130)]);
    expect(groups.map((g) => g.map((t) => t.id))).toEqual([['page'], ['ayat']]);
  });

  it('a group’s key is its oldest take, so it is the same once a new take joins', () => {
    const before = groupByPassage([take('b', 100, 220), take('a', 100, 220)]);
    const after = groupByPassage([take('c', 100, 220), take('b', 100, 220), take('a', 100, 220)]);
    expect(groupKey(before[0])).toBe('a');
    expect(groupKey(after[0])).toBe('a');
  });

  it('nothing: no groups', () => {
    expect(groupByPassage([])).toEqual([]);
  });
});
