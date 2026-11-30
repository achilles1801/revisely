// The sun's facts on fixed accounts (the properties: tests/scenarios/properties/sunView.property.ts).
import { pageSurah } from '../passages';
import { getSurah } from '../quranData';
import { shiftDay } from '../dayKeys';
import { lateSurahs, slicePath, slices, sunPages, sunRadii, sunSays, surahsOn, type SunInput } from '../sunView';

const TODAY = '2026-11-30';
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const surah = (n: number) => range(getSurah(n)!.startPage, getSurah(n)!.endPage);

/** Everything in `memorized` revised `wait` days ago; `over`: pages that waited longer (null: never revised). */
function account(memorized: number[], wait: number, over: Map<number, number | null> = new Map(), cycleDays: number | null = 23): SunInput {
  const of = (p: number) => (over.has(p) ? over.get(p)! : wait);
  return {
    memorized,
    last: (p) => (of(p) == null ? null : shiftDay(TODAY, -of(p))),
    since: () => shiftDay(TODAY, -100),
    today: TODAY,
    cycleDays,
    comesRound: new Map(memorized.map((p) => [p, shiftDay(TODAY, 1 + (p % 10))])),
  };
}
const says = (i: SunInput) => sunSays(i);
const late = (i: SunInput) => {
  const s = says(i);
  return s.kind === 'late' ? s.surahs.map((x) => [x.surah, x.days]) : s.kind;
};

describe('which surahs are late', () => {
  const waits = (...groups: [number[], number | null][]) => new Map(groups.flatMap(([ps, w]) => ps.map((p) => [p, w] as [number, number | null])));

  it('a missed juz is one slice and every surah in it', () => {
    // Juz 29, pages 562 to 581: one part of the circle, eleven surahs.
    const a = account(range(1, 604), 3, waits([range(562, 581), 30]));
    expect(slices(sunPages(a))).toEqual([range(562, 581)]);
    expect(late(a)).toEqual(range(67, 77).map((n) => [n, 30]));
  });

  it('a surah late by a page it shares only is not named beside the one whose own pages are late', () => {
    // Yusuf's own pages and its first, where Hud ends.
    expect(surahsOn(235)).toEqual([11, 12]);
    expect(late(account(range(1, 604), 3, waits([range(235, 248), 37])))).toEqual([[12, 37]]);
  });

  it('a late page two surahs share, neither with another late page: the one the app names the page by', () => {
    expect(surahsOn(106)).toEqual([4, 5]);
    const a = account([...surah(4), ...range(107, 127)], 3, waits([[106], 37]));
    expect(late(a)).toEqual([[pageSurah(106), 37]]);
    expect(lateSurahs(sunPages(a), [])).toEqual([]);
  });

  it('the last surahs, which have no page of their own, by the page they share', () => {
    expect(late(account(range(582, 604), 3, waits([[604], 40])))).toEqual([
      [112, 40],
      [113, 40],
      [114, 40],
    ]);
  });

  it('longest first; a surah never revised has no days and comes before', () => {
    const a = account(range(1, 604), 3, waits([range(236, 247), 27], [range(323, 331), 37], [range(441, 444), null]));
    expect(late(a)).toEqual([
      [36, null],
      [21, 37],
      [12, 27],
    ]);
  });
});

describe('what the page says', () => {
  it('nothing memorized, one page, one page late', () => {
    expect(says(account([], 0))).toEqual({ kind: 'empty' });
    expect(says(account([1], 0))).toMatchObject({ kind: 'onTime', longest: { surah: 1, days: 0 } });
    expect(says(account([1], 24))).toMatchObject({ kind: 'away', days: 24, of: 1 });
  });

  it('back after five weeks, twenty pages done today: still over half late, and the days are since the last revision, today', () => {
    const a = account(range(1, 300), 36, new Map(range(1, 20).map((p) => [p, 0])));
    expect(says(a)).toMatchObject({ kind: 'away', days: 0, of: 300 });
    expect(slices(sunPages(a))).toEqual([]);
  });

  it('half exactly: the title counts the surahs, and nothing is cut out', () => {
    const a = account([...surah(2), ...surah(3).slice(1)], 3, new Map(surah(2).slice(0, 0).map((p) => [p, 30])));
    const n = a.memorized.length;
    const half = account([...a.memorized], 3, new Map(a.memorized.slice(0, n / 2).map((p) => [p, 30])));
    expect(n % 2).toBe(0);
    expect(says(half).kind).toBe('late');
    expect(slices(sunPages(half))).toEqual([]);
  });

  it('memorized months in: the first round of what was added ends with its own pages, not with the account’s', () => {
    const a = account(range(1, 100), 5, new Map(range(60, 100).map((p) => [p, null])));
    const fresh = { ...a, since: () => shiftDay(TODAY, -2) };
    expect(says(fresh)).toEqual({ kind: 'first', done: 59, of: 100, ends: shiftDay(TODAY, 10) });
  });
});

describe('its sizes', () => {
  it('as drawn: 0.405 of the box, 0.42 under 400 pt, the middle 0.42 of that', () => {
    expect(sunRadii(440, 440).outer).toBeCloseTo(178.2);
    expect(sunRadii(440, 440).inner).toBeCloseTo(74.844);
    expect(sunRadii(236, 375).outer).toBeCloseTo(99.12);
  });

  it('a slice through nearly half the circle goes round the number, not over it', () => {
    const frame = { size: 440, outer: 178.2, inner: 74.844, mirrored: false };
    const d = slicePath(frame, { from: 0, to: 0.49 });
    // Its inner edge is an arc at 0.78 of the middle: a straight one would pass 2 pt from the number's middle.
    expect(d.match(/A58\.38 58\.38 0 0 0/)).not.toBeNull();
    expect(d.match(/A78\.84 78\.84 0 0 1/)).not.toBeNull();
  });
});
