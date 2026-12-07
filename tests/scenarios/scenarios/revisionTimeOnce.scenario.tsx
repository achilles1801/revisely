// A revision's time counts each moment once (BEHAVIOUR.md SESS-11; Majd, Dec 5 2026: "id imagine it'd be additive so it'd just add up all
// the time spent from today's journal and it'd be mindful of duplicates"), and it is what its rows say, added up (ACT-64; Majd, Dec 7 2026:
// "i dont rly get how the 24min for today's revised is derived ... idk what numbers on there to add up to give me 24"): its timers'. A take's
// minutes are Recited's, and the day's time counts them once (dayFacts). The real session screen in Revisely Dev, the app's own timer,
// outbox and rules, against the emulators. A take is given to the revision as its record does when kept (useRememberTake, whose test
// covers that it does).

import type { ReactElement } from 'react';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { Home, flatText } from '../harness/screens';
import { getServerDoc } from '../harness/serverDocs';
import { Phone, type Booted, type OpenApp, ramadanIntroSeen, revoMomentSeen } from '../harness/phone';

jest.mock('../../../src/lib/variant', () => ({ ...jest.requireActual('../../../src/lib/variant'), isDevVariant: () => true }));
// The checker sleeps on Cloud Run; nothing here reaches it.
jest.mock('../../../src/lib/reciteCheck/service', () => ({ ...jest.requireActual('../../../src/lib/reciteCheck/service'), warmUpReciteCheck: jest.fn() }));

const DAY = '2026-12-05';

/** Home, the reader and the day, as Revisely Dev, with the note a stopwatch leaves when it stops by itself. */
function devStack(mods: Booted): ReactElement {
  const { React, require: req } = mods;
  req<{ default: { expoConfig: { extra: Record<string, unknown> } } }>('expo-constants').default.expoConfig.extra.variant = 'dev';
  const { NavigationContainer } = req<any>('@react-navigation/native');
  const { createNativeStackNavigator } = req<any>('@react-navigation/native-stack');
  const nav = req<{ navigation: { current: unknown } }>('./navRef');
  const { ReadingTimerProvider, useReadingTimer } = req<any>('src/context/ReadingTimerContext');
  const { TimerAwayNote } = req<any>('src/components/timer/TimerAwayNote');
  const Stack = createNativeStackNavigator();
  const h = React.createElement;
  const Elsewhere = () => null;
  const Timer = () => {
    (nav as any).timer = useReadingTimer();
    return null;
  };
  return h(
    ReadingTimerProvider,
    null,
    h(Timer),
    h(
      NavigationContainer,
      { ref: (r: unknown) => (nav.navigation.current = r) },
      h(
        Stack.Navigator,
        { screenOptions: { headerShown: false, animation: 'none' } },
        h(Stack.Screen, { name: 'Dashboard', component: req<any>('src/screens/main/DashboardScreen').default }),
        h(Stack.Screen, { name: 'QuranReader', component: req<any>('src/screens/read/QuranReaderScreen').default }),
        h(Stack.Screen, { name: 'ActivityDay', component: req<any>('src/screens/activity/ActivityDayScreen').default }),
        h(Stack.Screen, { name: 'ActiveRevision', component: req<any>('src/screens/revision/ActiveRevisionScreen').default }),
        ...['Settings', 'Activity', 'Memorization', 'PlanEdit', 'ActivityAll'].map((name) => h(Stack.Screen, { key: name, name, component: Elsewhere })),
      ),
    ),
    h(TimerAwayNote),
  );
}

// Home's top bar has a timer chip of its own, and the day a second Revised sheet (its +'s): the last one is the screen in front's.
const all = (app: OpenApp, testID: string) => app.screen.queryAllByTestId(testID, { includeHiddenElements: true });
const has = (app: OpenApp, testID: string) => all(app, testID).length > 0;
const text = (app: OpenApp, testID: string) => {
  const el = all(app, testID).at(-1);
  return el ? flatText(el) : null;
};
async function press(app: OpenApp, testID: string): Promise<void> {
  await app.until(() => has(app, testID), testID);
  await app.act(async () => void app.mods.rtl.fireEvent.press(all(app, testID).at(-1)!));
  await app.idle(50);
}
/** A server timestamp (the REST API's ISO string), in ms. */
const ms = (v: unknown): number => Date.parse(String(v));
const nav = (app: OpenApp) => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current;
const clock = (app: OpenApp) => app.mods.require<{ timer: any }>('./navRef').timer;

async function account(): Promise<{ phone: Phone; uid: string }> {
  setZone(ZONES.chicago);
  setNow(`${DAY} 08:00`);
  const phone = new Phone();
  const app = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  await markPreviewTester(uid);
  revoMomentSeen(phone, uid);
  ramadanIntroSeen(phone);
  return { phone, uid };
}

async function reader(phone: Phone): Promise<OpenApp> {
  setNow(`${DAY} 09:00`);
  const app = await phone.open(devStack);
  await new Home(app).ready();
  await app.act(async () => nav(app).navigate('QuranReader', { pageNumber: 12 }));
  await app.until(() => has(app, 'player-capsule'), 'the reader');
  return app;
}

