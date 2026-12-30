// "Jump to…" on Home: start today's revision at a juz, a surah or a page, and
// carry on from there on the following days, without making a new plan.
//
// The plan stays as it is; where it is read from moves:
//   automatic (pages a day) — the window over the memorized pages starts at the
//       chosen page: User.scheduleShiftPages, the same page offset carrying
//       over uses (lib/carryOver), so it is page-precise;
//   a custom plan — the same offset over the plan's days in order, starting
//       where the plan reaches the chosen juz or surah (its first page in the
//       plan's order; where most of it is, when the plan holds it in more than
//       one place); off days stay off, and on an off day the next revision
//       day starts there. A plan of whole ajzaʼ (made By Juz) keeps its days
//       whole: the plan's days turn instead, so the chosen juz's is today's;
//   juz a day — today becomes the chosen juz (the start date moves); if the
//       juz pattern can't land on it (two juz a day over an odd split), the page
//       offset as above.
// Today follows the Fajr day (revisionDate). Pages revised in today's own session
// stay counted and go first, then the new start's pages. Pages carried into today,
// and pages revised ahead for today from an earlier session, are dropped: they
// were the old start's. Today's carry-over is written by the jump, so yesterday's
// leftovers are not offered again today.

import { getJuzForPage, getPagesForJuz, getPagesForSurah } from './quranData';
import { placeOfPage, surahName } from './passages';
import {
  calendarDaysBetween,
  carryOverOn,
  getPagesForDay,
  getPagesScheduledForDate,
  keepLaterCarry,
  juzKeyForPage,
  juzModeCycle,
  ownScheduledPages,
  scheduleStartingByToday,
} from './algorithm';
import { dateToLocalISODay } from './schedulePlans';
import type { RevisionLog, User, UserPage } from '../types';
import { t } from '../i18n';

export type JumpTarget = { kind: 'juz'; juz: number } | { kind: 'surah'; surah: number } | { kind: 'page'; page: number };

export interface JumpContext {
  /** The revision day (Fajr-aware). */
  revisionDate: Date;
  memorized: UserPage[];
  logs: RevisionLog[];
}

export interface JumpResult {
  user: User;
  /** The page the new start begins at. */
  startPage: number;
  /** False when today is a custom plan's off day: the next revision day starts there. */
  today: boolean;
}

const mod = (n: number, m: number) => ((n % m) + m) % m;

/** The pages a target covers (only its memorized ones count). */
export function targetPages(target: JumpTarget): number[] {
  if (target.kind === 'juz') return getPagesForJuz(target.juz);
  if (target.kind === 'surah') return getPagesForSurah(target.surah);
  return [target.page];
}

function hasCustomPlan(user: User): boolean {
  return !!user.customPlan && user.customPlan.days.length > 0;
}

/** Juz a day (no custom plan): the sheet offers juz only. */
export function isJuzMode(user: User): boolean {
  return !hasCustomPlan(user) && user.scheduleMode === 'juz' && (user.dailyJuzCount ?? 0) > 0;
}

/** The pages the schedule goes through: a custom plan's pages, else the memorized ones. */
export function jumpablePages(user: User, memorized: UserPage[]): Set<number> {
  const mine = new Set(memorized.map((p) => p.pageNumber));
  if (!hasCustomPlan(user)) return mine;
  return new Set(user.customPlan!.days.flat().filter((p) => mine.has(p)));
}

/** Where today's scheduled pages start (before anything carried into today), or null. */
export function todayStartPage(user: User, revisionDate: Date, memorized: UserPage[]): number | null {
  return getPagesScheduledForDate(user, revisionDate, memorized)[0] ?? null;
}

/**
 * Where Jump to… marks "Today": the plan's start for the day, or the day's first page when pages carried into it fill it
 * (today kept by keepPlace, leftovers that take the whole day), since none of the plan's own window is in it then. After a
 * jump into the middle of a juz day, the page it began on: the pages before it are passed over with nothing in their place.
 */
export function todayMark(user: User, revisionDate: Date, memorized: UserPage[]): number | null {
  const start = todayStartPage(user, revisionDate, memorized);
  const own = ownScheduledPages(user, revisionDate, memorized);
  const carry = carryOverOn(user, dateToLocalISODay(revisionDate));
  if (own.length > 0 && carry && !carry.from && !carry.source && !user.scheduleShiftPages && hasCustomPlan(user)) return own[0];
  if (start == null || own.length > 0) return start;
  return getPagesForDay(user, revisionDate, memorized)[0] ?? start;
}

