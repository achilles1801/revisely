// What Insights' one-line taps open (the NOTE's proposals; mocks i7 and i10): the memorized pages not
// revised in the range, and a month of memorizing. Pure: InsightsView draws them.

import { timedPageCount } from './time/timed';
import { getJuzForPage, getPagesForJuz } from './quranData';
import { ayahsOfItem, memorizedItemAyahs, memorizedItemShare, shareTenths, type MemorizationItemLike } from './memorizedAyahs';
import { describeAyahs, describePassage } from './passages';
import { formatDayLong } from './activityFormat';
import { lastRevisedWords } from './recency';
import { t, weekdayName } from '../i18n';
import { dayNumber, daysBetween } from './dayKeys';
import { hourRange } from './insightsView';

// A day, or a timestamp whose first ten characters are its day (a page's record).

export interface UncoveredRow {
  /** A whole memorized juz not revised in the range, or a run of pages inside a juz. */
  kind: 'juz' | 'passage';
  /** The juz it opens (ACT-21). */
  juz: number;
  /** "Juz 4", "Al-Mulk 1–12". */
  label: string;
  /** "Ali 'Imran to An-Nisa · Last revised 41 days ago", "Memorized today, not revised yet" (lib/recency). */
  detail: string;
  pages: number[];
}

function runs(pages: number[]): number[][] {
  const out: number[][] = [];
  for (const p of [...pages].sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && p === last[last.length - 1] + 1) last.push(p);
    else out.push([p]);
  }
  return out;
}


/**
 * The memorized pages not revised in the range (i7), in mushaf order: a memorized juz none of whose
 * memorized pages was revised as one row ("Juz 4"), otherwise each run of such pages ("Al-Mulk 1–12").
 * A run memorized in the range and never revised says so ("Memorized today, not revised yet").
 */
export function uncoveredRows(input: {
  memorized: Set<number>;
  /** Each page's last revision (YYYY-MM-DD), when there was one. */
  last: Map<number, string>;
  /** When each page was memorized (YYYY-MM-DD), when known. */
  memorizedOn?: Map<number, string>;
  today: string;
  window: number;
}): UncoveredRow[] {
  const { memorized, last, today, window } = input;
  const covered = (p: number) => {
    const d = last.get(p);
    return d != null && daysBetween(d, today) < window && daysBetween(d, today) >= 0;
  };
  const rows: UncoveredRow[] = [];
  for (let juz = 1; juz <= 30; juz++) {
    const pages = getPagesForJuz(juz).filter((p) => getJuzForPage(p) === juz);
    const mine = pages.filter((p) => memorized.has(p));
    const open = mine.filter((p) => !covered(p));
    if (open.length === 0) continue;
    const age = (ps: number[]): number | null => {
      let newest: string | null = null;
      for (const p of ps) {
        const d = last.get(p);
        if (d && (newest == null || d > newest)) newest = d;
      }
      return newest ? daysBetween(newest, today) : null;
    };
    if (open.length === mine.length && mine.length * 2 >= getPagesForJuz(juz).length) {
      rows.push({
        kind: 'juz',
        juz,
        label: t('lib.insights.juz', { n: juz }),
        detail: t('lib.insights.detail', { what: describePassage(open, { form: 'short', wholeJuz: false }), last: lastRevisedWords(age(open)) }),
        pages: open,
      });
      continue;
    }
    for (const run of runs(open)) {
      const ago = age(run);
      const on = run.map((p) => input.memorizedOn?.get(p)).filter((d): d is string => !!d).sort().pop();
      const fresh = ago == null && on != null && daysBetween(on, today) < window;
      rows.push({
        kind: 'passage',
        juz,
        label: describePassage(run, { form: 'short' }),
        detail: fresh
          ? on === today
            ? t('lib.insights.memorizedToday')
            : t('lib.insights.memorizedOn', { day: formatDayLong(on!) })
          : lastRevisedWords(ago),
        pages: run,
      });
    }
  }
  return rows;
}

export interface MonthOfMemorizing {
  month: string;
  pages: number;
  /** All of the month's pages, by surah ("Al-Ma'idah 32–82"). */
  passage: string;
  /** Its memorizations, newest first: each opens its day. */
  items: { day: string; label: string; when: string; pages: number }[];
}

/** A memorization in words: by its ayahs when it was added by the ayah ("Al-'Asr", never its whole page), else its pages. */
function memorizationWords(items: readonly MemorizationItemLike[]): string {
  return items.some((i) => i.verses && i.verses.length > 0)
    ? describeAyahs(new Set(items.flatMap((i) => ayahsOfItem(i))), { form: 'short' })
    : describePassage([...new Set(items.flatMap((i) => i.pages))], { form: 'short' });
}

/**
 * One month of memorization items (i10): its total by page share (MEM-2), its passage, its items newest first. An item
 * that left part of a page is counted in ayahs, as its day counts it (MEM-1).
 */
