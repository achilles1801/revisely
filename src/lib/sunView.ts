// The sun: all that is memorized as one drawing (Coverage's own page in Revisely Dev; Majd, Nov 30 2026: "The sun: Chosen";
// boards and the drawing they were made with: ~/Documents/revisely-today-mocks/gaps-nov30-4, BUILD.md and src/sun.py).
//
// The 604 pages go round a circle from the top, in the mushaf's order. A memorized page is a ray: full length the day it is
// revised, a little shorter every day after, the shortest when it has waited all the days the plan takes to go round. Longer
// than that it is late: it has no ray, and a few late parts are slices taken out of the sun. Only days are known, so every
// page of a day has one length, and the pages next to each other revised on one day are a petal.
//
// Pure: where everything is and what the page says (in facts; the words are lib/sunWords). QuranSun draws it.

import { getAllSurahs } from './quranData';
import { pageSurah } from './passages';
import { pageRecency, lastRevisedRows, type LastRevisedInput, type LastRevisedRow, type PageRecency } from './lastRevised';

export const SUN_PAGES = 604;
/** A late part's share of the circle is never less than this (11 degrees), however few its pages. */
export const SLICE_TURN = 11 / 360;
/** The most the pages not memorized take of it, all together. */
export const REST_TURN = 1 / 7;
/** Between one day's pages and the next, from this many memorized pages. */
export const DAY_GAP_TURN = 0.0026;
export const DAY_GAP_FROM = 61;
/** Slices are drawn for this many late parts at most. */
export const MOST_SLICES = 8;
/** Pages not revised yet are dots on the rim from this share of what is memorized. */
export const DOTS_FROM = 0.03;
/** So many of the memorized pages not revised yet, and the page is about the first time round. */
export const FIRST_ROUND_FROM = 0.2;
/** The shortest ray's share of the longest's length. */
export const SHORTEST = 0.1;

// ── Pages ────────────────────────────────────────────────────────────────

export interface SunPage extends PageRecency {
  /** It has waited longer than the plan takes to go round. */
  late: boolean;
  /** The day the plan brings it round next; null when the plan doesn't hold it. */
  next: string | null;
}

export interface SunInput extends LastRevisedInput {
  /** The days the plan takes to go round (lib/gapsCycle); null with no plan: nothing is late. */
  cycleDays: number | null;
  comesRound?: ReadonlyMap<number, string>;
}

/** The memorized pages in the mushaf's order, each with how long it has waited. */
export function sunPages(input: SunInput): SunPage[] {
  return [...new Set(input.memorized)]
    .filter((p) => p >= 1 && p <= SUN_PAGES)
    .sort((a, b) => a - b)
    .map((page) => {
      const r = pageRecency(page, input);
      return { ...r, late: input.cycleDays != null && r.wait > input.cycleDays, next: input.comesRound?.get(page) ?? null };
    });
}

/** The days a ray's length is against: the plan's, or with no plan the longest wait. */
export function roundDays(pages: readonly SunPage[], cycleDays: number | null): number {
  if (cycleDays != null) return Math.max(1, cycleDays);
  return Math.max(1, ...pages.filter((p) => p.state === 'dated').map((p) => p.wait));
}

/** 0 the day it was revised … 1 when it has waited as long as the plan takes. */
export const waited = (wait: number, days: number): number => Math.min(1, Math.max(0, wait) / Math.max(1, days));

/** How much of the full length a ray has left (the last days don't vanish: the 0.8 power). */
export const rayShare = (x: number): number => 1 - (1 - SHORTEST) * Math.pow(x, 0.8);

/** Pages next to each other revised on one day: a petal. Late and not revised yet are runs of their own. */
export function dayRuns(pages: readonly SunPage[]): SunPage[][] {
  const same = (a: SunPage, b: SunPage) =>
    b.page === a.page + 1 && a.late === b.late && (a.state === 'dated') === (b.state === 'dated') && (a.state !== 'dated' || a.wait === b.wait);
  const out: SunPage[][] = [];
  for (const p of pages) {
    const run = out[out.length - 1];
    if (run && same(run[run.length - 1], p)) run.push(p);
    else out.push([p]);
  }
  return out;
}

