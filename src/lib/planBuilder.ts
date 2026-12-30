/**
 * Pure plan-building helpers for the schedule editor.
 *
 * Every builder returns one full cycle as `number[][]` with index 0 being
 * "today": the editor saves drafts with `cycleStartDate = today`
 * (see createCustomPlanFromDraft), so whatever sits at index 0 is what the
 * user revises today.
 */
import type { CustomPlan, User, UserPage } from '../types';
import { buildOneJuzPerDayPlanDays, scheduledDaysFrom } from './algorithm';
import { getJuzForPage } from './quranData';
import { dateToLocalISODay } from './schedulePlans';

export type PlanDirection = 'forward' | 'reverse';

const MS_PER_DAY = 1000 * 60 * 60 * 24;

/** Rough pages-per-juz used to translate a juz quota into a page quota. */
export const PAGES_PER_JUZ = 20;

/** Deduplicated, sorted page numbers in cycle order for `direction`. */
export function orderPages(pages: number[], direction: PlanDirection = 'forward'): number[] {
  const sorted = Array.from(new Set(pages)).sort((a, b) => a - b);
  return direction === 'reverse' ? sorted.reverse() : sorted;
}

/**
 * Resolve an arbitrary Mushaf page (e.g. the first page of a surah the user
 * picked) to the memorized page the cycle should actually start on.
 *
 * forward: the first memorized page at or after `startPage`; past the last
 *          memorized page it wraps around to the first one.
 * reverse: the first memorized page at or before `startPage`; before the
 *          first memorized page it wraps around to the last one.
 *
 * Returns null when nothing is memorized. A missing `startPage` resolves to
 * the natural beginning of the cycle.
 */
export function resolveStartPage(
  memorizedPages: number[],
  startPage: number | null | undefined,
  direction: PlanDirection = 'forward',
): number | null {
  const ordered = orderPages(memorizedPages, direction);
  if (ordered.length === 0) return null;
  if (startPage == null || !Number.isFinite(startPage)) return ordered[0];
  const hit =
    direction === 'reverse'
      ? ordered.find((p) => p <= startPage)
      : ordered.find((p) => p >= startPage);
  return hit ?? ordered[0];
}

/**
 * The memorized pages in cycle order, rotated so the resolved start page is
 * first and everything before it wraps around to the end.
 */
export function rotatePagesToStart(
  memorizedPages: number[],
  startPage: number | null | undefined,
  direction: PlanDirection = 'forward',
): number[] {
  const ordered = orderPages(memorizedPages, direction);
  const resolved = resolveStartPage(ordered, startPage, direction);
  if (resolved === null) return [];
  const idx = ordered.indexOf(resolved);
  return [...ordered.slice(idx), ...ordered.slice(0, idx)];
}

/**
 * Split `pages` (already in order) into the fewest days that respect
 * `maxPerDay`, then even the days out so they differ by at most one page.
 * 25 pages at 10/day → [9, 8, 8] rather than [10, 10, 5]. No page repeats
 * and no day exceeds the quota.
 */
export function splitIntoBalancedDays(pages: number[], maxPerDay: number): number[][] {
  const total = pages.length;
  if (total === 0) return [];
  const cap = Math.max(1, Math.floor(maxPerDay) || 1);
  const dayCount = Math.ceil(total / cap);
  const base = Math.floor(total / dayCount);
  const extra = total % dayCount;
  const days: number[][] = [];
  let cursor = 0;
  for (let d = 0; d < dayCount; d++) {
    const size = base + (d < extra ? 1 : 0);
    days.push(pages.slice(cursor, cursor + size));
    cursor += size;
  }
  return days;
}

export interface BalancedPlanOptions {
  /** Daily quota in pages. Days never exceed it. */
  pagesPerDay: number;
  /** Any Mushaf page; resolved to the nearest memorized page. */
  startPage?: number | null;
  direction?: PlanDirection;
}

/**
 * "Auto-balance from here": lay the memorized pages out in order beginning at
 * `startPage` (wrapping back to the start of the memorized set), split into
 * evenly sized days of at most `pagesPerDay`. Day 1 (index 0) is today.
 */