export function monthOfMemorizing(items: readonly MemorizationItemLike[], month: string): MonthOfMemorizing {
  const mine = items.filter((i) => i.day.startsWith(`${month}-`) && i.pages.length > 0).sort((a, b) => b.day.localeCompare(a.day));
  return {
    month,
    pages: shareTenths(mine.reduce((n, i) => n + memorizedItemShare(i), 0)),
    passage: memorizationWords(mine),
    items: mine.map((i) => {
      const share = memorizedItemShare(i);
      const day = formatDayLong(i.day);
      return {
        day: i.day,
        label: memorizationWords([i]),
        when:
          Math.abs(share - Math.round(share)) < 1e-6
            ? t('lib.insights.dayPages', { day, count: Math.round(share) })
            : t('lib.insights.dayAyahs', { day, count: memorizedItemAyahs(i) }),
        pages: shareTenths(share),
      };
    }),
  };
}

// ── The hours scrub (i8) ─────────────────────────────────────────────────

/** Minutes as "54 min", "5 h 54 min", "2 h". */
export function minutesWords(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 60) return t('lib.insights.minutes', { n: m });
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest > 0 ? t('lib.insights.hoursMinutes', { h, m: rest }) : t('lib.insights.hours', { h });
}

/** One hour held on the bars: "6–7 AM · 5 h 54 min" over "15 sessions in 30 days, the last on Monday". */
export function hourDetail(
  items: { day: string; occurredAt?: number | null; minutes: number | null }[],
  today: string,
  window: number,
  /** "in 30 days", "since 9 September". */
  inWords: string,
  hour: number,
): { title: string; detail: string } {
  let minutes = 0;
  const days: string[] = [];
  let sessions = 0;
  for (const i of items) {
    const age = daysBetween(i.day, today);
    if (i.occurredAt == null || i.minutes == null || i.minutes <= 0 || age < 0 || age >= window) continue;
    let at = new Date(i.occurredAt);
    let left = i.minutes;
    let here = 0;
    while (left > 0) {
      const take = Math.min(left, 60 - at.getMinutes());
      if (at.getHours() === hour) here += take;
      left -= take;
      at = new Date(at.getTime() + take * 60_000);
    }
    if (here > 0) {
      minutes += here;
      sessions++;
      days.push(i.day);
    }
  }
  // In the app's language («٦–٧ ص» in Arabic): it was written "6–7 AM" in every language.
  const range = hourRange(hour, hour + 1);
  if (sessions === 0) return { title: range, detail: t('lib.insights.nothingTimed', { span: inWords }) };
  const last = days.sort().pop()!;
  const ago = daysBetween(last, today);
  const when =
    ago === 0
      ? t('lib.insights.today')
      : ago === 1
        ? t('lib.insights.yesterday')
        : ago < 7
          ? t('lib.insights.onDay', { day: weekdayName(new Date(`${last}T00:00:00Z`), 'long', 'UTC') })
          : t('lib.insights.onDay', { day: formatDayLong(last) });
  return {
    title: t('lib.insights.hourTitle', { range, time: minutesWords(minutes) }),
    detail: t('lib.insights.sessions', { count: sessions, span: inWords, when }),
  };
}

// ── Pace's timed revisions (i11) ─────────────────────────────────────────

export interface TimedRevision {
  day: string;
  /** "Juz 28", "Al-Mulk to Al-Qalam". */
  label: string;
  /** "Today · 18 pages in 34 min". */
  detail: string;
  /** Minutes a page. */
  perPage: number;
}

/**
 * Each revision in the window with its time (newest first), its minutes a page, and how many had no
 * time (Pace counts only timed ones, ACT-4).
 */
export function timedRevisions(
  revised: { day: string; countsFor?: string; pages: number[]; timedPages?: number[]; minutes: number | null }[],
  today: string,
  window: number,
): { list: TimedRevision[]; untimed: number } {
  const inWindow = revised.filter((r) => {
    const age = daysBetween(r.day, today);
    return age >= 0 && age < window && r.pages.length > 0 && (r.countsFor == null || r.countsFor === r.day);
  });
  const timed = inWindow.filter((r) => r.minutes != null && r.minutes > 0).sort((a, b) => b.day.localeCompare(a.day));
  const dayWord = (day: string) => {
    const ago = daysBetween(day, today);
    if (ago === 0) return t('lib.insights.todayTitle');
    if (ago === 1) return t('lib.insights.yesterdayTitle');
    if (ago < 7) return weekdayName(new Date(`${day}T00:00:00Z`), 'long', 'UTC');
    return formatDayLong(day);
  };
  return {
    list: timed.map((r) => ({
      day: r.day,
      label: describePassage(r.pages, { form: 'short' }),
      detail: t('lib.insights.timedDetail', { day: dayWord(r.day), count: timedPageCount(r), time: minutesWords(r.minutes!) }),
      perPage: r.minutes! / timedPageCount(r),
    })),
    untimed: inWindow.length - timed.length,
  };
}
