// Which path an account is on (PATH-1; Majd, Nov 28 2026: "essentially it SHOULD be beginner path, middle path (what we
// have now), and hafz path"). Setup's first question picks it, one answer a path:
//
//   "None yet, or a few surahs"  → 'beginner'  its own setup and Home (BEGIN-*), Revisely Dev (lib/release/beginnerPath)
//   "Part of it"                 → 'middle'    today's app, exactly as before
//   "All of it"                  → 'middle'    today's app for now; the hafiz path (revision only, memorizing out of the
//                                              way) is meant to slot in here later (his "p2")
//
// Only that first answer ever sets a path: the user document's `path` is written by setup's last question and by nothing
// else, so an account set up before the beginner path, or with today's answers, has none and stays on today's path. Every
// screen that differs by path asks here, never the field itself, so turning the switch off puts everyone on today's path.
//
// A beginner's Home isn't for ever (BEGIN-10, BEGIN-11; Majd, Nov 29 2026: "they should switch automatically and only
// beginners should see the settings switch"): once every surah on the path is memorized, the account gets today's Home by
// itself, and Settings → Revision's "Learn new surahs", shown to accounts that started on the path and to no one else,
// turns it off or back on. `beginnerHome` holds that choice: false off, true on, absent (or null) the path's own.

import type { RevisionPathField, User } from '../types';
import { nextSurahOnPath } from './beginner/surahs';
import { beginnerPathEnabled } from './release/beginnerPath';

export type RevisionPath = 'beginner' | 'middle' | 'hafiz';

type PathUser = Pick<User, 'path' | 'beginnerHome'> | null | undefined;

/**
 * Setup put the account on the beginner path (and the beginner path is on), whatever its Home shows now: Settings' "Learn
 * new surahs" is theirs alone (BEGIN-11), and stays once it is off.
 */
export function startedOnBeginnerPath(user: PathUser): boolean {
  return user?.path === 'beginner' && beginnerPathEnabled();
}

/** Every surah on the path is memorized (BEGIN-10): `known` is the surahs memorized whole (lib/beginner/surahs knownSurahs). */
export const beginnerPathDone = (known: ReadonlySet<number>): boolean => nextSurahOnPath(known) == null;

/**
 * Whether the account's Home is a beginner's (BEGIN-2 to BEGIN-6): on the beginner path, and turned on in Settings, or
 * left to the path and some surah on it still to memorize (BEGIN-10).
 */
export function beginnerHomeOn(user: PathUser, known: ReadonlySet<number>): boolean {
  if (!startedOnBeginnerPath(user)) return false;
  return user?.beginnerHome ?? !beginnerPathDone(known);
}

/**
 * The account's path: 'beginner' while its Home is a beginner's (beginnerHomeOn); else today's ('middle'), the beginner
 * path's switch off included.
 */
export function pathOf(user: PathUser, known: ReadonlySet<number>): RevisionPath {
  if (beginnerHomeOn(user, known)) return 'beginner';
  // 'hafiz' isn't built yet: such an account (none can be made) gets today's app.
  return 'middle';
}

export const isBeginner = (user: PathUser, known: ReadonlySet<number>): boolean => pathOf(user, known) === 'beginner';

/**
 * What "Learn new surahs" writes (BEGIN-11): off, false; on, true once the path is done (it would switch off again at
 * once), else null, giving it back to the path, so it still switches off by itself when the last surah is memorized.
 */
export function beginnerHomeField(on: boolean, known: ReadonlySet<number>): { beginnerHome: boolean | null } {
  if (!on) return { beginnerHome: false };
  return { beginnerHome: beginnerPathDone(known) ? true : null };
}

/**
 * What setup's last question writes for the path (ReminderScreen): the path chosen, or, setting up again on today's path
 * after a beginner's setup, null to clear it. An account that never had a path gets nothing, so its document is written
 * exactly as before. A Home turned on or off before (BEGIN-11) is given back to the path: a new setup starts afresh.
 */
export function pathFieldForSetup(
  chosen: RevisionPathField | undefined,
  user: PathUser,
): { path?: RevisionPathField | null; beginnerHome?: null } {
  const home = user?.beginnerHome != null ? { beginnerHome: null } : {};
  if (chosen) return { path: chosen, ...home };
  return user?.path ? { path: null, ...home } : home;
}
