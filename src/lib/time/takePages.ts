// How long a take spent on each page it recited (SESS-12, Revisely Dev; Majd, Dec 6 2026: "pace is still messed up"): by when it reached
// each page's first word (the checker's word times), else shared by the words each page had. Pace knows a page only by its own seconds,
// and a take with no timer and "Count my time" off gave its pages none.

import type { QuranWords } from '../recite/quranWords';

/** Each page's milliseconds in a take of `secs` over words `from`..`to`; `timeOf`: seconds into the take a word was reached, if known. */
export function takePageMs(
  words: Pick<QuranWords, 'pageOf' | 'pageRange'>,
  from: number,
  to: number,
  secs: number,
  timeOf?: ((w: number) => number | null) | null,
): Record<string, number> {
  if (!(secs > 0) || to < from) return {};
  const pages: { page: number; first: number; count: number }[] = [];
  for (let page = words.pageOf(from); page <= words.pageOf(to); page++) {
    const [start, end] = words.pageRange(page);
    const first = Math.max(start, from);
    const last = Math.min(end - 1, to);
    if (last >= first) pages.push({ page, first, count: last - first + 1 });
  }
  if (pages.length === 0) return {};
  const total = secs * 1000;
  // By the word times, where each page's first word has one and they run forward.
  const at = pages.map((p, i) => (i === 0 ? 0 : timeOf?.(p.first) ?? null));
  const timed = at.every((t, i) => t != null && t >= 0 && t * 1000 <= total && (i === 0 || t >= (at[i - 1] as number)));
  const out: Record<string, number> = {};
  if (timed) {
    pages.forEach((p, i) => {
      const start = (at[i] as number) * 1000;
      const end = i + 1 < pages.length ? (at[i + 1] as number) * 1000 : total;
      if (end > start) out[String(p.page)] = Math.round(end - start);
    });
    return out;
  }
  const words_ = pages.reduce((n, p) => n + p.count, 0);
  for (const p of pages) out[String(p.page)] = Math.round((total * p.count) / words_);
  return out;
}
