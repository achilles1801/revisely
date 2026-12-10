import { assertFails, assertSucceeds, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { accountsThere, getTestEnv, cleanupTestEnv } from './setup';

// Recite's memory (lib/reciteMemory; Revisely Dev): each take with Mark mistakes, and each word cleared by hand,
// written whole by the owner with the server's time. Text only; nobody else reads or writes it.
const ALICE = 'alice';
const BOB = 'bob';
const path = (uid: string, id: string) => `users/${uid}/reciteTakes/${id}`;

const mark = { id: '31453:word:lookalike', w: 31453, sura: 12, ayah: 88, kind: 'word', sure: 'clear', detail: 'lookalike', heard: 'ٱلْمُحْسِنِينَ', heardExact: true, t0: 41.2, t1: 42 };

function take(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    v: 1,
    kind: 'take',
    take: 'take-abc',
    createdAt: 1_763_200_000_000,
    rev: 1_763_200_100_000,
    day: '2026-11-15',
    level: 'words',
    hidden: false,
    from: 31413,
    to: 31458,
    secs: 102,
    mistakes: 1,
    tajweed: 0,
    unclear: 0,
    accuracy: 0.9919,
    marks: [mark],
    passed: [{ w: 31440, t: 20.5 }],
    recordingId: 'rec-1',
    deleted: false,
    updatedAt: serverTimestamp(),
    ...over,
  };
}

const clear = (over: Record<string, unknown> = {}) => ({
  v: 1,
  kind: 'clear',
  createdAt: 1_763_200_200_000,
  rev: 1_763_200_200_000,
  day: '2026-11-15',
  w: 31453,
  group: 'word',
  deleted: false,
  updatedAt: serverTimestamp(),
  ...over,
});

