import { User, UserPage, QuranPage, DailyAssignment, RevisionLog } from '../types';
import { getRevisionDayForUser } from './fajrBoundary';
import { getJuzForPage, getSurahForPage } from './quranData';
import { catchUpPagesOf, creditIndex } from './aheadCredit';
import { isRevisable, revisablePages } from './memorizedAyahs';

// Surah-aware juz key. Short surahs that straddle a juz boundary (e.g. Yusuf
// spilling from juz 12 into juz 13) get pinned to the juz where they start —
// otherwise a memorized surah would split across two awkward half-days. Long
// surahs that span 3+ juz (Al-Baqarah, An-Nisa) are kept on page-juz so a "1
// juz" day doesn't accidentally become a 48-page Baqarah marathon.
//
// The key depends only on the mushaf's page tables (quranData, the same for both prints), so it is worked out once
// for every page. The juz plan asks for it for every memorized page of every day it reads: Insights' Gaps read 92
// days of a 450-page juz plan in about 2 s before (Nov 17 2026).
//
// An account goes by this or by the mushaf's own ajzaʼ, as its document says (juzOfPageFor, SCHED-2).
const MUSHAF_PAGES = 604;
let juzKeyTable: number[] | null = null;
export function juzKeyForPage(pageNumber: number): number {
  if (Number.isInteger(pageNumber) && pageNumber >= 1 && pageNumber <= MUSHAF_PAGES) {
    return (juzKeyTable ??= Array.from({ length: MUSHAF_PAGES + 1 }, (_, p) => juzKeyOf(p)))[pageNumber];
  }
  return juzKeyOf(pageNumber);
}

function juzKeyOf(pageNumber: number): number {
  const surah = getSurahForPage(pageNumber);
  const startJuz = getJuzForPage(surah.startPage);
  const endJuz = getJuzForPage(surah.endPage);
  if (endJuz - startJuz <= 1) return startJuz;
  return getJuzForPage(pageNumber);
}

/**
 * Which juz a page counts to on the user's automatic juz a day (SCHED-2). An account marked for the mushaf's own ajzaʼ
 * (Majd, Dec 31 2026: "the automatic juz a day should use real juz too") goes by them; one without the mark keeps the days
 * it has, a surah that crosses one juz line whole. The mark decides and never the app's version: the days are worked out
 * live, so an update alone would have moved everyone's today.
 */
export function juzOfPageFor(user: Pick<User, 'juzDays'>): (pageNumber: number) => number {
  return user.juzDays?.by === 'mushaf' ? getJuzForPage : juzKeyForPage;
}

const DEFAULT_WEAKNESS_RATING = 4;
const MS_PER_DAY = 1000 * 60 * 60 * 24;

/** Pages logged by hand (Activity's + → Revised elsewhere), as the self-heal reads them: their day and pages. */
export interface HandAddedRevision {
  day: string;
  pages: number[];
}

/**
 * Re-derive per-page revision state from the canonical list of session logs.
 *
 * The fields that depend on session history (`lastRevisedDate`,
 * `totalRevisionCount`, `skipCount`, `weaknessRating`) are recomputed from
 * scratch. User-controlled fields (`status`, `dateMemorized`, `pageNumber`)
 * are preserved.
 *
 * Use this whenever logs change (add / edit / delete) so insights and the
 * scheduling algorithm stay consistent with what the user has actually logged.
 *
 * `handAdds`: pages logged by hand (Activity's + → Revised elsewhere) are revisions too (ACT-16): they
 * count in each page's last revised day and number of revisions, so Pages by strength, Coverage and
 * weakest-first plans see revision done elsewhere. They carry no rating, so a page keeps the one its
 * sessions gave it. On their day they come after the day's session.
 *
 * `completeSince`: the logs hold every session from that day on but not the ones before it (the app
 * reads the latest 100 days of sessions; SYNC-6). A page then keeps what the logs can't speak for: its
 * last revised day when that is before the window, its rating when no session in the window rated it,
 * and a count and skips never lower than it had. Before Nov 17 2026 a page last revised before the
 * window lost its day, its count and its rating on every launch once an account passed 100 days.
 */
