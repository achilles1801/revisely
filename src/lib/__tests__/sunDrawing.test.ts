// The sun's paths (lib/sunDrawing): what is in each, and the opening's cover.
import { shiftDay } from '../dayKeys';
import { getJuzForPage, getSurah } from '../quranData';
import { coverPath, GLOW_EDGES, opened, sunDrawing, sunLit } from '../sunDrawing';
import { roundDays, sunPages, sunRadii, type SunFrame } from '../sunView';

const TODAY = '2026-11-30';
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const pagesOf = (memorized: number[], wait: (p: number) => number | null, cycleDays = 23) =>
  sunPages({ memorized, last: (p) => (wait(p) == null ? null : shiftDay(TODAY, -wait(p)!)), since: () => shiftDay(TODAY, -2), today: TODAY, cycleDays });
const frame: SunFrame = { size: 440, ...sunRadii(440), mirrored: false };
const draw = (pages: ReturnType<typeof pagesOf>, f = frame) => sunDrawing(pages, roundDays(pages, 23), f);
const count = (d: string, letter: string) => d.split(letter).length - 1;
/** Each point of a path, as how far it is from the middle. */
const radii = (d: string, size = 440) => [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => Math.hypot(Number(m[1]) - size / 2, Number(m[2]) - size / 2));
const heavy = pagesOf(range(1, 604), (p) => Math.floor((604 - p) / 30));

it('a ray for every memorized page, in its juz’s path', () => {
  const d = draw(heavy);
  expect(d.rays.map((r) => r.juz)).toEqual(range(1, 30));
  for (const { juz, d: path } of d.rays) expect(count(path, 'M')).toBe(range(1, 604).filter((p) => getJuzForPage(p) === juz).length);
});

it('a late part is a slice, its pages have no ray; nearly everything late has ghosts and no slice', () => {
  const some = draw(pagesOf(range(1, 604), (p) => (p >= 236 && p <= 247 ? 37 : 3)));
  expect(count(some.slices, 'M')).toBe(1);
  expect(some.ghosts).toBe('');
  expect(some.rays.reduce((n, r) => n + count(r.d, 'M'), 0)).toBe(604 - 12);
  const away = draw(pagesOf(range(1, 604), () => 36));
  expect([away.slices, away.rays.length, count(away.ghosts, 'M'), away.petals, away.bead]).toEqual(['', 0, 604, '', null]);
});

it('every fifth page not memorized is a dot; under a thirtieth not revised yet, none of those', () => {
  const d = draw(pagesOf(range(1, 100), (p) => (p <= 98 ? 1 : null)));
  expect(count(d.rest, 'M')).toBe(range(101, 604).filter((p) => p % 5 === 0).length);
  expect(d.fresh).toBe('');
  expect(count(draw(pagesOf(range(1, 100), (p) => (p <= 96 ? 1 : null))).fresh, 'M')).toBe(4);
});

it('the light round the rays follows their tips, one outline unless something is between them', () => {
  expect(count(draw(heavy).petals, 'M')).toBe(1);
  expect(count(draw(pagesOf([...range(1, 100), ...range(300, 600)], () => 2)).petals, 'M')).toBe(2);
  expect(Math.max(...radii(draw(heavy).petals))).toBeLessThanOrEqual(frame.outer + 0.02);
  expect([...GLOW_EDGES].map((e) => e.width)).toEqual([...GLOW_EDGES].map((e) => e.width).sort((a, b) => b - a));
});

it('today’s bead is 11 pt past the longest ray there is, whatever its own', () => {
  const { bead } = draw(heavy);
  expect(Math.hypot(bead!.x - 220, bead!.y - 220)).toBeCloseTo(frame.outer + 11, 5);
});

it('a surah under a finger: its own pages’ rays, 8 pt longer, 4 pt out; Reduce Motion, where they are', () => {
  const d = draw(heavy);
  const yusuf = getSurah(12)!;
  const lit = sunLit(heavy, 23, frame, d);
  expect(lit).toHaveLength(114);
  expect(count(lit[11].rays, 'M')).toBe(yusuf.endPage - yusuf.startPage + 1);
  expect(Math.min(...radii(lit[11].rays))).toBeCloseTo(frame.inner + 4, 1);
  const still = sunLit(heavy, 23, frame, d, true);
  expect(Math.min(...radii(still[11].rays))).toBeCloseTo(frame.inner, 1);
  expect(Math.max(...radii(lit[11].rays)) - Math.max(...radii(still[11].rays))).toBeCloseTo(8, 1);
});

describe('the opening’s cover', () => {
  const d = draw(heavy);
  const hole = (t: number, mirrored = false) => radii(coverPath(t, d.ends, 440, frame.inner, mirrored).replace(/^M0 0H440V440H0Z/, ''));

  it('at first only the middle shows; at the end every petal does, whole', () => {
    expect(Math.max(...hole(0))).toBeLessThanOrEqual(frame.inner + 4.1);
    expect(Math.max(...hole(1))).toBeCloseTo(frame.inner + Math.max(...d.ends.map((e) => e.length)), 0);
    for (const e of d.ends) expect(opened(1, e.to)).toBe(1);
  });

  it('never closes again, the first pages lead, and it never covers the middle', () => {
    let before = hole(0);
    for (let t = 0.05; t <= 1.001; t += 0.05) {
      const now = hole(Math.min(1, t));
      expect(now).toHaveLength(before.length);
      now.forEach((r, i) => expect(r).toBeGreaterThanOrEqual(before[i] - 0.2));
      expect(Math.min(...now)).toBeGreaterThanOrEqual(frame.inner - 0.2);
      before = now;
    }
    expect(opened(0.3, 0)).toBeGreaterThan(opened(0.3, 0.5));
    expect(opened(0.3, 0.9)).toBe(0);
  });

  it('with nothing to open, and in Arabic, it is still one closed path of numbers', () => {
    for (const path of [coverPath(0.5, [], 440, frame.inner, false), coverPath(0.5, d.ends, 440, frame.inner, true)]) {
      expect(path).toMatch(/^M0 0H440V440H0ZM[-\d. LM]+Z$/);
    }
    const x = (p: string) => [...p.matchAll(/[ML](-?[\d.]+) /g)].slice(1).map((m) => Number(m[1]));
    const left = x(coverPath(0.6, d.ends, 440, frame.inner, false));
    x(coverPath(0.6, d.ends, 440, frame.inner, true)).forEach((v, i) => expect(v).toBeCloseTo(440 - left[i], 0));
  });
});
