import type { JournalEntry, JournalKind, JournalNote, ReadingSession, RevisionLog, User } from '../types';
import { isRevisionActivity, normalizeReadingSession } from './activity';
import { catchUpPagesOf } from './aheadCredit';
import { formatMinutesShort } from './activityHeatmap';
import { formatEntryTime, formatEntryTimeAsDay, isJournalNoteEmpty, JournalFilter, journalFilterRange } from './journal';
import { describePageRuns, pageRuns } from './pageRanges';
import { describeAyahs, describePassage, describeSession, plainText } from './passages';
import { pageOfAyah } from './ayahKeys';
import { minutesOf, type MemorizingSession } from './memorizing/session';
import { revisesByJuz } from './planBuilder';
import { getSurahsForPage } from './quranData';
import { formatClock } from './readingTimer';
import { spotTestOutcome } from './spotTests';
import type { SpotTestRecord } from './reciteMemory/record';
import { between, formatDate, formatDay, t } from '../i18n';

// Activity as single things done (a revision session, a timed reading, a
// recording, a day's log), newest first: Recent on Activity and Home, and the
// searchable list behind "See all" (new design). There, in Revisely Dev, a spot
// test is one too (RMEM-5, ACT-34).

export type ActivityKind = 'revision' | 'reading' | 'recording' | 'log' | 'spotTest' | 'memorizing';

/** Every account's kinds; All activity adds Recitations and Spot tests after Revision where Recite keeps takes, and Memorizing (MEM-19). */
export const ACTIVITY_KINDS: ActivityKind[] = ['revision', 'reading', 'recording', 'log'];

export const ACTIVITY_KIND_LABELS: Record<ActivityKind, string> = {
  get revision() {
    return t('lib.activity.kindRevision');
  },
  get reading() {
    return t('lib.activity.kindReading');
  },
  get recording() {
    return t('lib.activity.kindRecording');
  },
  get log() {
    return t('lib.activity.kindLog');
  },
  get spotTest() {
    return t('lib.activity.kindSpotTest');
  },
  get memorizing() {
    return t('lib.activity.kindMemorizing');
  },
};

/** A kind's word on All activity's filter: with the journal's new look the daily log's is the day's own, "Notes" (ACT-34). */
export const activityKindLabel = (kind: ActivityKind, asDay: boolean): string =>
  asDay && kind === 'log' ? t('activity.day.notes') : ACTIVITY_KIND_LABELS[kind];

/**
 * What a spot test's item needs: the take (one with `spotTest`), and what the screen names from the word data, its ayat
 * ("Ar-Ra'd 1–4"), how it went ("1 mistake") and its pages.
 */
export interface SpotTestItemSource {
  take: { id: string; day: string; createdAt: number; spotTest: Pick<SpotTestRecord, 'finished'> };
  passage: string;
  result: string;
  pages: number[];
}

/** What the list needs of a recording (lib/recordings' RecordingMeta has it). */
export interface RecordingItemSource {
  id: string;
  day: string;
  createdAt: number;
  durationMs: number;
  kind?: string;
  pageMarks?: { page: number }[];
}

