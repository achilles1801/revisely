// Delete account always ends (BEHAVIOUR.md ACCOUNT-3), with the real function and
// the Auth emulator. Seen on Android in E2E (Nov 7 2026): the server deleted the
// account in a second, its answer never reached the phone, and the app sat on the
// spinner for good, with neither "Account deleted" nor an error. The app now gives
// up on the answer after its time limit, asks Auth whether the account still
// exists, and finishes as deleted when it doesn't.
import { withAuthRetry } from '../harness/authRetry';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markOnServer, watchFunction } from '../harness/admin';
import { trackingListeners, type ListenerTracker } from '../harness/listeners';
import { getServerDoc, listServerDocs, setServerDoc } from '../harness/serverDocs';
import { listObjects, putObject } from '../harness/storageObjects';
import { Phone, PASSWORD, type OpenApp } from '../harness/phone';

const DELETE_LIMIT_MS = 30_000;

it("[ACCOUNT-3] the server deletes the account but its answer is lost: after the time limit the phone finds it gone, and is signed out", async () => {
  setZone(ZONES.chicago);
  setNow('2026-11-07 10:00');
  const phone = new Phone('phone');
  const app = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const uid = app.uid;
  const email = phone.email!;
  await app.untilSynced();

  // The request reaches the server and runs; its answer never comes back. React
  // Native's fetch then fails only when the app aborts it.
  const served = watchFunction('deleteUserAccount');
  const routed = global.fetch;
  let aborted = false;
  global.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!url.endsWith('/deleteUserAccount')) return routed(input, init);
    await routed(input, init);
    return new Promise<Response>((_, reject) => {
      init?.signal?.addEventListener('abort', () => {
        aborted = true;
        reject(new TypeError('Aborted'));
      });
    });
  }) as typeof fetch;

  let outcome: 'pending' | 'deleted' | Error = 'pending';
  const started = performance.now();
  try {
    await app.act(async () => {
      (app.auth.deleteAccount as () => Promise<void>)().then(
        () => (outcome = 'deleted'),
        (err: Error) => (outcome = err),
      );
    });
    // The server has done it all within a moment.
    await app.until(() => served.results.length === 1, 'the server to delete the account');
    expect(served.results).toEqual([{ result: { ok: true } }]);
    expect(await getServerDoc(`users/${uid}`)).toBeNull();
    // The phone is still waiting for the answer: the spinner is up.
    expect(outcome).toBe('pending');
    expect(app.auth.isLoading).toBe(true);

    await app.until(() => outcome !== 'pending', 'the delete to end', DELETE_LIMIT_MS + 20_000);
  } finally {
    global.fetch = routed;
  }
  const waited = performance.now() - started;

  // Given up on at the limit, and found gone: deleted, signed out, the spinner over.
  expect(outcome).toBe('deleted');
  expect(aborted).toBe(true);
  expect(waited).toBeGreaterThanOrEqual(DELETE_LIMIT_MS);
  expect(waited).toBeLessThan(DELETE_LIMIT_MS + 15_000);
  expect(app.auth.isLoading).toBe(false);
  await app.until(() => app.auth.firebaseUser == null, 'the phone to be signed out');
  expect(served.results).toHaveLength(1);
  expect(await listServerDocs(`users/${uid}/pages`)).toHaveLength(0);
  // The sign-in is gone too.
  await app.act(async () => {
    await expect(withAuthRetry(() => app.auth.signIn(email, PASSWORD))).rejects.toBeTruthy();
  });
  await app.close();
});

// The server's removals of an account's documents streamed into the app's
// listeners, and Firestore's JavaScript took about 20 s over them on a fast Mac
// before "Account deleted" could show (Nov 10 2026): two or three times that on an
// older phone passes the 30 s the app waits, after a delete that worked. The phone
// stops listening first, and listens again when the account is still there.

const urlOf = (input: RequestInfo | URL) => (typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);

/** An onboarded account, the app opened again with its listeners tracked. */
async function accountWithListeners(): Promise<{ phone: Phone; app: OpenApp; uid: string; listeners: ListenerTracker }> {
  setZone(ZONES.chicago);
  setNow('2026-11-10 10:00');
  const phone = new Phone('phone');
  const first = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const uid = first.uid;
  await first.untilSynced();
  await first.close();
  let listeners!: ListenerTracker;
  const app = await phone.open(trackingListeners((t) => (listeners = t)));
  await app.untilLoaded();
  // Listening as usual.
  expect(listeners.onAccount(uid)).toEqual(
    expect.arrayContaining([`users/${uid}`, `users/${uid}/pages`, `users/${uid}/sessions`]),
  );
  return { phone, app, uid, listeners };
}

