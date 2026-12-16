// Whether the account's Home is a beginner's, as every screen that differs by it reads it (BEGIN-10, BEGIN-11; lib/paths):
// Home, its help, Settings' "Learn new surahs" and Learned's path-done words.

import { useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { knownSurahs } from '../lib/beginner/surahs';
import { beginnerHomeOn, beginnerPathDone, pathFinished, startedOnBeginnerPath } from '../lib/paths';

const NO_SURAHS: ReadonlySet<number> = new Set();

export interface BeginnerHome {
  /** Setup put the account on the beginner path: "Learn new surahs" shows in Settings, on or off. */
  started: boolean;
  /** Its Home is a beginner's now. */
  on: boolean;
  /** Every surah on the path is memorized. */
  done: boolean;
  /** Where it goes by itself (BEGIN-10): done, or as much memorized outside the path as it holds. */
  finished: boolean;
  /** The surahs memorized whole; read only for an account that started on the path (empty for everyone else). */
  known: ReadonlySet<number>;
}

export function useBeginnerHome(): BeginnerHome {
  const { user, pages } = useApp();
  const started = startedOnBeginnerPath(user);
  const known = useMemo(() => (started ? knownSurahs(pages) : NO_SURAHS), [started, pages]);
  const finished = useMemo(() => started && pathFinished(pages, known), [started, pages, known]);
  return { started, on: beginnerHomeOn(user, finished), done: started && beginnerPathDone(known), finished, known };
}
