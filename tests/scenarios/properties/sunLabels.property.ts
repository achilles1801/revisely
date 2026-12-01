// The few words on the sun (lib/sunLabels; ACT-57), for any memorized pages, plan and history, at every size, cut, text size and in both
// directions: none over a ray, a dot, the mark, the middle or another label, none outside the box; the dial's numbers clear whichever
// way the sun is turned; and each says what is true where it stands.
import fc from 'fast-check';
import { getJuzForPage } from '../../../src/lib/quranData';
import { shiftDay } from '../../../src/lib/dayKeys';
import { cutLayout, FEW_PAGES, pageCutOffered, SUN_CUTS } from '../../../src/lib/sunCut';
import { sunDrawing } from '../../../src/lib/sunDrawing';
import { dialFits, dialLabels, dialRadius, LABEL_SIZE, restLabels, type DialLabel, type SunLabel } from '../../../src/lib/sunLabels';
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
/** A case as someone can have it: Page is offered for 40 pages or fewer (ACT-54), so with more it is cut by juz. */
function draw(c: Case): Drawn {
  const input = build(c);
  const pages = sunPages(input);
  const cut = c.cut === 'page' && !pageCutOffered(pages.length) ? 'juz' : c.cut;
  const days = roundDays(pages, input.cycleDays);
  const frame: SunFrame = { size: c.size, ...sunRadii(c.size), mirrored: c.mirrored };
  const layout = cutLayout(pages, cut);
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
  /** Where a number is with the sun turned so far, and its box. */
  const placed = (d: Drawn, l: DialLabel, turned: number) => {
    const { x, y } = sunPoint(d.frame, dialRadius(l, turned), l.turn + turned);
    return { x, y, l: x - l.width / 2, r: x + l.width / 2, t: y - l.height / 2, b: y + l.height / 2 };
  };
  const TURNED = Array.from({ length: 25 }, (_, k) => k / 25);

  it('each number is clear of every ray whichever way the sun is turned, of today’s dot and of the others', () => {
    check(120, (d) => {
      const today = todayPage(d.pages);
      for (const turned of TURNED) {
        const boxes = d.dial.map((l) => placed(d, l, turned));
        const dot = today == null ? null : sunPoint(d.frame, d.frame.outer + 11, todayTurn(d.layout, today) + turned);
        boxes.forEach((box, i) => {
          // All round it, upright as it stays: every ray it could be over.
          for (let k = 0; k <= 8; k++)
            for (const [x, y] of [
              [box.l + (d.dial[i].width * k) / 8, box.t],
              [box.l + (d.dial[i].width * k) / 8, box.b],
              [k < 4 ? box.l : box.r, box.t + (d.dial[i].height * (k % 4)) / 3],
            ]) {
              const at = polar(d, x, y);
              const room = at.radius - reach(d, at.turn - turned);
              if (room < 3) throw new Error(`${d.dial[i].text} is ${room} from a ray, turned ${turned}`);
            }
          if (dot) expect(Math.hypot(Math.max(0, box.l - dot.x, dot.x - box.r), Math.max(0, box.t - dot.y, dot.y - box.b))).toBeGreaterThan(5);
          for (let k = i + 1; k < boxes.length; k++) {
            const o = boxes[k];
            expect(box.r < o.l + 0.01 || o.r < box.l + 0.01 || box.b < o.t + 0.01 || o.b < box.t + 0.01).toBe(true);
          }
          // Where it would leave the box it isn't there (dialFits).
          expect(dialFits(d.dial[i], d.frame.size, turned)).toBe(
            Math.min(box.l, box.t) >= 2 - 1e-9 && Math.max(box.r, box.b) <= d.frame.size - 2 + 1e-9,
          );
        });
      }
      for (let i = 0; i < d.dial.length; i++)
        for (let k = i + 1; k < d.dial.length; k++) expect(apart(d.dial[i].turn, d.dial[k].turn)).toBeGreaterThanOrEqual(22 / 360 - 1e-9);
    });
  });

  it('two that are apart at rest but would meet on the way round: only the first is there', () => {
    // [first page, how many, waited] of real cases in a small box, at the largest text; null: not revised yet.
    const cases: [number, (readonly [number, number, number | null])[]][] = [
      [59, [[431, 1, 29], [450, 6, 39], [161, 374, null]]],
      [32, [[551, 38, null], [478, 127, null], [489, 116, null]]],
      [25, [[404, 197, 57], [578, 27, 9], [586, 19, 24], [273, 59, null]]],
    ];
    for (const [cycleDays, stretches] of cases) {
      const last = new Map<number, string | null>();
      for (const [from, count, wait] of stretches) for (let p = from; p < from + count; p++) last.set(p, wait == null ? null : shiftDay(TODAY, -wait));
      const pages = sunPages({ memorized: [...last.keys()], last: (p) => last.get(p) ?? null, since: () => shiftDay(TODAY, -20), today: TODAY, cycleDays, comesRound: new Map() });
      const frame: SunFrame = { size: 236, ...sunRadii(236), mirrored: false };
      const layout = cutLayout(pages, 'surah');
      const dial = dialLabels(layout, pages, roundDays(pages, cycleDays), frame, 1.25);
      expect(dial.length).toBeGreaterThan(1);
      for (let turned = 0; turned < 1; turned += 1 / 48)
        for (let i = 0; i < dial.length; i++)
          for (let k = i + 1; k < dial.length; k++) {
            const [p, q] = [dial[i], dial[k]].map((l) => sunPoint(frame, dialRadius(l, turned), l.turn + turned));
            const apartBy = Math.max(Math.abs(p.x - q.x) - (dial[i].width + dial[k].width) / 2, Math.abs(p.y - q.y) - (dial[i].height + dial[k].height) / 2);
            if (apartBy < 0) throw new Error(`${dial[i].text} and ${dial[k].text} meet, turned ${turned}`);
          }
    }
  });

  it('each is by a ray of its own: over them, or a little to their side, however few there are', () => {
    check(200, (d) => {
      for (const l of d.dial) {
        const mine = d.pages.filter((p) => getJuzForPage(p.page) === Number(l.key.slice(4))).map((p) => d.layout.arcs[p.page - 1]);
        expect(Math.min(...mine.map((a) => apart((a.from + a.to) / 2, l.turn)))).toBeLessThanOrEqual(32 / 360 + 1e-9);
      }
    });
  });

  it.each([1, 2, 3])('%s page(s) memorized: the number is by its ray, in the box and away from the mark', (count) => {
    for (const size of [300, 375, 411, 440])
      for (const from of [1, 300, 582]) {
        const pages = sunPages({
          memorized: Array.from({ length: count }, (_, i) => from + i),
          last: () => TODAY,
          since: () => null,
          today: TODAY,
          cycleDays: count,
          comesRound: new Map(),
        });
        const frame: SunFrame = { size, ...sunRadii(size), mirrored: false };
        const layout = cutLayout(pages, 'page');
        const [l] = dialLabels(layout, pages, count, frame, 1);
        const mids = pages.map((p) => (layout.arcs[p.page - 1].from + layout.arcs[p.page - 1].to) / 2);
        expect(Math.min(...mids.map((m) => apart(m, l.turn)))).toBeLessThanOrEqual(32 / 360 + 1e-9);
        if (!dialFits(l, size, 0)) throw new Error(`${l.text} doesn't fit: ${JSON.stringify({ l, size, from, count, mids })}`);
        expect(apart(l.turn, 0.5)).toBeGreaterThan(9 / 360);
      }
  });

  it('one juz: the number is by the first page it can be, wherever today’s dot is', () => {
    const frame: SunFrame = { size: 440, ...sunRadii(440), mirrored: false };
    for (let today = 582; today <= 601; today++) {
      const memorized = Array.from({ length: 20 }, (_, i) => 582 + i);
      const pages = sunPages({ memorized, last: (p) => shiftDay(TODAY, p === today ? 0 : -2), since: () => null, today: TODAY, cycleDays: 10, comesRound: new Map() });
      const layout = cutLayout(pages, 'page');
      const [l] = dialLabels(layout, pages, 10, frame, 1);
      const at = pages.findIndex((p) => apart((layout.arcs[p.page - 1].from + layout.arcs[p.page - 1].to) / 2, l.turn) < 1e-9);
      expect(at).toBeGreaterThanOrEqual(0);
      expect(at).toBeLessThanOrEqual(5);
    }
  });

  it('they are juz it has, in the mushaf’s order, the first by its name, each over its own pages', () => {
    check(150, (d) => {
      const juz = d.dial.map((l) => Number(l.key.slice(4)));
      expect(juz).toEqual([...new Set(juz)].sort((a, b) => a - b));
      const has = [...new Set(d.pages.map((p) => getJuzForPage(p.page)))];
      expect(juz.filter((j) => !has.includes(j))).toEqual([]);
      d.dial.forEach((l, i) => expect(l.text).toBe(i === 0 ? `Juz ${juz[0]}` : String(juz[i])));
      expect(d.dial.length).toBeLessThanOrEqual(9);
      for (const l of d.dial) {
        const mine = d.pages.filter((p) => getJuzForPage(p.page) === Number(l.key.slice(4))).map((p) => d.layout.arcs[p.page - 1]);
        expect(l.turn).toBeGreaterThanOrEqual(mine[0].from - 1e-9);
        expect(l.turn).toBeLessThanOrEqual(mine[mine.length - 1].to + 1e-9);
      }
    });
  });
});