export function buildBalancedPlanFromStart(
  memorizedPages: number[],
  { pagesPerDay, startPage, direction = 'forward' }: BalancedPlanOptions,
): number[][] {
  const rotated = rotatePagesToStart(memorizedPages, startPage, direction);
  return splitIntoBalancedDays(rotated, pagesPerDay);
}

/**
 * Rotate a cycle so the day containing the (resolved) start page comes first.
 * Leaves the cycle untouched if no day contains it.
 */
export function rotateDaysToStartPage(
  days: number[][],
  startPage: number | null | undefined,
  direction: PlanDirection = 'forward',
): number[][] {
  if (days.length === 0 || startPage == null) return days.map((d) => [...d]);
  const all = days.flat();
  const resolved = resolveStartPage(all, startPage, direction);
  const idx = resolved === null ? -1 : days.findIndex((d) => d.includes(resolved));
  if (idx <= 0) return days.map((d) => [...d]);
  return [...days.slice(idx), ...days.slice(0, idx)].map((d) => [...d]);
}

/** Merge every `size` consecutive days into one (the last group may be shorter). */
export function groupDays(days: number[][], size: number): number[][] {
  const k = Math.max(1, Math.floor(size) || 1);
  const out: number[][] = [];
  for (let i = 0; i < days.length; i += k) {
    out.push(days.slice(i, i + k).flat());
  }
  return out;
}

export interface JuzPlanOptions {
  juzPerDay?: number;
  startPage?: number | null;
  direction?: PlanDirection;
}

/**
 * "By juz": one group per memorized juz (the mushaf's own, SCHED-2), optionally
 * reversed, rotated so the juz holding `startPage` is today, then `juzPerDay`
 * juz merged into each day.
 */
export function buildJuzPlanFromStart(
  memorizedPages: UserPage[],
  { juzPerDay = 1, startPage, direction = 'forward' }: JuzPlanOptions = {},
): number[][] {
  let days = buildOneJuzPerDayPlanDays(memorizedPages);
  if (direction === 'reverse') days = [...days].reverse();
  days = rotateDaysToStartPage(days, startPage, direction);
  return groupDays(days, juzPerDay);
}

/**
 * Whether a plan's days are whole ajzaʼ of the mushaf, as By Juz makes them: no juz on two days. Read from its pages, so a
 * plan made before the boundaries were the mushaf's (SCHED-2), or one whose days were changed since, is not.
 */
export function onWholeJuz(days: readonly number[][]): boolean {
  const juz = days.flatMap((d) => [...new Set(d.map(getJuzForPage))]);
  return juz.length > 0 && new Set(juz).size === juz.length;
}

/** Whether the account revises by the juz, so a whole juz revised is named "Juz 29" and not by its surahs (SESS-5). */
export function revisesByJuz(user: Pick<User, 'scheduleMode' | 'customPlan'> | null | undefined): boolean {
  return user?.scheduleMode === 'juz' || onWholeJuz(user?.customPlan?.days ?? []);
}

/** The user's daily quota expressed in pages (juz mode ≈ 20 pages per juz). */
export function effectiveDailyPages(
  user: Pick<User, 'scheduleMode' | 'dailyJuzCount' | 'dailyPageCapacity'>,
): number {
  if (user.scheduleMode === 'juz') {
    return Math.max(1, (user.dailyJuzCount || 1) * PAGES_PER_JUZ);
  }
  return Math.max(1, user.dailyPageCapacity || 1);
}

/**
 * Sensible default "start at" page for the builder: wherever today's
 * revision already begins, so rebalancing doesn't silently jump the user
 * back to page 1. Falls back to the first memorized page.
 */
export function defaultStartPage(
  currentDays: number[][],
  memorizedPages: number[],
): number | null {
  const today = currentDays[0];
  if (today && today.length > 0) return today[0];
  const firstNonEmpty = currentDays.find((d) => d.length > 0);
  if (firstNonEmpty) return firstNonEmpty[0];
  const ordered = orderPages(memorizedPages);
  return ordered.length > 0 ? ordered[0] : null;
}

