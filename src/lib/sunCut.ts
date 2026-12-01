// The sun cut by Juz, Surah or Page (ACT-54; Majd, Nov 30 2026, of the sun in Dev: "the dots r so small that it's basically
// impossible to easily click through and navigate through the different surahs and what about juz vs surah vs page granularity?";
// ~/Documents/revisely-today-mocks/gaps-nov30-4, BUILD.md's last section and reach/). Every page keeps its own length and colour at
// all three; only where the circle is cut changes, so what the sun says at a glance doesn't. Page is the sun as it was.
//
// Pure: where every cell and unit is. lib/sunDrawing draws them, lib/sunMove moves between them.

import { getJuzForPage, getPagesForJuz } from './quranData';
import {
  dayRuns,
  SLICE_TURN,
  SUN_PAGES,
  sunLayout,
  slices,
  surahsOn,
  todayPage,
  DAY_GAP_TURN,
  REST_TURN,
  type Arc,
  type SunPage,
  type SunSays,
} from './sunView';
import type { LastRevisedRow } from './lastRevised';

export const SUN_CUTS = ['juz', 'surah', 'page'] as const;
export type SunCut = (typeof SUN_CUTS)[number];
export const isSunCut = (v: unknown): v is SunCut => (SUN_CUTS as readonly unknown[]).includes(v);

/**
 * Page is for a few pages (Majd, Dec 1 2026: "a sun for just pages is just too much to be honest i feel like that should be optional and
 * it's only relevant to people who only have a few pages to show right?"): as many as are each 24 points wide at the rim of a Pro Max,
 * the least a target may be (WCAG 2.5.8). Two juz.
 */
export const FEW_PAGES = 40;
export const pageCutOffered = (memorized: number): boolean => memorized > 0 && memorized <= FEW_PAGES;

/** Between one unit and the next: a surah's is narrower (at a day's 0.0026 the 113 of them took 106 degrees). */
export const CUT_GAP: Record<Exclude<SunCut, 'page'>, number> = { juz: DAY_GAP_TURN, surah: 0.001 };
/** A unit's least part of the circle, so each of Juz 30's 37 surahs is there and a step is seen to move. */
export const CUT_LEAST: Record<Exclude<SunCut, 'page'>, number> = { juz: 6 / 360, surah: 1.3 / 360 };

/** A page's part of the circle that is one unit's: the whole page, or at Surah a page's share for each surah on it. */
export interface Cell {
  page: number;
  unit: number;
  /** Its share of the page. */
  share: number;
  arc: Arc;
}

/** What one step moves over: a memorized juz, surah or page. */
export interface CutUnit {
  unit: number;
  /** Its memorized cells, in order. */
  cells: Cell[];
  /** From its first memorized cell to its last. */
  arc: Arc;
  /** Half of it or more is late. */
  late: boolean;
}

export interface CutLayout {
  cut: SunCut;
  /** All 604 pages' cells, in order, none over another. */
  cells: Cell[];
  /** Cells next to each other of one day and one unit: a petal. */
  runs: { of: SunPage; cells: Cell[] }[];
  /** The late parts drawn as slices: whole at every cut. */
  slices: Cell[][];
  /** The memorized units, in the mushaf's order. */
  units: CutUnit[];
  /** A page's place: from its first cell to its last (page 1 first). */
  arcs: Arc[];
  /** A page's share at Page where nothing is late: what the whole sun is drawn by (lines or wedges), so it is the same at all three. */
  per: number;
}

/** The units a page is part of. */
export function unitsOn(cut: SunCut, page: number): readonly number[] {
  return cut === 'juz' ? [getJuzForPage(page)] : cut === 'page' ? [page] : surahsOn(page);
}

/** Part of the circle that grows and shrinks as one: a late part, or a unit's pages next to each other. */
interface Block {
  cells: Cell[];
  weight: number;
  floor: number;
  late: boolean;
  /** Its cells aren't memorized. */
  rest: boolean;
}

const weigh = (cells: readonly Cell[]) => cells.reduce((n, c) => n + c.share, 0);

