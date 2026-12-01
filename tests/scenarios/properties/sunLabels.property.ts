// The few words on the sun (lib/sunLabels; ACT-57), for any memorized pages, plan and history, at every size, cut, text size and in both
// directions: none over a ray, a dot, the mark, the middle or another label, none outside the box; the dial's numbers clear whichever
// way the sun is turned; and each says what is true where it stands.
import fc from 'fast-check';
import { getJuzForPage } from '../../../src/lib/quranData';
import { shiftDay } from '../../../src/lib/dayKeys';
import { cutLayout, FEW_PAGES, pageCutOffered, SUN_CUTS } from '../../../src/lib/sunCut';
import { sunDrawing } from '../../../src/lib/sunDrawing';
import { dialLabels, LABEL_SIZE, restLabels, type SunLabel } from '../../../src/lib/sunLabels';
import {
  rayShare,
  roundDays,
  SLICE_TURN,
  sunPages,
  sunPoint,
  sunRadii,
  todayPage,
  todayTurn,
  waited,
  type SunFrame,
  type SunInput,
  type SunPage,
} from '../../../src/lib/sunView';
import { runs } from './fixtures';

const TODAY = '2026-11-30';
const cases = fc.record({
  stretches: fc.array(
    fc.record({
      from: fc.oneof(fc.integer({ min: 1, max: 604 }), fc.integer({ min: 560, max: 604 })),
      length: fc.oneof(fc.integer({ min: 1, max: 6 }), fc.integer({ min: 5, max: 60 }), fc.integer({ min: 100, max: 604 })),
      wait: fc.oneof(fc.constant(0), fc.integer({ min: 0, max: 60 })),
      kind: fc.constantFrom('same' as const, 'stepped' as const, 'stepped' as const, 'never' as const),
    }),
    { minLength: 0, maxLength: 10 },
  ),
  cycle: fc.option(fc.integer({ min: 1, max: 60 }), { nil: null, freq: 12 }),
  cut: fc.constantFrom(...SUN_CUTS),
  size: fc.constantFrom(236, 260, 300, 340, 375, 402, 440, 470),
  mirrored: fc.boolean(),
  scale: fc.constantFrom(1, 1.12, 1.25),
});
type Case = typeof cases extends fc.Arbitrary<infer T> ? T : never;
function build({ stretches, cycle }: Case): SunInput {
  const last = new Map<number, string | null>();
  for (const s of stretches)
    for (let p = s.from; p < s.from + s.length && p <= 604; p++)
      last.set(p, s.kind === 'never' ? null : shiftDay(TODAY, -(s.kind === 'stepped' ? Math.max(0, s.wait - Math.floor((p - s.from) / 5)) : s.wait)));
  return {
    memorized: [...last.keys()],
    last: (p) => last.get(p) ?? null,
    since: () => shiftDay(TODAY, -20),
    today: TODAY,
    cycleDays: cycle,
    comesRound: new Map(),
  };
}
interface Drawn {
  pages: SunPage[];
  days: number;
  frame: SunFrame;
  layout: ReturnType<typeof cutLayout>;
  dial: ReturnType<typeof dialLabels>;
  words: SunLabel[];
  height: number;
}
function draw(c: Case): Drawn {
  const input = build(c);
  const pages = sunPages(input);
  const days = roundDays(pages, input.cycleDays);
  const frame: SunFrame = { size: c.size, ...sunRadii(c.size), mirrored: c.mirrored };
  const layout = cutLayout(pages, c.cut);
  const dial = dialLabels(layout, pages, days, frame, c.scale);
  return { pages, days, frame, layout, dial, words: restLabels(layout, pages, days, frame, dial, c.scale), height: LABEL_SIZE * c.scale };
}
const check = (n: number, body: (d: Drawn, c: Case) => void) =>
  fc.assert(
    fc.property(cases, (c) => body(draw(c), c)),
    { numRuns: runs(n) },
  );
/** How far out the sun is drawn at a place: as drawn, from the cells themselves. */
function reach({ pages, days, frame, layout }: Drawn, turn: number): number {
  const at = turn - Math.floor(turn);
  const cell = layout.cells.find((c) => at >= c.arc.from && at <= c.arc.to);
  const p = cell && pages.find((x) => x.page === cell.page);
  if (!p) return frame.inner;
  if (p.late) return layout.slices.some((s) => s.some((c) => c.page === p.page)) ? frame.inner : frame.inner + (frame.outer - frame.inner) * 0.55;
  return p.state === 'dated' ? frame.inner + (frame.outer - frame.inner) * rayShare(waited(p.wait, days)) : frame.inner + 3;
}
const polar = ({ frame }: Drawn, x: number, y: number) => {
  const c = frame.size / 2;
  return { turn: Math.atan2((x - c) * (frame.mirrored ? -1 : 1), c - y) / (2 * Math.PI), radius: Math.hypot(x - c, y - c) };
};
const apart = (a: number, b: number) => Math.abs(a - b - Math.round(a - b));

