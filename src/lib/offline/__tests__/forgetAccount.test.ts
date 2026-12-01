// What goes with an account (ACCOUNT-10): each area whatever becomes of the others, and nothing written back by an answer on its way.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as firestoreService from '../../../services/firestoreService';
import { getTotalAppUsageSeconds } from '../../appUsage';
import { setCurrentAccount } from '../queue';
import { keepMemorizedToday } from '../../memorizing/todayKept';
import { loadMemory, memoryRecords, pullMemory, resetMemoryForTests } from '../../reciteMemory/store';
import * as remote from '../../reciteMemory/remote';
import { forgetAtSignOut, forgetEverything, forgetWhatTheyDid, sweepKeys } from '../forgetAccount';
import { stayOf } from '../stay';

jest.mock('../../../services/firestoreService');
jest.mock('../../reciteMemory/remote', () => ({ pullMemoryRecords: jest.fn() }));
jest.mock('../../googleAuth', () => ({}));
// No disk here: the photo's folder is its own test's (photoOnPhone.test).
jest.mock('../../photoOnPhone', () => ({ forgetPhoto: () => Promise.resolve() }));
const A = 'a'.repeat(28);
beforeEach(() => AsyncStorage.clear());
afterEach(() => jest.restoreAllMocks());

it('every key with the account’s id as a part of its name goes, and no one else’s', async () => {
  const mine = [
    `@revisely_help:v1:${A}`,
    `activity.sunCut:${A}`,
    `recordingBackup.noticeShown.${A}`,
    `@revisely_outbox_damaged:v1:${A}:1`,
  ];
  const others = [`@revisely_help:v1:${A}b`, `@revisely_help:v1:${'b'.repeat(28)}`, '@revisely_accent'];
  await AsyncStorage.multiSet([...mine, ...others].map((k) => [k, '1'] as [string, string]));
  await sweepKeys(A);
  expect([...(await AsyncStorage.getAllKeys())].sort()).toEqual([...others].sort());
});

it.each([
  ['signed out', forgetAtSignOut],
  ['deleted', forgetEverything],
  ['reset', forgetWhatTheyDid],
] as const)('%s: a phone that can’t remove things never throws', async (_, f) => {
  const { removeItem, getItem, getAllKeys } = AsyncStorage;
  const full = () => Promise.reject(new Error('full'));
  Object.assign(AsyncStorage, { removeItem: full, getItem: full, getAllKeys: full });
  try {
    await expect(f(A)).resolves.toBeUndefined();
  } finally {
    Object.assign(AsyncStorage, { removeItem, getItem, getAllKeys });
  }
});

it('today’s memorized, read before and answered after, is not kept; read after, it is', async () => {
  const stay = stayOf(A);
  await forgetAtSignOut(A);
  keepMemorizedToday(A, '2026-11-30', { items: [], sessions: [] }, stay);
  expect(await AsyncStorage.getItem('@revisely_memorized_today:v1')).toBeNull();
  keepMemorizedToday(A, '2026-11-30', { items: [], sessions: [] });
  expect(await AsyncStorage.getItem('@revisely_memorized_today:v1')).toContain(A);
});

it('the time in app, asked for before and answered after, is not kept', async () => {
  let answer: (n: number) => void = () => undefined;
  (firestoreService.getAppUsageSeconds as jest.Mock).mockReturnValue(new Promise((r) => (answer = r)));
  setCurrentAccount(A);
  const asked = getTotalAppUsageSeconds().catch(() => undefined);
  await new Promise((r) => setTimeout(r, 5));
  await forgetAtSignOut(A);
  answer(60);
  await asked;
  setCurrentAccount(null);
  expect(await AsyncStorage.getItem(`@revisely_usage_server_seconds:${A}`)).toBeNull();
});

