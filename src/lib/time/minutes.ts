// How long a stretch of time says it is, in whole minutes (Revisely Dev; Majd, Dec 5 2026: "should be under 15 seconds isn't saved"):
// under 15 seconds is no time and isn't kept; from 15 seconds it is a minute at least, else to the nearest minute. Until Dec 5 2026 it
// was under half a minute (#1297), and a 20-second timing was kept and showed nowhere.

/** A timing shorter than this isn't kept (SESS-14) and says no minutes (MEM-19, SESS-10). */
export const KEEP_SECONDS = 15;

/** Whole minutes of `secs`: none under KEEP_SECONDS, one at least from it (20 s is 1 min, 89 s 1 min, 90 s 2 min). */
export const minutesShown = (secs: number): number => (secs < KEEP_SECONDS ? 0 : Math.max(1, Math.round(secs / 60)));

/**
 * A Recite take's whole minutes, as its row says them: one at least. Recited's figure is its rows' added up, and the day's time counts
 * them (ACT-64), so no sum on screen is a minute off its rows.
 */
export const takeMinutes = (secs: number): number => Math.max(1, Math.round(secs / 60));