export interface ActivityItem {
  key: string;
  kind: ActivityKind;
  /** Revision day, 'YYYY-MM-DD'. */
  day: string;
  /** Orders items within a day (newest first). */
  at: number;
  /** What happened: "Revised 20 pages". */
  title: string;
  /** The specifics, surahs and juz first: "Al-Ahqaf to Adh-Dhariyat · 41 min" (lib/passages, short). */
  detail: string;
  /** A revision session with every page revised. */
  done?: boolean;
  /** What a log entry is, named and drawn as its day does (ACT-34); none without the journal's new look. */
  entry?: JournalKind;
  log?: RevisionLog;
  recordingId?: string;
  /** A spot test's take and the page it starts on: it opens there, with its marks, as a take does. */
  take?: { id: string; page: number };
  /** The words a search matches, lowercased, each after a space. */
  search: string;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** A session's pages: its whole assignment where known, else what was marked. */
export function sessionPages(log: RevisionLog): number[] {
  return log.assignedPages && log.assignedPages.length > 0
    ? log.assignedPages
    : [...log.pagesRevised, ...(log.pagesSkipped ?? [])];
}

/** What pages hold, by surah and juz (never page numbers), short for a one-line detail. */
const passageText = (pages: number[]) => describePassage(pages, { form: 'short', max: 2 });

function dateWords(day: string): string {
  return [
    formatDay(day, { weekday: 'long' }),
    formatDay(day, { month: 'long', day: 'numeric' }),
    formatDay(day, { month: 'short', day: 'numeric' }),
    day,
  ].join(' ');
}

/** Lowercase words, separators ("·", "–", "-", ",") as spaces: "Al-Kahf" → "al kahf". */
function words(text: string): string {
  return text.toLowerCase().replace(/[·،–—\-,:()]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Every surah on the pages, not only the first and last the detail names. */
function surahNames(pages: number[]): string {
  const names = new Set<string>();
  for (const p of new Set(pages)) for (const s of getSurahsForPage(p)) names.add(s.name);
  return [...names].join(' ');
}

function item(base: Omit<ActivityItem, 'search'>, pages: number[] = []): ActivityItem {
  // The page numbers and ayahs aren't shown, but a search for "pages 503" or "baqarah 142" still finds them.
  const hidden = pages.length > 0 ? [describePageRuns(pageRuns(pages)), plainText(describePassage(pages))] : [];
  const text = [
    base.title,
    plainText(base.detail),
    surahNames(pages),
    ...hidden,
    activityKindLabel(base.kind, base.entry != null),
    dateWords(base.day),
  ];
  return { ...base, search: ` ${words(text.join(' '))}` };
}

/**
 * Catch-up pages that were the session's day's assignment: Keep daily amount filled the day with
 * them (SESS-7). They are credited to the days they were missed, but they are what the day revised.
 */
function catchUpAssigned(log: RevisionLog): number[] {
  const assigned = new Set(log.assignedPages ?? []);
  return catchUpPagesOf(log).filter((p) => assigned.has(p));
}

/**
 * The pages a session revised for its own day: revised, less those credited ahead to later days. A page
 * of the day's own that was revised again for a later day (a new round past the cycle's end, AHEAD-3) is
 * still the day's.
 */
export function ownRevised(log: RevisionLog): number[] {
  const ahead = new Set(Object.values(log.ahead ?? {}).flat());
  const assigned = new Set(log.assignedPages ?? []);
  return [...log.pagesRevised.filter((p) => !ahead.has(p) || assigned.has(p)), ...catchUpAssigned(log)];
}

/** How items name what was revised: `juzPlan` is the account's plan (planBuilder's revisesByJuz). */
export interface ActivityLabelOptions {
  juzPlan?: boolean;
  /** A log entry as its day names it: "Note", "Revised elsewhere", "Memorized", "9:40 PM" (the journal's new look, ACT-34). */
  asDay?: boolean;
}

/** A log entry's name, as on the day: a note, or what was revised or memorized away from the app. */
const ENTRY_NAME: Record<JournalKind, () => string> = {
  note: () => t('lib.journal.note'),
  revision: () => t('activity.elsewhere.title'),
  memorization: () => t('activity.day.memorized'),
};

/** The pages revised ahead for `day` by the sessions of the days before it (AHEAD-2). */
export function revisedAheadFor(logs: readonly RevisionLog[], day: string): number[] {
  return [...new Set(logs.filter((l) => l.date < day).flatMap((l) => l.ahead?.[day] ?? []))];
}

/**
 * A session's row: "Revised 9 of 10 pages", or "Revised 10 pages" with them all. `doneBefore` (revisedAheadFor): the day's
 * pages revised ahead on the days before it. They were done, so the session needed only the rest, and revising those is
 * all of it (AHEAD-2; Majd, Dec 14 2026: "9/10 makes it seem like i missed a page today").
 */
export function revisionItem(log: RevisionLog, opts: ActivityLabelOptions = {}, doneBefore: readonly number[] = []): ActivityItem {
  const pages = sessionPages(log);
  const own = new Set([...log.pagesRevised, ...catchUpAssigned(log)]);
  const before = new Set(doneBefore.filter((p) => pages.includes(p) && !own.has(p)));
  const total = pageRuns(pages).reduce((n, r) => n + r.last - r.first + 1, 0) - before.size;
  const revised = log.pagesRevised.length + catchUpAssigned(log).length;
  const minutes = log.durationMinutes && log.durationMinutes > 0 ? formatMinutesShort(log.durationMinutes) : null;
  return item({
    key: `revision-${log.id}`,
    kind: 'revision',
    day: log.date,
    // No time is stored: a day's session leads that day.
    at: Number.MAX_SAFE_INTEGER,
    title: total > revised ? t('lib.activity.revisedOf', { revised, count: total }) : t('lib.activity.revisedPages', { count: revised }),
    // What was revised, by surah or juz (SESS-5), then the time.
    detail: [describeSession(pages, { form: 'short', max: 2, juzPlan: opts.juzPlan, revised: ownRevised(log) }), minutes]
      .filter(Boolean)
      .join(between()),
    done: total > 0 && revised >= total,
    log,
  }, pages);
}

function readingItem(s: ReadingSession): ActivityItem {
  const time = s.durationSeconds < 60 ? `${Math.round(s.durationSeconds)}s` : formatMinutesShort(Math.round(s.durationSeconds / 60));
  const pages = s.pages.length > 0 ? s.pages : s.pagesVisited;
  return item({
    key: `reading-${s.id}`,
    kind: 'reading',
    day: s.date,
    at: s.endedAt,
    title: t('lib.activity.readFor', { time }),
    detail: pages.length > 0 ? passageText(pages) : t('lib.activity.timedSession'),
  }, pages);
}

function recordingItem(r: RecordingItemSource): ActivityItem {
  const pages = (r.pageMarks ?? []).map((m) => m.page);
  return item({
    key: `recording-${r.id}`,
    kind: 'recording',
    day: r.day,
    at: r.createdAt,
    title: t('lib.activity.recorded', { time: formatClock(r.durationMs) }),
    detail: [passageText(pages), r.kind === 'revision' ? t('lib.activity.duringRevision') : t('lib.activity.whileReading')]
      .filter(Boolean)
      .join(between()),
    recordingId: r.id,
  }, pages);
}

/** One note of a day's log: its time, what it says, its minutes. */
function logItem(day: JournalEntry, note: JournalNote, user?: User | null, asDay = false): ActivityItem {
  const text = note.text.trim();
  if (asDay) {
    // The name says what it is, so the words are the person's own (no "Revised …" before them).
    const parts = [formatEntryTimeAsDay(note.at, day.date, user), text || null, note.minutes ? formatMinutesShort(note.minutes) : null];
    return item({
      key: `log-${day.date}-${note.id}`,
      kind: 'log',
      day: day.date,
      at: note.at,
      title: ENTRY_NAME[note.kind](),
      detail: parts.filter(Boolean).join(between()),
      entry: note.kind,
    });
  }
  const said =
    note.kind === 'memorization' ? t('lib.activity.logMemorized', { text }) : note.kind === 'revision' ? t('lib.activity.logRevised', { text }) : text;
  const parts = [
    formatEntryTime(note.at, day.date, user),
    said || null,
    note.minutes ? formatMinutesShort(note.minutes) : null,
  ].filter(Boolean);
  return item({
    key: `log-${day.date}-${note.id}`,
    kind: 'log',
    day: day.date,
    at: note.at,
    title: t('lib.activity.dailyLog'),
    detail: parts.join(between()),
  });
}

/** A spot test (ACT-34): how it ended ("Spot test · Stopped early"), then its ayat and how it went. */
export function spotTestItem({ take, passage, result, pages }: SpotTestItemSource): ActivityItem {
  return item({
    key: `spot-${take.id}`,
    kind: 'spotTest',
    day: take.day,
    at: take.createdAt,
    title: t('lib.activity.spotTest', { outcome: spotTestOutcome(take.spotTest) }),
    detail: [passage, result].filter(Boolean).join(between()),
    take: { id: take.id, page: pages[0] ?? 1 },
  }, pages);
}

/** A memorizing session (MEM-19): how long, then what it marked, or the pages it was on. */
function memorizingItem(s: MemorizingSession): ActivityItem {
  const pages = s.ayahs.length > 0 ? [...new Set(s.ayahs.map((k) => pageOfAyah(k)))] : s.pages;
  const minutes = minutesOf(s);
  return item({
    key: `memorizing-${s.id}`,
    kind: 'memorizing',
    day: s.day,
    at: s.endedAt,
    title: minutes > 0 ? t('lib.activity.memorizingFor', { time: formatMinutesShort(minutes) }) : t('lib.activity.kindMemorizing'),
    detail: s.ayahs.length > 0 ? describeAyahs(s.ayahs, { form: 'compact', max: 2 }) : pages.length > 0 ? passageText(pages) : '',
  }, pages);
}

function weekdayName(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return formatDate(new Date(y, m - 1, d), { weekday: 'short' });
}

/**
 * A session's pages revised ahead (lib/aheadCredit): one item on the day they
 * were revised ("Revised ahead for Wed"). Nothing goes on the day they count
 * for: Activity shows what was done on each day, and that day may not have
 * started yet (DAY-9). Home and the schedule still count them for it.
 */
function aheadItems(log: RevisionLog, opts: ActivityLabelOptions = {}): ActivityItem[] {
  const out: ActivityItem[] = [];
  for (const [day, pages] of Object.entries(log.ahead ?? {})) {
    if (!DAY_RE.test(day) || pages.length === 0) continue;
    const detail = describeSession(pages, { form: 'short', max: 2, juzPlan: opts.juzPlan });
    // Just after the session's own item on its day.
    const at = Number.MAX_SAFE_INTEGER - 1;
    out.push(item({
      key: `ahead-from-${log.id}-${day}`,
      kind: 'revision',
      day: log.date,
      at,
      title: t('lib.activity.revisedAheadFor', { day: weekdayName(day), count: pages.length }),
      detail,
    }, pages));
  }
  return out;
}

/** Everything done, one item each, newest first. */
export function buildActivityItems(
  {
    logs,
    readings = [],
    journal = [],
    recordings = [],
    spotTests = [],
    memorizing = [],
  }: {
    logs: RevisionLog[];
    readings?: ReadingSession[];
    journal?: JournalEntry[];
    recordings?: RecordingItemSource[];
    /** All activity's, in Revisely Dev (RMEM-5); Recent never lists them. */
    spotTests?: SpotTestItemSource[];
    /** All activity's, in Revisely Dev (MEM-19). */
    memorizing?: readonly MemorizingSession[];
  },
  user?: User | null,
  opts: Pick<ActivityLabelOptions, 'asDay'> = {},
): ActivityItem[] {
  const out: ActivityItem[] = [];
  const labels: ActivityLabelOptions = { juzPlan: revisesByJuz(user) };
  for (const log of logs) {
    if (!isRevisionActivity(log) || !DAY_RE.test(log.date)) continue;
    out.push(revisionItem(log, labels, revisedAheadFor(logs, log.date)), ...aheadItems(log, labels));
  }
  for (const raw of readings) {
    const s = normalizeReadingSession(raw, user);
    if (s) out.push(readingItem(s));
  }
  for (const r of recordings) if (DAY_RE.test(r.day)) out.push(recordingItem(r));
  for (const s of spotTests) if (DAY_RE.test(s.take.day)) out.push(spotTestItem(s));
  for (const s of memorizing) if (DAY_RE.test(s.day)) out.push(memorizingItem(s));
  for (const day of journal) {
    if (!DAY_RE.test(day.date)) continue;
    for (const note of day.entries) if (!isJournalNoteEmpty(note)) out.push(logItem(day, note, user, opts.asDay));
  }
  return out.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : b.at - a.at));
}

export interface ActivityItemFilter {
  kind?: ActivityKind | 'all';
  range?: JournalFilter;
  query?: string;
}

/**
 * The items a search, a kind and a date range leave. Every word of the query
 * must start a word of the item ("kahf", "oct 26", "1/2"), so "26" finds the
 * 26th and not 2026.
 */
export function filterActivityItems(
  items: ActivityItem[],
  { kind = 'all', range = 'all', query = '' }: ActivityItemFilter,
  today: string,
): ActivityItem[] {
  const span = journalFilterRange(range, today);
  const terms = words(query).split(' ').filter(Boolean);
  return items.filter(
    (i) =>
      (kind === 'all' || i.kind === kind) &&
      (!span || (i.day >= span.from && i.day <= span.to)) &&
      terms.every((t) => i.search.includes(` ${t}`)),
  );
}