it('takes: a read of the account and a read of the phone that end after keep nothing', async () => {
  resetMemoryForTests();
  let answer: (v: never) => void = () => undefined;
  (remote.pullMemoryRecords as jest.Mock).mockReturnValue(new Promise((r) => (answer = r)));
  await loadMemory(A);
  const pull = pullMemory(A, true);
  await new Promise((r) => setTimeout(r, 5));
  await forgetEverything(A);
  answer({ records: [{ id: 'old', kind: 'take', rev: 1 }], newest: 1 } as never);
  await pull;
  expect(memoryRecords(A)).toEqual([]);
  expect(await AsyncStorage.getItem(`@revisely_recite_memory:v1:${A}`)).toBeNull();
  // From the phone.
  await AsyncStorage.setItem(
    `@revisely_recite_memory:v1:${A}`,
    JSON.stringify({ records: { old: { id: 'old', kind: 'take', rev: 1 } }, pulledAt: 0, resetMark: null }),
  );
  const load = loadMemory(A);
  const gone = forgetWhatTheyDid(A);
  await Promise.all([load, gone]);
  expect(memoryRecords(A)).toEqual([]);
  // By its own area: a reset sweeps nothing.
  expect(await AsyncStorage.getItem(`@revisely_recite_memory:v1:${A}`)).toBeNull();
});

// A list under one name for every account is read as the app starts; forgotten before that, it is forgotten from what is there.
describe('forgotten before the phone’s copy has been read', () => {
  const B = 'b'.repeat(28);
  /** The store as it is while its first read is on the way; `land` lets it answer with what is kept. */
  function starting<T>(file: string, raw: string): { store: T; storage: typeof AsyncStorage; land: () => void } {
    let out!: { store: T; storage: typeof AsyncStorage; land: () => void };
    jest.isolateModules(() => {
      const mod = require('@react-native-async-storage/async-storage');
      const storage = (mod.default ?? mod) as typeof AsyncStorage;
      const real = storage.getItem;
      let land: () => void = () => undefined;
      storage.getItem = (() => new Promise((yes) => (land = () => yes(raw)))) as typeof storage.getItem;
      const store = require(file) as T;
      storage.getItem = real;
      out = { store, storage, land: () => land() };
    });
    return out;
  }

  it('the badge’s numbers: its goes, the other accounts’ stay', async () => {
    const raw = JSON.stringify({ [A]: 7, [B]: 9 });
    const { store, storage, land } = starting<{ forgetPagesRevised(uid: string): Promise<void> }>(
      '../../pagesRevised',
      raw,
    );
    await storage.setItem('@revisely_pages_revised:v1', raw);
    const gone = store.forgetPagesRevised(A);
    land();
    await gone;
    expect(JSON.parse((await storage.getItem('@revisely_pages_revised:v1'))!)).toEqual({ [B]: 9 });
  });

  it.each([
    [
      'today’s memorized',
      '../../memorizing/todayKept',
      'forgetMemorizedToday',
      '@revisely_memorized_today:v1',
      { day: '2026-11-30', items: [], sessions: [] },
    ],
    [
      'the streak',
      '../../memorizing/streakKept',
      'forgetStreak',
      '@revisely_memorizing_streak:v1',
      { before: null, longest: null },
    ],
    ['Al-Kahf', '../../kahfKnown', 'forgetKahf', '@revisely_kahf_known:v1', { friday: '2026-11-27', done: true }],
  ])('%s: gone from the phone and from memory', async (_, file, forget, key, rest) => {
    const raw = JSON.stringify({ uid: A, ...rest });
    const { store, storage, land } = starting<Record<string, (uid: string) => Promise<void>>>(file, raw);
    await storage.setItem(key, raw);
    let over = false;
    const gone = store[forget](A).then(() => (over = true));
    await new Promise((r) => setTimeout(r, 10));
    // It waits: what the first read brings would be in memory after.
    expect(over).toBe(false);
    land();
    await gone;
    expect(await storage.getItem(key)).toBeNull();
  });
});
