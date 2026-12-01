// The sun's paths (lib/sunView says where everything is): all of them for one box, in one place, so QuranSun only draws them and
// a test or a board can draw the same thing. Pure.
//
// What is drawn (BUILD.md's table, ~/Documents/revisely-today-mocks/gaps-nov30-4): a path of rays a juz, not a path a ray; the
// light round them as the petals' shapes with wider, fainter edges (a phone has no blur to spare); a late part as a slice in the
// page's ground; and for the opening the petals' ends, so the cover over them can open without the rays being drawn again.

import { getJuzForPage } from './quranData';
import {
  DAY_GAP_TURN,
  dotPath,
  DOTS_FROM,
  ghostPath,
  lineRays,
  lineWidth,
  petalRays,
  rayPath,
  rayShare,
  SLICE_TURN,
  slicePath,
  spoke,
  sunPoint,
  todayPage,
  todayTurn,
  waited,
  SUN_PAGES,
  wedge,
  type Arc,
  type Ray,
  type SunFrame,
  type SunPage,
} from './sunView';
import { cutLayout, type Cell, type CutLayout, type SunCut } from './sunCut';
import { mixColors, type SunTokens } from '../theme/v2';

/** One petal's end, for the opening: its part of the circle and how far out from the rim it goes. */
export interface PetalEnd {
  from: number;
  to: number;
  length: number;
}

export interface SunDrawing {
  layout: CutLayout;
  /** Few enough pages that each ray is a line with round ends. */
  lines: boolean;
  /** Those lines are drawn as shapes (Juz and Surah: not all of one width). */
  shapes: boolean;
  lineWidth: number;
  /** The rays, a path a juz; null for a juz with none. */
  rays: { juz: number; d: string }[];
  /** The petals' whole shapes, for the light round them (the rays themselves, when they are lines). */
  petals: string;
  /** Over half late: where the rays were. */
  ghosts: string;
  /** Pages not revised yet. */
  fresh: string;
  /** Pages not memorized. */
  rest: string;
  /** The slices through the middle's rim. */
  slices: string;
  /** Today's place, and how far the light round its dot goes: as far as the box, whichever way the sun is turned, and no further. */
  bead: { x: number; y: number; halo: number } | null;
  ends: PetalEnd[];
}

/**
 * The light round the petals: their shapes' edges, wider and fainter, as the board's light falls off outside a petal (measured on
 * it every 2.5 pt: 41, 27, 20, 13, 7, 1 of 255). Twenty copies: ten showed as rings.
 */
const FALLS = [41, 27, 20, 13, 7, 1, 0];
const GLOW_COPIES = 20;
const GLOW_OUT = 14;
/** How bright the light is, `d` pt outside a petal. 41 of 255 is this much of the copies' paint. */
const light = (d: number): number => {
  const k = Math.min(FALLS.length - 2, Math.floor(d / 2.5));
  return ((FALLS[k] + (FALLS[k + 1] - FALLS[k]) * Math.min(1, d / 2.5 - k)) / 41) * 0.1735;
};
export const GLOW_EDGES: readonly { width: number; light: number }[] = Array.from({ length: GLOW_COPIES }, (_, i) => {
  const step = GLOW_OUT / GLOW_COPIES;
  const out = GLOW_OUT - i * step;
  return { width: 2 * out, light: light(out - step) };
});
/**
 * A copy's colours: the rays' light as it looks on the ground, not let through it. Twenty faint copies over each other are each rounded
 * to whole 255ths, and the green was lost where the light is darkest: between petals it stood in olive and purple blocks with hard
 * edges, on both platforms (Dec 1 2026). Each copy covers the one outside it, so it is rounded once.
 */
export const glowStops = (tokens: Pick<SunTokens, 'in' | 'mid' | 'hot' | 'tip'>, ground: string, share: number) => ({
  in: mixColors(ground, tokens.in, share),
  mid: mixColors(ground, tokens.mid, share),
  hot: mixColors(ground, tokens.hot, share),
  tip: mixColors(ground, tokens.tip, share),
});
export const GLOW_FILL = 0.3;
/** The light's colours come this much further out than the rays': outside a tip it is the tip's neighbours', not its white. */
export const GLOW_REACH = 22;
export const GLOW_FULL = 0.55;

/** Today's dot is this far past the longest ray, and its light goes this far round it. In a box under 375 pt that was cut off flat. */
const BEAD_OUT = 11;
const BEAD_HALO = 19;