/**
 * What keeps the plan in place when the memorized pages change: a page newly memorized, or partly (MEM-24), joins the cycle
 * in its place, and a page unmarked leaves it. The automatic plan reads a window over the memorized pages in order, so such
 * a change before today's place moved every day after it (Majd, Dec 13 2026: page 285 partly memorized at 01:07 turned the
 * day he had finished into 562-571 and tomorrow into Al-Jinn's first page, both done).
 * - Before today's pages: the offset keeps today starting on the same page, and every day after with it.
 * - Among today's own pages (one unmarked, or memorized between them): today keeps its pages (those still memorized), held
 *   by a carry-over for today as Add to today and Jump hold theirs, and tomorrow keeps its start. Moving the start alone
 *   took tomorrow's first page into a day already finished, or pushed one revised today onto tomorrow (Dec 13 2026).
 * - Juz a day: today keeps its juz. The pattern is counted from the first juz with memorized pages, so a page of a juz not
 *   yet in it, or a juz unmarked, turned today into another juz (found Dec 30 2026: Juz 30's day became Juz 24's). The start
 *   date moves instead (juzDayFrom). A page memorized in today's own juz is one of its pages (SCHED-2), as before.
 * Null when nothing moves: a custom plan (its days hold their own pages), nothing memorized before, or today unchanged. The
 * new page comes round in its turn.
 */
export function keepPlace(
  user: User,
  revisionDate: Date,
  before: UserPage[],
  after: UserPage[],
): (PlanStart & Partial<Pick<User, 'carryOver'>>) | null {
  if (hasCustomPlan(user)) return null;
  const todayBefore = getPagesScheduledForDate(user, revisionDate, before);
  if (todayBefore.length === 0) return null;
  const memorized = new Set(after.map((p) => p.pageNumber));
  // Where a day started: its first page, or on juz a day the first still memorized (the day is still that juz's).
  const startOf = (day: number[]) => (isJuzMode(user) ? day.find((p) => memorized.has(p)) : day[0]);
  const was = startOf(todayBefore);
  // Today's start kept: its pages as they were, or only the start moved.
  const kept = was != null && memorized.has(was) ? startingAt(user, revisionDate, before, after, was) : null;
  const startMoved = kept != null && (kept.scheduleAnchorDate != null || kept.scheduleShiftPages !== (user.scheduleShiftPages ?? 0));
  const keptToday = getPagesScheduledForDate({ ...user, ...(kept ?? {}) }, revisionDate, after);
  // On whole juz, the same juz (it may have gained a page); not when today is held by a carry-over that passes the plan over.
  const byJuz = kept != null && wholeJuzDays(user) && wholeJuzDays({ ...user, ...kept }) && !carryOverOn(user, dateToLocalISODay(revisionDate))?.skip;
  const asBefore = byJuz ? sameList(juzOf(keptToday), juzOf(todayBefore)) : sameList(keptToday, todayBefore);
  if (kept && asBefore) return startMoved ? kept : null;
  // A change among today's own pages: tomorrow keeps its start and today its pages, on every such change that day. A
  // carry-over that already holds today (this one from an earlier save, a jump's, a new plan's) is written again with them;
  // read past it, the plan's own window under it counted as today, and tomorrow slid back onto pages revised today (found
  // Dec 30 2026: surahs between today's pages marked one after the other). Leftovers and pages from Insights added to
  // today keep their carry-over, which says the day each was missed: the start alone, as before.
  const today = dateToLocalISODay(revisionDate);
  const tomorrow = new Date(revisionDate);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const next = startOf(getPagesScheduledForDate(user, tomorrow, before));
  const carry = carryOverOn(user, today);
  const addedToToday = carry != null && (carry.from != null || carry.source === 'insights');
  if (addedToToday || next == null || !memorized.has(next)) return startMoved ? kept : null;
  const moved = startingAt(user, tomorrow, before, after, next);
  if (!moved) return null;
  const pages = getPagesForDay(user, revisionDate, before).filter((p) => memorized.has(p));
  // Every page the plan itself gives today is passed over: today is the pages held.
  const skip = getPagesScheduledForDate({ ...user, ...moved }, revisionDate, after).length;
  return { ...moved, carryOver: { day: today, pages, skip, ...keepLaterCarry(user, today) } };
}

/** Where the automatic plan is read from: its page offset and, when juz a day's start date moves, that. */
type PlanStart = Pick<User, 'scheduleShiftPages'> & Partial<Pick<User, 'scheduleAnchorDate'>>;

