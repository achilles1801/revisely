// What the phone keeps of an account with AsyncStorage, after it signs out and after it is deleted: what harness/accountKeys says, and
// nothing else by its id (BEHAVIOUR.md ACT-36, ACCOUNT-1). Activity's copy stayed until Dec 1 2026, the daily log's words in it.

import { withAuthRetry } from '../harness/authRetry';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { ACCOUNT_KEYS } from '../harness/accountKeys';
import { markPreviewTester } from '../harness/admin';
import { type OpenApp, Phone } from '../harness/phone';
import { activityStack } from '../harness/screens';
import { setServerDoc } from '../harness/serverDocs';

const stored = (app: OpenApp) => {
  const mod = app.mods.require<any>('@react-native-async-storage/async-storage');
  return (mod.default ?? mod) as { getAllKeys(): Promise<string[]>; getItem(k: string): Promise<string | null>; setItem(k: string, v: string): Promise<void> };
};
const ACTIVITY = (uid: string) => ACCOUNT_KEYS.filter((k) => k.file === 'src/lib/activityKept.ts').map((k) => k.key(uid));
const left = async (app: OpenApp, keys: string[]) => {
  const there = await Promise.all(keys.map((k) => stored(app).getItem(k)));
  return keys.filter((_, i) => there[i] != null);
};

/** An account with Activity open, so its copy is on the phone. */
async function reader(): Promise<{ phone: Phone; app: OpenApp; uid: string }> {
  setZone(ZONES.chicago);
  setNow('2026-11-30 18:00');
  const phone = new Phone('phone');
  const first = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const { uid } = first;
  await first.untilSynced();
  await first.close();
  await markPreviewTester(uid);
  await setServerDoc(`users/${uid}/journal/2026-11-29/entries/old`, { id: 'old', uid, day: '2026-11-29', at: Date.parse('2026-11-29T20:00:00-06:00'), kind: 'note', text: 'the old data', minutes: null, tag: null });
  const app = await phone.open(activityStack);
  await app.untilLoaded();
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  await openActivity(app);
  for (let i = 0; i < 60 && (await left(app, ACTIVITY(uid))).length < 4; i++) await app.idle(250);
  return { phone, app, uid };
}
async function openActivity(app: OpenApp): Promise<void> {
  const nav = app.mods.require<{ navigation: { current: { navigate: (name: string) => void } | null } }>('./navRef');
  await app.act(async () => nav.navigation.current?.navigate('Activity'));
  await app.until(() => app.screen.queryByTestId('activity-v2') != null, 'Activity, filled', 45_000);
  await app.idle(1500);
}

it.each(['signed out', 'deleted'] as const)('[ACT-36] [ACCOUNT-1] the account is %s here: what the phone keeps of it is what the list says, and nothing else by its id', async (what) => {
  const { app, uid } = await reader();
  expect((await left(app, ACTIVITY(uid))).length).toBeGreaterThanOrEqual(4);
  // Everything the app can keep of an account, whatever this one has done. The outbox's own is the app's to write.
  const planted = ACCOUNT_KEYS.filter((k) => !/outbox:/.test(k.key(uid)));
  for (const k of planted) if ((await stored(app).getItem(k.key(uid))) == null) await stored(app).setItem(k.key(uid), '{"planted":true}');
  if (what === 'signed out') await app.act(() => (app.auth.signOutUser as () => Promise<void>)());
  else await app.act(() => withAuthRetry(() => (app.auth.deleteAccount as () => Promise<void>)()));
  await app.until(() => app.auth.firebaseUser == null, 'the phone to be signed out');
  await app.idle(300);
  const then = (k: (typeof ACCOUNT_KEYS)[number]) => (what === 'signed out' ? k.signOut : k.deletion);
  const stays = await left(app, planted.map((k) => k.key(uid)));
  expect(planted.filter((k) => (stays.includes(k.key(uid)) ? 'stays' : 'goes') !== then(k)).map((k) => `${k.key(uid)} ${then(k)}, it says`)).toEqual([]);
  // Nothing else has the account in its name.
  const listed = new Set(ACCOUNT_KEYS.map((k) => k.key(uid)));
  expect((await stored(app).getAllKeys()).filter((k) => k.includes(uid) && !listed.has(k))).toEqual([]);
  await app.close();
});

it.each(['reset', 'scenario'] as const)('[ACT-36] [RESET-2] the account’s data is replaced here (%s): Activity’s copy of the old goes, and an answer on the way doesn’t bring it back', async (what) => {
  const { app, uid } = await reader();
  expect((await left(app, ACTIVITY(uid))).length).toBeGreaterThanOrEqual(4);
  const journal = () => stored(app).getItem(`@revisely_activity_kept:v1:${uid}:journal`);
  expect(await journal()).toContain('the old data');
  // A read of the old data that ends after: the daily log's, asked for now.
  const service = app.mods.require<{ getJournalEntries: (...a: unknown[]) => Promise<unknown> }>('src/services/firestoreService');
  const real = service.getJournalEntries;
  const waiting: (() => void)[] = [];
  service.getJournalEntries = async (...a) => {
    const read = await real(...a);
    return new Promise((yes) => waiting.push(() => yes(read)));
  };
  const nav = app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
  await app.act(async () => nav.current.goBack());
  await app.act(async () => nav.current.navigate('Activity'));
  await app.until(() => waiting.length > 0, 'Activity reading');
  service.getJournalEntries = real;
  await app.act(async () => {
    if (what === 'reset') await withAuthRetry(() => app.mods.require<typeof import('../../../src/lib/testerReset')>('src/lib/testerReset').resetMyData());
    else await withAuthRetry(() => app.mods.require<typeof import('../../../src/lib/testScenarios')>('src/lib/testScenarios').loadTestScenario('beginner', app.app.user));
  });
  await app.act(async () => waiting.forEach((go) => go()));
  await app.idle(300);
  expect((await journal()) ?? '').not.toContain('the old data');
  await app.close();
});

it('[ACT-36] the account’s data was reset on another phone: Activity’s copy here goes as the app learns of it', async () => {
  const { phone, app, uid } = await reader();
  await app.close();
  const key = `@revisely_activity_kept:v1:${uid}:journal`;
  phone.storage.set(key, JSON.stringify([{ date: '2026-11-29', entries: [{ id: 'old', at: 1, kind: 'note', text: 'the old data', minutes: null }] }]));
  // Reset from another phone.
  const other = await new Phone('other').open();
  await other.signIn(phone.email!);
  await other.act(async () => {
    await withAuthRetry(() => other.mods.require<typeof import('../../../src/lib/testerReset')>('src/lib/testerReset').resetMyData());
  });
  await other.close();
  const again = await phone.open();
  await again.until(() => !again.app.onboardingComplete && again.auth.firebaseUser?.uid === uid, 'the reset to be known here', 45_000);
  await again.idle(500);
  expect((await stored(again).getItem(key)) ?? '').not.toContain('the old data');
  await again.close();
});
