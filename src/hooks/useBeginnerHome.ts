// Whether the account's Home is a beginner's, as every screen that differs by it reads it (BEGIN-10, BEGIN-11; lib/paths):
// Home, its help, Settings' "Learn new surahs" and Learned's path-done words.

import { useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { knownSurahs } from '../lib/beginner/surahs';
import { beginnerHomeOn, beginnerPathDone, startedOnBeginnerPath } from '../lib/paths';

const NO_SURAHS: ReadonlySet<number> = new Set();

export interface BeginnerHome {
  /** Setup put the account on the beginner path: "Learn new surahs" shows in Settings, on or off. */
  started: boolean;
  /** Its Home is a beginner's now. */
  on: boolean;
  /** Every surah on the path is memorized. */
  done: boolean;
  /** The surahs memorized whole; read only for an account that started on the path (empty for everyone else). */
  known: ReadonlySet<number>;
}

export function useBeginnerHome(): BeginnerHome {
  const { user, pages } = useApp();
  const started = startedOnBeginnerPath(user);
  const known = useMemo(() => (started ? knownSurahs(pages) : NO_SURAHS), [started, pages]);
  return { started, on: beginnerHomeOn(user, known), done: started && beginnerPathDone(known), known };
}
