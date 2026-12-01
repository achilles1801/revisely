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

  // ---- what it costs, and the limits: a request may look at 10 documents (20 in a batch or a transaction), and each is a read.

  it('nothing under an account is looked at but its own document: one read a request, at most', () => {
    const code = rules.replace(/\/\/.*$/gm, '');
    const lookups = [...code.matchAll(/\b(get|getAfter|exists|existsAfter)\(\s*(\/(?:[^()]|\([^()]*\))*)\)/g)].map((m) => `${m[1]} ${m[2].trim()}`);
    const account = '/databases/$(database)/documents/users/$(userId)';
    expect(lookups.sort()).toEqual([`existsAfter ${account}`, `get ${account}`]);
    // The get is the recordings' alone, as it was: whether the account's backup is on.
    expect(code.match(/recordingBackupOn\(userId\)/g)!.length).toBe(2 + 1);
  });

  /** How often the rules looked an account up since the emulator started (its coverage report: evaluations, not reads). */
  async function lookedUp(): Promise<number> {
    const host = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080';
    const res = await fetch(`http://${host}/emulator/v1/projects/revisley-rules-test:ruleCoverage`);
    type Node = { sourcePosition?: { currentOffset?: number }; values?: { count?: number }[]; children?: Node[] };
    const report = (await res.json()) as { rules: { files: { content: string }[] }; report: Node[] };
    const at = report.rules.files[0].content.indexOf('existsAfter(/databases');
    expect(at).toBeGreaterThan(0);
    let n = 0;
    const walk = (node: Node): void => {
      if (node.sourcePosition?.currentOffset === at) for (const v of node.values ?? []) n += v.count ?? 0;
      node.children?.forEach(walk);
    };
    report.report.forEach(walk);
    return n;
  }
  const counted = async (what: () => Promise<unknown>): Promise<number> => {
    const before = await lookedUp();
    await assertSucceeds(what());
    return (await lookedUp()) - before;
  };

  it('counted: a new document looks the account up; sign-up, an update, a deletion and the 604 pages in one go do not', async () => {
    const all = () => {
      const b = writeBatch(alice);
      for (let n = 1; n <= 604; n++) b.set(at(`pages/${n}`), page(n));
      return b.commit();
    };
    const s = CREATED['sessions/{}'];
    const looked = {
      'the account document': await counted(() => setDoc(doc(alice, `users/${ALICE}`), user(ALICE))),
      '604 pages in one batch': await counted(all),
      'a page changed': await counted(() => updateDoc(at('pages/1'), { status: 'memorized' })),
      'a new session': await counted(() => setDoc(at(s.at), s.data())),
      'a session changed': await counted(() => updateDoc(at(s.at), { pagesRevised: [1], state: 'IN_PROGRESS' })),
      'a session deleted': await counted(() => deleteDoc(at(s.at))),
      'app time, the first': await counted(() => setDoc(at('stats/usage'), CREATED['stats/usage'].data())),
    };
    expect(Object.entries(looked).filter(([, n]) => n > 0).map(([what]) => what)).toEqual(['a new session', 'app time, the first']);
  }, 60_000);

  // A `set` written over a document that is there is looked up too, on the emulator: it evaluates both create and update for
  // one. So it counts as a read until real Firestore shows otherwise (handbook/offline.md).
  it('counted: an update looks nothing up, in any collection', async () => {
    await accountsThere(env, ALICE);
    for (const { at: p, data } of Object.values(CREATED)) await assertSucceeds(setDoc(at(p), data()));
    const looked: Record<string, number> = {};
    for (const [kind, { at: p, data }] of Object.entries(CREATED)) {
      // A finished timed reading's times, and a session's day, can't be changed.
      const change = kind === 'readingSessions/{}' ? { pages: [1], updatedAt: serverTimestamp() } : kind === 'sessions/{}' ? { pagesRevised: [1], state: 'IN_PROGRESS' } : data();
      looked[kind] = await counted(() => updateDoc(at(p), change as never));
    }
    expect(looked).toEqual(Object.fromEntries(Object.keys(CREATED).map((k) => [k, 0])));
  }, 60_000);

  it('the look is in no line shared with update, and behind no "||" (both sides are evaluated, so a change would pay for it)', () => {
    const code = rules.replace(/\/\/.*$/gm, '');
    const uses = [...code.matchAll(/allow ([a-z, ]+): if ([^;]*accountThere\(userId\)[^;]*);/g)];
    expect(uses.map(([, kinds]) => kinds)).toEqual(Object.keys(CREATED).map(() => 'create'));
    for (const [, , condition] of uses) expect(condition.trim()).toMatch(/^isOwner\(userId\) && accountThere\(userId\) &&/);
  });

  it("a day's Revised items, 8 to a commit: the most new documents the app makes at once, pages aside", async () => {
    // firestoreService.replaceRevisionItems (replaceRevisionItems.test.ts knows every other place: three at most). Real
    // Firestore is said to count a document looked at twice in a request once; were it each time, 8 is within the 10. The
    // emulator takes 20 too, so this says nothing of the limit: 1.0.3 and 1.0.4 send a whole day's in one commit.
    await accountsThere(env, ALICE);
    const b = writeBatch(alice);
    for (let n = 1; n <= 8; n++) {
      const id = `session-${DAY}-${n}`;
      b.set(at(`revisions/${id}`), { ...item(id), countsFor: DAY, source: 'session', skipped: [], ratings: {}, assigned: [1, 2], ...times() });
    }
    await assertSucceeds(b.commit());
  });

  // ---- the store app's versions, which the same rules answer (1.0.3: main; 1.0.4: release/1.0.4)

  /** What those versions make under an account (their services/firestoreService.ts), the account's document and pages aside. */
  const STORE = ['sessions/{}', 'revisions/{}', 'memorizations/{}', 'reads/{}', 'journal/{}', 'journal/{}/entries/{}', 'readingSessions/{}', 'recordings/{}', 'stats/usage'];

  it('1.0.3 and 1.0.4: with the account there nothing of theirs is refused; with it missing, only new documents are', async () => {
    const made = async (where: string) => {
      const refused: string[] = [];
      for (const kind of STORE) {
        const { at: p, data } = CREATED[kind];
        await env.withSecurityRulesDisabled(async (ctx) => {
          await ctx.firestore().doc(`users/${ALICE}/${p}`).delete();
        });
        await setDoc(at(p), data()).catch(() => refused.push(kind));
      }
      return [where, refused] as const;
    };
    expect(await made('missing')).toEqual(['missing', STORE]);
    await accountsThere(env, ALICE);
    expect(await made('there')).toEqual(['there', []]);

    // Missing again: what they may still send. Sign-up's own order, the document and then its pages, is one of these.
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc(`users/${ALICE}`).delete();
    });
    await assertSucceeds(setDoc(at('pages/7'), page(7)));
    await assertSucceeds(updateDoc(at('pages/7'), { status: 'memorized' }));
    await assertSucceeds(updateDoc(at(CREATED['sessions/{}'].at), { pagesRevised: [1], state: 'IN_PROGRESS' }));
    await assertSucceeds(setDoc(at('stats/usage'), { appSeconds: 60, updatedAt: serverTimestamp() }));
    await assertSucceeds(deleteDoc(at(CREATED['reads/{}'].at)));
    await assertSucceeds(setDoc(doc(alice, 'feedback/f1'), { uid: ALICE, message: 'It will not open' }));
    await assertSucceeds(setDoc(doc(alice, `users/${ALICE}`), user(ALICE)));
  }, 30_000);

  it("the account's own document can be made, by its owner only: sign-up, and one that went missing", async () => {
    await assertSucceeds(setDoc(doc(alice, `users/${ALICE}`), user(ALICE)));
    await assertFails(setDoc(doc(alice, `users/${BOB}`), user(BOB)));
  });
});