describe('[ACT-57] the words on the light', () => {
  /** The furthest a word is under a ray anywhere in it, a point and less apart: a ray can be as thin as half a point. */
  const under = (d: Drawn, w: SunLabel): number => {
    let most = -Infinity;
    for (let k = 0; k <= 96; k++)
      for (let n = 0; n <= 16; n++) {
        const p = polar(d, w.x - w.width / 2 + (w.width * k) / 96, w.y - d.height / 2 + (d.height * n) / 16);
        most = Math.max(most, reach(d, p.turn) - p.radius);
      }
    return most;
  };

  it('none over a ray as thin as half a point, alone between two gaps (seed -1320579348, CI, Dec 1 2026)', () => {
    const bad: string[] = [];
    for (const cut of ['juz', 'surah'] as const)
      for (const size of [236, 300, 375, 402, 440] as const)
        for (const scale of [1, 1.12, 1.25] as const)
          for (const lone of [25, 5, 45, 65, 85, 105]) {
            const c: Case = { stretches: [{ from: lone, length: 1, wait: 0, kind: 'same' }, { from: 125, length: 478, wait: 0, kind: 'same' }], cycle: null, cut, size, mirrored: lone % 2 === 0, scale };
            const d = draw(c);
            for (const w of d.words) if (under(d, w) > 0.5) bad.push(`${w.key} over ${lone} by ${under(d, w).toFixed(1)}, ${cut} ${size} ${scale}`);
          }
    expect(bad).toEqual([]);
  });

  it('none over a ray, looked at all over it, for any account', () => {
    check(150, (d) => {
      for (const w of d.words) if (under(d, w) > 0.5) throw new Error(`${w.key} is over a ray by ${under(d, w)}`);
    });
  });

  it('none over a ray, the middle, today’s dot, the mark, the dial or another, and none outside the box', () => {
    check(200, (d) => {
      const today = todayPage(d.pages);
      const dot = today == null ? null : sunPoint(d.frame, d.frame.outer + 11, todayTurn(d.layout, today));
      const others = [...d.dial.map((l) => ({ ...sunPoint(d.frame, dialRadius(l, 0), l.turn), width: l.width, key: l.key })), ...d.words];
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
        // When the latest was.
        const { wait } = d.pages.find((p) => p.page === today)!;
        expect(w.text).toBe(wait === 0 ? 'Today' : wait === 1 ? '1 day ago' : `${wait} days ago`);
        expect(wait).toBe(Math.min(...d.pages.filter((p) => p.state === 'dated').map((p) => p.wait)));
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

  it.each([[0, 'Today'], [1, '1 day ago'], [4, '4 days ago']] as const)('the latest day’s dot says when that was: %s', (wait, text) => {
    for (const size of [300, 375, 440]) {
      const pages = sunPages({
        memorized: Array.from({ length: 604 }, (_, i) => i + 1),
        last: (p) => shiftDay(TODAY, -(wait + Math.floor((604 - p) / 30))),
        since: () => null,
        today: TODAY,
        cycleDays: 30,
        comesRound: new Map(),
      });
      const frame: SunFrame = { size, ...sunRadii(size), mirrored: false };
      const layout = cutLayout(pages, 'juz');
      const words = restLabels(layout, pages, 30, frame, dialLabels(layout, pages, 30, frame, 1), 1);
      expect(words.find((w) => w.key === 'today')?.text).toBe(text);
    }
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
