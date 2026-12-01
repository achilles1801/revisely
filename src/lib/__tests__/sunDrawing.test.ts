// The sun's paths (lib/sunDrawing): what is in each, and the opening's cover.
import { shiftDay } from '../dayKeys';
import { getJuzForPage, getSurah } from '../quranData';
import { coverPath, GLOW_EDGES, GLOW_FULL, glowStops, opened, sunDrawing, unitsLit } from '../sunDrawing';
import { ACCENTS, paletteV2, sunV2 } from '../../theme/v2';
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

it('what is lit: its own pages’ rays, 8 pt longer, 4 pt out; Reduce Motion, where they are', () => {
  const d = sunDrawing(heavy, 23, frame, 'surah');
  const yusuf = getSurah(12)!;
  const lit = unitsLit(23, frame, d);
  const at = d.layout.units.findIndex((u) => u.unit === 12);
  expect(lit).toHaveLength(d.layout.units.length);
  expect(count(lit[at].rays, 'M')).toBe(yusuf.endPage - yusuf.startPage + 1);
  expect(Math.min(...radii(lit[at].rays))).toBeCloseTo(frame.inner + 4, 1);
  const still = unitsLit(23, frame, d, true);
  expect(Math.min(...radii(still[at].rays))).toBeCloseTo(frame.inner, 1);
  expect(Math.max(...radii(lit[at].rays)) - Math.max(...radii(still[at].rays))).toBeCloseTo(8, 1);
});

it('the light falls off as the board’s does, in steps too small to see as rings, and is gone 14 pt out', () => {
  // Each copy covers the ones outside it.
  const at = (d: number) => [...GLOW_EDGES].reverse().find((e) => e.width / 2 > d)?.light ?? 0;
  expect(GLOW_EDGES).toHaveLength(20);
  GLOW_EDGES.forEach((e, i) => {
    const rise = e.light - (GLOW_EDGES[i - 1]?.light ?? 0);
    expect(rise > 0 && rise < 0.04).toBe(true);
  });
  expect(at(0)).toBeCloseTo(0.1735, 2);
  for (const [d, of] of [[2.5, 27], [5, 20], [7.5, 13], [10, 7]]) expect(Math.abs(at(d) / at(0) - of / 41)).toBeLessThan(0.1);
  expect(at(14)).toBe(0);
});

it.each(ACCENTS.flatMap((a) => [true, false].map((dark) => [a, dark] as const)))(
  'the light’s colours are the rays’ over the ground, to the nearest whole one (%s, dark %s)',
  (accent, dark) => {
    const tokens = sunV2(dark, accent);
    const ground = paletteV2(dark, accent).bg;
    const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    for (const { light } of GLOW_EDGES) {
      const share = (light * tokens.glow) / GLOW_FULL;
      const stops = glowStops(tokens, ground, share);
      for (const key of ['in', 'mid', 'hot', 'tip'] as const)
        rgb(stops[key]).forEach((v, i) => {
          const exact = rgb(ground)[i] + (rgb(tokens[key])[i] - rgb(ground)[i]) * share;
          // In 8 bits, twenty layers were up to 10 out in one colour and right in another: olive and purple.
          expect(Math.abs(v - exact)).toBeLessThanOrEqual(0.51);
        });
    }
  },
);

it.each([236, 256, 300, 340, 374, 375, 402, 440, 470])('the light round today’s dot is in the box whichever way it is turned, and goes round the dot (%s pt)', (size) => {
  const f = { size, ...sunRadii(size), mirrored: false };
  const { bead } = draw(heavy, f);
  const out = Math.hypot(bead!.x - size / 2, bead!.y - size / 2);
  expect(out + bead!.halo).toBeLessThanOrEqual(size / 2 + 1e-9);
  expect(bead!.halo).toBeGreaterThan(3.8 * 1.8);
  if (size >= 375) expect(bead!.halo).toBeCloseTo(19, 1);
});

it('a small account is lines on every phone, and a large one on none: by the angle, not by points', () => {
  const plan60 = pagesOf(range(2, 121), (p) => 59 - Math.floor((p - 2) / 2), 60); // two pages a day
  for (const size of [236, 360, 411, 440, 470]) {
    const f = { size, ...sunRadii(size), mirrored: false };
    expect(draw(plan60, f).lines).toBe(true);
    expect(draw(heavy, f).lines).toBe(false);
  }
});

it('one page: today’s dot is beside its ray, not at the other end of its share', () => {
  const one = draw(pagesOf([582], () => 0));
  const mid = (one.layout.arcs[581].from + one.layout.arcs[581].to) / 2;
  const turn = (Math.atan2(one.bead!.x - 220, 220 - one.bead!.y) / (2 * Math.PI) + 1) % 1;
  expect(turn - mid).toBeCloseTo(8 / 360, 4);
});

it('a slice that begins at 12 o’clock takes the round start of the arc with it', () => {
  const x = (p: ReturnType<typeof pagesOf>) => Number(draw(p).slices.match(/^M(-?[\d.]+)/)![1]);
  expect(x(pagesOf(range(1, 604), (p) => (p <= 20 ? 40 : 3)))).toBeLessThan(220 - 1);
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
