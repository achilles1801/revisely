// Every timed sitting is a row in its day, its minutes editable and deletable (BEHAVIOUR.md ACT-64; Majd, Dec 5 2026: "aside from not
// even seeing the timed session, i don't believe there's a way to edit it either"). The real session screen, reader and day in
// Revisely Dev, the app's own timer, outbox and rules, against the emulators.

import type { ReactElement } from 'react';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { Home, flatText } from '../harness/screens';
import { getServerDoc, listServerDocs } from '../harness/serverDocs';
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
async function type(app: OpenApp, testID: string, text: string): Promise<void> {
  await app.until(() => has(app, testID), testID);
  await app.act(async () => void app.mods.rtl.fireEvent.changeText(all(app, testID).at(-1)!, text));
  await app.idle(50);
}
async function done(app: OpenApp): Promise<void> {
  await app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getAllByText('Done').at(-1)!));
  await app.idle(100);
}

it('[ACT-64] a timer run in a revision is a row in its day: its minutes edited change the revision’s; deleted, they come off', async () => {
  const { phone, uid } = await account();
  setNow(`${DAY} 09:00`);
  const app = await phone.open(devStack);
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  await app.act(async () => clock(app).start('stopwatch', null));
  setNow(`${DAY} 09:08`);
  await presence(app);
  setNow(`${DAY} 09:12`);
  await session.swipe();
  setNow(`${DAY} 09:20`);
  await app.act(async () => clock(app).finish());
  await session.back();
  await app.untilSynced();
  await app.until(() => app.app.pendingChanges === 0, 'sent');
  const sessionDoc = async () => (await getServerDoc(`users/${uid}/sessions/${DAY}`)) as { durationMinutes?: number | null; timed?: { id: string; minutes: number }[] };
  const kept = await sessionDoc();
  expect(kept.durationMinutes).toBe(20);
  expect(kept.timed?.map((x) => x.minutes)).toEqual([20]);
  const id = kept.timed![0].id;

  // Its day: the row, with its time; edited to 12 minutes.
  await app.act(async () => nav(app).navigate('ActivityDay', { date: DAY }));
  await app.until(() => has(app, `activity-timer-${id}`), 'the timer’s row', 15_000);
  expect(text(app, `activity-timer-${id}`)).toMatch(/20 min/);
  await press(app, `activity-timer-${id}`);
  await type(app, 'timed-sitting-minutes', '12');
  await done(app);
  await app.untilSynced();
  await app.until(() => app.app.pendingChanges === 0, 'sent');
  expect(await sessionDoc()).toMatchObject({ durationMinutes: 12, timed: [{ id, minutes: 12, added: 12 }] });

  // Deleted: its minutes come off, and the row goes.
  const { Alert } = app.mods.require<typeof import('react-native')>('react-native');
  const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => buttons?.find((b) => b.style === 'destructive')?.onPress?.());
  await press(app, `activity-timer-${id}`);
  await press(app, 'timed-sitting-delete');
  alert.mockRestore();
  await app.untilSynced();
  await app.until(() => app.app.pendingChanges === 0, 'sent');
  const after = await sessionDoc();
  expect(after.durationMinutes ?? null).toBeNull();
  expect(after.timed).toEqual([]);
  await app.until(() => !has(app, `activity-timer-${id}`), 'the row to go');
  await app.close();
});

it('[ACT-64] a timed reading’s minutes are edited in its sheet: the reading and its Activity item take them', async () => {
  const { phone, uid } = await account();
  setNow(`${DAY} 09:00`);
  const app = await phone.open(devStack);
  await new Home(app).ready();
  await app.act(async () => clock(app).start('stopwatch', null));
  setNow(`${DAY} 09:08`);
  await presence(app);
  setNow(`${DAY} 09:12`);
  const saved = await app.act(async () => clock(app).finish());
  await app.untilSynced();
  await app.act(async () => nav(app).navigate('ActivityDay', { date: DAY }));
  await app.until(() => has(app, 'activity-block-read'), 'the Read block', 15_000);
  await app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getAllByLabelText(/Edit pages$/).at(-1)!));
  await type(app, 'reading-minutes', '30');
  await done(app);
  await app.untilSynced();
  await app.until(() => app.app.pendingChanges === 0, 'sent');
  const [reading] = await listServerDocs(`users/${uid}/readingSessions`);
  expect(reading.durationSeconds).toBe(30 * 60);
  expect((await getServerDoc(`users/${uid}/reads/${saved.sessionId}`))?.minutes).toBe(30);
  await app.close();
});
