import { duringTimer, restOfRevision } from '../revisedRows';

const at = (h: number, m: number) => Date.UTC(2026, 11, 8, h, m);
const row = (id: string, from: number, minutes: number, added: number) => ({ id, from, to: from + minutes * 60_000, minutes, added });
const all = () => true;

describe('[ACT-64] what the clock counted besides Revised’s rows', () => {
  it('Majd’s Dec 8: takes of 3, 12 and 8 minutes under the clock’s 28 leave 5, a row of its own', () => {
    const rows = [row('take:a', at(22, 53), 3, 0), row('take:b', at(22, 57), 12, 0), row('take:c', at(23, 12), 8, 0)];
    expect(restOfRevision(28, rows, all)).toBe(5);
  });

  it('Dec 7, nothing counted by itself: takes of 5 and 7 and a timer of 11 are the 23, and nothing is left', () => {
    const rows = [row('take:a', at(9, 7), 5, 5), row('take:b', at(9, 13), 7, 7), row('t1', at(9, 23), 11, 11)];
    expect(restOfRevision(23, rows, all)).toBe(0);
  });

  it('a take during a timer is in the timer’s minutes, not on top of them', () => {
    const rows = [row('t1', at(9, 0), 30, 25), row('take:a', at(9, 10), 5, 5)];
    expect(duringTimer(rows[1], [rows[0]])).toBe(true);
    expect(restOfRevision(30, rows, all)).toBe(0);
    expect(restOfRevision(34, rows, all)).toBe(4);
  });

  it('nothing with no row to add it to, no minutes, or less than the rows; a take not shown here counts for nothing', () => {
    expect(restOfRevision(28, [], all)).toBe(0);
    expect(restOfRevision(null, [row('take:a', at(9, 0), 3, 0)], all)).toBe(0);
    expect(restOfRevision(2, [row('take:a', at(9, 0), 3, 0)], all)).toBe(0);
    expect(restOfRevision(10, [row('take:a', at(9, 0), 3, 0), row('take:b', at(9, 5), 4, 0)], (id) => id === 'a')).toBe(7);
  });
});