/** Juz a day with each day on whole juz: no page offset (left by leftovers added to a day, or a jump the pattern can't land). */
const wholeJuzDays = (user: User) => isJuzMode(user) && !user.scheduleShiftPages;

const juzOf = (pages: number[]) => [...new Set(pages.map(juzKeyForPage))];

/**
 * The start that has `date` begin on `page` once the memorized pages are `after`, the user's own when it already does; null
 * when the plan doesn't reach it. Juz a day begins it on that page's juz.
 */
function startingAt(user: User, date: Date, before: UserPage[], after: UserPage[], page: number): PlanStart | null {
  const begins = (start: PlanStart) => {
    const u = { ...user, ...start };
    const first = todayStartPage(u, date, after);
    return first != null && (wholeJuzDays(u) ? juzKeyForPage(first) === juzKeyForPage(page) : first === page);
  };
  const own: PlanStart = { scheduleShiftPages: user.scheduleShiftPages ?? 0 };
  if (begins(own)) return own;
  const moved = isJuzMode(user)
    ? juzDayFrom(user, date, before, after, page)
    : jumpPages(user, { revisionDate: date, memorized: after, logs: [] }, new Set([page]))?.fields;
  return moved && begins(moved) ? moved : null;
}

/**
 * Juz a day when its cycle of juz changes (other pages memorized): the start date that keeps `date` on the day of the
 * pattern it was, and the offset within it. The start never moves later, so the days before are still read from the plan.
 * When the new pattern has no day starting with that juz (two juz a day over an odd split), the offset alone, as a jump does.
 */
function juzDayFrom(user: User, date: Date, before: UserPage[], after: UserPage[], page: number): PlanStart | null {
  const was = juzModeCycle(user, before);
  const now = juzModeCycle(user, after);
  if (!was || !now) return null;
  const since = calendarDaysBetween(new Date(user.scheduleAnchorDate || user.createdAt), date);
  const length = now.cycle.length;
  const day = juzDayStartingWith(now, juzKeyForPage(was.cycle[mod(since, was.cycle.length)][0]));
  const target = user.scheduleShiftPages
    ? new Set([page])
    : new Set(after.map((p) => p.pageNumber).filter((p) => juzKeyForPage(p) === juzKeyForPage(page)));
  const moved = jumpCycle(now.cycle, day ?? mod(since, length), user.scheduleShiftPages ?? 0, target);
  if (!moved) return null;
  if (day == null) return moved.fields;
  const back = day + length * Math.max(0, Math.ceil((since - day) / length));
  return { ...moved.fields, scheduleAnchorDate: daysBefore(date, back) };
}

/** The day of juz a day's pattern that starts with `juz` (0 is the start date's), or null when none does. */
function juzDayStartingWith(pattern: NonNullable<ReturnType<typeof juzModeCycle>>, juz: number): number | null {
  const index = pattern.juzList.indexOf(juz);
  for (let n = 0; index >= 0 && n < pattern.cycle.length; n++) {
    if ((n * pattern.juzPerDay) % pattern.juzList.length === index) return n;
  }
  return null;
}

/** The start date `n` days before `date`. At noon, so another time zone still reads the same day. */
const daysBefore = (date: Date, n: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() - n, 12).toISOString();

const sameList = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((p, i) => p === b[i]);

/**
 * Where a target starts in a cycle of pages read from `from` onward: the position the cycle enters it (it holds one of its
 * pages, and the page before isn't one) from which most of it follows; the first such place when they are even. The
 * cycle's own start if it holds nothing else. Null when the cycle doesn't hold the target.
 *
 * A custom plan can hold a juz in two places (its days moved about, or pages added on a day of their own): the first place
 * from today could be a few pages of its end, and the day then went on to another juz (a user report, Dec 30 2026: Jump to
 * Juz 19 gave its last surah's 5 pages, then Juz 21).
 */
export function targetStart(seq: number[], from: number, target: Set<number>): number | null {
  const n = seq.length;
  const size = new Set(seq.filter((p) => target.has(p))).size;
  if (size === 0) return null;
  let best: { at: number; follows: number } | null = null;
  for (let j = 0; j < n; j++) {
    const i = mod(from + j, n);
    if (!target.has(seq[i]) || target.has(seq[mod(i - 1, n)])) continue;
    // How much of it comes within as many pages as it has, from here.
    const follows = new Set<number>();
    for (let k = 0; k < size; k++) {
      const p = seq[mod(i + k, n)];
      if (target.has(p)) follows.add(p);
    }
    if (!best || follows.size > best.follows) best = { at: i, follows: follows.size };
  }
  return best ? best.at : 0;
}

