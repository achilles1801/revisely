// Read's Recent (ACCOUNT-10): each account's own, and what becomes of the one list there was for everyone.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { setCurrentAccount } from '../offline/queue';
import { accountsSeen, appendReadingHistory, forgetReadingHistory, getRecentReadingPages } from '../readingHistory';

const A = 'a'.repeat(28);
const B = 'b'.repeat(28);
const OLD = '@revisely_reading_history';
const old = JSON.stringify([{ pageNumber: 50, lastReadAt: '2026-11-01T10:00:00.000Z' }]);
const pages = async () => (await getRecentReadingPages()).map((e) => e.pageNumber);
beforeEach(() => AsyncStorage.clear());
afterEach(() => setCurrentAccount(null));

it('is each account’s own, newest first, and nothing with nobody signed in', async () => {
  setCurrentAccount(A);
  await appendReadingHistory(1);
  await appendReadingHistory(2);
  await appendReadingHistory(1);
  expect(await pages()).toEqual([1, 2]);
  setCurrentAccount(B);
  expect(await pages()).toEqual([]);
  setCurrentAccount(null);
  await appendReadingHistory(9);
  expect(await pages()).toEqual([]);
  expect([...(await AsyncStorage.getAllKeys())].sort()).toEqual([`${OLD}:v1:${A}`]);
});

it('the old list is taken over by the only account the phone has kept anything for', async () => {
  await AsyncStorage.multiSet([[OLD, old], [`@revisely_account:v1:${A}:user`, '{}'], [`activity.sunCut:${A}`, 'juz']]);
  setCurrentAccount(A);
  await appendReadingHistory(3);
  expect(await pages()).toEqual([3, 50]);
  expect(await AsyncStorage.getItem(OLD)).toBeNull();
});

it.each([
  ['another account has been here', [`@revisely_help:v1:${A}`, `@revisely_help:v1:${B}`]],
  ['only another account has', [`recordingBackup.noticeShown.${B}`]],
  ['nothing says whose phone it is', []],
])('the old list is dropped and shown to nobody when %s', async (_, keys) => {
  await AsyncStorage.multiSet([[OLD, old], ...keys.map((k) => [k, '1'] as [string, string])]);
  setCurrentAccount(A);
  expect(await pages()).toEqual([]);
  expect(await AsyncStorage.getItem(OLD)).toBeNull();
});

it('a page read while it is forgotten doesn’t put the list back', async () => {
  setCurrentAccount(A);
  await appendReadingHistory(1);
  const adding = appendReadingHistory(2);
  await forgetReadingHistory(A);
  await adding;
  expect(await AsyncStorage.getAllKeys()).toEqual([]);
});

it('the accounts a phone has seen are the parts of its keys that are an account’s id', () => {
  expect([...accountsSeen(['@revisely_accent', `x:v1:${A}:user`, `recordingBackup.noticeShown.${B}`, 'firebase:authUser:AIza:[DEFAULT]'])]).toEqual([A, B]);
});
