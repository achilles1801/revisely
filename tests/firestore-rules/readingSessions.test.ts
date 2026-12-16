import {
  assertFails,
  assertSucceeds,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  deleteDoc,
  doc,
  getDoc,
  increment,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { accountsThere, getTestEnv, cleanupTestEnv } from './setup';

const ALICE = 'alice';
const BOB = 'bob';

function validSession(overrides: Record<string, unknown> = {}) {
  const start = Timestamp.fromMillis(1_790_000_000_000);
  return {
    date: '2026-09-29',
    startedAt: start,
    endedAt: Timestamp.fromMillis(start.toMillis() + 3_600_000),
    durationSeconds: 3600,
    mode: 'countDown',
    targetSeconds: 3600,
    pages: [],
    pagesVisited: [45, 46],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

describe('users/{userId}/readingSessions/{id}', () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    env = await getTestEnv();
  });

  beforeEach(async () => {
    await accountsThere(env, ALICE, BOB);
  });

  afterEach(async () => {
    await env.clearFirestore();
  });

  afterAll(async () => {
    await cleanupTestEnv();
  });

  it('owner can create, read, edit pages, and delete', async () => {
    const alice = env.authenticatedContext(ALICE).firestore();
    const ref = doc(alice, `users/${ALICE}/readingSessions/s1`);
    await assertSucceeds(setDoc(ref, validSession()));
    await assertSucceeds(getDoc(ref));
    await assertSucceeds(updateDoc(ref, { pages: [45, 46, 47], updatedAt: serverTimestamp() }));
    await assertSucceeds(deleteDoc(ref));
  });

  it('the outbox sending a session twice (fixed createdAt, id made on the phone): the second write is allowed', async () => {
    const alice = env.authenticatedContext(ALICE).firestore();
    const ref = doc(alice, `users/${ALICE}/readingSessions/AbCdEfGhIjKlMnOpQrSt`);
    const created = Timestamp.fromMillis(1_790_000_000_000);
    await assertSucceeds(setDoc(ref, validSession({ createdAt: created })));
    await assertSucceeds(setDoc(ref, validSession({ createdAt: created })));
  });

  it('allows a stopwatch session with no target', async () => {
    const alice = env.authenticatedContext(ALICE).firestore();
    await assertSucceeds(
      setDoc(
        doc(alice, `users/${ALICE}/readingSessions/s1`),
        validSession({ mode: 'stopwatch', targetSeconds: null }),
      ),
    );
  });

  it('[ACT-64] its minutes can be edited, with its end after its start; its start never, and nothing out of range', async () => {
    const alice = env.authenticatedContext(ALICE).firestore();
    const ref = doc(alice, `users/${ALICE}/readingSessions/s1`);
    await assertSucceeds(setDoc(ref, validSession()));
    const started = Timestamp.fromMillis(1_790_000_000_000);
    await assertSucceeds(updateDoc(ref, { durationSeconds: 1200, endedAt: Timestamp.fromMillis(started.toMillis() + 1_200_000), updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(ref, { durationSeconds: 99999 }));
    await assertFails(updateDoc(ref, { durationSeconds: 600, endedAt: Timestamp.fromMillis(started.toMillis() - 1000) }));
    await assertFails(updateDoc(ref, { startedAt: Timestamp.fromMillis(1_789_000_000_000) }));
    await assertFails(updateDoc(ref, { durationSeconds: 'long' }));
  });

  it('rejects bad shapes', async () => {
    const alice = env.authenticatedContext(ALICE).firestore();
    const ref = doc(alice, `users/${ALICE}/readingSessions/s1`);
    await assertFails(setDoc(ref, validSession({ mode: 'turbo' })));
    await assertFails(setDoc(ref, validSession({ durationSeconds: -1 })));
    await assertFails(setDoc(ref, validSession({ isAdmin: true })));
    await assertFails(setDoc(ref, validSession({ date: 'yesterday' })));
  });

  it("other users can't read or write", async () => {
    const alice = env.authenticatedContext(ALICE).firestore();
    await assertSucceeds(setDoc(doc(alice, `users/${ALICE}/readingSessions/s1`), validSession()));
    const bob = env.authenticatedContext(BOB).firestore();
    await assertFails(getDoc(doc(bob, `users/${ALICE}/readingSessions/s1`)));
    await assertFails(setDoc(doc(bob, `users/${ALICE}/readingSessions/s2`), validSession()));
  });
});

describe('users/{userId}/stats/usage', () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    env = await getTestEnv();
  });

  beforeEach(async () => {
    await accountsThere(env, ALICE, BOB);
  });

  afterEach(async () => {
    await env.clearFirestore();
  });

  afterAll(async () => {
    await cleanupTestEnv();
  });

  it('owner can accumulate seconds with increment()', async () => {
    const alice = env.authenticatedContext(ALICE).firestore();
    const ref = doc(alice, `users/${ALICE}/stats/usage`);
    await assertSucceeds(
      setDoc(ref, { appSeconds: increment(30), updatedAt: serverTimestamp() }, { merge: true }),
    );
    await assertSucceeds(
      setDoc(ref, { appSeconds: increment(45), updatedAt: serverTimestamp() }, { merge: true }),
    );
    await assertSucceeds(getDoc(ref));
  });

  it('rejects decreasing the total or extra fields', async () => {
    const alice = env.authenticatedContext(ALICE).firestore();
    const ref = doc(alice, `users/${ALICE}/stats/usage`);
    await assertSucceeds(setDoc(ref, { appSeconds: 100, updatedAt: serverTimestamp() }));
    await assertFails(setDoc(ref, { appSeconds: 10, updatedAt: serverTimestamp() }));
    await assertFails(
      setDoc(ref, { appSeconds: 200, updatedAt: serverTimestamp(), isAdmin: true }),
    );
  });

  it("other users can't read or write", async () => {
    const bob = env.authenticatedContext(BOB).firestore();
    await assertFails(getDoc(doc(bob, `users/${ALICE}/stats/usage`)));
    await assertFails(setDoc(doc(bob, `users/${ALICE}/stats/usage`), { appSeconds: 1 }));
  });

  it('[SESS-12] how long each page took: a map of at most a mushaf, kept as the reading is, or absent', async () => {
    const alice = env.authenticatedContext(ALICE).firestore();
    await assertSucceeds(setDoc(doc(alice, `users/${ALICE}/readingSessions/r1`), validSession({ pageSecs: { 1: 95, 604: 12 } })));
    for (const pageSecs of [[95], 'x', 2, null, Object.fromEntries(Array.from({ length: 605 }, (_, i) => [String(i), 1]))]) {
      await assertFails(setDoc(doc(alice, `users/${ALICE}/readingSessions/r2`), validSession({ pageSecs })));
    }
    // Assigning its pages from the day changes none of it.
    await assertFails(updateDoc(doc(alice, `users/${ALICE}/readingSessions/r1`), { pageSecs: { 1: 5 }, updatedAt: serverTimestamp() }));
  });
});