export function recomputePagesFromLogs(
  pages: UserPage[],
  logs: RevisionLog[],
  handAdds: readonly HandAddedRevision[] = [],
  completeSince: string | null = null,
): UserPage[] {
  const asLogs: RevisionLog[] = handAdds.map((h, i) => ({
    id: `hand-${i}`,
    date: h.day,
    pagesRevised: [...h.pages],
    pagesSkipped: [],
    weaknessUpdates: [],
    durationMinutes: null,
  }));
  // Sort chronologically so the *last* matching log wins for rating / date (a stable sort: the
  // hand adds, listed last, stay after their day's session).
  const sortedLogs = [...logs, ...asLogs].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
  );

  // A session's catch-up pages are credited to the days they were missed (SESS-7) and kept out of its own pagesRevised,
  // but they were revised that day (AHEAD-6). Left out here, every save's re-derive set a caught-up page back to never
  // revised: Last revised and the shelf said so (Majd, Dec 10 2026, Al-Anbiya caught up from the day before).
  const revisedIn = new Map(sortedLogs.map((log) => [log, new Set([...log.pagesRevised, ...catchUpPagesOf(log)])]));

  return pages.map((page) => {
    let lastRevisedDate: string | null = null;
    let totalRevisionCount = 0;
    let weaknessRating = DEFAULT_WEAKNESS_RATING;
    let rated = false;

    for (const log of sortedLogs) {
      if (revisedIn.get(log)!.has(page.pageNumber)) {
        totalRevisionCount++;
        lastRevisedDate = log.date;
      }
      const wu = log.weaknessUpdates.find((w) => w.page === page.pageNumber);
      if (wu) {
        weaknessRating = wu.rating;
        rated = true;
      }
    }

    // skipCount = consecutive skips since the most recent revision.
    let skipCount = 0;
    for (const log of sortedLogs) {
      if (lastRevisedDate && log.date <= lastRevisedDate) continue;
      if (log.pagesSkipped.includes(page.pageNumber)) skipCount++;
    }

    if (completeSince != null && !(lastRevisedDate && lastRevisedDate >= completeSince)) {
      // Last revised before the window (or never, as far as it shows): the page's own state is the
      // only record of the sessions before it.
      const before = page.lastRevisedDate ? page.lastRevisedDate.slice(0, 10) : null;
      return {
        ...page,
        lastRevisedDate: before && (!lastRevisedDate || before >= lastRevisedDate) ? page.lastRevisedDate : lastRevisedDate,
        totalRevisionCount: Math.max(page.totalRevisionCount ?? 0, totalRevisionCount),
        skipCount: Math.max(page.skipCount ?? 0, skipCount),
        weaknessRating: rated ? weaknessRating : page.weaknessRating ?? DEFAULT_WEAKNESS_RATING,
      };
    }
    if (completeSince != null) {
      // Revised in the window: its day and skips are exact, but revisions before the window still count.
      return {
        ...page,
        lastRevisedDate,
        totalRevisionCount: Math.max(page.totalRevisionCount ?? 0, totalRevisionCount),
        skipCount,
        weaknessRating: rated ? weaknessRating : page.weaknessRating ?? DEFAULT_WEAKNESS_RATING,
      };
    }

    return {
      ...page,
      lastRevisedDate,
      totalRevisionCount,
      skipCount,
      weaknessRating,
    };
  });
}

/**
 * Whole calendar days from `a` to `b`, by local date. Counted from the dates,
 * not elapsed time: a day with a daylight-saving change lasts 23 or 25 hours,
 * and dividing milliseconds by 24 h repeated or skipped a day of the schedule.
 */
export function calendarDaysBetween(a: Date, b: Date): number {
  const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((ub - ua) / MS_PER_DAY);
}

/**
 * Day `dayIndex` of a repeating cycle, read `shift` pages earlier in the cycle's
 * page sequence. Carrying pages over with "Keep daily amount" adds to the shift:
 * every day keeps its size and the pages flow back by that many. Off days stay
 * off.
 *
 * A plan can hold a page on two neighbouring days (a page shared by the surah
 * ending one day and the one starting the next). A window covering both copies
 * takes the page once and goes on to the next page, so a day never holds a page
 * twice and still keeps its size.
 *
 * `skip`: the day's first slots that carried pages stand in for (the carry-over's
 * skip, lib/carryOver), passed over by position; the rest of the day is read on
 * from there. Counting them before the repeats are taken out keeps today's own
 * pages when a page sits both at the end of yesterday and the start of today.
 */