describe("Recite's memory: users/<uid>/reciteTakes", () => {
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

  it('the owner writes a take whole, writes it again, reads it back and queries it by time', async () => {
    const alice = env.authenticatedContext(ALICE).firestore();
    await assertSucceeds(setDoc(doc(alice, path(ALICE, 't1')), take()));
    await assertSucceeds(setDoc(doc(alice, path(ALICE, 't1')), take({ rev: 1_763_200_300_000, marks: [], mistakes: 0, accuracy: 1 })));
    await assertSucceeds(getDoc(doc(alice, path(ALICE, 't1'))));
    await assertSucceeds(getDocs(query(collection(alice, `users/${ALICE}/reciteTakes`), where('updatedAt', '>', new Date(0)))));
  });

  it('a take without a recording or the checker’s id, a forgotten one, and a word cleared by hand', async () => {
    const alice = env.authenticatedContext(ALICE).firestore();
    await assertSucceeds(setDoc(doc(alice, path(ALICE, 't2')), take({ take: null, recordingId: null, level: 'strict', hidden: true })));
    await assertSucceeds(setDoc(doc(alice, path(ALICE, 't2')), take({ deleted: true })));
    await assertSucceeds(setDoc(doc(alice, path(ALICE, 'c1')), clear()));
    await assertSucceeds(deleteDoc(doc(alice, path(ALICE, 'c1'))));
  });

  it('a take from the Qur’an’s first word (word 0, Al-Fatihah’s بِسْمِ), and Clear now on it, are kept [RMEM-1]', async () => {
    const alice = env.authenticatedContext(ALICE).firestore();
    // Words are numbered from 0 (src/lib/recite/quranWords.ts). Until Dec 7 2026 the rules wanted 1 or more, and refused both.
    await assertSucceeds(setDoc(doc(alice, path(ALICE, 'f1')), take({ from: 0, to: 6, marks: [] })));
    await assertSucceeds(setDoc(doc(alice, path(ALICE, 'f2')), clear({ w: 0 })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'f3')), take({ from: -1, to: 6, marks: [] })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'f4')), clear({ w: -1 })));
  });

  it('a take kept without its final answer says so (unfinished: true), and only as true', async () => {
    const alice = env.authenticatedContext(ALICE).firestore();
    await assertSucceeds(setDoc(doc(alice, path(ALICE, 't3')), take({ unfinished: true })));
    // Its final answer came after all: written again without it.
    await assertSucceeds(setDoc(doc(alice, path(ALICE, 't3')), take({ rev: 1_763_200_300_000 })));
    await assertFails(setDoc(doc(alice, path(ALICE, 't4')), take({ unfinished: false })));
    await assertFails(setDoc(doc(alice, path(ALICE, 't4')), take({ unfinished: 'yes' })));
  });

  it('a take says where it ran and why, from the closed lists (ONDEV-4)', async () => {
    const alice = env.authenticatedContext(ALICE).firestore();
    await assertSucceeds(setDoc(doc(alice, path(ALICE, 'p1')), take({ ranOn: 'phone' })));
    await assertSucceeds(setDoc(doc(alice, path(ALICE, 'p2')), take({ ranOn: 'server', ranWhy: 'no-pack' })));
    for (const why of ['forced', 'pin', 'config', 'self-check', 'lacks', 'slow', 'no-speed', 'demoted', 'refused', 'replay']) {
      await assertSucceeds(setDoc(doc(alice, path(ALICE, `w-${why}`)), take({ ranOn: 'server', ranWhy: why })));
    }
    await assertFails(setDoc(doc(alice, path(ALICE, 'p3')), take({ ranOn: 'mars' })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'p3')), take({ ranOn: true })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'p3')), take({ ranOn: 'server', ranWhy: 'because' })));
  });

  it('a recitation longer than the checker’s cap keeps its takes (links: 2 to 20), and nothing else in their place', async () => {
    const alice = env.authenticatedContext(ALICE).firestore();
    const links = [
      { take: 'take-a', from: 48707 },
      { take: 'take-b', from: 49310 },
      { take: null, from: 49902 },
    ];
    await assertSucceeds(setDoc(doc(alice, path(ALICE, 't5')), take({ links })));
    await assertFails(setDoc(doc(alice, path(ALICE, 't6')), take({ links: [links[0]] })));
    await assertFails(setDoc(doc(alice, path(ALICE, 't6')), take({ links: Array.from({ length: 21 }, (_, i) => ({ take: `t${i}`, from: 48707 + i })) })));
    await assertFails(setDoc(doc(alice, path(ALICE, 't6')), take({ links: 'take-a,take-b' })));
  });

  it('a spot test keeps its length and whether it finished (RECITE-8), and nothing else in that field', async () => {
    const alice = env.authenticatedContext(ALICE).firestore();
    await assertSucceeds(setDoc(doc(alice, path(ALICE, 'st1')), take({ spotTest: { pages: 1, finished: true } })));
    await assertSucceeds(setDoc(doc(alice, path(ALICE, 'st2')), take({ spotTest: { pages: 0.5, finished: false } })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'st3')), take({ spotTest: { pages: 0, finished: true } })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'st3')), take({ spotTest: { pages: 31, finished: true } })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'st3')), take({ spotTest: { pages: '1', finished: true } })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'st3')), take({ spotTest: { pages: 1 } })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'st3')), take({ spotTest: { pages: 1, finished: 'yes' } })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'st3')), take({ spotTest: { pages: 1, finished: true, extra: 1 } })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'st3')), take({ spotTest: true })));
  });

  it('a take keeps Majd’s answers on the checker (RECITE-39): marks right or wrong, words missed, and nothing else in that field', async () => {
    const alice = env.authenticatedContext(ALICE).firestore();
    const right = { id: mark.id, v: 'right', at: 1_763_200_300_000 };
    const missed = { w: 31450, kind: 'harakat', at: 1_763_200_310_000 };
    await assertSucceeds(setDoc(doc(alice, path(ALICE, 'tr1')), take({ truth: { marks: [right], missed: [] } })));
    await assertSucceeds(setDoc(doc(alice, path(ALICE, 'tr2')), take({ truth: { marks: [], missed: [missed] } })));
    // Written again with more answers, as the outbox sends it whole.
    await assertSucceeds(setDoc(doc(alice, path(ALICE, 'tr1')), take({ rev: 1_763_200_400_000, truth: { marks: [right], missed: [missed] } })));
    await assertSucceeds(setDoc(doc(alice, path(ALICE, 'tr3')), take({ truth: { marks: Array.from({ length: 500 }, (_, i) => ({ ...right, id: `m${i}` })), missed: [] } })));
    // Nothing answered is no field at all; too many, a field it doesn't know, or not a map: refused.
    await assertFails(setDoc(doc(alice, path(ALICE, 'tr4')), take({ truth: { marks: [], missed: [] } })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'tr4')), take({ truth: { marks: Array.from({ length: 501 }, (_, i) => ({ ...right, id: `m${i}` })), missed: [] } })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'tr4')), take({ truth: { marks: [], missed: Array.from({ length: 301 }, (_, i) => ({ ...missed, w: i + 1 })) } })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'tr4')), take({ truth: { marks: [right], missed: [], note: 'x' } })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'tr4')), take({ truth: { marks: [right] } })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'tr4')), take({ truth: { marks: 'right', missed: [] } })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'tr4')), take({ truth: [right] })));
    // Nobody else answers on Alice's takes.
    const bob = env.authenticatedContext(BOB).firestore();
    await assertFails(setDoc(doc(bob, path(ALICE, 'tr5')), take({ truth: { marks: [right], missed: [] } })));
  });

  it('a take keeps what the reciter saw in its first seconds (RECITE-50): whole milliseconds, those five moments only', async () => {
    const alice = env.authenticatedContext(ALICE).firestore();
    await assertSucceeds(setDoc(doc(alice, path(ALICE, 'sa1')), take({ starts: { mic: 180, listening: 420, cursor: 2900, word: 3400, locked: 3100 } })));
    // Only the moments that came; a take found late keeps its first ones.
    await assertSucceeds(setDoc(doc(alice, path(ALICE, 'sa2')), take({ starts: { mic: 0, listening: 900000 } })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'sa3')), take({ starts: {} })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'sa3')), take({ starts: { mic: -1 } })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'sa3')), take({ starts: { mic: 900001 } })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'sa3')), take({ starts: { mic: 1.5 } })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'sa3')), take({ starts: { mic: '180' } })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'sa3')), take({ starts: { mic: 180, words: ['بِسْمِ'] } })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'sa3')), take({ starts: [180] })));
    const bob = env.authenticatedContext(BOB).firestore();
    await assertFails(setDoc(doc(bob, path(ALICE, 'sa4')), take({ starts: { mic: 180 } })));
  });

  it('a take keeps how well the screen kept up (RECITE-50): whole numbers in range, those six only', async () => {
    const alice = env.authenticatedContext(ALICE).firestore();
    await assertSucceeds(setDoc(doc(alice, path(ALICE, 'sc1')), take({ screen: { applyAvg: 140, applyMax: 1900, stallMax: 620, stalls: 7, events: 1090, lagMax: 310 } })));
    await assertSucceeds(setDoc(doc(alice, path(ALICE, 'sc2')), take({ starts: { mic: 180 }, screen: { events: 0, applyMax: 3600000 } })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'sc3')), take({ screen: {} })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'sc3')), take({ screen: { applyMax: -1 } })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'sc3')), take({ screen: { applyMax: 3600001 } })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'sc3')), take({ screen: { applyAvg: 140.5 } })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'sc3')), take({ screen: { applyAvg: '140' } })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'sc3')), take({ screen: { events: 9, words: ['بِسْمِ'] } })));
    await assertFails(setDoc(doc(alice, path(ALICE, 'sc3')), take({ screen: [140] })));
    const bob = env.authenticatedContext(BOB).firestore();
    await assertFails(setDoc(doc(bob, path(ALICE, 'sc4')), take({ screen: { events: 9 } })));
  });

  it('a take keeps the words peeked (1 to 300) and the marks called Not a mistake (1 to 100), for its summary later', async () => {
    const alice = env.authenticatedContext(ALICE).firestore();
    const removed = [{ ...mark, id: '31450:harakat:fatha', w: 31450, kind: 'harakat' }];
    await assertSucceeds(setDoc(doc(alice, path(ALICE, 't7')), take({ peeked: [31420, 31421], removed })));
    // Neither is needed: a take kept before them, or with nothing peeked or removed, is as it was.
    await assertSucceeds(setDoc(doc(alice, path(ALICE, 't8')), take()));
    await assertFails(setDoc(doc(alice, path(ALICE, 't9')), take({ peeked: [] })));
    await assertFails(setDoc(doc(alice, path(ALICE, 't9')), take({ peeked: Array.from({ length: 301 }, (_, i) => 31000 + i) })));
    await assertFails(setDoc(doc(alice, path(ALICE, 't9')), take({ peeked: '31420' })));
    await assertFails(setDoc(doc(alice, path(ALICE, 't9')), take({ removed: [] })));
    await assertFails(setDoc(doc(alice, path(ALICE, 't9')), take({ removed: Array.from({ length: 101 }, (_, i) => ({ ...mark, id: `m${i}` })) })));
    await assertFails(setDoc(doc(alice, path(ALICE, 't9')), take({ removed: mark })));
  });

  it('nobody else reads or writes them, signed in or not', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), path(ALICE, 't1')), { ...take(), updatedAt: new Date() });
    });
    for (const other of [env.authenticatedContext(BOB).firestore(), env.unauthenticatedContext().firestore()]) {
      await assertFails(getDoc(doc(other, path(ALICE, 't1'))));
      await assertFails(setDoc(doc(other, path(ALICE, 't3')), take()));
      await assertFails(deleteDoc(doc(other, path(ALICE, 't1'))));
    }
  });

  it('refuses a record that isn’t one: the client’s own time, a field it doesn’t know, a bad level or range', async () => {
    const alice = env.authenticatedContext(ALICE).firestore();
    const bad: Array<Record<string, unknown>> = [
      take({ updatedAt: new Date() }),
      take({ audio: 'base64…' }),
      take({ level: 'expert' }),
      take({ from: 200, to: 100 }),
      take({ accuracy: 1.5 }),
      take({ marks: Array.from({ length: 401 }, () => mark) }),
      take({ v: 2 }),
      take({ day: '15 Nov' }),
      take({ kind: 'note' }),
      clear({ group: 'colour' }),
      clear({ marks: [] }),
    ];
    for (const d of bad) await assertFails(setDoc(doc(alice, path(ALICE, 'bad')), d));
    const missing = take();
    delete missing.marks;
    await assertFails(setDoc(doc(alice, path(ALICE, 'bad')), missing));
  });
});