it('[ACCOUNT-1] [RECITE-26] deleting the account deletes the takes it kept to help improve mistake detection, and no one else’s', async () => {
  const { app, uid } = await accountWithListeners();
  // What the checker keeps for a take: its audio and its result, under recite-tests/<uid>/.
  await putObject(`recite-tests/${uid}/20261110-100000-a1b2c3.wav`, new Uint8Array([1, 2, 3]), 'audio/wav');
  await putObject(`recite-tests/${uid}/20261110-100000-a1b2c3.json`, '{}', 'application/json');
  await putObject('recite-tests/someone-else/20261110-100000-d4e5f6.wav', new Uint8Array([4]), 'audio/wav');

  await app.act(() => (app.auth.deleteAccount as () => Promise<void>)());
  await app.until(() => app.auth.firebaseUser == null, 'the phone to be signed out');
  expect(await listObjects(`recite-tests/${uid}/`)).toEqual([]);
  expect(await listObjects('recite-tests/someone-else/')).toEqual(['recite-tests/someone-else/20261110-100000-d4e5f6.wav']);
  await app.close();
});

it('[ACCOUNT-1] deleting the account deletes its memorizing sessions, and no one else’s', async () => {
  const { app, uid } = await accountWithListeners();
  const session = { v: 1, day: '2026-11-04', startedAt: 1, endedAt: 2, timedSecs: 0, heldSecs: 0, pages: [379], ayahs: [], recordings: [], takes: [], listened: null };
  await setServerDoc(`users/${uid}/memorizing/s1`, session);
  await setServerDoc('users/someone-else/memorizing/s1', session);

  await app.act(() => (app.auth.deleteAccount as () => Promise<void>)());
  await app.until(() => app.auth.firebaseUser == null, 'the phone to be signed out');
  expect(await listServerDocs(`users/${uid}/memorizing`)).toEqual([]);
  expect(await listServerDocs('users/someone-else/memorizing')).toHaveLength(1);
  await app.close();
});

it('[ACCOUNT-3] nothing on the phone listens to the account while the server deletes it', async () => {
  const { app, uid, listeners } = await accountWithListeners();

  // What listens to the account as the request to delete it leaves the phone.
  const routed = global.fetch;
  let listeningAtDelete: string[] | null = null;
  global.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (urlOf(input).endsWith('/deleteUserAccount')) listeningAtDelete = listeners.onAccount(uid);
    return routed(input, init);
  }) as typeof fetch;
  try {
    await app.act(() => (app.auth.deleteAccount as () => Promise<void>)());
  } finally {
    global.fetch = routed;
  }

  expect(listeningAtDelete).toEqual([]);
  await app.until(() => app.auth.firebaseUser == null, 'the phone to be signed out');
  expect(await getServerDoc(`users/${uid}`)).toBeNull();
  expect(await listServerDocs(`users/${uid}/pages`)).toHaveLength(0);
  await app.close();
});

it('[ACCOUNT-1] [ACCOUNT-3] a delete the server refuses leaves the account, and the phone listens to it again', async () => {
  const { phone, app, uid, listeners } = await accountWithListeners();

  // The server refuses, as when App Check does: nothing is deleted.
  const routed = global.fetch;
  global.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (!urlOf(input).endsWith('/deleteUserAccount')) return routed(input, init);
    return new Response(JSON.stringify({ error: { status: 'PERMISSION_DENIED', message: 'Refused' } }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;
  let outcome: 'pending' | 'deleted' | Error = 'pending';
  try {
    await app.act(async () => {
      await (app.auth.deleteAccount as () => Promise<void>)().then(
        () => (outcome = 'deleted'),
        (err: Error) => (outcome = err),
      );
    });
  } finally {
    global.fetch = routed;
  }

  expect(outcome).toBeInstanceOf(Error);
  expect(app.auth.firebaseUser?.uid).toBe(uid);
  expect(await getServerDoc(`users/${uid}`)).not.toBeNull();
  // Listening again: a change made elsewhere reaches the phone.
  expect(listeners.onAccount(uid)).toEqual(
    expect.arrayContaining([`users/${uid}`, `users/${uid}/pages`, `users/${uid}/sessions`]),
  );
  expect(app.app.pages.find((p) => p.pageNumber === 300)?.status).toBe('not_memorized');
  markOnServer(phone.email!, 300);
  await app.until(
    () => app.app.pages.find((p) => p.pageNumber === 300)?.status === 'memorized',
    'a change on the server to reach the phone',
  );
  await app.close();
});
