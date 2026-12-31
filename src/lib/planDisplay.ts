/**
 * Display helpers for the schedule editor: human-readable summaries of a day
 * and the memorized-content groupings used by the pickers. Pure, no React.
 */
import {
  getAllSurahs,
  getJuzForPage,
  getJuzName,
  getSurahsForPage,
} from './quranData';
import { describePassage, placeOfPage, surahNameIn, type PartialPages } from './passages';
import { countsFor } from './pageSurahs';
import { pageRuns } from './pageRanges';
import { between, formatNumber, t } from '../i18n';

export interface MemorizedSurahGroup {
  number: number;
  name: string;
  nameArabic: string;
  /** Memorized pages of this surah, ascending. */
  pages: number[];
  /** Total pages the surah spans in the Mushaf. */
  totalPages: number;
  startPage: number;
}

export interface MemorizedJuzGroup {
  juz: number;
  name: string;
  /** Memorized pages of this juz, ascending. */
  pages: number[];
  startPage: number;
}

/**
 * Every surah with at least one memorized page. Uses the surah's full page
 * span, so short surahs sharing a page (e.g. An-Nasr on 603) are listed too;
 * a page it shares counts for it only by its own memorized ayahs there
 * (`partial`, the partly memorized pages; MEM-24), so beginning Yusuf on
 * page 235 doesn't list Hud.
 */
export function memorizedSurahGroups(memorized: number[], partial?: PartialPages): MemorizedSurahGroup[] {
  const set = new Set(memorized);
  const out: MemorizedSurahGroup[] = [];
  for (const s of getAllSurahs()) {
    const pages: number[] = [];
    for (let p = s.startPage; p <= s.endPage; p++) if (set.has(p) && countsFor(p, s.number, partial)) pages.push(p);
    if (pages.length > 0) {
      out.push({
        number: s.number,
        name: s.name,
        nameArabic: s.nameArabic,
        pages,
        totalPages: s.endPage - s.startPage + 1,
        startPage: s.startPage,
      });
    }
  }
  return out;
}

/** Every juz with at least one memorized page (by page juz). */
export function memorizedJuzGroups(memorized: number[]): MemorizedJuzGroup[] {
  const map = new Map<number, number[]>();
  for (const p of Array.from(new Set(memorized)).sort((a, b) => a - b)) {
    const juz = getJuzForPage(p);
    const arr = map.get(juz) ?? [];
    arr.push(p);
    map.set(juz, arr);
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => a - b)
    .map(([juz, pages]) => ({ juz, name: getJuzName(juz), pages, startPage: pages[0] }));
}

/** "p. 22–31", "p. 5, 7–9", "p. 1–3, 10–12 +2 more" */
export function pageRangeLabel(pages: number[], maxRuns = 2): string {
  const sorted = Array.from(new Set(pages)).sort((a, b) => a - b);
  if (sorted.length === 0) return '';
  const runs: [number, number][] = [];
  for (const p of sorted) {
    const last = runs[runs.length - 1];
    if (last && p === last[1] + 1) last[1] = p;
    else runs.push([p, p]);
  }
  const shown = runs
    .slice(0, maxRuns)
    .map(([a, b]) => (a === b ? formatNumber(a) : `${formatNumber(a)}–${formatNumber(b)}`))
    .join(t('lib.passages.listSeparator'));
  const more = runs.length - maxRuns;
  return more > 0 ? t('lib.plan.pagesShortMore', { list: shown, count: more }) : t('lib.plan.pagesShort', { list: shown });
}

function juzTitle(juzList: number[]): string {
  if (juzList.length === 1) return t('lib.plan.juz', { n: juzList[0] });
  const contiguous = juzList.every((j, i) => i === 0 || j === juzList[i - 1] + 1);
  if (contiguous) return t('lib.plan.juzRange', { from: juzList[0], to: juzList[juzList.length - 1] });
  if (juzList.length <= 3) return t('lib.plan.juzList', { list: juzList.map((j) => formatNumber(j)).join(t('lib.passages.listSeparator')) });
  return t('lib.plan.juzRange', { from: juzList[0], to: juzList[juzList.length - 1] });
}

export function pageCountLabel(n: number): string {
  return t('lib.plan.pages', { count: n });
}

/** Words that stay on one line together: a date ("Fri, 6 Nov"), a count and what it counts ("6 pages"). */
export const unbroken = (words: string): string => words.replace(/ /g, '\u00a0');

/** Surah names on these pages in order, deduped, in the app's language: "Al-Baqarah, Al-Imran +2". */
export function surahNamesLabel(pages: number[], max = 2): string {
  const names: string[] = [];
  const seen = new Set<number>();
  for (const p of Array.from(new Set(pages)).sort((a, b) => a - b)) {
    for (const s of getSurahsForPage(p)) {
      if (!seen.has(s.number)) {
        seen.add(s.number);
        names.push(surahNameIn(s.number));
      }
    }
  }
  const separator = t('lib.passages.listSeparator');
  if (names.length <= max) return names.join(separator);
  return `${names.slice(0, max).join(separator)} +${formatNumber(names.length - max)}`;
}

export interface DaySummary {
  title: string;
  subtitle: string;
  isRest: boolean;
}

/**
 * Row copy for one cycle day: the juz, then the surahs in the day's order ("Al-Mujadila
 * to At-Tahrim", "Al-'Asr to An-Nas, then Al-Fatihah, then An-Naba to At-Takwir": short,
 * lib/passages) and how many pages. A day of scattered pages (more than three runs,
 * weakest first) lists its surahs' names instead.
 */
export function summarizeDay(pages: number[]): DaySummary {
  if (pages.length === 0) {
    return { title: t('lib.plan.restDay'), subtitle: t('lib.plan.nothingScheduled'), isRest: true };
  }
  const juzList = Array.from(new Set(pages.map(getJuzForPage))).sort((a, b) => a - b);
  const surahs =
    pageRuns(pages).length <= 3
      ? describePassage(pages, { form: 'short', wholeJuz: false, order: 'given', max: 3 })
      : surahNamesLabel(pages);
  return {
    title: juzTitle(juzList),
    subtitle: [surahs, pageCountLabel(pages.length)].filter(Boolean).join(between()),
    isRest: false,
  };
}

/**
 * "Al-Hadid, 2nd page" / "Juz 27 · p. 538" for a start-point row: where the page begins, the page a quiet detail. A page
 * that opens a juz is named by it, so its detail is the page alone.
 */
export function describeStartPage(page: number | null): { title: string; subtitle: string } {
  if (page == null) return { title: t('lib.plan.beginning'), subtitle: '' };
  const juz = getJuzForPage(page);
  const title = placeOfPage(page);
  return {
    title,
    subtitle: title === t('lib.passages.juz', { n: juz }) ? t('lib.plan.pagesShort', { list: page }) : t('lib.plan.startDetail', { juz, page }),
  };
}
