// Pace, "Touch to ask" (Revisely Dev, a choice of Settings › Testing › Pace; Majd, Dec 6 2026: "i rly just wanna how long it takes me to x
// on y thing in a simple manner"). The Qur'an drawn as one bow, a half circle, Al-Fatihah at one end and An-Nas at the other: where the
// reader starts reading, at the left in English and at the right in Arabic. A finger on it asks about the surah or juz under it. Pure.

import { getJuzForPage, getPagesForJuz, getPagesForSurah } from '../quranData';
import { type PartCut } from '../howLong/parts';
import { surahSharesOfPage } from '../pageSurahs';
import type { PartialPages } from '../passages';

export const PAGES = 604;

export interface Bow {
  /** The drawing's own box. */
  width: number;
  height: number;
  cx: number;
  cy: number;
  r: number;
  /** The thick part's stroke; the rest is a hairline. */
  stroke: number;
}

/** The bow across `width`, its stroke and room for the knob at both ends and above. */
export function bowLayout(width: number): Bow {
  const stroke = width >= 400 ? 16 : 14;
  const pad = stroke + 10;
  const r = Math.max(60, (width - 2 * pad) / 2);
  return { width, height: r + 2 * pad, cx: width / 2, cy: r + pad, r, stroke };
}

/** Where along the bow a page's edge is, 0 at Al-Fatihah's start to 1 at An-Nas's end. */
export const along = (pageEdge: number): number => Math.min(1, Math.max(0, pageEdge / PAGES));

/** The angle of a point along the bow: π at the reader's start (the left; the right in Arabic), 0 at the end. */
export function angleAt(t: number, rtl: boolean): number {
  return rtl ? Math.PI * t : Math.PI * (1 - t);
}

export function pointAt(bow: Bow, t: number, rtl: boolean): { x: number; y: number } {
  const a = angleAt(t, rtl);
  return { x: bow.cx + bow.r * Math.cos(a), y: bow.cy - bow.r * Math.sin(a) };
}

/** The page under a touch at (x, y): by its angle from the middle, so a finger slid along it, or under it, still follows. */
export function pageAt(bow: Bow, x: number, y: number, rtl: boolean): number {
  const a = Math.atan2(bow.cy - y, x - bow.cx);
  // Below the middle line: the nearer end.
  const angle = a < 0 ? (x < bow.cx ? Math.PI : 0) : a;
  const t = rtl ? angle / Math.PI : 1 - angle / Math.PI;
  return Math.min(PAGES, Math.max(1, Math.floor(t * PAGES) + 1));
}

/** Whether a tap at (x, y) is on the bow (within a finger of it), not in its middle. */
export function onBow(bow: Bow, x: number, y: number, finger = 30): boolean {
  const d = Math.hypot(x - bow.cx, y - bow.cy);
  return Math.abs(d - bow.r) <= finger && y <= bow.cy + finger;
}

/** The SVG path of the bow between two pages' edges (from the first page's start to the last page's end). */
export function arcPath(bow: Bow, firstPage: number, lastPage: number, rtl: boolean): string {
  const a = pointAt(bow, along(firstPage - 1), rtl);
  const b = pointAt(bow, along(lastPage), rtl);
  const large = 0;
  // In English the bow goes clockwise over the top from the left; in Arabic, from the right, the other way.
  const sweep = rtl ? 0 : 1;
  const f = (n: number) => Math.round(n * 100) / 100;
  return `M ${f(a.x)} ${f(a.y)} A ${f(bow.r)} ${f(bow.r)} 0 ${large} ${sweep} ${f(b.x)} ${f(b.y)}`;
}

export type Ink = 'none' | 'faint' | 'solid';

export interface Run {
  first: number;
  last: number;
  ink: Ink;
}

/** The bow in runs: not memorized (a hairline), memorized and never timed (faint), memorized and timed (solid). */
export function runs(memorized: ReadonlySet<number>, timed: ReadonlySet<number>): Run[] {
  const out: Run[] = [];
  for (let p = 1; p <= PAGES; p++) {
    const ink: Ink = !memorized.has(p) ? 'none' : timed.has(p) ? 'solid' : 'faint';
    const last = out[out.length - 1];
    if (last && last.ink === ink && last.last === p - 1) last.last = p;
    else out.push({ first: p, last: p, ink });
  }
  return out;
}

/** The surah a touch on a page asks about: the one with most of the page (of what is memorized of it, MEM-24); the juz is the page's. */
export function partAt(page: number, cut: PartCut, partial?: PartialPages): number {
  if (cut === 'juz') return getJuzForPage(page);
  let best = 0;
  let most = -1;
  for (const [surah, share] of surahSharesOfPage(page, partial)) if (share > most) [best, most] = [surah, share];
  return best;
}

/** A surah's or juz's pages, first and last. */
export function partPages(cut: PartCut, n: number): { first: number; last: number } {
  const pages = cut === 'juz' ? getPagesForJuz(n) : getPagesForSurah(n);
  return { first: pages[0], last: pages[pages.length - 1] };
}
