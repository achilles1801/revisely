// The bow of Pace's "Touch to ask" (lib/pace/bow): where a page is on it, which page a finger is on, in English and in Arabic.
import { along, arcPath, bowLayout, onBow, pageAt, partAt, partPages, pointAt, runs } from '../bow';

const bow = bowLayout(375);

describe('the bow', () => {
  it('fits its width with room for the knob, and is a half circle', () => {
    expect(bow.cx).toBe(187.5);
    expect(bow.cx - bow.r).toBeGreaterThanOrEqual(bow.stroke);
    expect(bow.height).toBeCloseTo(bow.r + 2 * (bow.stroke + 10));
  });

  it('starts where the reader starts: Al-Fatihah at the left in English, at the right in Arabic; An-Nas at the other end, the middle at the top', () => {
    expect(pointAt(bow, 0, false).x).toBeCloseTo(bow.cx - bow.r);
    expect(pointAt(bow, 1, false).x).toBeCloseTo(bow.cx + bow.r);
    expect(pointAt(bow, 0, true).x).toBeCloseTo(bow.cx + bow.r);
    expect(pointAt(bow, 0.5, false).y).toBeCloseTo(bow.cy - bow.r);
  });

  it.each([false, true])('a finger anywhere along it reads the page under it, round trip (Arabic: %s)', (rtl) => {
    for (const page of [1, 2, 300, 302, 582, 603, 604]) {
      const at = pointAt(bow, along(page - 0.5), rtl);
      expect(pageAt(bow, at.x, at.y, rtl)).toBe(page);
      // Inside or outside the line, on the same angle: the same page.
      const inside = { x: bow.cx + (at.x - bow.cx) * 0.6, y: bow.cy + (at.y - bow.cy) * 0.6 };
      expect(pageAt(bow, inside.x, inside.y, rtl)).toBe(page);
    }
  });

  it('below the middle line a finger keeps to the nearer end', () => {
    expect(pageAt(bow, 10, bow.cy + 40, false)).toBe(1);
    expect(pageAt(bow, 365, bow.cy + 40, false)).toBe(604);
    expect(pageAt(bow, 10, bow.cy + 40, true)).toBe(604);
  });

  it('a tap is on the bow within a finger of its line, not in its middle', () => {
    const top = pointAt(bow, 0.5, false);
    expect(onBow(bow, top.x, top.y + 20)).toBe(true);
    expect(onBow(bow, bow.cx, bow.cy - bow.r / 2)).toBe(false);
  });

  it('draws a stretch from its first page’s start to its last page’s end, over the top', () => {
    expect(arcPath(bow, 1, 604, false)).toMatch(/^M [\d.]+ [\d.]+ A [\d.]+ [\d.]+ 0 0 1 [\d.]+ [\d.]+$/);
    expect(arcPath(bow, 1, 604, true)).toContain(' 0 0 0 ');
  });
});

describe('what is drawn', () => {
  it('runs: not memorized, memorized and never timed, timed', () => {
    const r = runs(new Set([1, 2, 3, 600, 601]), new Set([2, 3]));
    expect(r.slice(0, 3)).toEqual([
      { first: 1, last: 1, ink: 'faint' },
      { first: 2, last: 3, ink: 'solid' },
      { first: 4, last: 599, ink: 'none' },
    ]);
    expect(r.slice(3)).toEqual([
      { first: 600, last: 601, ink: 'faint' },
      { first: 602, last: 604, ink: 'none' },
    ]);
    expect(runs(new Set(), new Set())).toEqual([{ first: 1, last: 604, ink: 'none' }]);
  });

  it('a page asks about its juz, or the surah with most of it', () => {
    expect(partAt(582, 'juz')).toBe(30);
    expect(partAt(582, 'surah')).toBe(78);
    expect(partAt(1, 'surah')).toBe(1);
    expect(partPages('juz', 30)).toEqual({ first: 582, last: 604 });
    expect(partPages('surah', 78)).toEqual({ first: 582, last: 583 });
  });
});
