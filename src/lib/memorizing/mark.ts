// Marking on the memorizing page (MEM-16): the ayahs become memorized today and join the day's Memorized entry with the time held
// for them, by the same two changes Activity's Memorized sheet makes; Undo takes back exactly those.

import type { CustomPlan, User, UserPage } from '../../types';
import { pageOfAyah, type AyahKey } from '../ayahKeys';
import { customPlanAfterUnmemorizing } from '../memorizationChanges';
import { addAyahs, memorizedAyahs } from '../memorizedAyahs';
import { pagesPutBack } from '../memorizedEntry';
import { currentAccount, queueChange } from '../offline/queue';
import { logger } from '../logger';
import { claim, heldTimed, holdAgain, letGo, saveHeld, timedMinutes, type TimedReading } from './timed';

export interface MarkDeps {
  uid: string;
  day: string;
  /** The account's pages and user as they are now, when it is undone too. */
  pages: () => UserPage[];
  user: () => User | null;
  updatePages: (pages: UserPage[], changed: number[]) => Promise<void>;
  saveUser: (user: User) => Promise<void>;
  /** Ends the session with what was marked and the time that went with it, once the mark is in the outbox (MEM-19). */
  end?: (ayahs: AyahKey[], timed: readonly TimedReading[]) => Promise<void>;
}

/** A change is written for whoever is signed in: never for another account than the one that marked. */
function mine(uid: string): void {
  if (currentAccount() !== uid) throw new Error('Signed in as another account');
}

/** Marks them; null when there is none of them to mark. Returns what takes it back. */
export async function markAyahs(asked: readonly AyahKey[], deps: MarkDeps, now = new Date()): Promise<{ ayahs: AyahKey[]; undo: () => Promise<void> } | null> {
  const before = deps.pages();
  const had = new Set(memorizedAyahs(before));
  const ayahs = asked.filter((k) => !had.has(k));
  if (ayahs.length === 0) return null;
  const { pages: next, changed } = addAyahs(before, [...ayahs], now.toISOString());
  const timed = await heldTimed(deps.uid);
  const minutes = timedMinutes(timed);
  // The time stays held until the mark that carries it is in the outbox: a mark that fails loses none of it.
  const release = claim(timed.map((r) => r.id));
  try {
    mine(deps.uid);
    if (changed.length > 0) await deps.updatePages(next, changed);
    const onPages = [...new Set(ayahs.map((k) => pageOfAyah(k)))].sort((a, b) => a - b);
    mine(deps.uid);
    await queueChange({ kind: 'memorization.mark', day: deps.day, pages: onPages, verses: [...ayahs], at: now.getTime(), ...(minutes > 0 ? { minutes } : {}) });
  } catch (err) {
    release();
    throw err;
  }
  // The session's record carries the time from here (and lets it go once it is in the outbox); failed, the draft and the time stay
  // for the next start, which keeps it as worked on. Without one, the entry's minutes are all there is of it.
  if (deps.end) {
    release();
    await deps.end([...ayahs], timed).catch((err) => logger.warn('Could not keep the memorizing session', err));
  } else await letGo(deps.uid, timed.map((r) => r.id));

  const touched = new Set(changed);
  const previous = before.filter((p) => touched.has(p.pageNumber));
  const after = next.filter((p) => touched.has(p.pageNumber));
  const undo = async () => {
    mine(deps.uid);
    // Its time isn't lost: held first, so nothing after this can lose it, then saved as the timed reading it would have been.
    // With a session, its record has it, and is worked on by itself once the entry holds none of its ayahs.
    if (!deps.end) await holdAgain(deps.uid, timed);
    // Each page as memorized as it was (a rating or a revision given since stays, and so does an ayah marked since), and only the ayahs this mark brought out of the
    // day's entry: what was there before it stays.
    const back = pagesPutBack(deps.pages(), previous, after);
    if (previous.length > 0) await deps.updatePages(back, previous.map((p) => p.pageNumber));
    mine(deps.uid);
    await queueChange({ kind: 'memorization.unmark', day: deps.day, pages: [], verses: [...ayahs] });
    const user = deps.user();
    const plan: CustomPlan | null | undefined = customPlanAfterUnmemorizing(user?.customPlan, back);
    mine(deps.uid);
    if (plan && user) await deps.saveUser({ ...user, customPlan: plan });
    if (!deps.end) await saveHeld(deps.uid);
  };
  return { ayahs, undo };
}
