// Memorization, "The page you're on" (Revisely Dev, picked in Settings › Testing): the surah being memorized as its mushaf pages, what
// is memorized lit and the rest faint, the week's days under it. Pure: which surah, its pages, what a page still needs, where a week
// or a day turns the page to, and the boxes that leave only the lit ayahs clear.

import { boundsFile, BOUNDS_WIDTH, pageAspect } from '../ayahBounds';
import { ayahCount, ayahKey, ayahsOnPage, pageOfAyah, suraOf, type AyahKey } from '../ayahKeys';
import { ayahsOfItem, type MemorizationItemLike } from '../memorizedAyahs';
import { getMushafEdition, type MushafEditionId } from '../mushafEdition';
import { firstOpenAyah } from '../surahSets/start';

/** A box on a page, in the bounds' own space (1024 wide). */
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * The surah the page is about: the one being memorized (SEAL-9); with none chosen, the surah of what was marked last (the latest
 * day's last ayah); with nothing ever marked, none.
 */
export function subjectSurah(current: number | null, items: readonly (MemorizationItemLike & { day: string })[], edition: MushafEditionId = getMushafEdition()): number | null {
  if (current != null) return current;
  let latest: { day: string; ayah: AyahKey } | null = null;
  for (const item of items) {
    const ayahs = ayahsOfItem(item, edition);
    if (ayahs.length === 0) continue;
    const last = Math.max(...ayahs);
    if (!latest || item.day > latest.day || (item.day === latest.day && last > latest.ayah)) latest = { day: item.day, ayah: last };
  }
  return latest ? suraOf(latest.ayah) : null;
}

/** The mushaf pages a surah is on, in order. */
export function surahPages(surah: number, edition: MushafEditionId = getMushafEdition()): number[] {
  const count = ayahCount(surah);
  if (count === 0) return [];
  const first = pageOfAyah(ayahKey(surah, 1), edition);
  const last = pageOfAyah(ayahKey(surah, count), edition);
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

export interface PageState {
  page: number;
  /** The surah's ayahs on this page. */
  ayahs: AyahKey[];
  memorized: number;
  left: number;
  /** Every one of them memorized. */
  whole: boolean;
  /** 0 to 1. */
  fraction: number;
}

/** What of a surah's ayahs on one page is memorized. */
export function pageState(page: number, surah: number, memorized: ReadonlySet<AyahKey>, edition: MushafEditionId = getMushafEdition()): PageState {
  const ayahs = ayahsOnPage(page, edition).filter((k) => suraOf(k) === surah);
  const have = ayahs.filter((k) => memorized.has(k)).length;
  return { page, ayahs, memorized: have, left: ayahs.length - have, whole: ayahs.length > 0 && have === ayahs.length, fraction: ayahs.length ? have / ayahs.length : 0 };
}

/** Where memorizing goes on in the surah: its first ayah not memorized, and that ayah's page. Memorized whole: none. */
export function nextInSurah(surah: number, memorized: ReadonlySet<AyahKey>, edition: MushafEditionId = getMushafEdition()): { ayah: AyahKey; page: number } | null {
  const ayah = firstOpenAyah(surah, memorized);
  if (memorized.has(ayah)) return null;
  return { ayah, page: pageOfAyah(ayah, edition) };
}

/** Of some ayahs (a day's, a week's), those of the surah, in mushaf order. */
export function inSurah(ayahs: readonly AyahKey[], surah: number): AyahKey[] {
  return ayahs.filter((k) => suraOf(k) === surah).sort((a, b) => a - b);
}

/**
 * The page a week or a day turns to: where its last ayah of the surah is (a week), or its first (a day, read from its start).
 * Nothing of the surah in it: null, and the page stays.
 */
export function pageFor(ayahs: readonly AyahKey[], surah: number, which: 'first' | 'last', edition: MushafEditionId = getMushafEdition()): number | null {
  const own = inSurah(ayahs, surah);
  if (own.length === 0) return null;
  return pageOfAyah(which === 'first' ? own[0] : own[own.length - 1], edition);
}

interface Line {
  y0: number;
  y1: number;
  /** Each ayah's box on the line. */
  parts: { key: AyahKey; x0: number; x1: number }[];
}

/** Lines whose tops are this close (bounds space) are one line. */
const SAME_LINE = 6;

/** The page's lines of text, top to bottom, each with its ayahs' boxes. */
export function pageLines(page: number, edition: MushafEditionId = getMushafEdition()): Line[] {
  const d = boundsFile(edition)[String(page)] ?? [];
  const lines: Line[] = [];
  const rows: { key: AyahKey; x0: number; y0: number; x1: number; y1: number }[] = [];
  for (let i = 0; i < d.length; i += 6) rows.push({ key: ayahKey(d[i], d[i + 1]), x0: d[i + 2], y0: d[i + 3], x1: d[i + 4], y1: d[i + 5] });
  rows.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  for (const r of rows) {
    const line = lines[lines.length - 1];
    if (line && Math.abs(r.y0 - line.y0) <= SAME_LINE) {
      line.y1 = Math.max(line.y1, r.y1);
      line.parts.push({ key: r.key, x0: r.x0, x1: r.x1 });
    } else lines.push({ y0: r.y0, y1: r.y1, parts: [{ key: r.key, x0: r.x0, x1: r.x1 }] });
  }
  for (const l of lines) l.parts.sort((a, b) => a.x0 - b.x0);
  return lines;
}

/** Boxes on one line this close side by side are one box. */
const JOIN = 3;

/**
 * The boxes that cover everything on a page but the lit ayahs: drawn in the page's own colour, most of the way through, they leave
 * what is memorized in full ink and the rest faint. They never overlap and leave no gap between them (two lines meet halfway), so
 * no seam or darker strip shows; boxes one under another the page's whole width are one box.
 */
export function veilBoxes(page: number, lit: ReadonlySet<AyahKey>, edition: MushafEditionId = getMushafEdition()): Box[] {
  const height = BOUNDS_WIDTH / pageAspect(edition);
  const lines = pageLines(page, edition);
  const out: Box[] = [];
  /** A box the page's whole width joins the one above it. */
  const full = (y0: number, y1: number) => {
    if (y1 <= y0) return;
    const last = out[out.length - 1];
    if (last && last.x0 === 0 && last.x1 === BOUNDS_WIDTH && last.y1 === y0) last.y1 = y1;
    else out.push({ x0: 0, y0, x1: BOUNDS_WIDTH, y1 });
  };
  let top = 0;
  /** The line above ended where this one begins (they met halfway). */
  let met = false;
  lines.forEach((line, i) => {
    const next = lines[i + 1];
    // The next line begins within half a line of this one's foot (or over it): they meet halfway. Further off (a surah's
    // heading between them), the space between is veiled whole.
    const meets = next != null && next.y0 - line.y1 < (line.y1 - line.y0) / 2;
    const bottom = meets ? (line.y1 + next.y0) / 2 : line.y1;
    if (!met) full(top, line.y0);
    const start = met ? top : Math.max(top, line.y0);
    met = meets;
    const spans: { x0: number; x1: number }[] = [];
    for (const p of line.parts) {
      if (!lit.has(p.key)) continue;
      const last = spans[spans.length - 1];
      if (last && p.x0 - last.x1 <= JOIN) last.x1 = Math.max(last.x1, p.x1);
      else spans.push({ x0: p.x0, x1: p.x1 });
    }
    if (spans.length === 0) full(start, bottom);
    else {
      let x = 0;
      for (const s of spans) {
        if (s.x0 > x) out.push({ x0: x, y0: start, x1: s.x0, y1: bottom });
        x = Math.max(x, s.x1);
      }
      if (x < BOUNDS_WIDTH) out.push({ x0: x, y0: start, x1: BOUNDS_WIDTH, y1: bottom });
    }
    top = bottom;
  });
  full(top, height);
  return out;
}

/** The boxes of some ayahs on a page (a tapped day's), one per line. */
export function ayahBoxes(page: number, ayahs: ReadonlySet<AyahKey>, edition: MushafEditionId = getMushafEdition()): Box[] {
  const out: Box[] = [];
  for (const line of pageLines(page, edition)) for (const p of line.parts) if (ayahs.has(p.key)) out.push({ x0: p.x0, y0: line.y0, x1: p.x1, y1: line.y1 });
  return out;
}

/**
 * Where Continue starts, marked on its page: a line in the margin beside each line the ayah begins (the text is right to left, so
 * the ayah has the line's right end); an ayah that begins and ends inside one line is underlined instead, since a line in the
 * margin there would stand beside words already memorized.
 */
export function nextMark(page: number, ayah: AyahKey, edition: MushafEditionId = getMushafEdition()): { margin: { y0: number; y1: number }[]; under: Box | null; right: number } {
  const lines = pageLines(page, edition);
  let right = 0;
  for (const l of lines) for (const p of l.parts) right = Math.max(right, p.x1);
  const margin: { y0: number; y1: number }[] = [];
  let first: Box | null = null;
  for (const l of lines) {
    const part = l.parts.find((p) => p.key === ayah);
    if (!part) continue;
    if (!first) first = { x0: part.x0, y0: l.y0, x1: part.x1, y1: l.y1 };
    if (l.parts[l.parts.length - 1].key === ayah) margin.push({ y0: l.y0, y1: l.y1 });
  }
  return { margin, under: margin.length === 0 ? first : null, right };
}