const presence = (app: OpenApp) => app.act(async () => app.mods.require<any>('src/lib/time/presence').notePresence());
const takeIn = (app: OpenApp, uid: string, id: string, from: string, to: string, pageMs: Record<string, number> = {}) =>
  app.act(async () => {
    // As its record does when kept (useRememberTake): the clock's stretch first, then the take.
    app.mods.require<any>('src/lib/time/revising').bankNow();
    return app.mods.require<any>('src/lib/time/revising').takeEnded(uid, DAY, { id, from: Date.parse(`${DAY}T${from}:00-06:00`), to: Date.parse(`${DAY}T${to}:00-06:00`) }, pageMs);
  });
/** Each page's seconds the day has, every phone's together (SESS-12). */
const pageSecs = async (uid: string) =>
  Object.values(((await getServerDoc(`users/${uid}/sessions/${DAY}`))?.pageSecs ?? {}) as Record<string, Record<string, number>>).reduce<Record<string, number>>((all, one) => {
    for (const [p, n] of Object.entries(one)) all[p] = (all[p] ?? 0) + n;
    return all;
  }, {});
const minutes = async (uid: string) => (await getServerDoc(`users/${uid}/sessions/${DAY}`))?.durationMinutes ?? null;

it('[SESS-11] [SESS-12] a take made under the timer: the revision has the timer’s number, and its pages nothing on top', async () => {
  const { phone, uid } = await account();
  setNow(`${DAY} 09:00`);
  const app = await phone.open(devStack);
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  await app.act(async () => clock(app).start('stopwatch', null));
  setNow(`${DAY} 09:08`);
  await presence(app);
  // A take with Mark mistakes from 09:02 to 09:09, under the timer, of pages 9 and 10 (the clock runs under the timer through it: on a
  // phone the take's voice keeps it going; here nothing else is a sign after 09:00, so it is inside its 10 minutes).
  setNow(`${DAY} 09:09`);
  await takeIn(app, uid, 'k1', '09:02', '09:09', { 9: 3 * 60_000, 10: 4 * 60_000 });
  setNow(`${DAY} 09:18`);
  await session.swipe();
  setNow(`${DAY} 09:25`);
  await app.act(async () => clock(app).finish());
  await session.back();
  await app.untilSynced();
  await app.until(() => app.app.pendingChanges === 0, 'sent');
  // 09:00 to 09:25 is 25 minutes: the timer's (before Dec 5: 32, the take on top).
  expect(await minutes(uid)).toBe(25);
  // [SESS-12] The clock gave the pages in front their time under the timer: the take's pages get none on top of it.
  const secs = await pageSecs(uid);
  expect([secs[9], secs[10]]).toEqual([undefined, undefined]);
  await app.close();
});

it('[SESS-11] [SESS-12] with the timer off and time not counted, a take made in the revision is not its time (it is Recited’s), but its pages get their seconds', async () => {
  const { phone, uid } = await account();
  setNow(`${DAY} 09:00`);
  const app = await phone.open(devStack);
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  setNow(`${DAY} 09:12`);
  await takeIn(app, uid, 'k2', '09:00', '09:12', { 1: 5 * 60_000, 2: 7 * 60_000 });
  await session.swipe();
  await session.back();
  await app.untilSynced();
  await app.until(() => app.app.pendingChanges === 0, 'sent');
  expect((await minutes(uid)) ?? 0).toBe(0);
  // [SESS-12] Its pages have their seconds, for Pace (Majd, Dec 6 2026: "pace is still messed up seems like it wasn't fixed").
  expect(await pageSecs(uid)).toMatchObject({ 1: 300, 2: 420 });
  await app.close();
});

it('[ACT-64] [SESS-11] the revision’s minutes are its timer rows added up: 3 and 15 make 18, the takes made in it are Recited’s', async () => {
  // Majd's Dec 6 (Count my time off): a timer of 3 minutes, takes of 1 and 5 minutes, then one of 15 minutes. Before, the revision said
  // 24 (19 of it the timers', rounded once, and the takes' 6) under rows of 3 and 15.
  const { phone, uid } = await account();
  setNow(`${DAY} 09:00`);
  const app = await phone.open(devStack);
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  await app.act(async () => clock(app).start('stopwatch', null));
  setNow(`${DAY} 09:03:25`);
  await app.act(async () => clock(app).finish());
  setNow(`${DAY} 09:10`);
  await takeIn(app, uid, 'k3', '09:09', '09:10');
  setNow(`${DAY} 09:20`);
  await takeIn(app, uid, 'k4', '09:15', '09:20');
  setNow(`${DAY} 09:30`);
  await app.act(async () => clock(app).start('stopwatch', null));
  setNow(`${DAY} 09:38`);
  await presence(app);
  setNow(`${DAY} 09:45:25`);
  await app.act(async () => clock(app).finish());
  await session.swipe();
  await session.back();
  await app.untilSynced();
  await app.until(() => app.app.pendingChanges === 0, 'sent');
  const doc = (await getServerDoc(`users/${uid}/sessions/${DAY}`)) as { durationMinutes?: number; timed?: { id: string; minutes: number }[] };
  expect(doc.timed?.map((x) => x.minutes)).toEqual([3, 15]);
  expect(doc.durationMinutes).toBe(18);

  // Its day says what its rows add up to.
  await app.act(async () => nav(app).navigate('ActivityDay', { date: DAY }));
  await app.until(() => has(app, `activity-timer-${doc.timed![1].id}`), 'the timers’ rows', 15_000);
  expect(text(app, 'activity-block-revised')).toMatch(/18 min/);
  expect(text(app, `activity-timer-${doc.timed![0].id}`)).toMatch(/3 min/);
  expect(text(app, `activity-timer-${doc.timed![1].id}`)).toMatch(/15 min/);
  await app.close();
});
