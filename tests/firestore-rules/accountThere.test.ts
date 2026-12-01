// ACCOUNT-9: a new document under an account only while the account's own document is there. A sign-in stays good for up to
// an hour after its account is deleted: what a phone still sent in that hour stayed for good. Sign-up, and a phone whose
// document went missing, make that document first (or with the rest, in one batch).
import { readFileSync } from 'fs';
import * as path from 'path';
import { assertFails, assertSucceeds, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, Firestore, runTransaction, serverTimestamp, setDoc, Timestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { accountsThere, cleanupTestEnv, getTestEnv } from './setup';
import { matchPaths } from '../scenarios/harness/rulesPaths';

const ALICE = 'alice';
const BOB = 'bob';
const DAY = '2026-11-30';
const AT = 1_764_500_000_000;

const user = (uid: string) => ({
  uid,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  dailyPageCapacity: 20,
  smartTrackingEnabled: false,
  hasSeenSmartTrackingPreview: false,
  theme: 'dark',
  streak: 0,
  totalMemorizedPages: 0,
  totalLearningPages: 0,
});
const page = (pageNumber: number) => ({ pageNumber, status: 'not_memorized', weaknessRating: 3, totalRevisionCount: 0, skipCount: 0 });
const times = () => ({ createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
const item = (id: string) => ({ id, uid: ALICE, day: DAY, occurredAt: AT, pages: [1, 2], minutes: 8, recordings: [] });

/** For each path the rules let a client create under an account: one document, as the app writes it. */
const CREATED: Record<string, { at: string; data: () => Record<string, unknown> }> = {
  'sessions/{}': { at: `sessions/${DAY}`, data: () => ({ id: DAY, date: DAY, state: 'NOT_STARTED', assignedPages: [1, 2, 3], pagesRevised: [], pagesSkipped: [] }) },
  'journal/{}': { at: `journal/${DAY}`, data: () => ({ date: DAY, memorization: '', memorizationMinutes: null, revision: '4p', revisionMinutes: 10, notes: '', ...times() }) },
  'journal/{}/entries/{}': { at: `journal/${DAY}/entries/n1`, data: () => ({ id: 'n1', uid: ALICE, day: DAY, at: AT, kind: 'note', text: 'a note', minutes: null }) },
  'readingSessions/{}': {
    at: 'readingSessions/r1',
    data: () => ({ date: DAY, startedAt: Timestamp.fromMillis(AT), endedAt: Timestamp.fromMillis(AT + 60_000), durationSeconds: 60, mode: 'stopwatch', targetSeconds: null, pages: [], pagesVisited: [1], ...times() }),
  },
  'revisions/{}': {
    at: `revisions/session-${DAY}`,
    data: () => ({ ...item(`session-${DAY}`), countsFor: DAY, source: 'session', skipped: [], ratings: {}, assigned: [1, 2], ...times() }),
  },
  'memorizations/{}': { at: 'memorizations/m1', data: () => ({ ...item('m1'), source: 'manual' }) },
  'reads/{}': { at: 'reads/d1', data: () => ({ ...item('d1'), source: 'auto', readingSessionId: 'r1' }) },
  'recordings/{}': {
    at: 'recordings/rec-1',
    data: () => ({ kind: 'revision', day: DAY, createdAt: AT, durationMs: 61000, pageMarks: [{ atMs: 0, page: 3 }], segments: [{ fileName: '1-a-0.m4a', durationMs: 61000, sizeBytes: 730000 }], updatedAt: new Date() }),
  },
  'stats/usage': { at: 'stats/usage', data: () => ({ appSeconds: 5, updatedAt: serverTimestamp() }) },
  'memorizing/{}': {
    at: 'memorizing/s1',
    data: () => ({ v: 1, day: DAY, startedAt: AT, endedAt: AT + 60_000, timedSecs: 60, heldSecs: 60, pages: [379], ayahs: [], recordings: [], takes: [], listened: null, updatedAt: serverTimestamp() }),
  },
  'reciteTakes/{}': { at: 'reciteTakes/c1', data: () => ({ v: 1, kind: 'clear', createdAt: AT, rev: AT, day: DAY, w: 31453, group: 'word', deleted: false, updatedAt: serverTimestamp() }) },
};
/** Sign-up makes 450 of these in one batch, more than a request may look up: the app looks before it makes them. */
const NOT_LOOKED_AT = ['pages/{}'];
/** Only the functions make these: the app may change one that is there. */
const NEVER_CREATED = ['revoChats/{}', 'revoChats/{}/messages/{}', 'revoMemory/{}'];

const rules = readFileSync(path.resolve(__dirname, '../../firestore.rules'), 'utf8');

describe('[ACCOUNT-9] a new document under an account only while its own document is there', () => {
  let env: RulesTestEnvironment;
  let alice: Firestore;
  beforeAll(async () => {
    env = await getTestEnv();
  });
  beforeEach(() => {
    alice = env.authenticatedContext(ALICE).firestore() as unknown as Firestore;
  });
  afterEach(async () => {
    await env.clearFirestore();
  });
  afterAll(async () => {
    await cleanupTestEnv();
  });
  const at = (p: string, uid = ALICE) => doc(alice, `users/${uid}/${p}`);

  it('a collection the rules gain is here too', () => {
    const under = matchPaths(rules).filter((p) => p.startsWith('users/{}/')).map((p) => p.slice('users/{}/'.length));
    expect([...under].sort()).toEqual([...Object.keys(CREATED), ...NOT_LOOKED_AT, ...NEVER_CREATED].sort());
  });

  describe.each(Object.entries(CREATED))('%s', (_, { at: p, data }) => {
    it('is refused with no account document, whoever else has one, and made with it', async () => {
      await accountsThere(env, BOB);
      await assertFails(setDoc(at(p), data()));
      await accountsThere(env, ALICE);
      await assertSucceeds(setDoc(at(p), data()));
    });

    it("is refused under an account that isn't theirs, both documents there", async () => {
      await accountsThere(env, ALICE, BOB);
      await assertFails(setDoc(at(p, BOB), data()));
    });

    it('once there it is changed and deleted with no look at the account: a deletion leaves none to change', async () => {
      await accountsThere(env, ALICE);
      await assertSucceeds(setDoc(at(p), data()));
      await env.withSecurityRulesDisabled(async (ctx) => {
        await ctx.firestore().doc(`users/${ALICE}`).delete();
      });
      const { updatedAt = null } = data() as { updatedAt?: unknown };
      // A recording's record is changed only while the account's backup is on, which its document says.
      if (p.startsWith('recordings/')) await assertFails(updateDoc(at(p), { durationMs: 1 }));
      else if (updatedAt !== null) await assertSucceeds(updateDoc(at(p), { updatedAt: updatedAt as never }));
      if (!p.startsWith('stats/')) await assertSucceeds(deleteDoc(at(p)));
    });
  });

  it("a deleted recording's tombstone is a new document too", async () => {
    const tombstone = { deletedAt: serverTimestamp() };
    await assertFails(setDoc(at('recordings/rec-9'), tombstone));
    await accountsThere(env, ALICE);
    await assertSucceeds(setDoc(at('recordings/rec-9'), tombstone));
  });

  it('sign-up: the 604 pages in its two batches of up to 450, with no look at any other document', async () => {
    const create = /match \/pages\/\{pageId\} \{[^]*?allow create: if ([^;]*);/.exec(rules)![1];
    expect(create).not.toMatch(/accountThere|exists|get(After)?\(/);
    const batch = (from: number, to: number) => {
      const b = writeBatch(alice);
      for (let n = from; n <= to; n++) b.set(at(`pages/${n}`), page(n));
      return b.commit();
    };
    await assertSucceeds(setDoc(doc(alice, `users/${ALICE}`), user(ALICE)));
    await assertSucceeds(batch(1, 450));
    await assertSucceeds(batch(451, 604));
  });

  it('the document and what is under it made together, in one batch or one transaction', async () => {
    const b = writeBatch(alice);
    b.set(at('stats/usage'), CREATED['stats/usage'].data());
    b.set(doc(alice, `users/${ALICE}`), user(ALICE));
    b.set(at(`sessions/${DAY}`), CREATED['sessions/{}'].data());
    await assertSucceeds(b.commit());
    await env.clearFirestore();
    await assertSucceeds(
      runTransaction(alice, async (tx) => {
        for (let n = 1; n <= 10; n++) tx.set(at(`reads/d${n}`), { ...item(`d${n}`), source: 'auto', readingSessionId: 'r1' });
        tx.set(doc(alice, `users/${ALICE}`), user(ALICE));
      }),
    );
  });

  it('a batch that deletes nothing and makes a document without the account is refused whole', async () => {
    const b = writeBatch(alice);
    b.set(at('stats/usage'), CREATED['stats/usage'].data());
    b.set(at(`sessions/${DAY}`), CREATED['sessions/{}'].data());
    await assertFails(b.commit());
  });

  it("the account's own document can be made, by its owner only: sign-up, and one that went missing", async () => {
    await assertSucceeds(setDoc(doc(alice, `users/${ALICE}`), user(ALICE)));
    await assertFails(setDoc(doc(alice, `users/${BOB}`), user(BOB)));
  });
});
