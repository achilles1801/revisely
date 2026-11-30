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
import { rulesUnderUsers } from '../harness/rulesPaths';
import { getServerDoc, listServerDocs, pathsUnder, setServerDoc } from '../harness/serverDocs';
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

// Account deletion named the collections it deleted, and three were never added to the list: what someone revised,
// memorized and read each day stayed after they deleted their account (found Nov 30 2026).

/** A document in each collection firestore.rules names under an account, by the rule's path. */
const IN_EVERY_COLLECTION: Record<string, string> = {
  'pages/{}': 'pages/604',
  'sessions/{}': 'sessions/2026-11-01',
  'journal/{}': 'journal/2026-11-01',
  // A day with a note and no document of its own, and a message whose chat has none.
  'journal/{}/entries/{}': 'journal/2026-11-02/entries/n1',
  'readingSessions/{}': 'readingSessions/r1',
  'revisions/{}': 'revisions/2026-11-01_s1',
  'memorizations/{}': 'memorizations/m1',
  'reads/{}': 'reads/d1',
  'recordings/{}': 'recordings/rec1',
  'stats/usage': 'stats/usage',
  'revoChats/{}': 'revoChats/c1',
  'revoChats/{}/messages/{}': 'revoChats/c2/messages/m1',
  'revoMemory/{}': 'revoMemory/f1',
  'memorizing/{}': 'memorizing/s1',
  'reciteTakes/{}': 'reciteTakes/t1',
};
/** And where no rule reaches: an old counter, a server's own document, a name nobody has used yet, deep under nothing. */
const IN_NO_RULE = ['_quota/q1', 'stats/server', 'notNamedAnywhere/x', 'a/b/c/d/e/f'];

it('[ACCOUNT-1] deleting the account leaves no document under it, in any collection, and nothing it kept elsewhere; another account’s stay', async () => {
  // A collection the rules gain fails here until it has a line above. Under users/{uid} nothing else is needed (it is
  // deleted whatever it's called); what is kept by account anywhere else goes in functions/src/accountDeletion.ts.
  expect(rulesUnderUsers()).toEqual(Object.keys(IN_EVERY_COLLECTION).sort());

  const { app, uid } = await accountWithListeners();
  // An account whose id starts with this one's.
  const other = `${uid}0`;
  const under = [...Object.values(IN_EVERY_COLLECTION), ...IN_NO_RULE];
  for (const id of [uid, other]) for (const path of under) await setServerDoc(`users/${id}/${path}`, { uid: id, n: 1 });

  // What is kept by account elsewhere, with its other account's beside it.
  const elsewhere = (id: string) => [
    `coachSettings/${id}`,
    `coachAnswers/${id}__insight__2026-11-01`,
    `coachUsage/${id}__2026-11-01`,
    `revoUsage/${id}`,
    `revoAnswers/${id}__abc`,
    `entitlements/${id}`,
    `supportApplications/${id}`,
    `supportLimits/${id}`,
    `supportCodes/code-${id}`,
    `supportDecisions/decision-${id}`,
    `recitePackLimits/${id}`,
    `reciteLimits/${id}_2026110109`,
    `reciteLimits/${id}_2026110110`,
    `consoleRequests/${id}`,
  ];
  const invite = (status: 'used' | 'pending', id: string) => `consoleInvites/${status}-${id}@example.com`;
  for (const id of [uid, other]) {
    for (const path of elsewhere(id)) await setServerDoc(path, { uid: id });
    await setServerDoc(invite('used', id), { status: 'used', usedBy: id });
    await setServerDoc(invite('pending', id), { status: 'pending' });
  }
  // The staff console's log is kept; what they wrote to us and labelled, without who it was; a tester's reset date and backups go
  // (Majd, Nov 30 2026).
  const kept = [`consoleAudit/${uid}-1`];
  for (const path of [...kept, `adminResets/${uid}`]) await setServerDoc(path, { uid, by: { uid } });
  await setServerDoc(`feedback/${uid}-1`, { uid, email: 'a@example.com', displayName: 'A', message: 'A verse is cut on my phone' });
  await setServerDoc(`reciteLabelClips/clip-${uid}`, { status: 'done', labelledBy: [uid] });
  await setServerDoc(`reciteLabelClips/clip-${uid}/labels/${uid}`, { by: { uid, email: 'a@example.com' }, answers: 3 });
  const backup = (id: string) => `backups/tester-resets/${id}/2026-11-01/firestore.json`;
  const files = (id: string) => [`recordings/${id}/a-1.m4a`, `users/${id}/profile/me.jpg`, `recite-tests/${id}/t.wav`, backup(id)];
  for (const id of [uid, other]) for (const name of files(id)) await putObject(name, new Uint8Array([1]), 'audio/mp4');

  // They are all there before.
  const before = await pathsUnder(`users/${uid}`);
  expect(before).toEqual(expect.arrayContaining(under.map((p) => `users/${uid}/${p}`)));

  await app.act(() => (app.auth.deleteAccount as () => Promise<void>)());
  await app.until(() => app.auth.firebaseUser == null, 'the phone to be signed out');

  expect(await pathsUnder(`users/${uid}`)).toEqual([]);
  expect(await getServerDoc(`users/${uid}`)).toBeNull();
  const left: string[] = [];
  for (const path of [...elsewhere(uid), invite('used', uid), `adminResets/${uid}`, `reciteLabelClips/clip-${uid}/labels/${uid}`]) if (await getServerDoc(path)) left.push(path);
  expect(left).toEqual([]);
  for (const name of files(uid)) expect(await listObjects(name)).toEqual([]);

  expect(await getServerDoc(`feedback/${uid}-1`)).toMatchObject({ uid: null, email: null, displayName: null, message: 'A verse is cut on my phone' });
  const [label] = (await listServerDocs(`reciteLabelClips/clip-${uid}/labels`)) as { id: string; by: { uid: string; email: null }; answers: number }[];
  expect(label).toMatchObject({ by: { uid: label.id, email: null }, answers: 3 });
  expect(label.id).not.toBe(uid);

  // Another account's, a pending invite (an email's, not an account's), and the staff console's log.
  expect(await pathsUnder(`users/${other}`)).toEqual(under.map((p) => `users/${other}/${p}`).sort());
  const stays = [...elsewhere(other), invite('used', other), invite('pending', uid), ...kept];
  const gone: string[] = [];
  for (const path of stays) if (!(await getServerDoc(path))) gone.push(path);
  expect(gone).toEqual([]);
  for (const name of files(other)) expect(await listObjects(name)).toEqual([name]);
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
