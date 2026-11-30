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
  rayPath,
  rayShare,
  sliceArc,
  slicePath,
  spoke,
  sunLayout,
  sunPoint,
  sunRays,
  surahsOn,
  todayPage,
  todayTurn,
  waited,
  SUN_PAGES,
  type Ray,
  type SunFrame,
  type SunLayout,
  type SunPage,
} from './sunView';

/** One petal's end, for the opening: its part of the circle and how far out from the rim it goes. */
export interface PetalEnd {
  from: number;
  to: number;
  length: number;
}

export interface SunDrawing {
  layout: SunLayout;
  /** Few enough pages that each ray is a line with round ends. */
  lines: boolean;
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
  /** Today's place. */
  bead: { x: number; y: number } | null;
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
export const GLOW_EDGES: readonly { width: number; opacity: number }[] = Array.from({ length: GLOW_COPIES }, (_, i) => {
  const step = GLOW_OUT / GLOW_COPIES;
  const out = GLOW_OUT - i * step;
  // Copy by copy the light adds up to light(d): each is the rise from the one outside it.
  return { width: 2 * out, opacity: light(out - step) - light(out) };
});
export const GLOW_FILL = 0.3;
/** The light's colours come this much further out than the rays': outside a tip it is the tip's neighbours', not its white. */
export const GLOW_REACH = 22;
export const GLOW_FULL = 0.55;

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

export function sunDrawing(pages: readonly SunPage[], days: number, frame: SunFrame): SunDrawing {
  const layout = sunLayout(pages);
  const lines = lineRays(layout);
  const rays = sunRays(pages, layout, days, frame);
  const byJuz = new Map<number, string>();
  for (const ray of rays) {
    const juz = getJuzForPage(ray.page);
    byJuz.set(juz, (byJuz.get(juz) ?? '') + rayPath(frame, ray, lines));
  }
  const ends: PetalEnd[] = [];
  for (const run of layout.runs) {
    const arc = sliceArc(layout, [run[0].page, run[run.length - 1].page]);
    if (run[0].late || run[0].state !== 'dated') continue;
    const length = (frame.outer - frame.inner) * rayShare(waited(run[0].wait, days));
    ends.push({ ...arc, length });
  }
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
  const cut = new Set(layout.slices.flat());
  const fresh = pages.filter((p) => p.state !== 'dated' && !p.late);
  const dot = Math.max(0.8, Math.min(2.2, layout.per * 2 * Math.PI * frame.inner * 0.3));
  const have = new Set(pages.map((p) => p.page));
  const mid = (page: number) => (layout.arcs[page - 1].from + layout.arcs[page - 1].to) / 2;
  let rest = '';
  for (let p = 5; p <= SUN_PAGES; p += 5) if (!have.has(p)) rest += dotPath(frame, frame.inner + 2, mid(p), 0.75);
  const today = todayPage(pages);
  return {
    layout,
    lines,
    lineWidth: lineWidth(layout, frame.inner),
    rays: [...byJuz].map(([juz, d]) => ({ juz, d })),
    petals,
    ghosts: pages
      .filter((p) => p.late && !cut.has(p.page))
      .map((p) => ghostPath(frame, layout.arcs[p.page - 1]))
      .join(''),
    fresh: fresh.length < DOTS_FROM * pages.length ? '' : fresh.map((p) => dotPath(frame, frame.inner + 3, mid(p.page), dot)).join(''),
    rest,
    slices: layout.slices.map((run) => slicePath(frame, sliceArc(layout, run, 1.8 / (2 * Math.PI * (frame.inner - 7))))).join(''),
    bead: today == null ? null : sunPoint(frame, frame.outer + 11, todayTurn(layout, today)),
    ends,
  };
}

/** A surah under a finger: its rays, a little further out, and where its late pages' rays were. */
export interface SunLit {
  rays: string;
  ghosts: string;
}

/** All 114, surah 1 first. `still`: Reduce Motion, so nothing grows. */
export function sunLit(pages: readonly SunPage[], days: number, frame: SunFrame, drawing: Pick<SunDrawing, 'layout' | 'lines'>, still = false): SunLit[] {
  const out: SunLit[] = Array.from({ length: 114 }, () => ({ rays: '', ghosts: '' }));
  for (const ray of sunRays(pages, drawing.layout, days, frame)) {
    const d = rayPath(frame, ray, drawing.lines, !still);
    for (const s of surahsOn(ray.page)) out[s - 1].rays += d;
  }
  for (const p of pages) {
    if (!p.late) continue;
    const d = ghostPath(frame, drawing.layout.arcs[p.page - 1]);
    for (const s of surahsOn(p.page)) out[s - 1].ghosts += d;
  }
  return out;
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
