import { ReadingSession, ReadingTimerMode } from '../types';
import { westernDigits } from '../i18n/digits';
import { formatNumber, t } from '../i18n';
import { anyPageSecs, pageSecsFromMs } from './time/pageSecs';
import { MAX_STILL } from './time/clock';

/** What a timer was started for. Kept on the persisted timer for
 *  compatibility; since there is one floating timer, both behave the same
 *  (revision timers used to pause on leaving the revision screen). */
/** 'memorizing': started on the memorizing page (MEM-16), whose time is held for what is marked there. */
export type ReadingTimerPurpose = 'reading' | 'revision' | 'memorizing';

/**
 * State of an in-progress reading timer. Wall-clock based (not tick-counted)
 * so it survives the app being backgrounded or killed: elapsed time is
 * `accumulatedMs` plus, while running, the time since `runningSince`.
 */
export interface ActiveReadingTimer {
  mode: ReadingTimerMode;
  /** Only for countUp / countDown. */
  targetSeconds: number | null;
  /** When the session was first started (ms). */
  startedAt: number;
  /** Revision day the session belongs to (YYYY-MM-DD). */
  date: string;
  /** Active time banked before the current run (ms). */
  accumulatedMs: number;
  /** Set while running; null while paused. */
  runningSince: number | null;
  /** Reader pages opened during the session, in first-seen order. */
  pagesVisited: number[];
  /** Absent on timers persisted before revision timing existed → 'reading'. */
  purpose?: ReadingTimerPurpose;
  /** Pages marked revised on the revision screen while this timer ran. */
  pagesRevised?: number[];
  /**
   * How long each reader page was on screen while it ran (ms, by page number), banked when the page
   * changes or the timer pauses. Kept on the phone only: it names a sitting by the pages it held
   * (pagesHeld), and is never saved with the session.
   */
  pageTimes?: Record<string, number>;
  /** The reader page on screen now, and since when (ms), while running. */
  onPage?: { page: number; since: number } | null;
  /**
   * How long each reader page was in front while it ran (ms, by page number): not with the reader left or the app away, as pageTimes
   * counts. Saved with the session in Revisely Dev (SESS-12).
   */
  frontTimes?: Record<string, number>;
  /** The reader page in front, and since when; `since` of nothing: the app is away. Absent: the reader isn't in front. */
  front?: { page: number; since: number | null } | null;
  /** The account's data it was started on (offline/reset): one reset since, it goes. Absent on one started before that was kept. */
  made?: { mark?: number | null; at: number };
  /** The last sign that someone was there (a touch, a page turned, a sound), while it ran (SESS-13, Revisely Dev). */
  sign?: number;
  /** Stopped by itself, nobody having been there (SESS-13): when, and the time it kept. `said`: its note has been seen. */
  away?: { at: number; ms: number; said?: boolean } | null;
  /** When it ran (ms): each start or resume to its pause, the last open while it runs. A revision counts a take under it once (SESS-11). */
  runs?: Array<[number, number | null]>;
}

export const TIMER_PRESET_MINUTES = [10, 15, 20, 30, 45, 60, 90, 120];

/** Sessions shorter than this aren't saved — almost certainly a mis-tap. */
export const MIN_SESSION_SECONDS = 5;

/**
 * In Revisely Dev, a timing shorter than this is not kept (SESS-14; Majd, Dec 5 2026: "i just timed a revision page for like 5 seconds
 * then when it took me to today's journal i don't see it anywhere"): minutes are whole (#1297), so under half a minute showed nowhere.
 */
export const KEEP_SECONDS = 30;

export function startTimer(
  mode: ReadingTimerMode,
  targetSeconds: number | null,
  date: string,
  now: number,
  purpose: ReadingTimerPurpose = 'reading',
): ActiveReadingTimer {
  return {
    mode,
    targetSeconds: mode === 'stopwatch' ? null : targetSeconds,
    startedAt: now,
    date,
    accumulatedMs: 0,
    runningSince: now,
    pagesVisited: [],
    purpose,
    pagesRevised: [],
    sign: now,
    runs: [[now, null]],
  };
}

