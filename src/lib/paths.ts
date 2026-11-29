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
// beginners should see the settings switch"): once the path is finished the account gets today's Home by itself, once and
// for good, and Settings → Revision's "Learn new surahs", shown to accounts that started on the path and to no one else,
// turns it off or back on. `beginnerHome` holds which of those it was (BeginnerHomeField); absent or null, neither yet.

import type { BeginnerHomeField, RevisionPathField, User } from '../types';
import { knownSurahs, knowsAsMuchOutside, nextSurahOnPath } from './beginner/surahs';
import type { PageMemorization } from './memorizedAyahs';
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

export const isBeginnerHomeField = (value: unknown): value is BeginnerHomeField =>
  value === 'on' || value === 'off' || value === 'switched';

/** Every surah on the path is memorized: `known` is the surahs memorized whole (lib/beginner/surahs knownSurahs). */
export const beginnerPathDone = (known: ReadonlySet<number>): boolean => nextSurahOnPath(known) == null;

/**
 * Where a beginner's Home goes by itself (BEGIN-10): every surah on the path memorized, or as much memorized outside it as
 * it holds.
 */
export function pathFinished(pages: readonly PageMemorization[], known: ReadonlySet<number> = knownSurahs(pages)): boolean {
  return beginnerPathDone(known) || knowsAsMuchOutside(pages);
}

/**
 * Whether the account's Home is a beginner's (BEGIN-2 to BEGIN-6): on the beginner path, and turned back on in Settings
 * (BEGIN-11), or left to the path and that not finished yet (BEGIN-10, pathFinished).
 */
export function beginnerHomeOn(user: PathUser, finished: boolean): boolean {
  if (!startedOnBeginnerPath(user)) return false;
  return user?.beginnerHome == null ? !finished : user.beginnerHome === 'on';
}

/**
 * The account's path: 'beginner' while its Home is a beginner's (beginnerHomeOn); else today's ('middle'), the beginner
 * path's switch off included.
 */
export function pathOf(user: PathUser, finished: boolean): RevisionPath {
  if (beginnerHomeOn(user, finished)) return 'beginner';
  // 'hafiz' isn't built yet: such an account (none can be made) gets today's app.
  return 'middle';
}

export const isBeginner = (user: PathUser, finished: boolean): boolean => pathOf(user, finished) === 'beginner';

/**
 * What a change to the memorized pages writes with it (BEGIN-10): that a beginner's Home has switched, when the change
 * finishes the path, or when the path was finished before it and nothing had kept that yet (setup, or an account already
 * there): unmemorizing a surah must never bring the Home back. Null for everyone else, and over anything chosen in
 * Settings (BEGIN-11). `changed`: the pages as they will be.
 */
export function homeSwitch(
  user: PathUser,
  before: readonly PageMemorization[],
  changed: readonly PageMemorization[],
): { beginnerHome: BeginnerHomeField } | null {
  if (!startedOnBeginnerPath(user) || user?.beginnerHome != null) return null;
  const next = new Map(changed.map((p) => [p.pageNumber, p] as const));
  const after = before.map((p) => next.get(p.pageNumber) ?? p);
  return pathFinished(before) || pathFinished(after) ? { beginnerHome: 'switched' } : null;
}

/**
 * What "Learn new surahs" writes (BEGIN-11). On: theirs to keep once it has switched by itself or the path is finished (it
 * would go again at once); before that, null, left to the path, so it still switches once. Off: 'off', or, once it has
 * switched, that it has, so turning it on again keeps it.
 */
export function beginnerHomeField(
  on: boolean,
  user: Pick<User, 'beginnerHome'>,
  finished: boolean,
): { beginnerHome: BeginnerHomeField | null } {
  const switchedBefore = user.beginnerHome === 'switched' || user.beginnerHome === 'on';
  if (on) return { beginnerHome: switchedBefore || finished ? 'on' : null };
  return { beginnerHome: switchedBefore ? 'switched' : 'off' };
}

/**
 * What setup's last question writes for the path (ReminderScreen): the path chosen, or, setting up again on today's path
 * after a beginner's setup, null to clear it. An account that never had a path gets nothing, so its document is written
 * exactly as before. A Home that had switched, or been turned on or off (BEGIN-10, BEGIN-11), is given back to the path: a
 * new setup starts afresh.
 */
export function pathFieldForSetup(
  chosen: RevisionPathField | undefined,
  user: PathUser,
): { path?: RevisionPathField | null; beginnerHome?: null } {
  const home = user?.beginnerHome != null ? { beginnerHome: null } : {};
  if (chosen) return { path: chosen, ...home };
  return user?.path ? { path: null, ...home } : home;
}
