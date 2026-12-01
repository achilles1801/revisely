import { cutStretches } from '../../sunCut';
import { atMark, middles, turnedTo } from '../../sunMove';
import { petalPath, TIME_CUTS, timeLayout, type Timed } from '../turn';

const of = (n: number, minutes = (k: number) => 10 + k): Timed[] => Array.from({ length: n }, (_, k) => ({ n: k + 1, minutes: minutes(k) }));

describe('[ACT-59] the turned drawing', () => {
  it.each([1, 2, 5, 30, 91, 114])('%s of them: each its petal, in order, none over another, all the same width', (n) => {
    const { units } = timeLayout('juz', of(n)).layout;
    expect(units).toHaveLength(n);
    const widths = units.map((u) => u.arc.to - u.arc.from);
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(1e-9);
    units.slice(1).forEach((u, i) => expect(u.arc.from).toBeGreaterThan(units[i].arc.to));
    expect(units[0].arc.from).toBeGreaterThan(0);
    expect(units[n - 1].arc.to).toBeLessThan(1);
  });
  it('a tap anywhere on a petal’s sector finds it, whatever its length; past the last, nothing', () => {
    for (const n of [5, 30]) {
      const { layout } = timeLayout('surah', of(n));
      const s = cutStretches(layout);
      layout.units.forEach((u, i) => {
        const k = s.ends.findIndex((end) => (u.arc.from + u.arc.to) / 2 < end);
        expect(s.index[k]).toBe(i);
      });
      expect(s.index[s.index.length - 1]).toBe(n === 30 ? 29 : -1);
    }
  });
  it('turned to each in turn, that one is at the mark', () => {
    for (const cut of TIME_CUTS) {
      const mids = middles(timeLayout(cut, of(30)).layout.units);
      mids.forEach((_, i) => expect(atMark(turnedTo(i, mids), mids)).toBe(i));
    }
  });
  it('the longest is the whole length; a short one can still be seen; a day with none has no petal', () => {
    expect(timeLayout('day', [{ n: 0, minutes: 60 }, { n: 1, minutes: 30 }, { n: 2, minutes: 1 }, { n: 3, minutes: 0 }]).lengths).toEqual([1, 0.5, 0.08, 0]);
    expect(timeLayout('juz', [])).toMatchObject({ lengths: [], layout: { units: [], cells: [] } });
    expect(timeLayout('day', [{ n: 0, minutes: 0 }]).lengths).toEqual([0]);
  });
  it('a petal is drawn inside its sector, from the middle’s rim outward, and never past the outer', () => {
    const nums = petalPath(100, 40, 90, { from: 0, to: 0.1 }, 3).match(/-?\d+\.\d+/g)!.map(Number);
    expect(nums.every((v) => Number.isFinite(v))).toBe(true);
    expect(petalPath(100, 40, 90, { from: 0, to: 0.1 }, 1)).toBe(petalPath(100, 40, 90, { from: 0, to: 0.1 }, 3));
    expect([petalPath(100, 40, 90, { from: 0, to: 0.1 }, 0), petalPath(100, 40, 90, { from: 0.2, to: 0.2 }, 1)]).toEqual(['', '']);
  });
});
