// After an account is deleted, nothing a phone still signed in sends is kept (BEHAVIOUR.md ACCOUNT-9), and everything that
// looks like it and isn't still works: a sign-up whose connection drops anywhere, and a phone whose account document went
// missing. Seen on Nov 30 2026: a second phone, left open, saw its document gone and made the account again by itself, with
// its email and name and 604 pages, and nothing deleted that later. The phone's sign-in stays good for up to an hour.
import { withAuthRetry } from '../harness/authRetry';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { deleteServerDoc, getServerDoc, listServerDocs, pathsUnder, setServerDoc } from '../harness/serverDocs';
import { newEmail, Phone, PASSWORD, type OpenApp } from '../harness/phone';

const AUTH = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099';
const DAY = '2026-11-10';
const urlOf = (input: RequestInfo | URL) => (typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);

async function account(): Promise<{ phone: Phone; app: OpenApp; uid: string }> {
  setZone(ZONES.chicago);
  setNow(`${DAY} 10:00`);
  const phone = new Phone('second phone');
  const app = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  await app.untilSynced();
  return { phone, app, uid: app.uid };
}

const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });

/** Another phone, signed in to the same account, deletes it: its own sign-in, the real function. */
async function deletedOnAnotherPhone(email: string): Promise<void> {
  const signIn = await post(`http://${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=x`, { email, password: PASSWORD, returnSecureToken: true });
  const { idToken } = (await signIn.json()) as { idToken: string };
  // The emulator takes any App Check token.
  const appCheck = 'e30.eyJzdWIiOiJ0ZXN0In0.x';
  const out = await post('https://us-central1-demo-revisely.cloudfunctions.net/deleteUserAccount', { data: {} }, { Authorization: `Bearer ${idToken}`, 'X-Firebase-AppCheck': appCheck });
  expect([out.status, await out.text()]).toEqual([200, JSON.stringify({ result: { ok: true } })]);
}

/** The account's document and everything under it, by its first name under the account. */
async function left(uid: string): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  if (await getServerDoc(`users/${uid}`)) out.account = 1;
  for (const p of await pathsUnder(`users/${uid}`)) out[p.split('/')[2]] = (out[p.split('/')[2]] ?? 0) + 1;
  return out;
}

async function untilWhole(app: OpenApp, uid: string): Promise<void> {
  const deadline = performance.now() + 90_000;
  for (;;) {
    const there = await left(uid);
    if (there.account === 1 && there.pages === 604) return;
    if (performance.now() > deadline) throw new Error(`the account never came back whole: ${JSON.stringify(there)}`);
    await app.idle(250);
  }
}

/** A new document under the account, through the outbox: the day's session. */
const revise = (app: OpenApp, pages: number[]) =>
  app.act(() => app.app.addLog({ date: DAY, assignedPages: [1, 2, 3, 4, 5], pagesRevised: pages, pagesSkipped: [], weaknessUpdates: [], durationMinutes: 4 }));

const session = async (uid: string) => (await getServerDoc(`users/${uid}/sessions/${DAY}`))?.pagesRevised;

/** The app's waits between one question and the next, shortened: what they are is userDoc's and AppContext's unit tests'. */
function soon(app: OpenApp): void {
  const waits = app.mods.require<Record<string, unknown>>('src/lib/userDoc');
  waits.CONFIRM_AGAIN_MS = 300;
  waits.retryDelayMs = () => 300;
}

/**
 * The phone listens to its account document alone. A real phone listens to its pages too, and hears 604 of them go: with
 * this build's Firestore (no metro/firestoreCompare.js) that kept it and the deletion busy for 28 s, and on a CI machine
 * the phone had heard nothing after two minutes (run 46574704874). The pages' own paths are below and in the unit tests.
 */
async function listeningToItsDocument(app: OpenApp, uid: string): Promise<void> {
  const svc = app.mods.require<typeof import('../../../src/services/firestoreService')>('src/services/firestoreService');
  await app.act(() => void svc.pauseAccountListeners(uid, ['pages', 'sessions']));
}

