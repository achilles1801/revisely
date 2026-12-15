// Revisely Dev's features that had no switch of their own, released with 1.0.5 (Majd, Dec 15 2026: "we should release
// all the stuff i have in my dev now i forgot the exact ones i picked tho but its in my dev"). One switch per area, so an
// area can go back to Revisely Dev alone with one line if it misbehaves in the store app. Off, an area is Revisely Dev's
// (as it was); on, everyone's.
//
// Not here, and still Revisely Dev's: the testers' tools (Settings › Testing, Preview onboarding, the on-device bench, lab
// reciters, Grade Recite's marks), training recordings (lib/release/trainingTakes, Majd's Nov 26 word), and what needs
// native code the store binary doesn't have yet (Arabic, the athan's sounds on iPhone, the account photo picker).
import { isDevVariant } from '../variant';

export type DevArea =
  /** Counting time and the timer's endings (SET-9, SESS-10 to SESS-14, ACT-53, ACT-64, ACT-68, a timed reading's minutes). */
  | 'countTime'
  /** The rating line on a finished day's end card (SESS-8). */
  | 'rateAsk'
  /** Revo: questions about the Qur'an, tafsir, Revo in the mushaf, the schedule as a place, answers as they come (REVO-43 to REVO-49). */
  | 'revoQuran'
  /** Memorizing's extras: the memorized picker on the page (MEM-8), a custom plan's amount, a take's words in All activity. */
  | 'memorizingExtras'
  /**
   * Settings › Testing's versions, as Majd's own Revisely Dev has them (his screenshots, Dec 15 2026): the store app shows
   * his pick, with no picker. Clock: One clock (SESS-16); Memorizing on Home: Gold thread (HOME-17); Memorization page:
   * Surah as hero (MEM-20); Pace: One number (ACT-66); Not clear on the page: only after the take (RECITE-41); and, after a
   * take, Takes by their mistakes and Summary on one page; Recited by passage and the Calmer Recitation page (his second
   * screenshot; Show each word as you reach it stays off). Check again at Stop (on for him) goes with the recite extras.
   */
  | 'picks';

export const DEV_AREAS_RELEASED: Readonly<Record<DevArea, boolean>> = {
  countTime: true,
  rateAsk: true,
  revoQuran: false,
  memorizingExtras: true,
  picks: true,
};

let forTests: Partial<Record<DevArea, boolean>> = {};

/** For tests: run as if an area's switch were on (or off); undefined: as the switch says. */
export function setDevAreaReleasedForTests(area: DevArea, on: boolean | undefined): void {
  forTests = { ...forTests, [area]: on };
  if (on === undefined) delete forTests[area];
}

export const devAreaReleased = (area: DevArea): boolean => forTests[area] ?? DEV_AREAS_RELEASED[area];

/** Everyone's once its area is released, Revisely Dev's until then. */
export const devAreaOn = (area: DevArea): boolean => devAreaReleased(area) || isDevVariant();
