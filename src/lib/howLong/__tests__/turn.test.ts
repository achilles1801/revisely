import { cutStretches } from '../../sunCut';
import { atMark, middles, turnedTo } from '../../sunMove';
import { TIME_CUTS, timeLayout, wrapped, type Timed } from '../turn';

const of = (n: number, minutes = (k: number) => 10 + k): Timed[] => Array.from({ length: n }, (_, k) => ({ n: k + 1, minutes: minutes(k) }));

describe('[ACT-59] the turned drawing', () => {
  it.each([1, 2, 5, 30, 91, 114])('%s of them: each its petal, in order, none over another, all the same width', (n) => {
    const { units } = timeLayout('juz', of(n)).layout;
    expect(units).toHaveLength(n);
    const widths = units.map((u) => u.arc.to - u.arc.from);
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(1e-9);
    units.slice(1).forEach((u, i) => expect(u.arc.from).toBeGreaterThan(units[i].arc.to));
    expect(units[n - 1].arc.to - units[0].arc.from).toBeLessThan(1);
  });
  it('a tap anywhere on a petal’s sector finds it, whatever its length; where there are none, nothing', () => {
    for (const cut of TIME_CUTS) {
      for (const n of [1, 5, 14, 15, 30, 91]) {
        const { layout } = timeLayout(cut, of(n));
        const s = cutStretches(layout);
        // Whole, in order, once round.
        expect(s.ends[s.ends.length - 1]).toBeCloseTo(1, 9);
        layout.cells.slice(1).forEach((c, i) => expect(c.arc.from).toBeCloseTo(layout.cells[i].arc.to, 9));
        expect(layout.cells[0].arc.from).toBe(0);
        const at = (turn: number) => s.index[s.ends.findIndex((end) => turn - Math.floor(turn) < end)];
        layout.units.forEach((u, i) => [u.arc.from, (u.arc.from + u.arc.to) / 2, u.arc.to].forEach((x) => expect([cut, n, at(x)]).toEqual([cut, n, i])));
        expect(s.index.includes(-1)).toBe(n < 15);
        if (n < 15 && cut !== 'day') expect(at(0)).toBe(-1);
      }
    }
  });
  it('today is at the mark, and the past to its left; few parts keep together at the mark, many begin at 12 o’clock', () => {
    const mids = (cut: 'day' | 'juz', n: number) => middles(timeLayout(cut, of(n)).layout.units);
    expect(mids('day', 91)[0]).toBeCloseTo(0.5, 9);
    expect(mids('day', 3)[0]).toBeCloseTo(0.5, 9);
    // Round the circle clockwise from 6 o'clock is to the left.
    expect(mids('day', 91)[1]).toBeGreaterThan(0.5);
    expect(mids('juz', 3)[1]).toBeCloseTo(0.5, 9);
    expect(mids('juz', 30)[0]).toBeCloseTo(1 / 60, 9);
  });
  it('a part of the circle past the end goes on from the start', () => {
    expect(wrapped({ from: 0.2, to: 0.4 })).toEqual([{ from: 0.2, to: 0.4 }]);
    expect(wrapped({ from: 1.25, to: 1.5 })).toEqual([{ from: 0.25, to: 0.5 }]);
    const [a, b] = wrapped({ from: 0.9, to: 1.1 });
    expect([a.from, a.to, b.from]).toEqual([0.9, 1, 0]);
    expect(b.to).toBeCloseTo(0.1, 9);
  });
  it('turned to each in turn, that one is at the mark', () => {
    for (const cut of TIME_CUTS) {
      const mids = middles(timeLayout(cut, of(30)).layout.units);
      mids.forEach((_, i) => expect(atMark(turnedTo(i, mids), mids)).toBe(i));
    }
  });
  it('the longest is the whole length; a short one can still be seen; a day with none has no petal', () => {
    expect(timeLayout('day', [{ n: 0, minutes: 60 }, { n: 1, minutes: 30 }, { n: 2, minutes: 1 }, { n: 3, minutes: 0 }]).lengths).toEqual([1, 0.5, 0.08, 0]);
    // A surah is as long as the root of its time: from an hour to a minute, each is told from the next.
    expect(timeLayout('surah', [{ n: 2, minutes: 64 }, { n: 18, minutes: 16 }, { n: 112, minutes: 1 }, { n: 5, minutes: 0 }]).lengths).toEqual([1, 0.5, 0.125, 0]);
    expect(timeLayout('juz', [])).toMatchObject({ lengths: [], layout: { units: [], cells: [] } });
    expect(timeLayout('day', [{ n: 0, minutes: 0 }]).lengths).toEqual([0]);
  });
});