it('[ACCOUNT-9] a second phone, open, whose account is deleted on another: it makes nothing again, and is signed out', async () => {
  const { phone, app, uid } = await account();
  soon(app);
  await listeningToItsDocument(app, uid);
  await deletedOnAnotherPhone(phone.email!);
  expect(await left(uid)).toEqual({});
  await app.until(() => app.auth.firebaseUser == null, 'the second phone to be signed out', 120_000);
  // Nothing is still on its way.
  await app.idle(8_000);
  expect(await left(uid)).toEqual({});
  await app.close({ settleMs: 0 });
});

it('[ACCOUNT-9] the account is deleted, and the connection to Auth goes right after it says so: signed out all the same', async () => {
  const { phone, app, uid } = await account();
  soon(app);
  await listeningToItsDocument(app, uid);
  // Auth answers the phone's own question ("no such user"), and nothing after it.
  let said = 0;
  const routed = global.fetch;
  global.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (!urlOf(input).includes('accounts:lookup')) return routed(input, init);
    if (said > 0) throw new TypeError('Network request failed');
    const res = await routed(input, init);
    if (res.status === 400) said += 1;
    return res;
  }) as typeof fetch;
  try {
    await deletedOnAnotherPhone(phone.email!);
    await app.until(() => app.auth.firebaseUser == null, 'the second phone to be signed out', 60_000);
  } finally {
    global.fetch = routed;
  }
  expect(said).toBe(1);
  expect(await left(uid)).toEqual({});
  await app.close({ settleMs: 0 });
});

it('[ACCOUNT-9] a second phone, closed, with something unsent: opened after the deletion it sends nothing', async () => {
  const { phone, app, uid } = await account();
  await app.close();
  await phone.goOffline();
  let again = await phone.open();
  await again.untilLoaded();
  await revise(again, [1, 2]);
  expect(again.app.pendingChanges).toBeGreaterThan(0);
  await again.close();
  await phone.goOnline();
  await deletedOnAnotherPhone(phone.email!);

  again = await phone.open();
  await again.until(() => again.auth.firebaseUser == null, 'the second phone to be signed out');
  await again.idle(6_000);
  expect(await left(uid)).toEqual({});
  await again.close({ settleMs: 0 });
});

it('[ACCOUNT-9] what a second phone sends by itself in that hour is refused: an app-time count, a note, a take, a deleted recording', async () => {
  const { phone, app, uid } = await account();
  const svc = app.mods.require<typeof import('../../../src/services/firestoreService')>('src/services/firestoreService');
  const firebase = app.mods.require<{ db: never }>('src/lib/firebase');
  const fs = app.mods.require<typeof import('firebase/firestore')>('firebase/firestore');
  const sends: [string, () => Promise<unknown>][] = [
    ['usage', () => svc.addAppUsageSeconds(60, uid)],
    ['note', () => fs.setDoc(fs.doc(firebase.db, 'users', uid, 'journal', DAY, 'entries', 'n1'), { id: 'n1', uid, day: DAY, at: 1, kind: 'note', text: 'late', minutes: null })],
    ['take', () => fs.setDoc(fs.doc(firebase.db, 'users', uid, 'reciteTakes', 'c1'), { v: 1, kind: 'clear', createdAt: 1, rev: 1, day: DAY, w: 31453, group: 'word', deleted: false, updatedAt: fs.serverTimestamp() })],
    ['tombstone', () => fs.setDoc(fs.doc(firebase.db, 'users', uid, 'recordings', 'r1'), { deletedAt: fs.serverTimestamp() })],
  ];
  // Each is one the account may send while it is there.
  for (const [, send] of sends) await app.act(() => send());
  await app.close();

  // A phone that does nothing by itself: the same sign-in, the same writes, after the deletion.
  const again = await phone.open();
  await again.untilLoaded();
  const svc2 = again.mods.require<typeof import('../../../src/services/firestoreService')>('src/services/firestoreService');
  await again.act(() => void svc2.pauseAccountListeners(uid));
  await deletedOnAnotherPhone(phone.email!);
  const firebase2 = again.mods.require<{ db: never }>('src/lib/firebase');
  const fs2 = again.mods.require<typeof import('firebase/firestore')>('firebase/firestore');
  const late: [string, () => Promise<unknown>][] = [
    ['usage', () => svc2.addAppUsageSeconds(60, uid)],
    ['note', () => fs2.setDoc(fs2.doc(firebase2.db, 'users', uid, 'journal', DAY, 'entries', 'n2'), { id: 'n2', uid, day: DAY, at: 1, kind: 'note', text: 'late', minutes: null })],
    ['take', () => fs2.setDoc(fs2.doc(firebase2.db, 'users', uid, 'reciteTakes', 'c2'), { v: 1, kind: 'clear', createdAt: 1, rev: 1, day: DAY, w: 31453, group: 'word', deleted: false, updatedAt: fs2.serverTimestamp() })],
    ['tombstone', () => fs2.setDoc(fs2.doc(firebase2.db, 'users', uid, 'recordings', 'r2'), { deletedAt: fs2.serverTimestamp() })],
  ];
  const answers: Record<string, string> = {};
  for (const [name, send] of late) await again.act(() => send().then(() => (answers[name] = 'kept'), (e: { code?: string }) => (answers[name] = e.code ?? String(e))));
  expect(answers).toEqual({ usage: 'permission-denied', note: 'permission-denied', take: 'permission-denied', tombstone: 'permission-denied' });
  // The pages, whose rule looks at nothing (sign-up makes hundreds at a time): the app makes none without the account's document.
  let made: number | undefined;
  await again.act(async () => void (made = await svc2.createMissingPages(uid)));
  expect(made).toBe(0);
  expect(await left(uid)).toEqual({});
  await again.close({ settleMs: 0 });
});

