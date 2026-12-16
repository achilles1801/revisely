// What a set of mushaf pages is, in the words a reader uses: page ranges and
// the surahs they cover ("Pages 537–556 · Al-Hadid to At-Taghabun"), rather
// than "Juz 27 + 1 more".

import { getJuzForPage, getJuzRange } from './quranData';
import { surahNameIn, type PartialPages } from './passages';
import { surahsOfPage } from './pageSurahs';
import { between, formatNumber, t } from '../i18n';

export interface PageRun {
  first: number;
  last: number;
}

/** Sorted, de-duplicated, consecutive pages joined: [1,2,3,7] → 1–3, 7. */
export function pageRuns(pages: Iterable<number>): PageRun[] {
  const sorted = [...new Set(pages)].filter((p) => Number.isInteger(p) && p >= 1 && p <= 604).sort((a, b) => a - b);
  const runs: PageRun[] = [];
  for (const p of sorted) {
    const last = runs[runs.length - 1];
    if (last && p === last.last + 1) last.last = p;
    else runs.push({ first: p, last: p });
  }
  return runs;
}

const span = (r: PageRun) => (r.first === r.last ? formatNumber(r.first) : `${formatNumber(r.first)}–${formatNumber(r.last)}`);

/** "Page 5", "Pages 537–556", "Pages 1–3, 7 and 20–22", "Pages 1–3, 7 and 3 more ranges". */
export function describePageRuns(runs: PageRun[], show = 3): string {
  if (runs.length === 0) return '';
  const one = runs.length === 1 && runs[0].first === runs[0].last;
  const label = (list: string) => (one ? t('lib.pageRanges.page', { list }) : t('lib.pageRanges.pages', { list }));
  const separator = t('lib.passages.listSeparator');
  if (runs.length <= show) {
    const parts = runs.map(span);
    const text =
      parts.length > 1 ? t('lib.passages.listAnd', { list: parts.slice(0, -1).join(separator), last: parts[parts.length - 1] }) : parts[0];
    return label(text);
  }
  const rest = runs.length - (show - 1);
  return label(t('lib.pageRanges.andMoreRanges', { list: runs.slice(0, show - 1).map(span).join(separator), count: rest }));
}

/**
 * The surahs a run covers: "Al-Mulk", "Al-Hadid to At-Taghabun". A first or last page two surahs share is named by the surahs it counts
 * for (`partial`, the partly memorized pages; MEM-24): pages 235–237 with only Yusuf memorized on 235 are "Yusuf", not "Hud to Yusuf".
 */
export function describeSurahs(run: PageRun, partial?: PartialPages): string {
  const startSurahs = surahsOfPage(run.first, partial);
  const endSurahs = surahsOfPage(run.last, partial);
  // In the app's language («الملك» in Arabic).
  const first = startSurahs[0] ? surahNameIn(startSurahs[0]) : '';
  const lastSurah = endSurahs[endSurahs.length - 1];
  const last = lastSurah ? surahNameIn(lastSurah) : first;
  return first === last ? first : t('lib.passages.fromTo', { from: first, to: last });
}

/** Surahs for up to two runs, joined; beyond that, the first and last. */
export function describeSurahRuns(runs: PageRun[], partial?: PartialPages): string {
  if (runs.length === 0) return '';
  if (runs.length <= 2) return runs.map((r) => describeSurahs(r, partial)).join(between());
  return describeSurahs({ first: runs[0].first, last: runs[runs.length - 1].last }, partial);
}

/**
 * The juz these pages make up when they are every page of one juz, or of juz in
 * a row, and nothing else: { first: 1, last: 2 }. Otherwise null. Juz start on
 * the same pages in both prints (lib/mushafEdition).
 */
export function wholeJuzRun(pages: Iterable<number>): { first: number; last: number } | null {
  const sorted = [...new Set(pages)].filter((p) => Number.isInteger(p) && p >= 1 && p <= 604).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const first = getJuzForPage(sorted[0]);
  const last = getJuzForPage(sorted[sorted.length - 1]);
  const start = getJuzRange(first).start;
  const end = getJuzRange(last).end;
  if (sorted[0] !== start || sorted[sorted.length - 1] !== end || sorted.length !== end - start + 1) return null;
  return { first, last };
}

/** "Juz 1", "Juz 1–2". */
export function juzRunLabel(run: { first: number; last: number }): string {
  return run.first === run.last ? t('lib.pageRanges.juz', { n: run.first }) : t('lib.pageRanges.juzRange', { from: run.first, to: run.last });
}

/**
 * What a revision covered, in words. On the juz plan, when the pages genuinely
 * revised (`revised`, by default `pages`) are whole juz in a row: "Juz 1",
 * "Juz 1–2". Otherwise the surahs of `pages`: "Al-Fatihah to Al-Baqarah".
 * Whole juz with other pages besides keep the surahs. Every place that names
 * a session's or a revision's pages goes through this.
 */
export function describeRevised(
  pages: readonly number[],
  opts: { juzPlan?: boolean; revised?: readonly number[]; partial?: PartialPages } = {},
): string {
  if (opts.juzPlan) {
    const run = wholeJuzRun(opts.revised ?? pages);
    if (run) return juzRunLabel(run);
  }
  return describeSurahRuns(pageRuns(pages), opts.partial);
}