/** Where a jump moves the schedule to; `skip`: how many of today's first pages it passes over (a start inside a juz day). */
interface Move extends Omit<JumpResult, 'user'> {
  fields: Partial<Pick<User, 'customPlan' | 'scheduleAnchorDate' | 'scheduleShiftPages'>>;
  skip?: number;
}

/** The offset that makes `dayPosition` (where a day starts in the cycle) read from `start`. */
const shiftFor = (dayPosition: number, start: number, total: number) => mod(dayPosition - start, total);

/** Where day `index` of `days` starts in the days read in order. */
const positionOf = (days: number[][], index: number) => days.slice(0, index).reduce((n, d) => n + d.length, 0);

/** Automatic: the window over the memorized pages starts at the target. */
function jumpPages(user: User, ctx: JumpContext, target: Set<number>) {
  const seq = ctx.memorized.map((p) => p.pageNumber).sort((a, b) => a - b);
  const total = seq.length;
  const perDay = Math.min(user.dailyPageCapacity, total);
  if (perDay <= 0) return null;
  const days = calendarDaysBetween(new Date(user.scheduleAnchorDate || user.createdAt), ctx.revisionDate);
  const dayPosition = days * perDay;
  const start = targetStart(seq, mod(dayPosition - (user.scheduleShiftPages ?? 0), total), target);
  if (start == null) return null;
  return { fields: { scheduleShiftPages: shiftFor(dayPosition, start, total) }, startPage: seq[start], today: true };
}

/** A cycle of days (a custom plan, juz mode's pattern) read from day `index`: the offset that starts it at the target. */
function jumpCycle(days: number[][], index: number, shift: number, target: Set<number>) {
  const seq = days.flat();
  const total = seq.length;
  if (total === 0) return null;
  // Today, or the next day with pages (an off day stays off).
  let day = index;
  for (let k = 0; k < days.length && days[day].length === 0; k++) day = (day + 1) % days.length;
  if (days[day].length === 0) return null;
  const dayPosition = positionOf(days, day);
  const start = targetStart(seq, mod(dayPosition - shift, total), target);
  if (start == null) return null;
  return { fields: { scheduleShiftPages: shiftFor(dayPosition, start, total) }, startPage: seq[start], today: day === index };
}

/**
 * Whether a plan's days are whole ajzaʼ of the mushaf, as By Juz makes them: no juz on two days. Read from its pages, so a
 * plan made before the boundaries were the mushaf's (SCHED-2), or one whose days were changed since, is not. One day alone
 * holds every page either way.
 */
export function onWholeJuz(days: readonly number[][]): boolean {
  const revised = days.filter((d) => d.length > 0);
  const juz = revised.flatMap((d) => [...new Set(d.map(getJuzForPage))]);
  return revised.length > 1 && new Set(juz).size === juz.length;
}

/**
 * A plan of whole ajzaʼ: its days with pages turn so the target's comes today (or on the next day with pages), each day off
 * staying where it is, with no page offset. A target inside its day: today passes over the pages before it (`skip`), and on
 * a day off the next one is whole.
 */
function jumpWholeDays(plan: NonNullable<User['customPlan']>, index: number, shift: number, target: Set<number>): Move | null {
  const { days } = plan;
  const withPages = days.flatMap((d, i) => (d.length > 0 ? [i] : []));
  const next = withPages.findIndex((i) => i >= index);
  const slot = next < 0 ? 0 : next;
  const seq = days.flat();
  const start = targetStart(seq, mod(positionOf(days, withPages[slot]) - shift, seq.length), target);
  if (start == null) return null;
  const chosen = withPages.findIndex((i) => start < positionOf(days, i) + days[i].length);
  const turned = days.map((d) => [...d]);
  withPages.forEach((_, k) => {
    turned[withPages[mod(slot + k, withPages.length)]] = [...days[withPages[mod(chosen + k, withPages.length)]]];
  });
  const today = withPages[slot] === index;
  const skip = today ? start - positionOf(days, withPages[chosen]) : 0;
  return {
    fields: { customPlan: { ...plan, days: turned }, scheduleShiftPages: 0 },
    startPage: days[withPages[chosen]][skip],
    today,
    skip,
  };
}

