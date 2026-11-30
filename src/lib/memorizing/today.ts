// Memorizing on Home (HOME-11): what the inner ring shows today and what is said under it. Pure: today's memorized items, the goal
// and where they left off go in; words come out.

import { formatPercentage, formatNumber, t } from '../../i18n';
import { pageOfAyah, ayahsOnPage, suraOf, type AyahKey } from '../ayahKeys';
import { memorizedItemAyahs, memorizedItemShare, shareTenths, type MemorizationItemLike } from '../memorizedAyahs';
import { describeAyahs, firstWordsOfPage, spokenText } from '../passages';
import { amountMid, amountWords, type MemorizingGoal, type Weekday } from './goal';
import { heldOn, type MemorizingPrefs } from './prefs';
import { daysBetween } from './timeline';

export interface TodaysItem extends MemorizationItemLike {
  minutes?: number | null;
}

/** An ayah's end rarely falls on the half: a goal in pages is reached within a line of it (a page has 15). */
const LINE = 1 / 15;
/** Days since they last marked anything from which they are coming back, and Home says where they left off. */
export const BACK_AFTER_DAYS = 3;

export type InnerRing = { kind: 'track' } | { kind: 'rest' } | { kind: 'arc'; fraction: number };

export interface MemorizingToday {
  ring: InnerRing;
  /** Where they left off, by its page ("An-Naml, 2nd page · end"). */
  place: string;
  /** The page it is on: what Memorize opens. */
  page: number;
  /** Under the place: today against the goal, a rest day, or that this is where they left off. */
  status: string;
  /** The page's first words, when they're coming back and the place is the page's top. */
  words: string | null;
  /** The button: "Memorize", or "Pick up" coming back. */
  button: string;
  /** VoiceOver's, for the place and what is under it. */
  spoken: string;
}

/** How much of the goal's kind was marked: ayahs, pages by their share (MEM-2), or the minutes given with them. */
export function markedToday(items: readonly TodaysItem[], kind: MemorizingGoal['kind']): number {
  return items.reduce((n, i) => n + (kind === 'ayahs' ? memorizedItemAyahs(i) : kind === 'pages' ? memorizedItemShare(i) : i.minutes ?? 0), 0);
}

const weekday = (day: string): Weekday => new Date(`${day}T00:00:00Z`).getUTCDay() as Weekday;

/** The place in words: the rest of the page from the first ayah to go, in its surah ("An-Naml, 8th page · end"). */
export function placeWords(leftOff: AyahKey): string {
  return describeAyahs(ayahsOnPage(pageOfAyah(leftOff)).filter((k) => k >= leftOff && suraOf(k) === suraOf(leftOff)));
}

/**
 * Home's memorizing today, or null for none (no goal, hidden, or nothing left to memorize). `lastDay`: the day they last marked
 * anything, today included; null when never.
 */
export function memorizingToday(input: {
  prefs: MemorizingPrefs | null;
  items: readonly TodaysItem[];
  leftOff: AyahKey | null;
  lastDay: string | null;
  today: string;
}): MemorizingToday | null {
  const { prefs, items, leftOff, lastDay, today } = input;
  if (!prefs || prefs.hidden || leftOff == null) return null;
  const { goal } = prefs;
  const marked = markedToday(items, goal.kind);
  // Something marked that comes to nothing of the goal's kind (no minutes given) is still something.
  const any = items.some((i) => i.pages.length > 0);
  const slack = goal.kind === 'pages' ? LINE : 0;
  const reached = marked >= goal.n - slack;
  const held = heldOn(prefs, today);
  const resting = !any && held.rest.includes(weekday(today));
  const back = !any && !resting && lastDay != null && daysBetween(lastDay, today) >= BACK_AFTER_DAYS;

  const place = placeWords(leftOff);
  const page = pageOfAyah(leftOff);
  const status = resting
    ? t('home.memorizing.rest')
    : back
      ? t('home.memorizing.leftOff')
      : !any
        ? t('home.memorizing.goal', { amount: amountWords(goal) })
        : reached && marked <= goal.n + slack
          ? t('home.memorizing.done', { amount: amountWords(goal) })
          : reached
            ? t('home.memorizing.over', { amount: amountWords({ kind: goal.kind, n: goal.kind === 'pages' ? shareTenths(marked) : marked }), goal: amountMid(goal) })
            : goal.kind === 'pages'
              ? t('home.memorizing.part', { percent: formatPercentage(Math.max(1, Math.min(99, Math.round((marked / goal.n) * 100)))) })
              : t(`home.memorizing.${goal.kind}Of`, { count: goal.n, done: formatNumber(marked), n: formatNumber(goal.n) });
  const button = back ? t('home.memorizing.pickUp') : t('home.memorizing.memorize');
  return {
    ring: any ? { kind: 'arc', fraction: reached ? 1 : Math.max(0.02, marked / goal.n) } : resting ? { kind: 'rest' } : { kind: 'track' },
    place,
    page,
    status,
    words: back && ayahsOnPage(page)[0] === leftOff ? firstWordsOfPage(page) : null,
    button,
    spoken: t('home.memorizing.spoken', { place: spokenText(place), status }),
  };
}
