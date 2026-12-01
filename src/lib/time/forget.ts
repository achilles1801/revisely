// What this phone holds of an account's time, for data the account no longer has: it is deleted, its data is reset (Reset my data), or a
// test scenario replaces it. None of it may become a record of the new data. Reset on another phone, or while the app was closed, each is
// dropped by the mark it was made under, as it is next read (offline/reset).

import { logger } from '../logger';
import { forgetSessions } from '../memorizing/sessionStore';
import { forgetTimed } from '../memorizing/timed';
import { dropTimer } from './running';
import { forgetPhone } from './phone';
import { forgetRevising } from './revising';

/** Each whatever becomes of the others; never thrown, so that nothing of a deletion or a reset waits or fails for it. */
export async function forgetTime(uid: string): Promise<void> {
  const each: [string, () => Promise<void>][] = [
    ['the time revised today', () => forgetRevising(uid)],
    ['the time held for memorizing', () => forgetTimed(uid)],
    ['the memorizing sessions', () => forgetSessions(uid)],
    ['the timer', () => dropTimer()],
    ['which phone this is', () => forgetPhone(uid)],
  ];
  await Promise.all(each.map(([what, forget]) => forget().catch((err) => logger.warn(`Could not forget ${what}`, err))));
}
