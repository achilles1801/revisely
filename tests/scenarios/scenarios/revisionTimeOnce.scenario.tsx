// A revision's time counts each moment once (BEHAVIOUR.md SESS-11; Majd, Dec 5 2026: "i did mistake detection for my revision session
// which already accounts for the time i spent ... id imagine it'd be additive so it'd just add up all the time spent from today's journal
// and it'd be mindful of duplicates"). The real session screen in Revisely Dev, the app's own timer, outbox and rules, against the
// emulators. A take is given to the revision as its record does when kept (useRememberTake, whose test covers that it does).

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
const takeIn = (app: OpenApp, uid: string, id: string, from: string, to: string) =>
  app.act(async () =>
    app.mods.require<any>('src/lib/time/revising').takeEnded(uid, DAY, { id, from: Date.parse(`${DAY}T${from}:00-06:00`), to: Date.parse(`${DAY}T${to}:00-06:00`) }),
  );
const minutes = async (uid: string) => (await getServerDoc(`users/${uid}/sessions/${DAY}`))?.durationMinutes ?? null;

it('[SESS-11] a take made under the timer counts once: the timer adds only the time outside it', async () => {
  const { phone, uid } = await account();
  setNow(`${DAY} 09:00`);
  const app = await phone.open(devStack);
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  await app.act(async () => clock(app).start('stopwatch', null));
  setNow(`${DAY} 09:08`);
  await presence(app);
  // A take with Mark mistakes from 09:02 to 09:12, under the timer.
  setNow(`${DAY} 09:12`);
  await takeIn(app, uid, 'k1', '09:02', '09:12');
  setNow(`${DAY} 09:18`);
  await session.swipe();
  setNow(`${DAY} 09:25`);
  await app.act(async () => clock(app).finish());
  await session.back();
  await app.untilSynced();
  await app.until(() => app.app.pendingChanges === 0, 'sent');
  // 09:00 to 09:25 is 25 minutes, the take inside it once (before: 35).
  expect(await minutes(uid)).toBe(25);
  await app.close();
});

it('[SESS-11] with the timer off and time not counted, a take made in the revision is its time', async () => {
  const { phone, uid } = await account();
  setNow(`${DAY} 09:00`);
  const app = await phone.open(devStack);
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  setNow(`${DAY} 09:12`);
  await takeIn(app, uid, 'k2', '09:00', '09:12');
  await session.swipe();
  await session.back();
  await app.untilSynced();
  await app.until(() => app.app.pendingChanges === 0, 'sent');
  expect(await minutes(uid)).toBe(12);
  await app.close();
});