export function elapsedMs(timer: ActiveReadingTimer, now: number): number {
  const running = timer.runningSince != null ? Math.max(0, now - timer.runningSince) : 0;
  const total = timer.accumulatedMs + running;
  // A timed session never records more than its target.
  if (timer.targetSeconds != null) return Math.min(total, timer.targetSeconds * 1000);
  return total;
}

export function pauseTimer(timer: ActiveReadingTimer, now: number): ActiveReadingTimer {
  if (timer.runningSince == null) return timer;
  return {
    ...timer,
    accumulatedMs: elapsedMs(timer, now),
    runningSince: null,
    pageTimes: pageTimesAt(timer, now),
    ...(timer.front ? { frontTimes: frontTimesAt(timer, now) } : {}),
    ...(timer.runs ? { runs: timerRuns(timer, now) ?? undefined } : {}),
  };
}

/** When it ran, closed at `now` (a timed one at its own end): null for a timer kept before runs were. */
export function timerRuns(timer: ActiveReadingTimer, now: number): Array<[number, number]> | null {
  if (!timer.runs) return null;
  const end = until(timer, now);
  return timer.runs.map(([from, to]): [number, number] => [from, to ?? Math.max(from, end)]);
}

export function resumeTimer(timer: ActiveReadingTimer, now: number): ActiveReadingTimer {
  if (timer.runningSince != null) return timer;
  return {
    ...timer,
    runningSince: now,
    sign: now,
    away: null,
    ...(timer.runs ? { runs: [...timer.runs, [now, null] as [number, number | null]] } : {}),
    onPage: timer.onPage ? { page: timer.onPage.page, since: now } : timer.onPage,
    ...(timer.front ? { front: { page: timer.front.page, since: now } } : {}),
  };
}

/**
 * How long a stopwatch runs with no sign that someone is there (SESS-13): as long as time counted by itself does (SESS-10), 10 minutes,
 * and 20 when it was started on the memorizing page, where a page is said over and over with no touch.
 */
export const timerStill = (timer: Pick<ActiveReadingTimer, 'purpose'>): number => (timer.purpose === 'memorizing' ? MAX_STILL.memorize : MAX_STILL.revise);

/** A sign that someone is there, while it runs. */
export const signTimer = (timer: ActiveReadingTimer, now: number): ActiveReadingTimer =>
  timer.runningSince == null || (timer.sign ?? 0) >= now ? timer : { ...timer, sign: now };

/**
 * A stopwatch left running with nobody there stops by itself (SESS-13; Majd, Dec 5 2026: "i left and forgot to end the timer so when i
 * came back it was still going"): at the last sign plus timerStill, with what it had then, and says so (`away`). A timer of a set length
 * ends by itself at its length, as it always has.
 */
export function stopIfAway(timer: ActiveReadingTimer, now: number): ActiveReadingTimer {
  if (timer.runningSince == null || timer.targetSeconds != null) return timer;
  const sign = Math.max(timer.sign ?? timer.runningSince, timer.runningSince);
  const stopAt = sign + timerStill(timer);
  if (now <= stopAt) return timer;
  const stopped = pauseTimer(timer, stopAt);
  return { ...stopped, away: { at: stopAt, ms: stopped.accumulatedMs } };
}

/** A timed session's own end, where it has one: nothing after it is its time. */
const until = (timer: ActiveReadingTimer, now: number): number =>
  timer.targetSeconds == null || timer.runningSince == null
    ? now
    : Math.min(now, timer.runningSince + Math.max(0, timer.targetSeconds * 1000 - timer.accumulatedMs));

/** Each page's time in front so far (ms, by page number): what is banked, and the one in front while it runs. */
export function frontTimesAt(timer: ActiveReadingTimer, now: number): Record<string, number> {
  const times = { ...(timer.frontTimes ?? {}) };
  const at = timer.front;
  if (at?.since != null && timer.runningSince != null) {
    const ms = until(timer, now) - Math.max(at.since, timer.runningSince);
    if (ms > 0) times[String(at.page)] = (times[String(at.page)] ?? 0) + ms;
  }
  return times;
}