const n2 = (n: number) => Math.round(n * 100) / 100;

/** The outline of rays with no gap but a day's between them: out, along their tips (so petals' corners stay round), and back. */
function outline(frame: SunFrame, rays: readonly Ray[]): string {
  const point = (r: number, turn: number) => {
    const { x, y } = sunPoint(frame, r, turn);
    return `${n2(x)} ${n2(y)}`;
  };
  const from = rays[0].arc.from;
  const to = rays[rays.length - 1].arc.to;
  let d = `M${point(frame.inner, from)}`;
  for (const { arc, length } of rays) d += `L${point(frame.inner + length, (arc.from + arc.to) / 2)}`;
  d += `L${point(frame.inner, to)}`;
  return `${d}A${n2(frame.inner)} ${n2(frame.inner)} 0 ${to - from > 0.5 ? 1 : 0} ${frame.mirrored ? 1 : 0} ${point(frame.inner, from)}Z`;
}

/** A line with round ends, as a shape: the cell's own width. */
function capsule(frame: SunFrame, from: number, to: number, arc: Arc, width: number): string {
  const mid = (arc.from + arc.to) / 2;
  const a = mid * 2 * Math.PI;
  const r = width / 2;
  const sg = frame.mirrored ? -1 : 1;
  // Across the line, half its width.
  const [dx, dy] = [r * Math.cos(a) * sg, r * Math.sin(a)];
  const [i, o] = [sunPoint(frame, from, mid), sunPoint(frame, to, mid)];
  const p = (x: number, y: number) => `${n2(x)} ${n2(y)}`;
  const turn = frame.mirrored ? 0 : 1;
  return `M${p(i.x - dx, i.y - dy)}L${p(o.x - dx, o.y - dy)}A${n2(r)} ${n2(r)} 0 0 ${turn} ${p(o.x + dx, o.y + dy)}L${p(i.x + dx, i.y + dy)}A${n2(r)} ${n2(r)} 0 0 ${turn} ${p(i.x - dx, i.y - dy)}Z`;
}

/** A wide ray alone in its petal: a wedge whose own outer corners are round. */
function softWedge(frame: SunFrame, from: number, to: number, arc: Arc): string {
  const span = arc.to - arc.from;
  const [a, b] = [arc.from + span * 0.12, arc.to - span * 0.12];
  const corner = Math.min(5, (b - a) * Math.PI * to * 0.9, (to - from) * 0.5);
  const k = corner / (to * 2 * Math.PI);
  const p = (r: number, turn: number) => {
    const { x, y } = sunPoint(frame, r, turn);
    return `${n2(x)} ${n2(y)}`;
  };
  return `M${p(from, a)}L${p(to - corner, a)}Q${p(to, a)} ${p(to, a + k)}L${p(to, b - k)}Q${p(to, b)} ${p(to - corner, b)}L${p(from, b)}Z`;
}

/** The narrowest ray, at the rim, whose tip is worth rounding by itself. */
const SOFT_FROM = 2.6;
const widthOf = (arc: Arc, inner: number) => (arc.to - arc.from) * 2 * Math.PI * inner;

/** A cell's ray, from one radius to another. `alone`: its petal has no other. */
function cellPath(frame: SunFrame, from: number, to: number, arc: Arc, lines: boolean, alone: boolean): string {
  if (lines) return capsule(frame, from, to, arc, Math.min(widthOf(arc, frame.inner) * 0.6, 6));
  return alone && widthOf(arc, frame.inner) > SOFT_FROM ? softWedge(frame, from, to, arc) : wedge(frame, from, to, arc);
}

type CellRay = Cell & { length: number; alone: boolean };
/** Every cell with a ray, in order. */
export function cellRays(layout: CutLayout, days: number, frame: SunFrame, lines: boolean): CellRay[] {
  return layout.runs
    .filter((run) => !run.of.late && run.of.state === 'dated')
    .flatMap((run) => petalRays(run.of.wait, run.cells, days, frame, lines).map((r) => ({ ...r, alone: run.cells.length === 1 })));
}

const spanOf = (cells: readonly Cell[]): Arc => ({ from: cells[0].arc.from, to: cells[cells.length - 1].arc.to });
/**
 * Where a slice goes through the middle's rim: 11 degrees of it at its middle, however wide it is. Cut all along a wide one, the disc
 * looked bitten and not like something a slice was taken out of.
 */