it('[ACCOUNT-9] a new account whose connection to Firestore is down from the start of sign-up: whole once it is back', async () => {
  setZone(ZONES.chicago);
  setNow(`${DAY} 10:00`);
  const phone = new Phone('new phone');
  const app = await phone.open();
  await app.firestoreNetwork(false);
  const email = newEmail();
  await app.act(() => withAuthRetry(() => app.auth.signUp(email, PASSWORD, 'Scenario'), { ifCreated: () => app.auth.signIn(email, PASSWORD) }));
  await app.idle(3_000);
  const uid = app.uid;
  expect(await left(uid)).toEqual({});
  await app.firestoreNetwork(true);
  await untilWhole(app, uid);
  await app.untilLoaded();
  expect(app.app.pages).toHaveLength(604);
  await revise(app, [1, 2]);
  await app.untilSynced();
  expect(await session(uid)).toEqual([1, 2]);
  await app.close({ settleMs: 0 });
});

it('[ACCOUNT-9] a new account cut off after its document and before all its pages: whole once it is back', async () => {
  setZone(ZONES.chicago);
  setNow(`${DAY} 10:00`);
  const phone = new Phone('new phone');
  const app = await phone.open();
  const email = newEmail();
  const signingUp = app.act(() => withAuthRetry(() => app.auth.signUp(email, PASSWORD, 'Scenario'), { ifCreated: () => app.auth.signIn(email, PASSWORD) }));
  const soon = async (what: () => boolean | Promise<boolean>) => {
    for (let i = 0; i < 3_000 && !(await what()); i++) await new Promise((r) => setTimeout(r, 5));
  };
  await soon(() => !!app.auth.firebaseUser);
  const uid = app.uid;
  await soon(async () => !!(await getServerDoc(`users/${uid}`)));
  await app.firestoreNetwork(false);
  await new Promise((r) => setTimeout(r, 2_000));
  expect((await left(uid)).account).toBe(1);
  await app.firestoreNetwork(true);
  await signingUp;
  await untilWhole(app, uid);
  await app.close({ settleMs: 0 });
});