/** The late parts: late pages next to each other. */
export function lateRuns(pages: readonly SunPage[]): number[][] {
  const out: number[][] = [];
  for (const { page, late } of pages) {
    if (!late) continue;
    const run = out[out.length - 1];
    if (run && run[run.length - 1] === page - 1) run.push(page);
    else out.push([page]);
  }
  return out;
}

/** The late parts drawn as slices: a few of them, and under half of what is memorized. Otherwise none. */
export function slices(pages: readonly SunPage[]): number[][] {
  const runs = lateRuns(pages);
  const late = runs.reduce((n, r) => n + r.length, 0);
  return runs.length <= MOST_SLICES && late < pages.length * 0.5 ? runs : [];
}

// ── The circle ───────────────────────────────────────────────────────────

/** Part of the circle, in turns from the top (0 … 1). */
export interface Arc {
  from: number;
  to: number;
}

export interface SunLayout {
  /** Each of the 604 pages' part of the circle (page 1 first), in order, none over another. */
  arcs: Arc[];
  /** A memorized page's share where nothing is late. */
  per: number;
  slices: number[][];
  runs: SunPage[][];
}

export function sunLayout(pages: readonly SunPage[]): SunLayout {
  const have = new Set(pages.map((p) => p.page));
  const n = have.size;
  const missing = SUN_PAGES - n;
  const rest = n === 0 ? 1 : Math.min(missing / SUN_PAGES, REST_TURN);
  const perMissing = missing > 0 ? rest / missing : 0;
  const runs = dayRuns(pages);
  const cut = slices(pages);
  const gap = n >= DAY_GAP_FROM ? DAY_GAP_TURN : 0;
  // A gap before each day's pages, but not where a page not memorized comes before them.
  const firsts = new Set(runs.slice(1).map((r) => r[0].page).filter((p) => have.has(p - 1)));
  const body = 1 - rest - gap * firsts.size;
  const even = n > 0 ? body / n : 0;
  const wide = new Map<number, number>();
  let taken = 0;
  let late = 0;
  for (const run of cut) {
    const share = Math.max(run.length * even, SLICE_TURN);
    taken += share;
    late += run.length;
    for (const p of run) wide.set(p, share / run.length);
  }
  const per = n > late ? (body - taken) / (n - late) : 0;
  const arcs: Arc[] = [];
  let at = 0;
  for (let p = 1; p <= SUN_PAGES; p++) {
    if (firsts.has(p)) at += gap;
    const to = at + (have.has(p) ? (wide.get(p) ?? per) : perMissing);
    arcs.push({ from: at, to });
    at = to;
  }
  return { arcs, per, slices: cut, runs };
}

/** Today's place in the circle: just past the latest day's last page, never far from it (one page can be most of the circle). */
export function todayTurn(layout: Pick<SunLayout, 'arcs'>, page: number): number {
  const { from, to } = layout.arcs[page - 1];
  return (from + to) / 2 + Math.min((to - from) / 2, 8 / 360);
}

/** The latest day's last page. None when nothing was revised or everything is late. */
export function todayPage(pages: readonly SunPage[]): number | null {
  if (pages.every((p) => p.late)) return null;
  let best: SunPage | null = null;
  for (const p of pages) if (p.state === 'dated' && (best == null || p.wait <= best.wait)) best = p;
  return best?.page ?? null;
}

// ── Surahs ───────────────────────────────────────────────────────────────

let onPage: number[][] | null = null;
/** The surahs on a page, as Last revised counts them (a page two surahs share is under both). */
export function surahsOn(page: number): number[] {
  if (!onPage) {
    onPage = Array.from({ length: SUN_PAGES + 1 }, () => []);
    for (const s of getAllSurahs()) for (let p = s.startPage; p <= s.endPage; p++) onPage[p].push(s.number);
  }
  return onPage[page] ?? [];
}

/** A stretch of the circle that is one surah's under a finger: from the end of the one before it. */
export interface Stretch {
  to: number;
  surah: number;
}

/**
 * What a finger finds, all round the circle: a page two surahs share is half the one's and half the other's, so each of the 114
 * can be reached; a late page is whoever it is put down to (lateNames).
 */