describe('[ACT-57] the dial', () => {
  it('each number is clear of every ray whichever way the sun is turned, and of the others', () => {
    check(120, (d) => {
      const bad = d.dial.filter(({ turn, radius, width }) => {
        const { x, y } = sunPoint(d.frame, radius, turn);
        // All round it, as far as it reaches: upright, it lies any way over its ray.
        return Array.from({ length: 24 }, (_, k) => {
          const a = (k * Math.PI) / 12;
          const p = polar(d, x + Math.sin(a) * (width / 2), y - Math.cos(a) * (width / 2));
          return p.radius - reach(d, p.turn);
        }).some((room) => room < -0.5);
      });
      expect(bad).toEqual([]);
      for (let i = 0; i < d.dial.length; i++)
        for (let k = i + 1; k < d.dial.length; k++) {
          expect(apart(d.dial[i].turn, d.dial[k].turn)).toBeGreaterThanOrEqual(22 / 360 - 1e-9);
          const [a, b] = [sunPoint(d.frame, d.dial[i].radius, d.dial[i].turn), sunPoint(d.frame, d.dial[k].radius, d.dial[k].turn)];
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(Math.min(d.dial[i].width, d.dial[k].width));
        }
    });
  });

  it('they are juz it has, in the mushaf’s order, the first by its name, each over its own pages and away from today’s dot', () => {
    check(150, (d) => {
      const juz = d.dial.map((l) => Number(l.key.slice(4)));
      expect(juz).toEqual([...new Set(juz)].sort((a, b) => a - b));
      const has = [...new Set(d.pages.map((p) => getJuzForPage(p.page)))];
      expect(juz.filter((j) => !has.includes(j))).toEqual([]);
      d.dial.forEach((l, i) => expect(l.text).toBe(i === 0 ? `Juz ${juz[0]}` : String(juz[i])));
      expect(d.dial.length).toBeLessThanOrEqual(9);
      const today = todayPage(d.pages);
      if (today != null) {
        const dot = sunPoint(d.frame, d.frame.outer + 11, todayTurn(d.layout, today));
        for (const l of d.dial) {
          const at = sunPoint(d.frame, l.radius, l.turn);
          expect(Math.hypot(at.x - dot.x, at.y - dot.y)).toBeGreaterThan(l.width / 2 + 4);
        }
      }
      for (const l of d.dial) {
        const mine = d.pages.filter((p) => getJuzForPage(p.page) === Number(l.key.slice(4))).map((p) => d.layout.arcs[p.page - 1]);
        expect(l.turn).toBeGreaterThanOrEqual(mine[0].from - 1e-9);
        expect(l.turn).toBeLessThanOrEqual(mine[mine.length - 1].to + 1e-9);
      }
    });
  });
});