/** A custom plan: the offset over its days in order, or its days turned when they are whole ajzaʼ. */
function jumpCustomPlan(user: User, ctx: JumpContext, target: Set<number>): Move | null {
  const plan = user.customPlan!;
  const [y, m, d] = plan.cycleStartDate.split('-').map(Number);
  const days = calendarDaysBetween(new Date(y, (m || 1) - 1, d || 1), ctx.revisionDate);
  const index = mod(days, plan.days.length);
  const shift = user.scheduleShiftPages ?? 0;
  return onWholeJuz(plan.days) ? jumpWholeDays(plan, index, shift, target) : jumpCycle(plan.days, index, shift, target);
}

/** Juz a day: today becomes the target's juz; else the offset over the juz pattern. */
function jumpJuz(user: User, ctx: JumpContext, target: Set<number>) {
  const juz = juzModeCycle(user, ctx.memorized);
  if (!juz) return null;
  const first = ctx.memorized
    .map((p) => p.pageNumber)
    .filter((p) => target.has(p))
    .sort((a, b) => a - b)[0];
  if (first == null) return null;
  const index = juz.juzList.indexOf(juzKeyForPage(first));
  if (index < 0) return null;
  const n = juzDayStartingWith(juz, juz.juzList[index]);
  if (n != null) {
    // Day n of the pattern is today: the start date n days back, nothing shifted.
    return { fields: { scheduleAnchorDate: daysBefore(ctx.revisionDate, n), scheduleShiftPages: 0 }, startPage: juz.cycle[n][0], today: true };
  }
  const days = calendarDaysBetween(new Date(user.scheduleAnchorDate || user.createdAt), ctx.revisionDate);
  const juzPages = new Set(ctx.memorized.map((p) => p.pageNumber).filter((p) => juzKeyForPage(p) === juz.juzList[index]));
  return jumpCycle(juz.cycle, mod(days, juz.cycle.length), user.scheduleShiftPages ?? 0, juzPages);
}

/**
 * The user with today's revision starting at `target`, or null when the
 * schedule doesn't go through it (nothing of it memorized, or not in the plan).
 */
export function jumpTo(before: User, target: JumpTarget, ctx: JumpContext): JumpResult | null {
  // A schedule that starts after today gives today nothing; start it today first.
  const user = scheduleStartingByToday(before, ctx.revisionDate) ?? before;
  const pages = new Set(targetPages(target));
  const moved: Move | null = hasCustomPlan(user)
    ? jumpCustomPlan(user, ctx, pages)
    : isJuzMode(user)
      ? jumpJuz(user, ctx, pages)
      : jumpPages(user, ctx, pages);
  if (!moved) return null;

  // Today: what was revised in today's own session stays counted, and goes first.
  // Pages revised ahead for today from an earlier session belong to the start being
  // jumped from, so they are dropped, as are pages carried into today. Today's carry
  // is always written (even empty), so nothing carried in front of the new start can
  // come back when Home is opened again.
  const today = dateToLocalISODay(ctx.revisionDate);
  const memorizedSet = new Set(ctx.memorized.map((p) => p.pageNumber));
  const ownToday = ctx.logs.filter((log) => log.date === today).flatMap((log) => log.pagesRevised);
  const keep = [...new Set(ownToday)].filter((p) => memorizedSet.has(p));
  const carryOver = { day: today, pages: keep, skip: moved.skip ?? 0, ...keepLaterCarry(user, today) };

  return { user: { ...user, ...moved.fields, carryOver }, startPage: moved.startPage, today: moved.today };
}

/** What a jump changes, from `before`, to put back with Undo (null clears a carry-over). */
export function undoJump(current: User, before: User): User {
  return {
    ...current,
    customPlan: before.customPlan,
    scheduleAnchorDate: before.scheduleAnchorDate,
    scheduleShiftPages: before.scheduleShiftPages ?? 0,
    carryOver: before.carryOver ?? null,
  };
}

/**
 * Where today now starts, for the toast (lib/passages): "Juz 12" at its start; the surah chosen when today starts at its
 * first page ("Al-Kahf", though that page opens with the end of Al-Isra); else the page it starts on ("Hud, 5th page").
 */
export function describeStart(target: JumpTarget, startPage: number): string {
  if (target.kind === 'juz') {
    if (startPage === getPagesForJuz(target.juz)[0]) return t('lib.plan.jumpJuz', { n: target.juz });
  }
  if (target.kind === 'surah' && startPage === getPagesForSurah(target.surah)[0]) return surahName(target.surah);
  return placeOfPage(startPage);
}