const cutArc = (cells: readonly Cell[], cap: number): Arc => {
  const whole = spanOf(cells);
  const mid = (whole.from + whole.to) / 2;
  const from = Math.max(whole.from, mid - SLICE_TURN / 2);
  const to = Math.min(whole.to, mid + SLICE_TURN / 2);
  return { from: from < cap ? from - cap : from, to: to > 1 - cap ? to + cap : to };
};

export function sunDrawing(pages: readonly SunPage[], days: number, frame: SunFrame, cut: SunCut = 'page'): SunDrawing {
  const layout = cutLayout(pages, cut);
  const lines = lineRays(layout);
  const shapes = lines && cut !== 'page';
  const rays = cellRays(layout, days, frame, lines);
  const byJuz = new Map<number, string>();
  for (const ray of rays) {
    const juz = getJuzForPage(ray.page);
    const d = cut === 'page' ? rayPath(frame, ray, lines) : cellPath(frame, frame.inner, frame.inner + ray.length, ray.arc, lines, ray.alone);
    byJuz.set(juz, (byJuz.get(juz) ?? '') + d);
  }
  const ends: PetalEnd[] = layout.runs
    .filter((run) => !run.of.late && run.of.state === 'dated')
    .map((run) => ({
      ...spanOf(run.cells),
      length: (frame.outer - frame.inner) * rayShare(waited(run.of.wait, days)),
    }));
  let petals = '';
  if (lines) for (const { arc, length } of rays) petals += spoke(frame, frame.inner, frame.inner + length, arc);
  else {
    let block: Ray[] = [];
    const close = () => {
      if (block.length > 0) petals += outline(frame, block);
      block = [];
    };
    for (const ray of rays) {
      if (block.length > 0 && ray.arc.from - block[block.length - 1].arc.to > 2 * DAY_GAP_TURN) close();
      block.push(ray);
    }
    close();
  }
  const sliced = new Set(layout.slices.flat());
  const of = new Map(pages.map((p) => [p.page, p]));
  const fresh = pages.filter((p) => p.state !== 'dated' && !p.late);
  const dot = Math.max(0.8, Math.min(2.2, layout.per * 2 * Math.PI * frame.inner * 0.3));
  const mid = (page: number) => (layout.arcs[page - 1].from + layout.arcs[page - 1].to) / 2;
  let rest = '';
  for (let p = 5; p <= SUN_PAGES; p += 5) if (!of.has(p)) rest += dotPath(frame, frame.inner + 2, mid(p), 0.75);
  const today = todayPage(pages);
  return {
    layout,
    lines,
    shapes,
    lineWidth: lineWidth(layout, frame.inner),
    rays: [...byJuz].map(([juz, d]) => ({ juz, d })),
    petals,
    ghosts: layout.cells
      .filter((c) => of.get(c.page)?.late && !sliced.has(c))
      .map((c) => ghostPath(frame, c.arc))
      .join(''),
    fresh: fresh.length < DOTS_FROM * pages.length ? '' : fresh.map((p) => dotPath(frame, frame.inner + 3, mid(p.page), dot)).join(''),
    rest,
    slices: layout.slices.map((run) => slicePath(frame, cutArc(run, 1.8 / (2 * Math.PI * (frame.inner - 7))))).join(''),
    bead: today == null ? null : { ...sunPoint(frame, frame.outer + BEAD_OUT, todayTurn(layout, today)), halo: Math.min(BEAD_HALO, frame.size / 2 - frame.outer - BEAD_OUT) },
    ends,
  };
}

// ── What is lit ──────────────────────────────────────────────────────────

/** What is lit is this wide at least, its rays with it, so the thinnest surah is found at once. */
export const LIT_LEAST = 4 / 360;
/** Its full length behind it, in ink, at this strength; more for a late one, which has little else. */
export const LIT_BEHIND = 0.16;
export const LIT_LATE = 0.32;

/** Beside a wide ray alone (a small account's) it goes no further than this on each side: a page that is most of the circle isn't all lit. */
export const LIT_BESIDE = 5.5 / 360;

/** Each memorized unit, lit: its full length behind it (where it is, however thin or short, and how far it has gone down), and its rays. */
export interface UnitLit {
  behind: string;
  rays: string;
  late: boolean;
}