/** Every block at least its floor, the rest shared by weight: until none is under. */
function fill(blocks: readonly Block[], body: number): number[] {
  const need = blocks.reduce((n, b) => n + b.floor, 0);
  // So many that their floors don't fit: each a little less.
  const fits = need > body ? body / need : 1;
  const floor = blocks.map((b) => b.floor * fits);
  const fixed = new Set<number>();
  for (;;) {
    let weight = 0;
    let left = body;
    blocks.forEach((b, i) => {
      if (fixed.has(i)) left -= floor[i];
      else weight += b.weight;
    });
    const per = weight > 0 ? left / weight : 0;
    const under = blocks.flatMap((b, i) => (!fixed.has(i) && b.weight * per < floor[i] - 1e-12 ? [i] : []));
    if (under.length === 0) return blocks.map((b, i) => (fixed.has(i) ? floor[i] : b.weight * per));
    under.forEach((i) => fixed.add(i));
  }
}

export function cutLayout(pages: readonly SunPage[], cut: SunCut): CutLayout {
  const page = sunLayout(pages);
  const of = new Map(pages.map((p) => [p.page, p]));
  const cells: Cell[] = [];
  for (let p = 1; p <= SUN_PAGES; p++) {
    const units = unitsOn(cut, p);
    for (const unit of units) cells.push({ page: p, unit, share: 1 / units.length, arc: { from: 0, to: 0 } });
  }
  const late = slices(pages);
  if (cut === 'page') cells.forEach((c) => (c.arc = page.arcs[c.page - 1]));
  else place(cells, of, late, cut);

  // ── Petals, late parts, units and pages, from where the cells are ──
  const runs: CutLayout['runs'] = [];
  const starts = new Set(dayRuns(pages).map((r) => r[0].page));
  let last: Cell | null = null;
  const units = new Map<number, CutUnit>();
  const arcs: Arc[] = [];
  for (const c of cells) {
    const p = of.get(c.page);
    const place = arcs[c.page - 1];
    if (place) place.to = c.arc.to;
    else arcs.push({ from: c.arc.from, to: c.arc.to });
    if (!p) {
      last = null;
      continue;
    }
    // A new petal: another day's, or another unit's.
    if (last && (last.page === c.page || !starts.has(c.page)) && (cut === 'page' || last.unit === c.unit)) runs[runs.length - 1].cells.push(c);
    else runs.push({ of: p, cells: [c] });
    last = c;
    const unit = units.get(c.unit);
    if (unit) {
      unit.cells.push(c);
      unit.arc.to = c.arc.to;
    } else units.set(c.unit, { unit: c.unit, cells: [c], arc: { ...c.arc }, late: false });
  }
  for (const u of units.values()) u.late = weigh(u.cells.filter((c) => of.get(c.page)!.late)) * 2 >= weigh(u.cells);
  const byPage = new Map<number, Cell[]>();
  for (const c of cells) byPage.set(c.page, [...(byPage.get(c.page) ?? []), c]);
  return {
    cut,
    cells,
    runs,
    slices: late.map((run) => run.flatMap((p) => byPage.get(p)!)),
    units: [...units.values()].sort((a, b) => a.unit - b.unit),
    arcs,
    per: page.per,
  };
}

