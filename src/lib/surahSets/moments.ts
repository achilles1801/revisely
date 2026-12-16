// The moments (SEAL-6): what finishing just did. Pure: the model before and after a change, the seals already shown, and whether the
// account has ever kept them go in; the moment to show (if any) and the seals to keep as shown come out.
//
//   a juz newly whole, never shown sealed before   the juz's moment (the stamp); with the thirtieth, the Qur'an's
//   a pick newly done (in this visit)               the surah's moment
//   an account that has never kept its shown seals  nothing shown: what is sealed now is kept as shown, quietly (his Juz 17, 29
//                                                   and 30 the first time, never a stamp for what was whole before)

import { newSeals, type SurahSets } from './model';

export type Moment = { kind: 'surah'; surah: number } | { kind: 'juz'; juz: number } | { kind: 'quran'; juz: number };

export interface MomentStep {
  moment: Moment | null;
  /** The shown seals to keep, or null when they stay as they are. */
  seen: number[] | null;
}

export function nextMoment(before: SurahSets | null, after: SurahSets, seen: readonly number[] | undefined): MomentStep {
  if (seen === undefined) return { moment: null, seen: [...after.sealed] };
  const fresh = newSeals(after.sealed, seen);
  if (fresh.length > 0) {
    const kept = [...new Set([...seen, ...fresh])].sort((a, b) => a - b);
    const juz = fresh[fresh.length - 1];
    return { moment: after.quran ? { kind: 'quran', juz } : { kind: 'juz', juz }, seen: kept };
  }
  if (!before) return { moment: null, seen: null };
  const wasDone = new Set(before.cards.filter((c) => c.done).map((c) => c.surah));
  const done = after.cards.filter((c) => c.done && !wasDone.has(c.surah));
  return { moment: done.length > 0 ? { kind: 'surah', surah: done[done.length - 1].surah } : null, seen: null };
}