it('[ACCOUNT-9] a phone whose document went missing while its pages stayed makes it again, and what it changes is kept', async () => {
  const { app, uid } = await account();
  await deleteServerDoc(`users/${uid}`);
  await untilWhole(app, uid);
  // Its pages are the ones it had: nothing was written over.
  expect((await getServerDoc(`users/${uid}/pages/7`))?.status).toBe('memorized');
  await revise(app, [1, 2, 3]);
  await app.untilSynced();
  expect(await session(uid)).toEqual([1, 2, 3]);
  expect(app.auth.firebaseUser?.uid).toBe(uid);
  await app.close({ settleMs: 0 });
});

// An account that is fine, whose document went missing, and Auth can't say so: the phone is never signed out or kept from its
// document. It asks for about 25 s (45 s when slow), then makes it as it did before Auth was asked at all.

const refusal = (status: number, message: string) => async () =>
  new Response(JSON.stringify({ error: { code: status, message } }), { status, headers: { 'Content-Type': 'application/json' } });

/** `body` while every account lookup is answered by `answer`. How many were asked. */
async function whileAuthAnswers(answer: (init?: RequestInit) => Promise<Response>, body: () => Promise<void>): Promise<number> {
  const routed = global.fetch;
  let asked = 0;
  global.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (!urlOf(input).includes('accounts:lookup')) return routed(input, init);
    asked += 1;
    return answer(init);
  }) as typeof fetch;
  try {
    await body();
  } finally {
    global.fetch = routed;
  }
  return asked;
}

const CANNOT_SAY: [string, () => Promise<Response>][] = [
  ['Auth is failing', refusal(503, 'UNAVAILABLE')],
  ['Auth is slow', () => new Promise<Response>(() => undefined)],
  ['App Check refuses', refusal(401, 'Firebase App Check token is invalid.')],
  ['its sign-in is no longer good (a password changed elsewhere)', refusal(400, 'TOKEN_EXPIRED')],
];

it.each(CANNOT_SAY)('[ACCOUNT-9] an account that is fine, and %s: its document comes back, and it stays signed in', async (_, answer) => {
  const { app, uid } = await account();
  soon(app);
  let signedOut = 0;
  const appCheck = new Set<string | undefined>();
  const reply = (init?: RequestInit) => {
    appCheck.add((init?.headers as Record<string, string> | undefined)?.['X-Firebase-AppCheck']);
    return answer();
  };
  const asked = await whileAuthAnswers(reply, async () => {
    await deleteServerDoc(`users/${uid}`);
    await app.until(() => {
      if (app.auth.firebaseUser?.uid !== uid) signedOut += 1;
      return app.app.onboardingComplete === false;
    }, 'the document made again to reach the phone', 120_000);
    await untilWhole(app, uid);
  });
  expect(asked).toBeGreaterThanOrEqual(3);
  // Every ask carried the phone's App Check token (harness/appCheck): enforced for Authentication, a bare one is refused.
  expect([...appCheck]).toEqual([expect.stringMatching(/^ey/)]);
  expect(signedOut).toBe(0);
  expect(app.auth.firebaseUser?.uid).toBe(uid);
  // Its pages are the ones it had.
  expect((await getServerDoc(`users/${uid}/pages/7`))?.status).toBe('memorized');
  await app.close({ settleMs: 0 });
});

it('[ACCOUNT-9] a sign-up half done, and Auth is failing: whole, and signed in', async () => {
  setZone(ZONES.chicago);
  setNow(`${DAY} 10:00`);
  const phone = new Phone('new phone');
  const app = await phone.open();
  soon(app);
  await app.firestoreNetwork(false);
  const email = newEmail();
  await app.act(() => withAuthRetry(() => app.auth.signUp(email, PASSWORD, 'Scenario'), { ifCreated: () => app.auth.signIn(email, PASSWORD) }));
  const uid = app.uid;
  await whileAuthAnswers(refusal(503, 'UNAVAILABLE'), async () => {
    await app.firestoreNetwork(true);
    await untilWhole(app, uid);
  });
  await app.untilLoaded();
  expect(app.auth.firebaseUser?.uid).toBe(uid);
  await app.close({ settleMs: 0 });
});

