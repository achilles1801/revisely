// Memorizing on Home (HOME-11): what the inner ring shows today and what is said under it. Pure: today's memorized items, the goal
// and where they left off go in; words come out.

import { between, formatPercentage, formatNumber, t } from '../../i18n';
import { pageOfAyah, ayahsOnPage, suraOf, type AyahKey } from '../ayahKeys';
import { ayahsOfItem, memorizedItemAyahs, memorizedItemShare, shareTenths, type MemorizationItemLike } from '../memorizedAyahs';
import { describeAyahs, firstWordsOfPage, spokenText, NBSP } from '../passages';
import { amountMid, amountWords, type MemorizingGoal, type Weekday } from './goal';
import { heldOn, type MemorizingPrefs } from './prefs';
import { minutesWithSessions, type MemorizingSession } from './session';
import type { MemorizingStreak } from './streak';
import { daysBetween } from './timeline';

export interface TodaysItem extends MemorizationItemLike {
  minutes?: number | null;
}

/** An ayah's end rarely falls on the half: a goal in pages is reached within a line of it (a page has 15). */
const LINE = 1 / 15;
/** Days since they last marked anything from which they are coming back, and Home says where they left off. */
export const BACK_AFTER_DAYS = 3;

/** `arc` is what was marked; `line` a day worked on with nothing marked (thin), as far as its minutes when the goal is in them. */
export type InnerRing = { kind: 'track' } | { kind: 'rest' } | { kind: 'arc'; fraction: number } | { kind: 'line'; fraction: number };

export interface MemorizingToday {
  ring: InnerRing;
  /** Where they left off, by its page ("An-Naml, 2nd page · end"). */
  place: string;
  /** The page it is on: what Memorize opens. */
  page: number;
  /** Under the place: today against the goal, a rest day, or that this is where they left off. */
  status: string;
  /**
   * The same in the memorizing card on Home (HOME-16), where nothing says it is the goal: a goal not started yet reads "Today's goal:
   * 20 minutes", never "20 minutes today", which read as what was done (Majd, Dec 7 2026: "i thought it was telling me what's coming
   * for tmr but it's actually for my memorization goal"). Absent: as `status`.
   */
  goalLine?: string;
  /** The page's first words, when they're coming back and the place is the page's top. */
  words: string | null;
  /** The button: "Memorize", "Pick up" coming back, or "I'm back" on a break. */
  button: string;
  /** On a break (MEM-18): the button ends it. */
  onBreak: boolean;
  /** VoiceOver's, for the place and what is under it. */
  spoken: string;
}

/**
 * How much of the goal's kind there is today: ayahs marked, pages by their share (MEM-2), or minutes, those given with the marks and
 * those of the sessions that aren't in them (MEM-19).
 */
export function doneToday(items: readonly TodaysItem[], kind: MemorizingGoal['kind'], sessions: readonly MemorizingSession[] = []): number {
  if (kind === 'minutes') return minutesWithSessions(items.reduce((n, i) => n + (i.minutes ?? 0), 0), sessions, new Set(items.flatMap((i) => ayahsOfItem(i))));
  return items.reduce((n, i) => n + (kind === 'ayahs' ? memorizedItemAyahs(i) : memorizedItemShare(i)), 0);
}

/** What was marked today, in words: ayahs under a page's worth, else pages to a tenth (MEM-2). */
export function markedWords(items: readonly TodaysItem[]): string {
  const share = doneToday(items, 'pages');
  return share < 1 ? amountWords({ kind: 'ayahs', n: doneToday(items, 'ayahs') }) : amountWords({ kind: 'pages', n: shareTenths(share) });
}

const weekday = (day: string): Weekday => new Date(`${day}T00:00:00Z`).getUTCDay() as Weekday;

/** The place in words: the rest of the page from the first ayah to go, in its surah ("An-Naml, 8th page · end"). */
export function placeWords(leftOff: AyahKey): string {
  return describeAyahs(ayahsOnPage(pageOfAyah(leftOff)).filter((k) => k >= leftOff && suraOf(k) === suraOf(leftOff)));
}

/** The streak in words, after today's (MEM-18): "8 days in a row", "10 days, waiting for today", "10 days kept"; null for none to say. */
export function streakWords(streak: MemorizingStreak | null | undefined, onBreak = false): string | null {
  if (!streak || streak.days === 0) return null;
  const of = { count: streak.days, n: formatNumber(streak.days) };
  if (onBreak) return t('home.memorizing.streakKept', of);
  if (streak.waiting) return t('home.memorizing.streakWaits', of);
  return streak.days > 1 ? t('home.memorizing.inARow', of) : null;
}

/**
 * Home's memorizing today, or null for none (no goal, hidden, or nothing left to memorize). `lastDay`: the day they last marked
 * anything, today included; null when never.
 */
