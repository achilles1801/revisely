// The take's strip (RECITE-44, Revisely Dev): the stretch a take recited drawn as one line, its findings as dots where
// their words are (pure). The summary as one page reads in two seconds where the reciter slipped.

import type { QuranWords } from '../recite/quranWords';

/** A place along the strip, 0 at the stretch's first word, 1 at its last: the line runs right to left, as the mushaf does. */
export interface StripPoint {
  id: string;
  at: number;
}

export interface StripLayout {
  /** Where each ayah but the last ends, 0–1: the line breaks there. */
  ayahEnds: number[];
  /** The findings, in word order. */
  dots: StripPoint[];
}

/** A word's place on the stretch `from`..`to`, 0–1 (a stretch of one word is its middle). */
export function wordAt(w: number, from: number, to: number): number {
  if (to <= from) return 0.5;
  return Math.min(1, Math.max(0, (w - from) / (to - from)));
}

/** The strip of a take: its ayat's ends and its findings' places. */
export function takeStrip(words: QuranWords, from: number, to: number, findings: readonly { id: string; w: number }[]): StripLayout {
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  const ayahEnds: number[] = [];
  for (let w = lo; w <= hi; ) {
    const r = words.ref(w);
    const end = words.verseRange(r.sura, r.ayah)[1] - 1;
    if (end >= hi) break;
    ayahEnds.push(wordAt(end + 0.5, lo, hi));
    w = end + 1;
  }
  const dots = [...findings]
    .filter((f) => f.w >= lo && f.w <= hi)
    .sort((a, b) => a.w - b.w)
    .map((f) => ({ id: f.id, at: wordAt(f.w, lo, hi) }));
  return { ayahEnds, dots };
}

/**
 * The dots' distances from the strip's start edge, in points, on a strip `width` wide with dots `size` across: in order, each
 * at least `gap` after the one before (two findings on neighbouring words would sit on one another), and all inside.
 */
export function placeDots(points: readonly StripPoint[], width: number, size: number, gap = 2): number[] {
  const room = Math.max(0, width - size);
  const out: number[] = [];
  for (const p of points) {
    const want = p.at * room;
    const prev = out.length ? out[out.length - 1] + size + gap : 0;
    out.push(Math.max(want, prev));
  }
  // Pushed past the end: pull back from the end, keeping the gaps, as far as the start allows.
  for (let i = out.length - 1; i >= 0; i--) {
    const limit = i === out.length - 1 ? room : out[i + 1] - size - gap;
    if (out[i] > limit) out[i] = Math.max(0, limit);
  }
  return out;
}