/** A reader page came in front, or is there again (SESS-12). */
export function noteInFront(timer: ActiveReadingTimer, page: number, now: number): ActiveReadingTimer {
  if (timer.front?.page === page && timer.front.since != null) return timer;
  return { ...timer, frontTimes: frontTimesAt(timer, now), front: { page, since: now } };
}

/** The reader was left, or is under another screen. */
export const noteLeft = (timer: ActiveReadingTimer, now: number): ActiveReadingTimer =>
  timer.front ? { ...timer, frontTimes: frontTimesAt(timer, now), front: null } : timer;

/** The app went away, with the page it was on; and came back to it. */
export const noteAway = (timer: ActiveReadingTimer, now: number): ActiveReadingTimer =>
  timer.front?.since != null ? { ...timer, frontTimes: frontTimesAt(timer, now), front: { page: timer.front.page, since: null } } : timer;
export const noteBack = (timer: ActiveReadingTimer, now: number): ActiveReadingTimer =>
  timer.front && timer.front.since == null ? { ...timer, front: { page: timer.front.page, since: now } } : timer;

/** Each page's time on screen so far (ms, by page number): what is banked, and the page on screen while running. */
export function pageTimesAt(timer: ActiveReadingTimer, now: number): Record<string, number> {
  const times = { ...(timer.pageTimes ?? {}) };
  const on = timer.onPage;
  if (on && timer.runningSince != null) {
    const key = String(on.page);
    times[key] = (times[key] ?? 0) + Math.max(0, now - Math.max(on.since, timer.runningSince));
  }
  return times;
}

/** A reader page came on screen: the one before it banks its time (REC-1). Same object while paused. */
export function notePageOnScreen(timer: ActiveReadingTimer, page: number, now: number): ActiveReadingTimer {
  if (timer.runningSince == null) return timer;
  if (timer.onPage?.page === page) return timer;
  return { ...timer, pageTimes: pageTimesAt(timer, now), onPage: { page, since: now } };
}

/** On screen this long, a page was read, not glanced at (REC-1). */
export const HELD_MS = 60_000;

/**
 * The pages a sitting held (REC-1): those on screen a minute or more, in the order first seen. A
 * timer from before page times were kept (none recorded) holds every page it visited.
 */
export function pagesHeld(timer: ActiveReadingTimer, now: number, minMs: number = HELD_MS): number[] {
  const times = pageTimesAt(timer, now);
  if (Object.keys(times).length === 0) return [...timer.pagesVisited];
  return timer.pagesVisited.filter((p) => (times[String(p)] ?? 0) >= minMs);
}

/** Remaining time for timed modes; null for the open-ended stopwatch. */
export function remainingMs(timer: ActiveReadingTimer, now: number): number | null {
  if (timer.targetSeconds == null) return null;
  return Math.max(0, timer.targetSeconds * 1000 - elapsedMs(timer, now));
}

export function isTimerComplete(timer: ActiveReadingTimer, now: number): boolean {
  const remaining = remainingMs(timer, now);
  return remaining != null && remaining <= 0;
}

/** When a running timed session will hit its target (ms), else null. */
export function completesAt(timer: ActiveReadingTimer, now: number): number | null {
  const remaining = remainingMs(timer, now);
  if (remaining == null || timer.runningSince == null) return null;
  return now + remaining;
}

/** The number shown on the clock face: counts down in countDown mode. */
export function displayMs(timer: ActiveReadingTimer, now: number): number {
  return timer.mode === 'countDown' ? remainingMs(timer, now) ?? 0 : elapsedMs(timer, now);
}

export function notePageVisited(timer: ActiveReadingTimer, page: number): ActiveReadingTimer {
  if (timer.pagesVisited.includes(page)) return timer;
  return { ...timer, pagesVisited: [...timer.pagesVisited, page] };
}

/** Merge newly revised pages in (sorted, deduped). Same object if unchanged. */
export function noteRevisedPages(timer: ActiveReadingTimer, pages: number[]): ActiveReadingTimer {
  const current = timer.pagesRevised ?? [];
  const added = pages.filter((p) => !current.includes(p));
  if (added.length === 0) return timer;
  return {
    ...timer,
    pagesRevised: [...new Set([...current, ...added])].sort((a, b) => a - b),
  };
}

