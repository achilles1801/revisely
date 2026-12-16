import { assertFails, assertSucceeds, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, Timestamp, where } from 'firebase/firestore';
import { accountsThere, getTestEnv, cleanupTestEnv } from './setup';

// Memorizing sessions (src/lib/memorizing; Revisely Dev): when, the pages worked on, the ayahs marked, and what belongs to them.
const ALICE = 'alice';
const BOB = 'bob';
const path = (uid: string, id = 's1') => `users/${uid}/memorizing/${id}`;
const session = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  v: 1,
  day: '2026-11-30',
  startedAt: 1_764_500_000_000,
  endedAt: 1_764_501_080_000,
  timedSecs: 1080,
  heldSecs: 1075,
  pages: [379],
  ayahs: [27023, 27024, 27025, 27026, 27027],
  recordings: ['rec-1', 'rec-2'],
  takes: ['take-1'],
  listened: { secs: 360, reciter: 'husary:mujawwad' },
  updatedAt: serverTimestamp(),
  ...over,
});
const many = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe('Memorizing: users/<uid>/memorizing', () => {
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
  const as = (uid: string) => env.authenticatedContext(uid).firestore();
  const put = (over: Record<string, unknown> = {}) => setDoc(doc(as(ALICE), path(ALICE)), session(over));

  it('the owner writes one, again under the same id, reads it and a range of days, and deletes it', async () => {
    await assertSucceeds(put());
    await assertSucceeds(put({ ayahs: [], endedAt: 1_764_502_000_000 }));
    await assertSucceeds(getDoc(doc(as(ALICE), path(ALICE))));
    await assertSucceeds(getDocs(query(collection(as(ALICE), `users/${ALICE}/memorizing`), where('day', '>=', '2026-11-01'), where('day', '<=', '2026-11-30'))));
    await assertSucceeds(deleteDoc(doc(as(ALICE), path(ALICE))));
  });

  it('a worked-on one (nothing marked), the smallest, and the largest', async () => {
    await assertSucceeds(put({ ayahs: [] }));
    await assertSucceeds(put({ endedAt: 1_764_500_000_000, timedSecs: 0, heldSecs: 0, pages: [], ayahs: [], recordings: [], takes: [], listened: null }));
    await assertSucceeds(put({ timedSecs: 86400, heldSecs: 86400, pages: many(604), ayahs: many(2000), recordings: many(50).map(String), takes: many(50).map(String), listened: { secs: 86400, reciter: 'x'.repeat(60) } }));
  });

  it('nobody else reads, lists, writes or deletes it', async () => {
    await put();
    for (const db of [as(BOB), env.unauthenticatedContext().firestore()]) {
      await assertFails(getDoc(doc(db, path(ALICE))));
      await assertFails(getDocs(collection(db, `users/${ALICE}/memorizing`)));
      await assertFails(setDoc(doc(db, path(ALICE)), session()));
      await assertFails(setDoc(doc(db, path(ALICE, 's2')), session()));
      await assertFails(deleteDoc(doc(db, path(ALICE))));
    }
  });

  it('rejects a field missing or one more', async () => {
    for (const key of Object.keys(session())) {
      const less = session();
      delete less[key];
      await assertFails(setDoc(doc(as(ALICE), path(ALICE)), less));
    }
    await assertFails(put({ audio: 'x' }));
  });

  it.each([
    ['version 2', { v: 2 }],
    ['a day that is no date', { day: '30 Nov' }],
    ['a start that is no number of ms', { startedAt: Timestamp.now() }],
    ['a start of 0', { startedAt: 0 }],
    ['a start with a fraction', { startedAt: 1.5 }],
    ['an end before its start', { endedAt: 1_764_499_999_999 }],
    ['negative timed seconds', { timedSecs: -1 }],
    ['more than a day timed', { timedSecs: 86401 }],
    ['timed seconds with a fraction', { timedSecs: 1.5 }],
    ['more than a day on screen', { heldSecs: 86401 }],
    ['605 pages', { pages: many(605) }],
    ['pages that are no list', { pages: 379 }],
    ['2001 ayahs', { ayahs: many(2001) }],
    ['ayahs null', { ayahs: null }],
    ['51 recordings', { recordings: many(51).map(String) }],
    ['51 takes', { takes: many(51).map(String) }],
    ['listened with one more key', { listened: { secs: 1, reciter: 'a', x: 1 } }],
    ['listened without its reciter', { listened: { secs: 1 } }],
    ['a reciter of 61 letters', { listened: { secs: 1, reciter: 'x'.repeat(61) } }],
    ['negative listened seconds', { listened: { secs: -1, reciter: 'a' } }],
    ['listened as a number', { listened: 360 }],
    ["the phone's own time", { updatedAt: Timestamp.fromMillis(1_764_500_000_000) }],
  ])('rejects %s', async (_name, over) => {
    await assertFails(put(over));
  });

  it('nothing under a session is readable or writable', async () => {
    await assertFails(getDoc(doc(as(ALICE), `${path(ALICE)}/more/x`)));
    await assertFails(setDoc(doc(as(ALICE), `${path(ALICE)}/more/x`), { a: 1 }));
  });

  it('[SESS-12] how long each page took in it: a map of at most a mushaf, or absent', async () => {
    const alice = env.authenticatedContext(ALICE).firestore();
    const ref = doc(alice, `users/${ALICE}/memorizing/s1`);
    await assertSucceeds(setDoc(ref, session({ pageSecs: { 301: 900 } })));
    for (const pageSecs of [[95], 'x', 2, null, Object.fromEntries(Array.from({ length: 605 }, (_, i) => [String(i), 1]))]) await assertFails(setDoc(ref, session({ pageSecs })));
  });
});