/** Juz and Surah: a gap between units and none inside one or inside a late part, and every unit at least its least. */
function place(cells: readonly Cell[], of: ReadonlyMap<number, SunPage>, late: readonly number[][], cut: Exclude<SunCut, 'page'>): void {
  const run = new Map(late.flatMap((r, i) => r.map((p) => [p, i] as const)));
  const blocks: (Block & { run: number | null })[] = [];
  for (const c of cells) {
    const rest = !of.has(c.page);
    const mine = run.get(c.page) ?? null;
    const b = blocks[blocks.length - 1];
    // A late part is one block whatever units are in it; what isn't memorized is one too.
    if (b && b.rest === rest && b.run === mine && (rest || mine != null || b.cells[0].unit === c.unit)) b.cells.push(c);
    else blocks.push({ cells: [c], weight: 0, floor: 0, late: mine != null, rest, run: mine });
  }
  const whole = new Map<number, number>();
  for (const b of blocks) {
    b.weight = weigh(b.cells);
    if (!b.rest && !b.late) whole.set(b.cells[0].unit, (whole.get(b.cells[0].unit) ?? 0) + b.weight);
  }
  // A unit in two pieces (a late part or pages not memorized between them) has its least once, shared by them.
  for (const b of blocks) b.floor = b.rest ? 0 : b.late ? SLICE_TURN : (CUT_LEAST[cut] * b.weight) / whole.get(b.cells[0].unit)!;
  const missing = blocks.reduce((n, b) => (b.rest ? n + b.weight : n), 0);
  const rest = of.size === 0 ? 1 : Math.min(missing / SUN_PAGES, REST_TURN);
  const gap = (i: number) => (i > 0 && !blocks[i].rest && !blocks[i - 1].rest ? CUT_GAP[cut] : 0);
  const gaps = blocks.reduce((n, _b, i) => n + gap(i), 0);
  const lit = blocks.filter((b) => !b.rest);
  const spans = new Map(fill(lit, 1 - rest - gaps).map((span, i) => [lit[i] as Block, span]));
  let at = 0;
  blocks.forEach((b, i) => {
    at += gap(i);
    const span = b.rest ? (missing > 0 ? (rest * b.weight) / missing : 0) : spans.get(b)!;
    for (const c of b.cells) {
      const to = at + (span * c.share) / b.weight;
      c.arc = { from: at, to };
      at = to;
    }
  });
}

// ── What is under a place, and what a unit is ────────────────────────────

export interface CutStretches {
  /** Where each stretch ends, round the circle (lib/sunView stretchAt). */
  ends: number[];
  /** Its unit; memorized ones are at `index` in the layout's units, the others -1. */
  units: number[];
  index: number[];
}

/** What a tap finds, all round the circle. */
export function cutStretches(layout: CutLayout): CutStretches {
  const index = new Map(layout.units.map((u, i) => [u.unit, i]));
  const out: CutStretches = { ends: [], units: [], index: [] };
  for (const c of layout.cells) {
    const k = out.units.length - 1;
    if (k >= 0 && out.units[k] === c.unit) out.ends[k] = c.arc.to;
    else {
      out.ends.push(c.arc.to);
      out.units.push(c.unit);
      out.index.push(index.get(c.unit) ?? -1);
    }
  }
  return out;
}

/** What is lit, as it was chosen: at another cut it is the unit holding its first memorized page, and back again itself. */
export interface SunAnchor {
  cut: SunCut;
  unit: number;
}

export function unitAt(anchor: SunAnchor, layout: CutLayout, memorized: readonly number[]): number {
  if (anchor.cut === layout.cut) return anchor.unit;
  const has = (p: number) => unitsOn(anchor.cut, p).includes(anchor.unit);
  // Not memorized (it was tapped): its first page.
  const page = memorized.find(has) ?? layout.cells.find((c) => has(c.page))?.page ?? 1;
  const here = unitsOn(layout.cut, page);
  // Juz 26 begins with Al-Ahqaf, not with the end of Al-Jathiyah above it on the page.
  const begins = anchor.cut === 'juz' && layout.cut === 'surah' && getPagesForJuz(anchor.unit)[0] === page && surahsOn(page - 1).includes(here[0]);
  return here[begins && here.length > 1 ? 1 : 0];
}

/** The unit the sentence names first at this cut (its longest wait, or what has waited longest); away or new, today's place. */
export function namedFirst(says: SunSays, pages: readonly SunPage[], cut: SunCut, surahs: ReadonlyMap<number, LastRevisedRow>): number | null {
  if (says.kind === 'empty' || pages.length === 0) return null;
  const surah = says.kind === 'late' ? says.surahs[0]?.surah : says.kind === 'onTime' ? says.longest.surah : undefined;
  const row = surah == null ? undefined : surahs.get(surah);
  if (row) return cut === 'surah' ? row.number : unitsOn(cut, row.oldest.page)[0];
  const today = todayPage(pages);
  const here = unitsOn(cut, today ?? pages[0].page);
  return today == null ? here[0] : here[here.length - 1];
}