export function fingerStretches(pages: readonly SunPage[], layout: Pick<SunLayout, 'arcs'>): Stretch[] {
  const late = lateNames(pages);
  const out: Stretch[] = [];
  layout.arcs.forEach(({ from, to }, i) => {
    const here = late.get(i + 1) ?? surahsOn(i + 1);
    here.forEach((surah, k) => {
      const end = from + ((to - from) * (k + 1)) / here.length;
      if (out.length > 0 && out[out.length - 1].surah === surah) out[out.length - 1].to = end;
      else out.push({ to: end, surah });
    });
  });
  return out;
}

/** The stretch at a place in the circle (0 … 1 from the top, the way the pages go): its index. */
export function stretchAt(ends: readonly number[], turn: number): number {
  'worklet';
  let lo = 0;
  let hi = ends.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (ends[mid] < turn) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

// ── What the page says ───────────────────────────────────────────────────

/** A surah in the sentence: its date is Last revised's, so the two never disagree (ACT-30). */
export interface SunSurah {
  surah: number;
  /** Days since its least recently revised page; null when that page was never revised. */
  days: number | null;
  /** That page as Last revised has it: 'notYet' ("Not revised yet") for its first 30 days, then 'never' ("Never revised"). */
  state: PageRecency['state'];
  /** The day that page comes round; null when the plan doesn't hold it. */
  next: string | null;
}

export type SunSays =
  /** Nothing memorized. */
  | { kind: 'empty' }
  /** Over half is late. `days`: since anything was revised, null when nothing ever was. `outside`: the surahs late in no plan. */
  | { kind: 'away'; days: number | null; surahs: SunSurah[]; late: number[]; of: number; by: string | null; outside: SunSurah[] }
  | { kind: 'late'; surahs: SunSurah[]; late: number[]; by: string | null; outside: SunSurah[] }
  /** The first time round: over a fifth isn't revised yet. `ends`: the last day one of those comes round. */
  | { kind: 'first'; done: number; of: number; ends: string | null }
  /**
   * Nothing is late; with no `plan`, nobody can say what is. `longest`: the surah that has waited longest by a date; with none,
   * the first one not all revised yet.
   */
  | { kind: 'onTime'; plan: boolean; longest: SunSurah };

const latest = (days: (string | null)[]): string | null => days.reduce<string | null>((a, d) => (d != null && (a == null || d > a) ? d : a), null);
const earliest = (days: (string | null)[]): string | null => days.reduce<string | null>((a, d) => (d != null && (a == null || d < a) ? d : a), null);

/** A surah as the words say it; null when none of it is memorized. */
export function sunSurah(surah: number, rows: readonly LastRevisedRow[], pages: ReadonlyMap<number, SunPage>): SunSurah | null {
  const row = rows.find((r) => r.number === surah);
  if (!row) return null;
  // When the part of it that dates it comes round: the rest of a long surah may be days before or after.
  const next = earliest(row.pages.filter((p) => p.wait === row.oldest.wait).map((p) => pages.get(p.page)?.next ?? null));
  return { surah, days: row.oldest.state === 'dated' ? row.oldest.wait : null, state: row.oldest.state, next };
}

/**
 * Who a late page is put down to: the surahs on it that are late by a page of their own, or have no memorized page of their own
 * (a page skipped where two surahs meet isn't two surahs late); when that is nobody, the surah the app names the page by. One
 * function for the sentence and for a finger on a slice, so the two never name different surahs.
 */
export function lateNames(pages: readonly SunPage[]): ReadonlyMap<number, readonly number[]> {
  const hasOwn = new Set<number>();
  for (const { page } of pages) if (surahsOn(page).length === 1) hasOwn.add(surahsOn(page)[0]);
  const late = pages.filter((p) => p.late);
  const named = new Set<number>();
  for (const { page } of late) for (const s of surahsOn(page)) if (surahsOn(page).length === 1 || !hasOwn.has(s)) named.add(s);
  const out = new Map<number, readonly number[]>();
  for (const { page } of late) {
    const here = surahsOn(page);
    const mine = here.filter((s) => named.has(s));
    out.set(page, mine.length > 0 ? mine : [here.includes(pageSurah(page)) ? pageSurah(page) : here[0]]);
  }
  return out;
}

/** The surahs that are late, longest wait first; `only`: of these late pages. */
export function lateSurahs(pages: readonly SunPage[], rows: readonly LastRevisedRow[], only: (p: SunPage) => boolean = () => true): SunSurah[] {
  const byPage = new Map(pages.map((p) => [p.page, p]));
  const named = new Set<number>();
  for (const [page, surahs] of lateNames(pages)) if (only(byPage.get(page)!)) for (const s of surahs) named.add(s);
  const out = [...named].map((s) => sunSurah(s, rows, byPage)).filter((s): s is SunSurah => s != null);
  // Never revised waits longest; equals keep the mushaf's order.
  const wait = (s: SunSurah) => s.days ?? Infinity;
  return out.sort((a, b) => (wait(a) === wait(b) ? a.surah - b.surah : wait(b) > wait(a) ? 1 : -1));
}

/** The surah that has waited longest by a date; of equals, the one the first such page is (the last on it: it goes on from there). */
function longestWait(pages: readonly SunPage[], rows: readonly LastRevisedRow[]): SunSurah {
  const dated = rows.filter((r) => r.oldest.state === 'dated');
  const byPage = new Map(pages.map((p) => [p.page, p]));
  if (dated.length === 0) return sunSurah(rows[0].number, rows, byPage)!;
  const days = Math.max(...dated.map((r) => r.oldest.wait));
  const tied = dated.filter((r) => r.oldest.wait === days).map((r) => r.number);
  const first = pages.find((p) => p.state === 'dated' && p.wait === days && surahsOn(p.page).some((s) => tied.includes(s)));
  const on = first ? surahsOn(first.page).filter((s) => tied.includes(s)) : tied;
  return sunSurah(on[on.length - 1], rows, byPage)!;
}

export function sunSays(input: SunInput, pages: readonly SunPage[] = sunPages(input)): SunSays {
  if (pages.length === 0) return { kind: 'empty' };
  const late = pages.filter((p) => p.late);
  const rows = lastRevisedRows('surah', input);
  if (late.length > 0) {
    const what = { surahs: lateSurahs(pages, rows), late: late.map((p) => p.page), by: latest(late.map((p) => p.next)), outside: lateSurahs(pages, rows, (p) => p.next == null) };
    if (late.length > pages.length * 0.5) {
      const dated = pages.filter((p) => p.state === 'dated').map((p) => p.wait);
      return { kind: 'away', days: dated.length > 0 ? Math.min(...dated) : null, of: pages.length, ...what };
    }
    return { kind: 'late', ...what };
  }
  const fresh = pages.filter((p) => p.state !== 'dated');
  if (fresh.length > pages.length * FIRST_ROUND_FROM) {
    return { kind: 'first', done: pages.length - fresh.length, of: pages.length, ends: latest(fresh.map((p) => p.next)) };
  }
  return { kind: 'onTime', plan: input.cycleDays != null, longest: longestWait(pages, rows) };
}

// ── Drawn ────────────────────────────────────────────────────────────────

/**
 * The box's side: as wide as the screen (470 at most), or what the words and the button under it leave of the height (236 at
 * least, which fits an SE). `height`: between the bar at the top and the tab bar. `row`: Juz | Surah | Page is under it (ACT-54).
 */
export function sunBox({ width, height, fontScale, action, row = false }: { width: number; height: number; fontScale: number; action: boolean; row?: boolean }): number {
  const words = (row ? 170 + (action ? 64 : 0) : 138 + (action ? 94 : 0)) * Math.min(Math.max(1, fontScale), 1.2);
  return Math.floor(Math.min(width, 470, Math.max(236, height - words)));
}

/** The sun's sizes in a square box. Under 400 pt the sun fills a little more of it. */
export function sunRadii(box: number): { outer: number; inner: number } {
  const outer = box * (box >= 400 ? 0.405 : 0.42);
  return { outer, inner: outer * 0.42 };
}

export interface SunFrame {
  /** The box's side; the sun is at its middle. */
  size: number;
  outer: number;
  inner: number;
  /** Arabic: the pages go round the other way. */
  mirrored: boolean;
}

/** A point at a radius and a place in the circle. */
export function sunPoint({ size, mirrored }: Pick<SunFrame, 'size' | 'mirrored'>, radius: number, turn: number): { x: number; y: number } {
  const a = turn * 2 * Math.PI;
  return { x: size / 2 + (mirrored ? -1 : 1) * radius * Math.sin(a), y: size / 2 - radius * Math.cos(a) };
}

/** Where a touch is: its place in the circle and its distance from the middle. */
export function sunTouch({ size, mirrored }: Pick<SunFrame, 'size' | 'mirrored'>, x: number, y: number): { turn: number; radius: number } {
  'worklet';
  const dx = (x - size / 2) * (mirrored ? -1 : 1);
  const dy = y - size / 2;
  const a = Math.atan2(dx, -dy) / (2 * Math.PI);
  return { turn: a < 0 ? a + 1 : a, radius: Math.sqrt(dx * dx + dy * dy) };
}

/** A ray: a page's part of the circle and how far out from the rim it goes. */
export interface Ray {
  page: number;
  arc: Arc;
  length: number;
}

/**
 * A page is wide enough to be one line with round ends (a small account's sun): by its angle, so the same account is drawn the same
 * on every phone (2.6 pt at the rim of a Pro Max).
 */
export const lineRays = (layout: Pick<SunLayout, 'per'>): boolean => layout.per * 2 * Math.PI > 2.6 / 74.8;
/** Those lines' width. */
export const lineWidth = (layout: Pick<SunLayout, 'per'>, inner: number): number => Math.min(layout.per * 2 * Math.PI * inner * 0.6, 6);

/** A petal's rays: its corners round (its outer rays a little shorter) unless the rays are lines. */
export function petalRays<C extends { page: number; arc: Arc }>(
  wait: number,
  cells: readonly C[],
  days: number,
  { outer, inner }: Pick<SunFrame, 'outer' | 'inner'>,
  lines: boolean,
): (C & { length: number })[] {
  const from = cells[0].arc.from * 2 * Math.PI;
  const to = cells[cells.length - 1].arc.to * 2 * Math.PI;
  const full = (outer - inner) * rayShare(waited(wait, days));
  const tip = inner + full;
  const corner = Math.min(7, (to - from) * tip * 0.5, full * 0.5);
  return cells.map((cell) => {
    const a = (cell.arc.from + cell.arc.to) * Math.PI;
    const edge = Math.min(a - from, to - a) * tip;
    const length = lines || corner < 1 || edge >= corner ? full : full - (corner - Math.sqrt(Math.max(0, corner * corner - (corner - edge) * (corner - edge))));
    return { ...cell, length };
  });
}

/** Every page with a ray, in order. */
export function sunRays(pages: readonly SunPage[], layout: SunLayout, days: number, frame: Pick<SunFrame, 'outer' | 'inner'>): Ray[] {
  const lines = lineRays(layout);
  const placed = (run: readonly SunPage[]) => run.map(({ page }) => ({ page, arc: layout.arcs[page - 1] }));
  return layout.runs.filter((run) => !run[0].late && run[0].state === 'dated').flatMap((run) => petalRays(run[0].wait, placed(run), days, frame, lines));
}

const n2 = (n: number) => Math.round(n * 100) / 100;
const at = (frame: SunFrame, radius: number, turn: number) => {
  const { x, y } = sunPoint(frame, radius, turn);
  return `${n2(x)} ${n2(y)}`;
};

/** A wedge from one radius to another, 12% of its part of the circle left open at each side. */
export function wedge(frame: SunFrame, from: number, to: number, arc: Arc): string {
  const k = (arc.to - arc.from) * 0.12;
  return `M${at(frame, from, arc.from + k)}L${at(frame, to, arc.from + k)}L${at(frame, to, arc.to - k)}L${at(frame, from, arc.to - k)}Z`;
}

/** A line out along the middle of a part of the circle. */
export function spoke(frame: SunFrame, from: number, to: number, arc: Arc): string {
  const mid = (arc.from + arc.to) / 2;
  return `M${at(frame, from, mid)}L${at(frame, to, mid)}`;
}

/** A ray's path; lit, it starts 4 pt further out and ends 8 pt further (its surah is under a finger). */
export function rayPath(frame: SunFrame, ray: Ray, lines: boolean, lit = false): string {
  const from = frame.inner + (lit ? 4 : 0);
  const to = frame.inner + ray.length + (lit ? 8 : 0);
  return lines ? spoke(frame, from, to, ray.arc) : wedge(frame, from, to, ray.arc);
}

/** Where a late page's ray was, faintly: over half is late, or a late part is under a finger. */
export function ghostPath(frame: SunFrame, arc: Arc): string {
  return wedge(frame, frame.inner, frame.inner + (frame.outer - frame.inner) * 0.55, arc);
}

/** An arc of a circle from one place to another, after a point on it. */
const round = (frame: SunFrame, radius: number, from: number, to: number) =>
  `A${n2(radius)} ${n2(radius)} 0 ${Math.abs(to - from) > 0.5 ? 1 : 0} ${to > from !== frame.mirrored ? 1 : 0} ${at(frame, radius, to)}`;

/** A slice goes through the middle's rim, never as far as its number. */
export function slicePath(frame: SunFrame, arc: Arc): string {
  const inner = frame.inner * 0.78;
  const out = frame.inner + 4;
  return `M${at(frame, inner, arc.from)}L${at(frame, out, arc.from)}${round(frame, out, arc.from, arc.to)}L${at(frame, inner, arc.to)}${round(frame, inner, arc.to, arc.from)}Z`;
}

/** The round in hand, from the top: a share of the circle (all but closed at most). */
export function roundPath(frame: SunFrame, radius: number, share: number): string {
  const to = Math.max(0, Math.min(0.9999, share));
  return `M${at(frame, radius, 0)}${round(frame, radius, 0, to)}`;
}

/**
 * A slice's part of the circle: from its first page to its last. `cap`: where it begins or ends at 12 o'clock it takes the round
 * start of the round in hand with it, which is that much wider (a speck of it stuck out on the other side).
 */
export function sliceArc(layout: Pick<SunLayout, 'arcs'>, run: readonly number[], cap = 0): Arc {
  const { from } = layout.arcs[run[0] - 1];
  const { to } = layout.arcs[run[run.length - 1] - 1];
  return { from: from < cap ? from - cap : from, to: to > 1 - cap ? to + cap : to };
}

/** A small disc as a path (many of them in one). */
export function dotPath(frame: SunFrame, radius: number, turn: number, r: number): string {
  const { x, y } = sunPoint(frame, radius, turn);
  return `M${n2(x - r)} ${n2(y)}a${n2(r)} ${n2(r)} 0 1 0 ${n2(2 * r)} 0a${n2(r)} ${n2(r)} 0 1 0 ${n2(-2 * r)} 0Z`;
}

/** A phrase under the number, and its width over its type size. */
export interface MiddleUnit {
  text: string;
  em: number;
}

/**
 * The number in the middle and its words: the number fills it, the words are the longest phrase that fits under it inside the
 * rim. `baseline`s are from the middle down.
 */
export function sunMiddle(
  inner: number,
  text: string,
  units: readonly MiddleUnit[],
  { first, fontScale, factor = 1 }: { first: boolean; fontScale: number; factor?: number },
): { size: number; baseline: number; unit: { text: string; size: number; baseline: number } | null } {
  // `factor`: a font whose digits are drawn small for their size (Android's Arabic).
  const size = Math.min(inner * 0.62, (inner * 1.725) / Math.max(1, text.length)) * factor;
  const baseline = size * 0.16;
  const unitSize = first ? Math.max(10.5, Math.min(12.5, inner * 0.165)) : Math.max(11.5, Math.min(15, inner * 0.19)) * Math.min(Math.max(1, fontScale), 1.15);
  const under = baseline + unitSize * 1.5;
  const rim = inner - 9;
  const room = under < rim ? 2 * Math.sqrt(rim * rim - under * under) : 0;
  const unit = units.find((u) => u.em * unitSize <= room);
  return { size, baseline, unit: unit ? { text: unit.text, size: unitSize, baseline: under } : null };
}
