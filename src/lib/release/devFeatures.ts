// Revisely Dev's features that had no switch of their own, released with 1.0.5 (Majd, Dec 15 2026: "we should release
// all the stuff i have in my dev now i forgot the exact ones i picked tho but its in my dev"). One switch per area, so an
// area can go back to Revisely Dev alone with one line if it misbehaves in the store app. Off, an area is Revisely Dev's
// (as it was); on, everyone's.
//
// Not here, and still Revisely Dev's: the testers' tools (Settings › Testing, Preview onboarding, the on-device bench, lab
// reciters, Grade Recite's marks, a take's diagnostics for Sentry), training recordings (lib/release/trainingTakes, Majd's
// Nov 26 word), and what needs native code the store binary doesn't have yet (Arabic, the athan on Android, the account
// photo picker, Revo's mic).
import { isDevVariant } from '../variant';
import { IN_105 } from './in105';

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
  | 'picks'
  /**
   * Recite's extras (RECITE-7, RECITE-11 to RECITE-30, RECITE-39 to RECITE-52, RMEM-7, RMEM-8, RMEM-10, ACT-44): the take's
   * own screens and marks as Revisely Dev has them, the audio sent 4:1 (ADPCM), each word as it is said, the end's counts,
   * Check again at Stop (Majd's pick), and Strict (mistakeDetection's STRICT_RELEASED). Their server side is production's
   * recite-check at Dev's build (the Checker lane's deploy, before the release); with an older checker the app falls back
   * where the checker says so (`ready`).
   */
  | 'reciteExtras'
  /** The athan as a prayer's sound on iPhone (ATHAN-1 to ATHAN-5), its voices from production's Storage `athan/`. */
  | 'athan';

export const DEV_AREAS_RELEASED: Readonly<Record<DevArea, boolean>> = {
  countTime: IN_105,
  rateAsk: IN_105,
  revoQuran: IN_105,
  memorizingExtras: IN_105,
  picks: IN_105,
  reciteExtras: IN_105,
  athan: IN_105,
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
