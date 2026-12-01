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
  const mine = [`@revisely_help:v1:${A}`, `activity.sunCut:${A}`, `recordingBackup.noticeShown.${A}`, `@revisely_outbox_damaged:v1:${A}:1`];
  const others = [`@revisely_help:v1:${A}b`, `@revisely_help:v1:${'b'.repeat(28)}`, '@revisely_accent'];
  await AsyncStorage.multiSet([...mine, ...others].map((k) => [k, '1'] as [string, string]));
  await sweepKeys(A);
  expect([...(await AsyncStorage.getAllKeys())].sort()).toEqual([...others].sort());
});

it.each([['signed out', forgetAtSignOut], ['deleted', forgetEverything], ['reset', forgetWhatTheyDid]] as const)(
  '%s: a phone that can’t remove things never throws',
  async (_, f) => {
    const { removeItem, getItem, getAllKeys } = AsyncStorage;
    const full = () => Promise.reject(new Error('full'));
    Object.assign(AsyncStorage, { removeItem: full, getItem: full, getAllKeys: full });
    try {
      await expect(f(A)).resolves.toBeUndefined();
    } finally {
      Object.assign(AsyncStorage, { removeItem, getItem, getAllKeys });
    }
  },
);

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
  await AsyncStorage.setItem(`@revisely_recite_memory:v1:${A}`, JSON.stringify({ records: { old: { id: 'old', kind: 'take', rev: 1 } }, pulledAt: 0, resetMark: null }));
  const load = loadMemory(A);
  const gone = forgetWhatTheyDid(A);
  await Promise.all([load, gone]);
  expect(memoryRecords(A)).toEqual([]);
  // By its own area: a reset sweeps nothing.
  expect(await AsyncStorage.getItem(`@revisely_recite_memory:v1:${A}`)).toBeNull();
});