/** The session record to save when a timer ends. */
export function readingSessionFromTimer(
  timer: ActiveReadingTimer,
  now: number,
  opts: { pagesHeld?: boolean; pageSecs?: boolean } = {},
): Omit<ReadingSession, 'id'> {
  const revised = timer.pagesRevised ?? [];
  // How long each page was in front (SESS-12): only where it is kept.
  const pageSecs = opts.pageSecs ? pageSecsFromMs(frontTimesAt(timer, now)) : {};
  return {
    date: timer.date,
    startedAt: timer.startedAt,
    endedAt: now,
    durationSeconds: Math.round(elapsedMs(timer, now) / 1000),
    mode: timer.mode,
    targetSeconds: timer.targetSeconds,
    // Pages marked revised while it ran are known. A sitting in the reader is saved with the pages
    // it held (REC-2, testers: `pagesHeld`); otherwise reading pages are assigned afterwards from
    // the day in Activity.
    pages: revised.length > 0 ? revised : opts.pagesHeld ? pagesHeld(timer, now) : [],
    pagesVisited: timer.pagesVisited,
    ...(anyPageSecs(pageSecs) ? { pageSecs } : {}),
  };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** iPhone-stopwatch style: "04:07,32" or "1:04:07,32" (hundredths). */
export function formatStopwatch(ms: number): string {
  const totalCs = Math.floor(Math.max(0, ms) / 10);
  const cs = totalCs % 100;
  const totalSec = Math.floor(totalCs / 100);
  const s = totalSec % 60;
  const m = Math.floor(totalSec / 60) % 60;
  const h = Math.floor(totalSec / 3600);
  return h > 0 ? `${h}:${pad(m)}:${pad(s)},${pad(cs)}` : `${pad(m)}:${pad(s)},${pad(cs)}`;
}

/** Compact clock without hundredths: "4:07" / "1:04:07". */
export function formatClock(ms: number): string {
  const totalSec = Math.floor(Math.max(0, ms) / 1000);
  const s = totalSec % 60;
  const m = Math.floor(totalSec / 60) % 60;
  const h = Math.floor(totalSec / 3600);
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** Human duration: "45s", "12m", "1h 5m". */
export function formatDuration(seconds: number): string {
  // In the app's language: "18m", «١٨ د» in Arabic.
  if (seconds < 60) return t('lib.duration.seconds', { n: Math.max(0, Math.round(seconds)) });
  const totalMin = Math.round(seconds / 60);
  if (totalMin < 60) return t('lib.duration.minutes', { n: totalMin });
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m === 0 ? t('lib.duration.hours', { h }) : t('lib.duration.hoursMinutes', { h, m });
}

// ---------------------------------------------------------------------------
// Page ranges ("45-52, 60") for assigning pages to a session
// ---------------------------------------------------------------------------

/**
 * Parse "45-52, 60 61" into sorted unique pages. Reversed ranges are
 * accepted ("52-45"). Returns null if anything can't be understood or is
 * outside 1–604.
 */
export function parsePageRanges(text: string): number[] | null {
  const parts = westernDigits(text)
    .split(/[,،\s]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const pages = new Set<number>();
  for (const part of parts) {
    const m = part.match(/^(\d+)(?:[-–](\d+))?$/);
    if (!m) return null;
    const a = parseInt(m[1], 10);
    const b = m[2] != null ? parseInt(m[2], 10) : a;
    const [lo, hi] = a <= b ? [a, b] : [b, a];
    if (lo < 1 || hi > 604) return null;
    for (let p = lo; p <= hi; p++) pages.add(p);
  }
  return [...pages].sort((x, y) => x - y);
}

/** [45,46,47,60] → "45–47, 60"; in Arabic «٤٥–٤٧، ٦٠», which parsePageRanges reads back. */
export function formatPageRanges(pages: number[]): string {
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const out: string[] = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    out.push(i === j ? formatNumber(sorted[i]) : `${formatNumber(sorted[i])}–${formatNumber(sorted[j])}`);
    i = j + 1;
  }
  return out.join(t('lib.passages.listSeparator'));
}