function shiftedCycleDay(days: number[][], dayIndex: number, shift: number, skip = 0): number[] {
  const size = days[dayIndex].length;
  if (size === 0) return [];
  if (!shift) return days[dayIndex].slice(skip);
  const flat = days.flat();
  const total = flat.length;
  let pos = 0;
  for (let i = 0; i < dayIndex; i++) pos += days[i].length;
  const start = (((pos - shift) % total) + total) % total;
  const out: number[] = [];
  const seen = new Set<number>();
  for (let i = skip; i < total && out.length < size - skip; i++) {
    const page = flat[(start + i) % total];
    if (seen.has(page)) continue;
    seen.add(page);
    out.push(page);
  }
  return out;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function dateToISODay(date: Date): string {
  const d = startOfDay(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// Single source of truth for "what day are we in for revision purposes."
// When the user has opted into the fajr boundary, the day rolls over at
// fajr instead of midnight; otherwise it's the local calendar date. Pass
// the user to opt in; passing null/undefined falls back to local midnight.
export function getCurrentRevisionDay(user?: User | null): string {
  return getRevisionDayForUser(user ?? null);
}

// YYYY-MM-DD → local midnight Date. Without this, `new Date('2026-01-01')`
// parses as UTC midnight which can shift the day backward in negative
// timezones — silently breaking schedule lookups.
function parseLocalDateString(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/**
 * Resolve the plan for a given date.
 *
 * If the user has a custom plan (from the editor), that wins — each day
 * maps to a slot in `customPlan.days`, looping after the cycle ends.
 *
 * Otherwise: sliding window. Every day shows exactly `dailyPageCapacity`
 * pages (or the whole memorized set if it's smaller). The cursor
 * advances by `dailyPageCapacity` pages each calendar day, wrapping back
 * to the start when it reaches the end of the memorized set. Returned
 * pages stay in slice order — on a wrap day, that means tail-of-cycle
 * pages come first, then start-of-cycle pages, reflecting "finishing the
 * old cycle and starting the new one mid-day."
 */
export function getPagesScheduledForDate(
  user: User,
  date: Date,
  memorizedPages: UserPage[],
): number[] {
  return scheduledFrom(user, date, memorizedPages, 0);
}

/**
 * The pages a day holds of its own: its scheduled pages after the first `skip` that carried leftovers
 * stand in for (getPagesForDay before the carried pages are taken out of them).
 */
export function ownScheduledPages(user: User, date: Date, memorizedPages: UserPage[]): number[] {
  const carry = carryOverOn(user, dateToISODay(date));
  return scheduledFrom(user, date, memorizedPages, carry?.skip ?? 0);
}

/** The day's scheduled pages after its first `skip` slots (see shiftedCycleDay). */
function scheduledFrom(
  user: User,
  date: Date,
  memorizedPages: UserPage[],
  skip: number,
): number[] {
  if (memorizedPages.length === 0) return [];

  // Custom plan is an explicit user override and wins over either default
  // mode. To get back to an auto-generated schedule, clear it via the plan
  // editor ("Use auto-generated schedule").
  if (user.customPlan && user.customPlan.days.length > 0) {
    const cycleStart = parseLocalDateString(user.customPlan.cycleStartDate);
    const daysSinceStart = calendarDaysBetween(cycleStart, date);
    if (daysSinceStart < 0) return [];
    const idx =
      ((daysSinceStart % user.customPlan.days.length) +
        user.customPlan.days.length) %
      user.customPlan.days.length;
    return shiftedCycleDay(user.customPlan.days, idx, user.scheduleShiftPages ?? 0, skip);
  }

  // Juz mode: cycle through juz that contain memorized pages, returning the
  // memorized subset of each selected juz.
  if (user.scheduleMode === 'juz' && (user.dailyJuzCount ?? 0) > 0) {
    return juzModePagesForDate(user, date, memorizedPages, skip);
  }

  const sortedPageNumbers = [...memorizedPages]
    .sort((a, b) => a.pageNumber - b.pageNumber)
    .map((p) => p.pageNumber);

  const total = sortedPageNumbers.length;
  const perDay = Math.min(user.dailyPageCapacity, total);
  if (perDay <= 0) return [];

  const start = new Date(user.scheduleAnchorDate || user.createdAt);
  const daysSinceStart = calendarDaysBetween(start, date);
  if (daysSinceStart < 0) return [];

  const shift = user.scheduleShiftPages ?? 0;
  const cycleOffset = ((daysSinceStart * perDay - shift) % total + total) % total;
  const result: number[] = [];
  for (let i = skip; i < perDay; i++) {
    result.push(sortedPageNumbers[(cycleOffset + i) % total]);
  }
  return result;
}

/**
 * Juz-mode scheduler. Identifies the juz that contain any memorized pages,
 * cycles through them by `dailyJuzCount` per day from the schedule anchor,
 * and returns the memorized-page subset for the selected juz. Partial juz
 * (e.g., user has only some pages of Juz 1 memorized) are honored — we only
 * return what they actually memorized within the selected juz.
 */
function juzModePagesForDate(
  user: User,
  date: Date,
  memorizedPages: UserPage[],
  skip = 0,
): number[] {
  const juz = juzModeCycle(user, memorizedPages);
  if (!juz) return [];

  const start = new Date(user.scheduleAnchorDate || user.createdAt);
  const daysSinceStart = calendarDaysBetween(start, date);
  if (daysSinceStart < 0) return [];

  // The juz pattern repeats every cycle.length days; a shift moves within it.
  const dayIndex = daysSinceStart % juz.cycle.length;
  return shiftedCycleDay(juz.cycle, dayIndex, user.scheduleShiftPages ?? 0, skip);
}

/**
 * Juz mode's cycle: the juz holding memorized pages (by juzOfPageFor), how
 * many a day, and the days of one cycle (day 0 = the anchor's day), each the
 * memorized pages of its juz. Null without memorized pages.
 */
export function juzModeCycle(
  user: User,
  memorizedPages: UserPage[],
): { juzList: number[]; juzPerDay: number; cycle: number[][] } | null {
  // Each juz's memorized pages, in page order, grouped once (not filtered again for every day of the cycle).
  const juzOf = juzOfPageFor(user);
  const byJuz = new Map<number, number[]>();
  for (const p of memorizedPages) {
    const juz = juzOf(p.pageNumber);
    const pages = byJuz.get(juz);
    if (pages) pages.push(p.pageNumber);
    else byJuz.set(juz, [p.pageNumber]);
  }
  for (const pages of byJuz.values()) pages.sort((a, b) => a - b);
  const juzList = Array.from(byJuz.keys()).sort((a, b) => a - b);
  if (juzList.length === 0) return null;
  const juzPerDay = Math.max(1, Math.min(user.dailyJuzCount, juzList.length));
  const pagesForDay = (dayNumber: number): number[] => {
    const juzOffset = (dayNumber * juzPerDay) % juzList.length;
    const result: number[] = [];
    for (let i = 0; i < juzPerDay; i++) {
      result.push(...(byJuz.get(juzList[(juzOffset + i) % juzList.length]) as number[]));
    }
    return result;
  };
  const cycleLength = juzList.length / gcd(juzList.length, juzPerDay);
  return { juzList, juzPerDay, cycle: Array.from({ length: cycleLength }, (_, i) => pagesForDay(i)) };
}

/**
 * Build the juz-mode cycle for the plan-editor display, rotated so today's
 * juz is index 0. Delegates to the live scheduler day-by-day so the editor
 * matches exactly what active revision will show.
 *
 * Cycle length = juzList.length / gcd(juzList.length, juzPerDay), the
 * smallest N where the juz pattern repeats.
 */
export function buildJuzCycleDays(
  user: User,
  memorizedPages: UserPage[],
  today: Date = new Date(),
): number[][] {
  if (memorizedPages.length === 0) return [];
  const juzList = Array.from(new Set(memorizedPages.map((p) => juzOfPageFor(user)(p.pageNumber))));
  if (juzList.length === 0) return [];

  const juzPerDay = Math.max(
    1,
    Math.min(user.dailyJuzCount ?? 1, juzList.length),
  );
  const cycleLength = juzList.length / gcd(juzList.length, juzPerDay);

  const days: number[][] = [];
  for (let i = 0; i < cycleLength; i++) {
    const date = new Date(today);
    date.setDate(date.getDate() + i);
    days.push(getPagesScheduledForDate(user, date, memorizedPages));
  }
  return days;
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

/**
 * Build the default sequential plan as the editor sees it: one full pass
 * (`ceil(total / perDay)` days) through the memorized set with the
 * sliding window, **rotated so today's day is at index 0**. Each day is
 * exactly `perDay` pages; the last day of the cycle wraps from the tail
 * back to the start of the memorized set.
 */
export function buildDefaultPlanDays(
  user: User,
  memorizedPages: UserPage[],
  direction: 'forward' | 'reverse' = 'forward',
  today: Date = new Date(),
): number[][] {
  if (memorizedPages.length === 0) return [];

  const sortedNumbers = [...memorizedPages]
    .sort((a, b) => a.pageNumber - b.pageNumber)
    .map((p) => p.pageNumber);
  const ordered = direction === 'reverse' ? sortedNumbers.reverse() : sortedNumbers;

  const total = ordered.length;
  const perDay = Math.min(user.dailyPageCapacity, total);
  if (perDay <= 0) return [];

  const cycleLength = Math.ceil(total / perDay);

  // Today's offset matches the live scheduler exactly.
  const start = new Date(user.scheduleAnchorDate || user.createdAt);
  const daysSinceStart = Math.max(0, calendarDaysBetween(start, today));
  const shift = direction === 'forward' ? user.scheduleShiftPages ?? 0 : 0;
  const startOffset = ((daysSinceStart * perDay - shift) % total + total) % total;

  const days: number[][] = [];
  for (let d = 0; d < cycleLength; d++) {
    const dayStart = (startOffset + d * perDay) % total;
    const slice: number[] = [];
    for (let i = 0; i < perDay; i++) {
      slice.push(ordered[(dayStart + i) % total]);
    }
    days.push(slice);
  }
  return days;
}

// ---------------------------------------------------------------------------
// Preset generators (plan editor)
//
// Each returns one full cycle as number[][], starting at index 0 (NOT rotated
// to today). The editor saves the cycle with `cycleStartDate = today`, so
// days[0] always lands on today after save — these just decide the *order* and
// *grouping* of the cycle the user is resetting to.
// ---------------------------------------------------------------------------

/**
 * "Auto-balance" preset: the memorized set sliced into equal `perDay` chunks,
 * the wrap day borrowing from the head so every day is exactly `perDay` pages.
 * This is the app's historical default cycle, exposed as a one-tap reset.
 */
export function buildAutoBalancePlanDays(
  user: User,
  memorizedPages: UserPage[],
  direction: 'forward' | 'reverse' = 'forward',
): number[][] {
  if (memorizedPages.length === 0) return [];

  const sorted = [...memorizedPages]
    .sort((a, b) => a.pageNumber - b.pageNumber)
    .map((p) => p.pageNumber);
  const ordered = direction === 'reverse' ? sorted.reverse() : sorted;

  const total = ordered.length;
  const perDay = Math.min(Math.max(1, user.dailyPageCapacity || 0), total);
  if (perDay <= 0) return [];

  const cycleLength = Math.ceil(total / perDay);
  const days: number[][] = [];
  for (let d = 0; d < cycleLength; d++) {
    const slice: number[] = [];
    for (let i = 0; i < perDay; i++) {
      slice.push(ordered[(d * perDay + i) % total]);
    }
    days.push(slice);
  }
  return days;
}

/**
 * A plan made By Juz: one cycle day per juz the user has memorized pages in, each day holding that juz's memorized
 * pages. The mushaf's own ajzaʼ (Majd, Dec 30 2026: "use the real juz boundaries"; SCHED-2), so a surah that crosses the
 * line is split over two days. The automatic juz a day goes by them on an account marked for it (juzOfPageFor).
 */
export function buildOneJuzPerDayPlanDays(
  memorizedPages: UserPage[],
): number[][] {
  if (memorizedPages.length === 0) return [];

  const byJuz = new Map<number, number[]>();
  for (const p of memorizedPages) {
    const juz = getJuzForPage(p.pageNumber);
    const arr = byJuz.get(juz) ?? [];
    arr.push(p.pageNumber);
    byJuz.set(juz, arr);
  }
  return Array.from(byJuz.keys())
    .sort((a, b) => a - b)
    .map((juz) => (byJuz.get(juz) as number[]).sort((a, b) => a - b));
}

/**
 * "Weakest-first" preset: the memorized set ranked by Insights urgency
 * (shakier / more-overdue pages first), then chunked into `perDay`-sized days.
 * Unlike auto-balance this does NOT wrap — the last day is just the remainder —
 * because the order is a ranking, not a sliding window. With no session history
 * yet, urgency is near-uniform so this degrades gracefully to page order.
 */
export function buildWeakestFirstPlanDays(
  user: User,
  memorizedPages: UserPage[],
  sessions: RevisionLog[],
  today: Date = new Date(),
): number[][] {
  if (memorizedPages.length === 0) return [];

  const ordered = [...memorizedPages]
    .map((p) => ({
      page: p.pageNumber,
      urgency: calculatePageUrgency(p, user, memorizedPages, sessions, today),
    }))
    // Highest urgency first; tie-break by page number so the order is stable.
    .sort((a, b) => b.urgency - a.urgency || a.page - b.page)
    .map((x) => x.page);

  const total = ordered.length;
  const perDay = Math.min(Math.max(1, user.dailyPageCapacity || 10), total);

  const cycleLength = Math.ceil(total / perDay);
  const days: number[][] = [];
  for (let d = 0; d < cycleLength; d++) {
    const slice = ordered.slice(d * perDay, d * perDay + perDay);
    if (slice.length > 0) days.push(slice);
  }
  return days;
}

// Add whole days to a 'YYYY-MM-DD' string, returning the same format.
function addDaysToISODay(isoDay: string, deltaDays: number): string {
  const d = parseLocalDateString(isoDay);
  d.setDate(d.getDate() + deltaDays);
  return dateToISODay(d);
}

// Add whole days to an ISO timestamp, preserving the ISO-timestamp format.
// Falls back to today for malformed anchors so a bad value can't strand the
// schedule.
function addDaysToISOTimestamp(iso: string, deltaDays: number): string {
  const d = new Date(iso);
  const base = isNaN(d.getTime()) ? startOfDay(new Date()) : d;
  base.setDate(base.getDate() + deltaDays);
  return base.toISOString();
}

/**
 * Slide the whole schedule by `deltaDays` calendar days, leaving the cycle
 * contents untouched. Because the scheduler is purely date-derived (see
 * getPagesScheduledForDate), moving the anchor is all it takes: +1 puts every
 * assignment a day later, -1 a day earlier. scheduleStartingByToday uses it to
 * start a schedule left in the future on today ("Jump to…", lib/jump, is how
 * the user moves where today starts).
 *
 * Shifts whichever anchor is live: `customPlan.cycleStartDate` when a custom
 * plan is set, otherwise `scheduleAnchorDate`. Returns a new User; never
 * mutates.
 *
 * Trade-off: Insights recomputes "what was scheduled" live from the anchor, so
 * shifting also reshuffles the historical scheduled-day pattern the
 * missed-revision count reads from. Accepted for now — a fully accurate fix
 * would snapshot per-day schedules, a much larger change.
 */
export function shiftScheduleAnchor(user: User, deltaDays: number): User {
  if (deltaDays === 0) return user;

  if (user.customPlan && user.customPlan.days.length > 0) {
    return {
      ...user,
      customPlan: {
        ...user.customPlan,
        cycleStartDate: addDaysToISODay(
          user.customPlan.cycleStartDate,
          deltaDays,
        ),
      },
    };
  }

  return {
    ...user,
    scheduleAnchorDate: addDaysToISOTimestamp(
      user.scheduleAnchorDate || user.createdAt,
      deltaDays,
    ),
  };
}

/** The day the live schedule counts from: a custom plan's start, else the anchor. */
export function scheduleStartDay(user: User): Date {
  if (user.customPlan && user.customPlan.days.length > 0) {
    return parseLocalDateString(user.customPlan.cycleStartDate);
  }
  return startOfDay(new Date(user.scheduleAnchorDate || user.createdAt));
}

/**
 * A schedule that starts after `today` gives today no pages, and nothing on
 * Home can start a revision. Earlier versions let "back a day" do that on a
 * schedule that started that day. Returns the user with the start moved back
 * to `today` (today becomes its first day), or null when it starts by today.
 */
export function scheduleStartingByToday(user: User, today: Date): User | null {
  const daysUntilToday = calendarDaysBetween(scheduleStartDay(user), today);
  return daysUntilToday < 0 ? shiftScheduleAnchor(user, daysUntilToday) : null;
}

/**
 * Count how many times this page was scheduled and not revised since the
 * page's last successful revision (or since the user signed up, whichever
 * is more recent). This is the page's "consistency debt" — the core signal
 * the smart-tracking algorithm uses to decide what needs attention.
 *
 * A scheduled revision is "completed" if a session log for that day
 * includes the page in `pagesRevised`. Anything else (skipped or absent
 * session) counts as a missed scheduled revision.
 */
export function getMissedScheduledRevisions(
  page: UserPage,
  user: User,
  memorizedPages: UserPage[],
  sessions: RevisionLog[],
  today: Date = new Date(),
): number {
  if (!isRevisable(page)) return 0;
  if (memorizedPages.length === 0) return 0;

  const userStart = startOfDay(new Date(user.createdAt));
  const lastRevised = page.lastRevisedDate
    ? startOfDay(new Date(page.lastRevisedDate))
    : userStart;
  // Begin counting from the day after the most recent successful revision.
  const cursor = new Date(Math.max(lastRevised.getTime(), userStart.getTime()));
  cursor.setDate(cursor.getDate() + 1);

  const todayStart = startOfDay(today);
  if (cursor.getTime() > todayStart.getTime()) return 0;

  // A day's page counts as revised when it was revised that day or ahead for it.
  const credited = creditIndex(sessions);

  let missed = 0;
  while (cursor.getTime() <= todayStart.getTime()) {
    const scheduled = getPagesScheduledForDate(user, cursor, memorizedPages);
    if (scheduled.includes(page.pageNumber)) {
      const wasRevised = credited.get(dateToISODay(cursor))?.has(page.pageNumber) ?? false;
      if (!wasRevised) missed++;
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return missed;
}

/**
 * Urgency = consistency debt × strength multiplier, with a recency bonus
 * for newly memorized pages so they bubble up even when on schedule.
 *
 * Returns 0 for non-memorized pages. The score has no natural upper bound;
 * call sites should use relative ordering, not absolute thresholds.
 */
export function calculatePageUrgency(
  page: UserPage,
  user: User,
  memorizedPages: UserPage[],
  sessions: RevisionLog[],
  today: Date = new Date(),
): number {
  if (!isRevisable(page)) return 0;

  const missed = getMissedScheduledRevisions(page, user, memorizedPages, sessions, today);

  // Strength multiplier: rating 4 (default / unrated) is neutral (1.0).
  // Lower ratings amplify urgency, higher ratings dampen it.
  //   rating 1 → 1.6   rating 2 → 1.4   rating 3 → 1.2
  //   rating 4 → 1.0   rating 5 → 0.8
  const strengthMultiplier = 1 + (4 - page.weaknessRating) * 0.2;

  // Recency bonus: newly memorized pages need extra attention for ~30 days
  // regardless of consistency, decaying linearly to zero.
  let recencyBonus = 0;
  if (page.dateMemorized) {
    const daysSinceMemorized = Math.floor(
      (today.getTime() - new Date(page.dateMemorized).getTime()) / MS_PER_DAY,
    );
    if (daysSinceMemorized >= 0 && daysSinceMemorized < 30) {
      recencyBonus = (30 - daysSinceMemorized) / 30;
    }
  }

  return (missed + recencyBonus) * strengthMultiplier;
}

/**
 * `length` consecutive days of the live schedule starting at `from`, as the plan
 * editor shows them (carry-over shift included, pages carried into a day not).
 */
export function scheduledDaysFrom(
  user: User,
  memorizedPages: UserPage[],
  from: Date,
  length: number,
): number[][] {
  return Array.from({ length }, (_, i) =>
    getPagesScheduledForDate(
      user,
      new Date(from.getFullYear(), from.getMonth(), from.getDate() + i),
      memorizedPages,
    ),
  );
}

type Carry = NonNullable<User['carryOver']>;

/**
 * The carry-over for revision day `day`: User.carryOver when it is that day's, or the next day's
 * held beside it (`carryOver.next`: "Revise these first tomorrow" while today's own carry still
 * applies). Null when neither is.
 */
export function carryOverOn(user: Pick<User, 'carryOver'> | null | undefined, day: string): Carry | null {
  const carry = user?.carryOver;
  if (!carry) return null;
  if (carry.day === day) return carry;
  const next = carry.next;
  return next && next.day === day ? { day: next.day, pages: next.pages, skip: 0, ...(next.source ? { source: next.source } : {}) } : null;
}

/**
 * A carry-over for a day after `day` that a new carry for `day` must keep (as its `next`): the
 * pages "Revise these first tomorrow" put on tomorrow. Empty when there is none.
 */
export function keepLaterCarry(user: Pick<User, 'carryOver'> | null | undefined, day: string): { next?: Carry['next'] } {
  const carry = user?.carryOver;
  if (!carry) return {};
  if (carry.day > day) return { next: { day: carry.day, pages: carry.pages, ...(carry.source ? { source: carry.source } : {}) } };
  if (carry.next && carry.next.day > day) return { next: carry.next };
  return {};
}

/**
 * The pages a carry puts on its own day. With Keep daily amount (a `skip`), the leftovers (pages with the
 * day they were missed, `from`) go only into the `skip` slots they make room for: the rest wait for the
 * days after (CARRY-2, lib/carryOver rollCarryOver). Pages from Insights, and the pages of a carry
 * without `from` (Jump to, a saved plan), all go on it.
 */
export function carriedOnItsDay(carry: Pick<Carry, 'pages' | 'skip' | 'from'>): number[] {
  const from = carry.from;
  const room = carry.skip ?? 0;
  if (!from || room <= 0) return carry.pages;
  let placed = 0;
  return carry.pages.filter((p) => from[String(p)] == null || ++placed <= room);
}

/**
 * The pages for a day: its scheduled pages, plus any carried into it from the
 * day before. Carried pages go first; with "Keep daily amount" they take the
 * place of the first `skip` scheduled pages, which the shift moved back from
 * the previous day (see lib/carryOver), and only as many as that.
 */
export function getPagesForDay(
  user: User,
  date: Date,
  memorizedPages: UserPage[],
): number[] {
  const carry = carryOverOn(user, dateToISODay(date));
  if (!carry) return getPagesScheduledForDate(user, date, memorizedPages);
  const memorized = new Set(memorizedPages.map((p) => p.pageNumber));
  const carried = carriedOnItsDay(carry).filter((p) => memorized.has(p));
  const rest = scheduledFrom(user, date, memorizedPages, carry.skip ?? 0).filter((p) => !carried.includes(p));
  return [...carried, ...rest];
}

/**
 * Today's revision assignment. Driven directly by the schedule — the
 * algorithm picks no pages of its own. Smart Tracking influences only
 * the insights/ranking layer, not what's due to revise today.
 */
export function generateDailyAssignment(
  pages: UserPage[],
  quranData: QuranPage[],
  user: User,
  today: Date = new Date(),
): DailyAssignment {
  const memorized = revisablePages(pages);
  // Slice order preserved on purpose — on wrap days the user sees the
  // tail of the previous cycle before the start of the new one, which
  // matches the scheduler's "you crossed the cycle boundary today" model.
  const selectedPages = getPagesForDay(user, today, memorized);

  // juzBreakdown collapses by juz (insertion order) for display.
  const juzMap = new Map<number, number[]>();
  for (const pageNum of selectedPages) {
    const quranPage = quranData.find((q) => q.pageNumber === pageNum);
    if (quranPage) {
      const existing = juzMap.get(quranPage.juzNumber) || [];
      existing.push(pageNum);
      juzMap.set(quranPage.juzNumber, existing);
    }
  }

  const juzBreakdown = Array.from(juzMap.entries()).map(([juz, ps]) => ({
    juz,
    pages: ps,
  }));

  return {
    date: dateToISODay(today),
    pages: selectedPages,
    juzBreakdown,
    totalPages: selectedPages.length,
  };
}

/** Minimum completed sessions before the Insights tab populates with data. */
export const INSIGHTS_MIN_SESSIONS = 3;

/**
 * Count sessions where the user actually revised at least one page. Used to
 * gate the Insights tab — below this floor the consistency signal is too
 * sparse to be meaningful.
 */
export function countCompletedSessions(sessions: RevisionLog[]): number {
  return sessions.filter((s) => s.pagesRevised.length > 0).length;
}