export function memorizingToday(input: {
  prefs: MemorizingPrefs | null;
  items: readonly TodaysItem[];
  /** Today's memorizing sessions (MEM-19). */
  sessions?: readonly MemorizingSession[];
  /** The streak, once the days it is worked out from are here (MEM-18). */
  streak?: MemorizingStreak | null;
  leftOff: AyahKey | null;
  lastDay: string | null;
  today: string;
}): MemorizingToday | null {
  const { prefs, items, sessions = [], streak, leftOff, lastDay, today } = input;
  if (!prefs || prefs.hidden || leftOff == null) return null;
  const { goal } = prefs;
  const done = doneToday(items, goal.kind, sessions);
  // Something marked that comes to nothing of the goal's kind (no minutes given) is still something.
  const any = items.some((i) => i.pages.length > 0);
  const slack = goal.kind === 'pages' ? LINE : 0;
  const reached = done >= goal.n - slack;
  // Worked on: a session with nothing marked still in the day (whatever came of what it marked).
  const worked = !any && sessions.length > 0;
  /** Nothing marked, and nothing of the goal's kind either: only minutes can be there without a mark. */
  const started = any || (worked && done > 0);
  const held = heldOn(prefs, today);
  // A break a mark has ended isn't one here any more (prefs.sinceBack). Taken with something marked today, it is on from now, and
  // what was marked stays in the ring.
  const onBreak = prefs.pausedOn != null;
  const resting = !any && !worked && !onBreak && held.rest.includes(weekday(today));
  const back = !any && !worked && !onBreak && !resting && lastDay != null && daysBetween(lastDay, today) >= BACK_AFTER_DAYS;

  const place = placeWords(leftOff);
  const page = pageOfAyah(leftOff);
  // Worked on during a break, it says so: the break goes on, kept, until something is marked or they say they're back.
  const said = onBreak && !worked
    ? t('home.memorizing.onBreak')
    : resting
    ? t('home.memorizing.rest')
    : back
      ? t('home.memorizing.leftOff')
      : worked && !started
        ? t('home.memorizing.worked')
        : !started
          ? t('home.memorizing.goal', { amount: amountWords(goal) })
          : reached && done <= goal.n + slack
            ? t('home.memorizing.done', { amount: amountWords(goal) })
            : reached
              ? t('home.memorizing.over', { amount: amountWords({ kind: goal.kind, n: goal.kind === 'pages' ? shareTenths(done) : done }), goal: amountMid(goal) })
              : goal.kind === 'pages'
                ? t('home.memorizing.part', { percent: formatPercentage(Math.max(1, Math.min(99, Math.round((done / goal.n) * 100)))) })
                : goal.kind === 'minutes' && any
                  ? // Time is the goal, and what was marked says itself too: a first ayah marked in a few seconds is never "0 of 20
                    // minutes" alone (Majd, Dec 4 2026: "the home ring didn't update").
                    `${t('home.memorizing.marked', { amount: markedWords(items) })}${between()}${t('home.memorizing.minutesOf', { count: goal.n, done: formatNumber(done), n: formatNumber(goal.n) })}`
                  : t(`home.memorizing.${goal.kind}Of`, { count: goal.n, done: formatNumber(done), n: formatNumber(goal.n) });
  const fraction = reached ? 1 : Math.max(0.02, done / goal.n);
  // Kept whole: at large text a line breaks before it, never inside it (a number apart from its days).
  const inARow = back ? null : streakWords(streak, onBreak)?.split(' ').join(NBSP);
  const status = inARow ? t('home.memorizing.withStreak', { said, streak: inARow }) : said;
  // Nothing of today's goal yet: the card says it is the goal.
  const fresh = !(onBreak && !worked) && !resting && !back && !(worked && !started) && !started;
  const cardSaid = fresh ? t('home.memorizing.goalToday', { amount: amountWords(goal) }) : said;
  // The card's line says today's goal alone, never the days in a row (Majd, Dec 7 2026: "isn't that essentially just my streak? we
  // don't need to represent streaks in sentence format and take up so much clutter and space"; Home's header says the streak).
  const goalLine = cardSaid;
  const button = onBreak ? t('home.memorizing.imBack') : back ? t('home.memorizing.pickUp') : t('home.memorizing.memorize');
  return {
    ring: any ? { kind: 'arc', fraction } : onBreak && !worked ? { kind: 'rest' } : worked ? { kind: 'line', fraction: started ? fraction : 1 } : resting ? { kind: 'rest' } : { kind: 'track' },
    place,
    page,
    status,
    goalLine,
    words: back && ayahsOnPage(page)[0] === leftOff ? firstWordsOfPage(page) : null,
    button,
    onBreak,
    spoken: t('home.memorizing.spoken', { place: spokenText(place), status }),
  };
}
