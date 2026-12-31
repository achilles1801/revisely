// A day's Revised items, a few to a commit (ACCOUNT-9): the rules look at the account's document for each new one, and a
// request may look 10 times. And every place that makes documents together, so that a new one is looked at first.
import { execFileSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';

type Doc = { id: string; source?: string; pages?: number[] };
const mockStore = new Map<string, Doc>();
const mockCommits: { set: string[]; deleted: string[] }[] = [];
let mockFailAt: number | null = null;

jest.mock('firebase/firestore', () => {
  const ref = (...parts: unknown[]) => ({ path: parts.filter((p) => typeof p === 'string').join('/') });
  return {
    doc: (parent: { path?: string }, ...rest: string[]) => ({
      path: [parent.path, ...rest].filter(Boolean).join('/'),
      id: rest[rest.length - 1],
    }),
    collection: (_db: unknown, ...parts: string[]) => ref(...parts),
    query: (c: unknown) => c,
    where: jest.fn(),
    getDocs: jest.fn(async () => ({
      docs: [...mockStore.values()].map((d) => ({ id: d.id, ref: { id: d.id }, data: () => d })),
    })),
    writeBatch: jest.fn(() => {
      const set: Doc[] = [];
      const deleted: string[] = [];
      return {
        set: (r: { id: string }, data: Doc) => set.push({ ...data, id: r.id }),
        delete: (r: { id: string }) => deleted.push(r.id),
        commit: async () => {
          if (mockFailAt !== null && mockCommits.length === mockFailAt) throw new Error('unavailable');
          mockCommits.push({ set: set.map((d) => d.id), deleted });
          for (const d of set) mockStore.set(d.id, d);
          for (const id of deleted) mockStore.delete(id);
        },
      };
    }),
    Timestamp: { now: () => ({ toMillis: () => 0 }) },
    onSnapshot: jest.fn(),
  };
});
jest.mock('../../lib/firebase', () => ({ db: {}, auth: { currentUser: { uid: 'u1' } } }));
jest.mock('../../lib/logger', () => ({
  logger: { warn: jest.fn(), error: jest.fn(), info: jest.fn(), log: jest.fn() },
}));

import type { RevisionItem } from '../../lib/revisionItems';
import { replaceRevisionItems, REVISION_ITEMS_A_COMMIT } from '../firestoreService';

const items = (n: number, pages = 1) =>
  Array.from(
    { length: n },
    (_, i) => ({ id: `i${String(i).padStart(2, '0')}`, source: 'session', pages: [pages] }) as RevisionItem,
  );
const ids = (n: number) => items(n).map((i) => i.id);
const stored = () => [...mockStore.values()].sort((a, b) => (a.id < b.id ? -1 : 1));

beforeEach(() => {
  mockStore.clear();
  mockCommits.length = 0;
  mockFailAt = null;
});

it('[ACCOUNT-9] 25 all land, at most 8 new in a commit: fewer than the 10 a request may look at', async () => {
  await replaceRevisionItems('d', items(25), 'u1');
  expect(stored().map((d) => d.id)).toEqual(ids(25));
  expect(mockCommits.map((c) => c.set.length)).toEqual([8, 8, 8, 1]);
  expect(REVISION_ITEMS_A_COMMIT).toBeLessThanOrEqual(9);
});

it.each([
  [0, [0]],
  [1, [1]],
  [8, [8]],
  [9, [8, 1]],
  [16, [8, 8]],
])('%i items: commits of %j, none empty but the one that only deletes', async (n, sizes) => {
  mockStore.set('gone', { id: 'gone', source: 'session' });
  await replaceRevisionItems('d', items(n), 'u1');
  expect(mockCommits.map((c) => c.set.length)).toEqual(sizes);
  expect(stored().map((d) => d.id)).toEqual(ids(n));
});

it('what is dropped goes in the last commit, and what was added by hand stays', async () => {
  for (const id of ['old1', 'old2']) mockStore.set(id, { id, source: 'session' });
  mockStore.set('mine', { id: 'mine', source: 'manual' });
  await replaceRevisionItems('d', items(10), 'u1');
  expect(mockCommits.map((c) => c.deleted)).toEqual([[], ['old1', 'old2']]);
  expect(stored().map((d) => d.id)).toEqual([...ids(10), 'mine']);
});

it('stopped after the first commit it has only added; asked again it ends the same, and once more changes nothing', async () => {
  mockStore.set('old', { id: 'old', source: 'session', pages: [9] });
  mockFailAt = 1;
  await expect(replaceRevisionItems('d', items(25), 'u1')).rejects.toThrow('unavailable');
  expect(stored().map((d) => d.id)).toEqual([...ids(8), 'old']);
  mockFailAt = null;
  await replaceRevisionItems('d', items(25), 'u1');
  const whole = stored();
  expect(whole).toEqual(items(25));
  await replaceRevisionItems('d', items(25), 'u1');
  expect(stored()).toEqual(whole);
});

it('every place that makes documents together is known: none makes 10 new ones under an account in one commit, but the pages', () => {
  const source = readFileSync(join(__dirname, '../firestoreService.ts'), 'utf8');
  // Nowhere else in the app.
  const elsewhere = execFileSync(
    'git',
    ['grep', '-lE', 'writeBatch\\(|runTransaction\\(', '--', 'src', ':!*__tests__*'],
    { encoding: 'utf8', cwd: join(__dirname, '../../..') },
  );
  expect(elsewhere.trim().split('\n')).toEqual(['src/services/firestoreService.ts']);
  const together = source
    .split(/\n(?=(?:export )?(?:async )?function )/)
    .filter((f) => /writeBatch\(db\)|runTransaction\(db/.test(f))
    .map((f) => /function (\w+)/.exec(f)![1])
    .sort();
  // A new one: how many new documents can one commit of it make? Ten or more, and it goes a few at a time, as above.
  expect(together).toEqual(
    [
      'addMemorizationPages', // one item
      'applyJournalNote', // a day's block, its first note, the note
      'applyPageUpdates', // updates
      'batchUpdatePages', // updates
      'changeUserOnServer', // an update of the user's own document
      'createMissingPages', // pages: no look (firestore.rules)
      'deleteJournalEntry', // deletes
      'deleteLiveRecordingDoc', // a delete
      'editMemorizationItem', // one item
      'initializeAllPages', // pages: no look
      'mergeSessionOnServer', // one session
      'putRecordingDoc', // one record
      'replaceRevisionItems', // a few at a time
      'tombstoneRecordingDoc', // one record
    ].sort(),
  );
});