export interface PlanStats {
  dayCount: number;
  totalPages: number;
  restDays: number;
  minPerDay: number;
  maxPerDay: number;
}

/** Summary numbers for a cycle. min/max ignore rest days. */
export function planStats(days: number[][]): PlanStats {
  const active = days.filter((d) => d.length > 0).map((d) => d.length);
  return {
    dayCount: days.length,
    totalPages: active.reduce((sum, n) => sum + n, 0),
    restDays: days.length - active.length,
    minPerDay: active.length ? Math.min(...active) : 0,
    maxPerDay: active.length ? Math.max(...active) : 0,
  };
}

function parseLocalISODay(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * A saved custom plan stores days relative to `cycleStartDate`. The editor
 * treats index 0 as today and re-anchors to today on save, so it must see the
 * cycle rotated to today's slot — otherwise editing a plan saved three days
 * ago would silently rewind the user three days.
 *
 * If the cycle hasn't started yet (anchor in the future after "push back a
 * day"), the plan is returned unrotated.
 */
/**
 * A custom plan's days as the plan editor shows them, today first: with a carry-over shift, as they
 * are now scheduled; otherwise the plan rotated to today. Empty without a custom plan.
 */
export function liveCustomPlanDays(user: User, memorizedPages: UserPage[], revisionDate: Date): number[][] {
  const plan = user.customPlan;
  if (!plan || plan.days.length === 0) return [];
  const shifted = (user.scheduleShiftPages ?? 0) > 0 && plan.cycleStartDate <= dateToLocalISODay(revisionDate);
  return shifted ? scheduledDaysFrom(user, memorizedPages, revisionDate, plan.days.length) : rotateCustomPlanToToday(plan, revisionDate);
}

export function rotateCustomPlanToToday(
  plan: Pick<CustomPlan, 'days' | 'cycleStartDate'>,
  today: Date = new Date(),
): number[][] {
  const n = plan.days.length;
  if (n === 0) return [];
  const start = parseLocalISODay(plan.cycleStartDate);
  const diff = Math.round(
    (startOfLocalDay(today).getTime() - start.getTime()) / MS_PER_DAY,
  );
  if (!Number.isFinite(diff) || diff <= 0) return plan.days.map((d) => [...d]);
  const offset = diff % n;
  return [...plan.days.slice(offset), ...plan.days.slice(0, offset)].map((d) => [...d]);
}

/** Move the day at `from` to `to` (both clamped). Returns a new array. */
export function moveDay(days: number[][], from: number, to: number): number[][] {
  const next = days.map((d) => [...d]);
  if (from < 0 || from >= next.length) return next;
  const target = Math.max(0, Math.min(next.length - 1, to));
  if (target === from) return next;
  const [item] = next.splice(from, 1);
  next.splice(target, 0, item);
  return next;
}

/**
 * The cycle without the day at `index`: the days after it move up one date.
 * A cycle keeps at least one day, so removing the last one changes nothing.
 */
export function removeDay(days: number[][], index: number): number[][] {
  const next = days.map((d) => [...d]);
  if (next.length <= 1 || index < 0 || index >= next.length) return next;
  next.splice(index, 1);
  return next;
}

/** Put a day back at `index` (clamped), as undoing a removal does. */
export function insertDay(days: number[][], index: number, pages: number[]): number[][] {
  const next = days.map((d) => [...d]);
  next.splice(Math.max(0, Math.min(next.length, index)), 0, [...pages]);
  return next;
}

export interface SelectableGroup {
  key: string;
  /** The memorized pages this group contributes. */
  pages: number[];
}

/** True when every page of the group is already on the day. */
export function isGroupFullyIncluded(dayPages: number[], group: SelectableGroup): boolean {
  if (group.pages.length === 0) return false;
  const set = new Set(dayPages);
  return group.pages.every((p) => set.has(p));
}

/**
 * Apply a surah/juz picker to a day as a *diff* against what was checked when
 * the picker opened, so pages the picker doesn't fully cover (e.g. half a
 * surah from auto-balance) are never dropped just by opening it and tapping
 * Done.
 *
 *   unchecked (was fully included) → its pages are removed
 *   newly checked                  → its pages are added
 *   untouched                      → left exactly as they were
 *
 * Existing pages keep their order; added pages are appended in page order.
 */
export function applyGroupSelection(
  dayPages: number[],
  groups: SelectableGroup[],
  initiallyChecked: ReadonlySet<string>,
  checked: ReadonlySet<string>,
): number[] {
  const remove = new Set<number>();
  const add = new Set<number>();
  for (const g of groups) {
    const was = initiallyChecked.has(g.key);
    const now = checked.has(g.key);
    if (was && !now) g.pages.forEach((p) => remove.add(p));
  }
  for (const g of groups) {
    const was = initiallyChecked.has(g.key);
    const now = checked.has(g.key);
    if (now && !was) g.pages.forEach((p) => add.add(p));
  }
  // A page that is both removed (via an unchecked juz) and re-added (via a
  // newly checked surah inside it) stays.
  const kept = dayPages.filter((p) => !remove.has(p) || add.has(p));
  const keptSet = new Set(kept);
  const appended = Array.from(add)
    .filter((p) => !keptSet.has(p))
    .sort((a, b) => a - b);
  return [...kept, ...appended];
}

/** Memorized (and partly memorized) pages a custom plan's days don't hold, ascending (MEM-6). */
export function pagesOutsidePlan(days: readonly (readonly number[])[], memorized: readonly number[]): number[] {
  const planned = new Set(days.flat());
  return [...new Set(memorized)].filter((p) => !planned.has(p)).sort((a, b) => a - b);
}

/** Pages added to a plan (MEM-6), and what the sheet says of it. */
export interface AddedToPlan {
  days: number[][];
  /** Each day that took pages: how many it had, and has now (`how` "join", and any that belong inside today's day). */
  joined: { before: number; after: number }[];
  /** The added pages now in today's own day. They join it from its next turn: today stays as it is (lib/planChange). */
  fromNextTurn: number[];
}

/**
 * Pages that belong inside today's own day: they join it, for its next turn ("join"); or go right after it ("after"), when
 * today also holds pages from earlier days or from Insights. Holding today as it is takes its carry-over, which says the
 * day each of those was missed.
 */
export type InsideToday = 'join' | 'after';

/** `pages` in `count` days that differ by at most one page. */
const inEvenDays = (pages: number[], count: number) => splitIntoBalancedDays(pages, Math.ceil(pages.length / Math.max(1, count)));

/**
 * Where a page stands in the plan. A page can be in it twice ("Add to plan" on a weak page, ACT-24): the place meant is
 * the one beside its neighbour in the mushaf, or the first from today.
 */
function placeOf(days: readonly (readonly number[])[], page: number, ordered: readonly number[]): { day: number; at: number } {
  const n = ordered.length;
  const i = ordered.indexOf(page);
  const beside = new Set([ordered[(i + 1) % n], ordered[(i - 1 + n) % n]]);
  const flat = days.flatMap((d, day) => d.map((p, at) => ({ p, day, at })));
  const here = flat.flatMap((x, k) => (x.p === page ? [k] : []));
  const best = here.find((k) => beside.has(flat[(k + 1) % flat.length].p) || beside.has(flat[(k - 1 + flat.length) % flat.length].p)) ?? here[0];
  return { day: flat[best].day, at: flat[best].at };
}

/**
 * Pages added to a plan whose day 0 is today, where they belong in the mushaf (MEM-6): right after the planned page that
 * comes before them (after them in a reverse plan), each run in its own place, so a plan in order stays in order. They
 * went on tomorrow until Dec 30 2026, wherever they belonged, and a revision jumped from page 404 to 359.
 *
 * "join": they join the day that holds that page; between two days, the smaller one, and never today's when the other will
 * do. "own": a new day there; inside a day, that day and the new pages are cut into even days. No new day is bigger than
 * the plan's biggest day was.
 */
export function addPagesToPlan(
  days: readonly (readonly number[])[],
  pages: readonly number[],
  how: 'join' | 'own',
  direction: PlanDirection = 'forward',
  insideToday: InsideToday = 'join',
): AddedToPlan {
  const plan = days.map((d) => [...d]);
  const ordered = orderPages(plan.flat(), direction);
  const added = orderPages([...pages], direction).filter((p) => !ordered.includes(p));
  const none: AddedToPlan = { days: plan, joined: [], fromNextTurn: [] };
  if (added.length === 0) return none;
  // Nothing planned (no days, or rest days alone): tomorrow.
  if (ordered.length === 0) {
    if (how === 'join' && plan.length > 1)
      return { ...none, days: plan.map((d, i) => (i === 1 ? added : d)), joined: [{ before: 0, after: added.length }] };
    return { ...none, days: insertDay(plan, Math.min(1, plan.length), added) };
  }

  const comesBefore = (a: number, b: number) => (direction === 'reverse' ? a > b : a < b);
  // Each run under the planned page it follows; those before the plan's first page follow its last, as the cycle does.
  const last = ordered[ordered.length - 1];
  const runs = new Map<number, number[]>();
  const wrapped: number[] = [];
  for (const p of added) {
    const before = ordered.filter((q) => comesBefore(q, p)).pop();
    if (before === undefined) wrapped.push(p);
    else runs.set(before, [...(runs.get(before) ?? []), p]);
  }
  if (wrapped.length > 0) runs.set(last, [...(runs.get(last) ?? []), ...wrapped]);

  const most = Math.max(...plan.map((d) => d.length));
  const inside = new Map<number, { at: number; run: number[] }[]>();
  const after = new Map<number, number[]>();
  for (const [page, run] of runs) {
    const { day, at } = placeOf(plan, page, ordered);
    if (at < plan[day].length - 1 && !(day === 0 && insideToday === 'after')) inside.set(day, [...(inside.get(day) ?? []), { at, run }]);
    else after.set(day, [...(after.get(day) ?? []), ...run]);
  }
  /** Where a run after day `d` joins: that day (at its end) or the next with pages (at its start). */
  const next = (d: number) => {
    for (let k = 1; k < plan.length; k++) if (plan[(d + k) % plan.length].length > 0) return (d + k) % plan.length;
    return d;
  };
  const atStart = new Map<number, number[]>();
  const atEnd = new Map<number, number[]>();
  const ownAfter = new Map<number, number[]>();
  for (const [d, run] of after) {
    const e = next(d);
    // A plan with no other day to join, while today can't be held: a day of their own.
    if (how === 'own' || (e === 0 && d === 0 && insideToday === 'after')) ownAfter.set(d, run);
    else if (e !== d && (d === 0 || (e !== 0 && plan[e].length < plan[d].length))) atStart.set(e, run);
    else atEnd.set(d, run);
  }

  const out: number[][] = [];
  const joined: AddedToPlan['joined'] = [];
  const fromNextTurn: number[] = [];
  plan.forEach((day, d) => {
    const runsHere = inside.get(d) ?? [];
    const whole = [
      ...(atStart.get(d) ?? []),
      ...day.flatMap((p, at) => [p, ...runsHere.filter((r) => r.at === at).flatMap((r) => r.run)]),
      ...(atEnd.get(d) ?? []),
    ];
    if (d === 0) fromNextTurn.push(...whole.filter((p) => !day.includes(p)));
    if (how === 'own' && d > 0 && runsHere.length > 0) out.push(...inEvenDays(whole, Math.max(2, Math.ceil(whole.length / most))));
    else {
      out.push(whole);
      if (whole.length > day.length) joined.push({ before: day.length, after: whole.length });
    }
    const own = ownAfter.get(d);
    if (own) out.push(...inEvenDays(own, Math.ceil(own.length / most)));
  });

  return { days: out, joined, fromNextTurn };
}