/** A part of the circle with round outer corners. */
function behind(frame: SunFrame, from: number, to: number, arc: Arc): string {
  const c = Math.min(4, ((arc.to - arc.from) * 2 * Math.PI * to) / 2);
  const k = c / (to * 2 * Math.PI);
  const p = (r: number, turn: number) => {
    const { x, y } = sunPoint(frame, r, turn);
    return `${n2(x)} ${n2(y)}`;
  };
  const round = (r: number, a: number, b: number) =>
    `A${n2(r)} ${n2(r)} 0 ${Math.abs(b - a) > 0.5 ? 1 : 0} ${b > a !== frame.mirrored ? 1 : 0} ${p(r, b)}`;
  return `M${p(from, arc.from)}L${p(to - c, arc.from)}Q${p(to, arc.from)} ${p(to, arc.from + k)}${round(to, arc.from + k, arc.to - k)}Q${p(to, arc.to)} ${p(to - c, arc.to)}L${p(from, arc.to)}${round(from, arc.to, arc.from)}Z`;
}

/** `still`: Reduce Motion, so its rays don't grow. */
export function unitsLit(days: number, frame: SunFrame, drawing: Pick<SunDrawing, 'layout' | 'lines'>, still = false): UnitLit[] {
  const { layout, lines } = drawing;
  const rays = new Map<number, CellRay[]>();
  for (const r of cellRays(layout, days, frame, lines)) rays.set(r.unit, [...(rays.get(r.unit) ?? []), r]);
  const [near, far] = still ? [0, 0] : [4, 8];
  return layout.units.map(({ unit, cells, late }) => {
    const middle = (a: Arc) => (a.from + a.to) / 2;
    const [first, last] = [cells[0].arc, cells[cells.length - 1].arc];
    const arc = { from: Math.max(first.from, middle(first) - LIT_BESIDE), to: Math.min(last.to, middle(last) + LIT_BESIDE) };
    const mid = middle(arc);
    const wide = Math.max(1, LIT_LEAST / (arc.to - arc.from));
    const widen = (a: Arc): Arc => ({ from: mid + (a.from - mid) * wide, to: mid + (a.to - mid) * wide });
    return {
      behind: behind(frame, frame.inner + 4, frame.outer + 8, widen(arc)),
      rays: (rays.get(unit) ?? [])
        .map((r) => cellPath(frame, frame.inner + near, frame.inner + r.length + far, widen(r.arc), lines, r.alone))
        .join(''),
      late,
    };
  });
}

/** How far a ray at a place in the circle has opened at `t` (0 … 1): the first pages lead, the last follow. */
export function opened(t: number, turn: number): number {
  'worklet';
  const r = Math.max(0, Math.min(1, t * 1.5 - turn * 0.5));
  return 1 - (1 - r) * (1 - r) * (1 - r);
}

/**
 * The opening's cover: the whole box with a hole as far out as each petal has opened (filled even-odd). Its points run round the
 * circle once, two a petal, so it is cheap to draw again every frame where the rays wouldn't be.
 */
export function coverPath(t: number, ends: readonly PetalEnd[], size: number, inner: number, mirrored: boolean): string {
  'worklet';
  const c = size / 2;
  const sg = mirrored ? -1 : 1;
  const rim = inner + 4;
  let d = `M0 0H${size}V${size}H0Z`;
  let first = true;
  const to = (radius: number, turn: number) => {
    const a = turn * 2 * Math.PI;
    d += `${first ? 'M' : 'L'}${Math.round((c + sg * radius * Math.sin(a)) * 10) / 10} ${Math.round((c - radius * Math.cos(a)) * 10) / 10}`;
    first = false;
  };
  // Along the rim where there are no rays, a point every 5 degrees.
  const along = (from: number, until: number) => {
    for (let turn = from; turn < until; turn += 1 / 72) to(rim, turn);
  };
  let at = 0;
  for (let i = 0; i < ends.length; i++) {
    const { from, to: until, length } = ends[i];
    along(at, from);
    to(rim, from);
    // A wide petal needs more than its two corners to stay round.
    const steps = Math.max(1, Math.ceil((until - from) * 72));
    for (let k = 0; k <= steps; k++) {
      const turn = from + ((until - from) * k) / steps;
      to(inner + length * opened(t, turn), turn);
    }
    to(rim, until);
    at = until;
  }
  along(at, 1);
  return d + 'Z';
}
