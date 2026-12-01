// When the user's Firestore data (the user document, the 604 page documents)
// seems to be missing, whether to create it.
//
// A listener's "missing" can come from the local cache: offline, Firestore
// fires the cached state (nothing) before the server has said anything. Creating
// then wrote defaults over a real account when the device came back online:
// "Failed to recreate missing user doc" (Sentry REACT-NATIVE-6) for the user
// document, and lost progress for the pages. Sign-up creates the document too,
// and account deletion empties it while the listeners still run. So: never act
// on the cache, ask the server, create only when it confirms nothing is there,
// and never while the account is being deleted.
//
// Nor after it was deleted on another phone (ACCOUNT-9). A sign-in stays good for
// up to an hour after that, so a phone left open saw its document gone and made the
// account again, with its email and name, and nothing deleted that later. So Auth is
// asked whether the account still exists (`confirm`), twice: the server deletes the
// document just before the sign-in. An account that is fine is never kept from its
// document by this: Auth with no answer is asked three times, then it is made as it
// always was (`unsureThreeTimes`).

export type EnsureOutcome =
  /** Not decided: only the cache answered, or the server couldn't be reached. Ask again later. */
  | 'wait'
  /** It is on the server after all (sign-up made it); the listener brings it. */
  | 'exists'
  | 'created'
  /** The account is being deleted: nothing is created. */
  | 'skipped'
  /** The account was deleted: nothing is created. */
  | 'gone'
  | 'failed';

/** Between the two times Auth is asked: the server's last step, deleting the sign-in, takes a moment. */
export const CONFIRM_AGAIN_MS = 5_000;

export async function ensureOnServer(opts: {
  fromCache: boolean;
  existsOnServer: () => Promise<boolean>;
  create: () => Promise<unknown>;
  skip?: () => boolean;
  /** Whether it may be created: 'gone' never, 'unknown' not yet. Asked again after `confirmAgainMs`. */
  confirm?: () => Promise<'there' | 'gone' | 'unknown'>;
  confirmAgainMs?: number;
  onLostRace?: (err: unknown) => void;
  onError?: (err: unknown) => void;
}): Promise<EnsureOutcome> {
  if (opts.skip?.()) return 'skipped';
  if (opts.fromCache) return 'wait';
  let exists: boolean;
  try {
    exists = await opts.existsOnServer();
  } catch (err) {
    // Offline or the server didn't answer: can't tell yet. Anything else
    // (permissions, App Check) is a real failure.
    if (isOffline(err)) return 'wait';
    opts.onError?.(err);
    return 'failed';
  }
  if (exists) return 'exists';
  if (opts.skip?.()) return 'skipped';
  if (opts.confirm) {
    for (let asked = 0; asked < (opts.confirmAgainMs ? 2 : 1); asked++) {
      if (asked > 0) {
        await new Promise((resolve) => setTimeout(resolve, opts.confirmAgainMs));
        if (opts.skip?.()) return 'skipped';
      }
      const answer = await opts.confirm().catch(() => 'unknown' as const);
      if (answer === 'gone') return 'gone';
      if (answer === 'unknown') return 'wait';
      if (opts.skip?.()) return 'skipped';
    }
    // Made meanwhile (another phone): never over it.
    if (opts.confirmAgainMs) {
      const now = await opts.existsOnServer().catch(() => null);
      if (now === null) return 'wait';
      if (now) return 'exists';
      if (opts.skip?.()) return 'skipped';
    }
  }
  try {
    await opts.create();
    return 'created';
  } catch (err) {
    const after = await opts.existsOnServer().catch(() => false);
    if (after) {
      opts.onLostRace?.(err);
      return 'exists';
    }
    opts.onError?.(err);
    return 'failed';
  }
}

/** Firestore's "couldn't reach the server" (code `unavailable`, or the offline message). */
export function isOffline(err: unknown): boolean {
  const e = err as { code?: unknown; message?: unknown } | null;
  return e?.code === 'unavailable' || /offline|unavailable|network/i.test(String(e?.message ?? ''));
}

/**
 * `ask`, whose 'unknown' becomes 'there' the third time in a row: with no answer
 * from Auth (no connection to it, slow, failing, App Check), the document is made
 * as it was before Auth was asked at all. About 25 s of asking; 45 s when slow.
 * `gaveUp` hears of it, once each time it comes to that.
 */
export function unsureThreeTimes(
  ask: () => Promise<'there' | 'gone' | 'unknown'>,
  gaveUp: () => void,
): () => Promise<'there' | 'gone' | 'unknown'> {
  let unsure = 0;
  return async () => {
    const answer = await ask().catch(() => 'unknown' as const);
    if (answer !== 'unknown') {
      unsure = 0;
      return answer;
    }
    unsure += 1;
    if (unsure === 3) gaveUp();
    return unsure >= 3 ? 'there' : 'unknown';
  };
}

/** Delay before asking the server again after a 'wait' (5 s, 15 s, 30 s, then every minute). */
export function retryDelayMs(attempt: number): number {
  return [5_000, 15_000, 30_000][attempt] ?? 60_000;
}