describe('[ACT-57] the words on the light', () => {
  it('none over a ray, the middle, today’s dot, the mark, the dial or another, and none outside the box', () => {
    check(200, (d) => {
      const today = todayPage(d.pages);
      const dot = today == null ? null : sunPoint(d.frame, d.frame.outer + 11, todayTurn(d.layout, today));
      const others = [...d.dial.map((l) => ({ ...sunPoint(d.frame, l.radius, l.turn), width: l.width, key: l.key })), ...d.words];
      for (const w of d.words) {
        const [l, r, t, b] = [w.x - w.width / 2, w.x + w.width / 2, w.y - d.height / 2, w.y + d.height / 2];
        expect(Math.min(l, t)).toBeGreaterThanOrEqual(0);
        expect(Math.max(r, b)).toBeLessThanOrEqual(d.frame.size);
        for (let x = l; x <= r + 0.1; x += w.width / 12)
          for (const y of [t, w.y, b]) {
            const p = polar(d, x, y);
            if (p.radius < reach(d, p.turn) - 0.5) throw new Error(`${w.key} is over a ray at ${p.turn}`);
            if (p.radius < d.frame.inner + 7) throw new Error(`${w.key} is on the middle’s edge`);
          }
        // Today's dot and the mark, each with a little room.
        const far = (x: number, y: number) => Math.hypot(Math.max(0, l - x, x - r), Math.max(0, t - y, y - b));
        if (dot) expect(far(dot.x, dot.y)).toBeGreaterThan(5);
        for (let y = 12; y <= 24; y += 2) expect(far(d.frame.size / 2, d.frame.size / 2 + d.frame.outer + y * (d.frame.size >= 400 ? 1 : 0.67))).toBeGreaterThan(2);
        for (const o of others)
          if (o.key !== w.key) expect(Math.abs(o.x - w.x) >= (o.width + w.width) / 2 - 0.01 || Math.abs(o.y - w.y) >= d.height - 0.01).toBe(true);
      }
    });
  });

  it('each says what is true: today’s by a dot of today, the longest wait there is, late in the widest slice, not yet where a fifth isn’t', () => {
    check(200, (d) => {
      const word = (key: string) => d.words.find((w) => w.key === key);
      const dated = d.pages.filter((p) => p.state === 'dated' && !p.late);
      const most = Math.max(...dated.map((p) => p.wait));
      const today = todayPage(d.pages);
      const w = word('today');
      if (w) {
        const dot = sunPoint(d.frame, d.frame.outer + 11, todayTurn(d.layout, today!));
        expect(d.pages.find((p) => p.page === today)!.wait).toBe(0);
        expect(Math.hypot(w.x - dot.x, w.y - dot.y)).toBeLessThan(60);
      }
      const ago = word('oldest');
      if (ago) {
        expect(ago.text).toBe(most === 1 ? '1 day ago' : `${most} days ago`);
        // By a ray of that day, not over another's.
        const at = polar(d, ago.x, ago.y).turn;
        const near = Math.min(
          ...d.layout.cells
            .filter((c) => d.pages.some((p) => p.page === c.page && p.wait === most && !p.late && p.state === 'dated'))
            .map((c) =>
              Math.min(apart(at, c.arc.from), apart(at, c.arc.to), at - Math.floor(at) >= c.arc.from && at - Math.floor(at) <= c.arc.to ? 0 : 1),
            ),
        );
        expect(near).toBeLessThan(0.06);
      }
      const late = word('late');
      if (late) {
        const widths = d.layout.slices.map((s) => s[s.length - 1].arc.to - s[0].arc.from);
        const widest = d.layout.slices[widths.indexOf(Math.max(...widths))];
        const at = polar(d, late.x, late.y).turn;
        expect(apart(at, (widest[0].arc.from + widest[widest.length - 1].arc.to) / 2)).toBeLessThan(0.02);
      } else if (d.layout.slices.length === 0) expect(late).toBeUndefined();
      const fresh = d.pages.filter((p) => p.state !== 'dated' && !p.late);
      if (word('notYet')) expect(fresh.length).toBeGreaterThanOrEqual(0.2 * d.pages.length);
      expect(d.words.length).toBeLessThanOrEqual(4);
    });
  });

  it.each([236, 300, 440])('today’s dot at 6 o’clock: its word is beside the mark, not over it (%s pt)', (size) => {
    for (const mirrored of [false, true])
      for (let last = 290; last <= 312; last++) {
        const pages = sunPages({ memorized: Array.from({ length: 604 }, (_, i) => i + 1), last: (p) => shiftDay(TODAY, p > last - 20 && p <= last ? 0 : -2), since: () => null, today: TODAY, cycleDays: 30, comesRound: new Map() });
        const frame: SunFrame = { size, ...sunRadii(size), mirrored };
        const layout = cutLayout(pages, 'juz');
        const words = restLabels(layout, pages, 30, frame, [], 1);
        const w = words.find((x) => x.key === 'today');
        if (!w) continue;
        const bottom = size / 2 + frame.outer;
        for (let y = 12; y <= 24; y += 1) {
          const at = bottom + y * (size >= 400 ? 1 : 0.67);
          expect(Math.abs(w.x - size / 2) >= w.width / 2 + 1 || Math.abs(w.y - at) >= LABEL_SIZE / 2).toBe(true);
        }
      }
  });

  it('nothing memorized: no words and no dial', () => {
    const frame: SunFrame = { size: 440, ...sunRadii(440), mirrored: false };
    const layout = cutLayout([], 'juz');
    const dial = dialLabels(layout, [], 1, frame, 1);
    expect([dial, restLabels(layout, [], 1, frame, dial, 1)]).toEqual([[], []]);
  });
});

describe('[ACT-54] Page is for a few', () => {
  it('40 pages are each 24 points wide at the rim of a Pro Max, and 41 may not be', () => {
    const pages = sunPages({
      memorized: Array.from({ length: FEW_PAGES }, (_, i) => 1 + i),
      last: () => TODAY,
      since: () => null,
      today: TODAY,
      cycleDays: 2,
      comesRound: new Map(),
    });
    const { outer } = sunRadii(440);
    const { arcs } = cutLayout(pages, 'page');
    expect((arcs[0].to - arcs[0].from) * 2 * Math.PI * outer).toBeGreaterThanOrEqual(23.9);
    expect([0, 1, 40, 41].map(pageCutOffered)).toEqual([false, true, true, false]);
  });
});

describe('[ACT-57] the middle', () => {
  it('a slice cuts its rim by a notch of 11 degrees at the slice’s middle, however wide it is', () => {
    const pages = sunPages({
      memorized: Array.from({ length: 604 }, (_, i) => i + 1),
      last: (p) => shiftDay(TODAY, p > 100 && p <= 300 ? -60 : -1),
      since: () => null,
      today: TODAY,
      cycleDays: 30,
      comesRound: new Map(),
    });
    const frame: SunFrame = { size: 440, ...sunRadii(440), mirrored: false };
    for (const cut of SUN_CUTS) {
      const d = sunDrawing(pages, 30, frame, cut);
      const [run] = d.layout.slices;
      const whole = [run[0].arc.from, run[run.length - 1].arc.to];
      expect(whole[1] - whole[0]).toBeGreaterThan(0.2);
      const [x, y] = d.slices.slice(1).split('L')[0].split(' ').map(Number);
      const from = Math.atan2(x - 220, 220 - y) / (2 * Math.PI);
      expect(apart(from, (whole[0] + whole[1]) / 2 - SLICE_TURN / 2)).toBeLessThan(1e-3);
    }
  });
});
