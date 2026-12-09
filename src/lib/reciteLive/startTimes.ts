// What a reciter sees in a take's first seconds (RECITE-50, Revisely Dev): how long from the take's start (the mic tapped)
// until the microphone was on, the bar said "Listening…", the page first showed where they were, the bar first named a
// word, and the place was locked. Numbers only, kept with the take's record, so the first seconds can be read from real
// takes (the orchestrator, Dec 9 2026: "time to "Listening…", to the first word shown, to the place locked"). Pure.

/** Milliseconds from the take's start to each moment, the first time it was drawn; absent: it never came. */
export interface StartTimes {
  /** The microphone on. */
  mic?: number;
  /** The bar says "Listening…": the checker is ready. */
  listening?: number;
  /** The page shows where the reciter is: the cursor on a shown page (a guess too), a word recited on a hidden page. */
  cursor?: number;
  /** The bar names a word they said. */
  word?: number;
  /** The place locked: where the take started is found. */
  locked?: number;
}

export type StartMoment = keyof StartTimes;
export const START_MOMENTS: readonly StartMoment[] = ['mic', 'listening', 'cursor', 'word', 'locked'];
/** Past this a moment isn't the take's start (a take is 15 minutes at most, RECITE-22's links aside). */
export const START_MAX_MS = 15 * 60 * 1000;

/** `times` with each moment `seen` now and not before, at `elapsed` ms into the take. The same object when nothing is new. */
export function noteStarts(times: StartTimes, seen: Partial<Record<StartMoment, boolean>>, elapsed: number): StartTimes {
  if (!(elapsed >= 0 && elapsed <= START_MAX_MS)) return times;
  let out = times;
  for (const k of START_MOMENTS) {
    if (seen[k] && out[k] == null) out = { ...out, [k]: Math.round(elapsed) };
  }
  return out;
}

/** The moments from a stored record: whole milliseconds in range only; undefined when none (or damaged). */
export function startTimesFrom(raw: unknown): StartTimes | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const d = raw as Record<string, unknown>;
  let out: StartTimes | undefined;
  for (const k of START_MOMENTS) {
    const v = d[k];
    if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= START_MAX_MS) out = { ...out, [k]: v };
  }
  return out;
}