it('[ACCOUNT-9] no connection to Auth, and unsent changes over a missing document: they wait until it is there again, and none is dropped', async () => {
  const { phone, app, uid } = await account();
  await app.close();
  await phone.goOffline();
  let again = await phone.open();
  await again.untilLoaded();
  await revise(again, [1, 2, 3, 4]);
  await again.close();
  await deleteServerDoc(`users/${uid}`);
  await phone.goOnline();

  // The rules refuse the change, again and again, while the phone asks Auth. Three refusals used to drop a change.
  let waited = 0;
  await whileAuthAnswers(
    () => Promise.reject(new TypeError('Network request failed')),
    async () => {
      again = await phone.open();
      await again.untilLoaded();
      while (!(await getServerDoc(`users/${uid}`)) && waited < 120) {
        expect(again.app.pendingChanges).toBeGreaterThan(0);
        expect(await session(uid)).toBeUndefined();
        waited += 1;
        await again.idle(1_000);
      }
      await untilWhole(again, uid);
      await again.until(() => again.app.pendingChanges === 0, 'the changes to be sent', 90_000);
    },
  );
  // Long enough for more than three refusals (2 s, 5 s, 15 s).
  expect(waited).toBeGreaterThanOrEqual(15);
  expect(again.auth.firebaseUser?.uid).toBe(uid);
  expect(await session(uid)).toEqual([1, 2, 3, 4]);
  await again.close({ settleMs: 0 });
});

// A day's Revised items are one for the day and one for each day credited ahead: a juz revised ahead on a plan of one page a
// day is twenty new documents. The rules look at the account's document for each, and a request may look 10 times, so they go
// a few at a time (firestoreService.replaceRevisionItems).
it('[ACCOUNT-9] 25 days credited ahead in one session: every day has its Revised item', async () => {
  const { app, uid } = await account();
  const day = (n: number) => new Date(Date.UTC(2026, 10, 10 + n)).toISOString().slice(0, 10);
  const ahead: Record<string, number[]> = {};
  for (let n = 1; n <= 25; n++) ahead[day(n)] = [20 + n];
  const all = [20, ...Object.values(ahead).flat()];
  const save = () => app.act(() => app.app.addLog({ date: DAY, assignedPages: [20], pagesRevised: all, pagesSkipped: [], weaknessUpdates: [], durationMinutes: 30, ahead }));
  const items = async () => (await listServerDocs(`users/${uid}/revisions`)).sort((a, b) => (a.id < b.id ? -1 : 1));
  const whole = (docs: Awaited<ReturnType<typeof items>>) => Object.fromEntries(docs.map((d) => [d.countsFor, d.pages]));
  const until = async (n: number) => {
    for (let i = 0; i < 200 && (await items()).length !== n; i++) await app.idle(100);
  };
  // One added by hand, the user's own: it stays throughout.
  await setServerDoc(`users/${uid}/revisions/mine`, { id: 'mine', uid, day: DAY, countsFor: DAY, source: 'manual', pages: [300], minutes: null });
  await save();
  await app.untilSynced();
  await until(27);
  const first = await items();
  expect(whole(first.filter((d) => d.id !== 'mine'))).toEqual({ [DAY]: [20], ...ahead });

  // Stopped after the first commit, as a phone that lost its connection there: the first eight alone. Saved again, it is whole
  // again, nothing doubled and nothing of it changed; and once more, still.
  const order = [DAY, ...Object.keys(ahead).map((d) => `${DAY}-ahead-${d}`)];
  for (const id of order.slice(8)) await deleteServerDoc(`users/${uid}/revisions/${id}`);
  expect((await items()).map((d) => d.id).sort()).toEqual([...order.slice(0, 8), 'mine'].sort());
  const bare = (docs: Record<string, unknown>[]) => docs.map(({ id, countsFor, day: on, pages, source, skipped, assigned }) => ({ id, countsFor, on, pages, source, skipped, assigned }));
  for (let again = 0; again < 2; again++) {
    await save();
    await app.untilSynced();
    await until(27);
    expect(bare(await items())).toEqual(bare(first));
  }

  await app.close({ settleMs: 0 });
});
