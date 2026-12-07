// Grading the checker (RECITE-39, Revisely Dev; Majd, Dec 6 2026: "if improving our model to be better than tarteel is an
// option then why r we not doing that, there's no point in waiting"). To know whether Recite is better than Tarteel the
// lab needs a truth from real recitations, and every number so far comes from professionals with slips planted in. So
// after a take Majd says of each of its marks whether the checker was right (a real mistake) or wrong (said right), and
// taps a word it missed ("Missed one here", with its kind). The answers are kept with the take's record (its `truth`),
// and functions/scripts/recite-truth.js exports them for the lab, beside the take's kept audio.
//
// Labels only: an answer never changes a mark, the score or what Recite remembers ("Not a mistake" is still how a mark
// goes). Pure functions here; the reader's layer writes the record.

import type { MarkKind } from '../reciteLive/contract';

/** Of a mark: the checker was right (a real mistake here) or wrong (it was said right). */
export type MarkVerdict = 'right' | 'wrong';

/** A word the checker missed, as heard: what kind of mistake it was. */
export const MISSED_KINDS = ['word', 'harakat', 'letter', 'skipped', 'tajweed'] as const satisfies readonly MarkKind[];
export type MissedKind = (typeof MISSED_KINDS)[number];

export interface TakeTruth {
  /** One answer per mark id, with when it was given (ms). */
  marks: { id: string; v: MarkVerdict; at: number }[];
  /** Words with no mark that had a mistake, one per word, with its kind and when (ms). */
  missed: { w: number; kind: MissedKind; at: number }[];
}

/** Firestore's limits (the rules check the same): a take's marks and its removed ones, and as many missed. */
export const MAX_TRUTH_MARKS = 500;
export const MAX_MISSED = 300;

const NONE: TakeTruth = { marks: [], missed: [] };

/** The answer given for mark `id`, if any. */
export function verdictOf(truth: TakeTruth | null | undefined, id: string): MarkVerdict | null {
  return truth?.marks.find((m) => m.id === id)?.v ?? null;
}

/** The kind of mistake said to be missed at word `w`, if any. */
export function missedAt(truth: TakeTruth | null | undefined, w: number): MissedKind | null {
  return truth?.missed.find((m) => m.w === w)?.kind ?? null;
}

/** Nothing answered yet. */
export const isEmptyTruth = (truth: TakeTruth | null | undefined): boolean => !truth || (truth.marks.length === 0 && truth.missed.length === 0);

/** The truth with mark `id` answered `v` (null takes the answer back). Absent when nothing is left. */
export function withVerdict(truth: TakeTruth | null | undefined, id: string, v: MarkVerdict | null, at: number): TakeTruth | undefined {
  const base = truth ?? NONE;
  const marks = base.marks.filter((m) => m.id !== id);
  if (v) marks.push({ id, v, at });
  return tidy({ marks: marks.slice(-MAX_TRUTH_MARKS), missed: base.missed });
}

/** The truth with a mistake of `kind` missed at word `w` (null takes it back). Absent when nothing is left. */
export function withMissed(truth: TakeTruth | null | undefined, w: number, kind: MissedKind | null, at: number): TakeTruth | undefined {
  const base = truth ?? NONE;
  const missed = base.missed.filter((m) => m.w !== w);
  if (kind) missed.push({ w, kind, at });
  missed.sort((a, b) => a.w - b.w);
  return tidy({ marks: base.marks, missed: missed.slice(0, MAX_MISSED) });
}

const tidy = (truth: TakeTruth): TakeTruth | undefined => (isEmptyTruth(truth) ? undefined : truth);

/** "Graded 3 of 5": how many of the marks have an answer (the summary's line). */
export function gradedCount(truth: TakeTruth | null | undefined, markIds: readonly string[]): number {
  return markIds.filter((id) => verdictOf(truth, id) != null).length;
}

// ------------------------------------------------------------------ Firestore's shape

/** The document's `truth` (absent when nothing is answered). */
export function storedTruth(truth: TakeTruth | null | undefined): { truth?: Record<string, unknown> } {
  if (isEmptyTruth(truth)) return {};
  return {
    truth: {
      marks: truth!.marks.slice(0, MAX_TRUTH_MARKS).map((m) => ({ id: m.id, v: m.v, at: m.at })),
      missed: truth!.missed.slice(0, MAX_MISSED).map((m) => ({ w: m.w, kind: m.kind, at: m.at })),
    },
  };
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** The truth from the document: damaged entries dropped, one per mark and per word (the latest). */
export function truthFromStored(raw: unknown): { truth?: TakeTruth } {
  if (!raw || typeof raw !== 'object') return {};
  const r = raw as { marks?: unknown; missed?: unknown };
  const marks = new Map<string, TakeTruth['marks'][number]>();
  if (Array.isArray(r.marks)) {
    for (const m of r.marks) {
      if (!m || typeof m !== 'object') continue;
      const { id, v, at } = m as { id?: unknown; v?: unknown; at?: unknown };
      if (typeof id !== 'string' || !id || (v !== 'right' && v !== 'wrong')) continue;
      marks.set(id, { id, v, at: num(at) ?? 0 });
    }
  }
  const missed = new Map<number, TakeTruth['missed'][number]>();
  if (Array.isArray(r.missed)) {
    for (const m of r.missed) {
      if (!m || typeof m !== 'object') continue;
      const { w, kind, at } = m as { w?: unknown; kind?: unknown; at?: unknown };
      const word = num(w);
      if (word == null || !Number.isInteger(word) || word < 0 || !MISSED_KINDS.includes(kind as MissedKind)) continue;
      missed.set(word, { w: word, kind: kind as MissedKind, at: num(at) ?? 0 });
    }
  }
  const truth = tidy({ marks: [...marks.values()], missed: [...missed.values()].sort((a, b) => a.w - b.w) });
  return truth ? { truth } : {};
}
