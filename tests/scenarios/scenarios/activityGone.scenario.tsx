// Activity's reads that end after their screen is gone (BEHAVIOUR.md ACT-36). The list fills from the phone's copy, so a screen can
// be left, and its account signed out, while the server's answer is still on the way. The hook then asked who was signed in: nobody
// (the app was closed: allActivityNotes went red for it, Dec 1 2026), or the next account, whose copy the first one's readings were
// put in.

import type { ReactElement } from 'react';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { type Booted, type OpenApp, PASSWORD, Phone } from '../harness/phone';
import { readerStack } from '../harness/screens';
import { setServerDoc, timestamp } from '../harness/serverDocs';

const DAY = '2026-11-30';
type Read = (...args: unknown[]) => Promise<unknown>;
type Service = { getJournalEntries: Read; getActivityItemsBetween: Read };

const rootNavigator = (mods: Booted): ReactElement => mods.React.createElement(mods.require<any>('src/navigation/RootNavigator').RootNavigator);
const copyOf = async (app: OpenApp, uid: string, part: string): Promise<string | null> => {
  const mod = app.mods.require<any>('@react-native-async-storage/async-storage');
  return (mod.default ?? mod).getItem(`@revisely_activity_kept:v1:${uid}:${part}`);
};

/** The daily log's read and the items', on the way until they are let go: the log's is refused, the items' answer is the account's that asked. */
function held(app: OpenApp): { asked: (what: 'log' | 'items') => number; answer: (uid: string) => void } {
  const service = app.mods.require<Service>('src/services/firestoreService');
  const asked = { log: 0, items: 0 };
  const waiting: { uid: string; go: () => void }[] = [];
  const asks = <T,>(answer: (yes: (v: T) => void, no: (err: Error) => void, uid: string) => void) => () => {
    const uid = app.auth.firebaseUser!.uid;
    return new Promise<T>((yes, no) => waiting.push({ uid, go: () => answer(yes, no, uid) }));
  };
  const log = asks((_, no) => no(new Error('the read was refused')));
  service.getJournalEntries = () => {
    asked.log++;
    return log();
  };
  const items = asks((yes, _, uid) => yes({ revisions: [], memorized: [], reads: [{ id: `read-by-${uid}`, day: DAY }] }));
  service.getActivityItemsBetween = () => {
    asked.items++;
    return items();
  };
  return { asked: (what) => asked[what], answer: (uid) => waiting.filter((w) => w.uid === uid).forEach((w) => w.go()) };
}

/** An account with a timed reading on the server, by that id. */
async function reader(phone: Phone, id: string): Promise<{ uid: string; email: string }> {
  const app = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const { uid } = app;
  await setServerDoc(`users/${uid}/readingSessions/${id}`, {
    date: DAY,
    startedAt: timestamp(`${DAY}T15:00:00Z`),
    endedAt: timestamp(`${DAY}T15:20:00Z`),
    durationSeconds: 1200,
    mode: 'stopwatch',
    targetSeconds: null,
    pages: [7],
    pagesVisited: [7],
  });
  await app.close();
  return { uid, email: phone.email! };
}

it('[ACT-36] a read that ends after another account has signed in is never put in that account’s copy', async () => {
  setZone(ZONES.chicago);
  setNow(`${DAY} 18:00`);
  const next = new Phone('next');
  const other = await reader(next, 'theirs');
  const phone = new Phone('phone');
  const first = await reader(phone, 'mine');

  const app = await phone.open(rootNavigator);
  await app.untilLoaded();
  const press = (tab: string) => app.act(async () => app.mods.rtl.fireEvent.press(app.screen.getByTestId(tab)));
  await press('tab-ActivityTab');
  await app.until(() => app.screen.queryByTestId('activity-v2') != null, 'Activity, filled', 45_000);
  // Back on it: it reads again.
  await press('tab-Home');
  const log = held(app);
  await press('tab-ActivityTab');
  await app.until(() => log.asked('log') > 0 && log.asked('items') > 0, 'Activity reading again');
  // The readings are in; the daily log and the items aren't. Signed out, and the other account in.
  await app.idle(1500);
  await app.act(() => (app.auth.signOutUser as () => Promise<void>)());
  await app.until(() => app.auth.firebaseUser == null, 'signed out');
  await app.act(() => app.auth.signIn(other.email, PASSWORD));
  await app.until(() => app.auth.firebaseUser?.uid === other.uid, 'the other account');
  await app.act(async () => log.answer(first.uid));
  await app.idle(300);
  expect(first.uid).not.toBe(other.uid);
  expect((await copyOf(app, other.uid, 'readings')) ?? '').not.toContain('"mine"');
  expect((await copyOf(app, other.uid, 'items')) ?? '').not.toContain(`read-by-${first.uid}`);
  await app.close();
});

it('[ACT-36] a read that ends after the app is closed does nothing', async () => {
  setZone(ZONES.chicago);
  setNow(`${DAY} 18:00`);
  const phone = new Phone('phone');
  const { uid } = await reader(phone, 'mine');
  const app = await phone.open(readerStack);
  await app.untilLoaded();
  const log = held(app);
  const nav = app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
  await app.act(async () => nav.current.navigate('ActivityAll'));
  await app.until(() => log.asked('log') > 0, 'All activity reading');
  const warned: unknown[][] = [];
  const { logger } = app.mods.require<{ logger: { warn: (...a: unknown[]) => void } }>('src/lib/logger');
  await app.close();
  logger.warn = (...a) => warned.push(a);
  log.answer(uid);
  await new Promise((r) => setTimeout(r, 200));
  expect(warned).toEqual([]);
});
