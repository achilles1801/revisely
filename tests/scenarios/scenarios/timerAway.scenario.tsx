// The timer, forgotten and ended (BEHAVIOUR.md SESS-13, SESS-14; Majd, Dec 5 2026: "i was revising today and put the timer on, i did
// part of my revision but then i left and forgot to end the timer so when i came back it was still going. i ended the timer and clicked
// add pages so it took me to today's journal but there was no where to do that"). The real reader and day in Revisely Dev, the app's
// own timer, outbox and rules, against the emulators.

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

it('[SESS-13] a stopwatch left with nobody there stops at the last sign plus 10 minutes, says so once they are back, and is saved with what it kept', async () => {
  const { phone, uid } = await account();
  const app = await reader(phone);
  await app.act(async () => clock(app).start('stopwatch', null));
  await app.until(() => has(app, 'timer-chip-running'), 'the timer running');

  // A touch at 09:04, then nothing: away, with the phone left on the page, until 10:30.
  setNow(`${DAY} 09:04`);
  await app.act(async () => app.mods.require<any>('src/lib/time/presence').notePresence());
  setNow(`${DAY} 10:30`);
  await app.background();
  await app.foreground();
  await app.until(() => clock(app).timer?.runningSince == null, 'the timer to have stopped');
  expect(clock(app).timer.accumulatedMs).toBe(14 * 60_000);
  expect(text(app, 'timer-away-note')).toMatch(/Timer stopped at 14 min: you’d been away\.$/);
  expect(has(app, 'timer-chip-paused')).toBe(true);
  // A touch after that doesn't start it again; tapped, the note goes.
  await app.act(async () => app.mods.require<any>('src/lib/time/presence').notePresence());
  expect(clock(app).timer.runningSince).toBeNull();
  await press(app, 'timer-away-note');
  await app.until(() => !has(app, 'timer-away-note'), 'the note to go');

  // Ended at 10:40: a timed reading of the 14 minutes it kept, ended where it stopped.
  setNow(`${DAY} 10:40`);
  const saved = await app.act(async () => clock(app).finish());
  expect(saved.into).toBe('reading');
  await app.untilSynced();
  const [reading] = await listServerDocs(`users/${uid}/readingSessions`);
  expect(reading.durationSeconds).toBe(14 * 60);
  expect(ms(reading.endedAt) - ms(reading.startedAt)).toBe(14 * 60_000);
  await app.close();
});

it('[SESS-13] while a sound plays (a recitation) someone is there: it keeps running', async () => {
  const { phone } = await account();
  const app = await reader(phone);
  await app.act(async () => clock(app).start('stopwatch', null));
  await app.act(async () => app.mods.require<any>('src/lib/recitation').getRecitation().play({ sura: 2, ayah: 1 }));
  setNow(`${DAY} 09:25`);
  await app.background();
  await app.foreground();
  await app.idle(100);
  expect(clock(app).timer.runningSince).not.toBeNull();
  expect(has(app, 'timer-away-note')).toBe(false);
  await app.act(async () => app.mods.require<any>('src/lib/recitation').getRecitation().stop());
  await app.close();
});

it('[SESS-14] a timed reading’s Add pages opens the Revised sheet with its minutes: the pages are revised in them, and the sitting goes, so its time counts once', async () => {
  const { phone, uid } = await account();
  const app = await reader(phone);
  await app.act(async () => clock(app).start('stopwatch', null));
  setNow(`${DAY} 09:08`);
  await app.act(async () => app.mods.require<any>('src/lib/time/presence').notePresence());
  setNow(`${DAY} 09:12`);
  const saved = await app.act(async () => clock(app).finish());
  expect(saved.into).toBe('reading');
  await app.untilSynced();
  expect((await listServerDocs(`users/${uid}/readingSessions`)).map((d) => d.durationSeconds)).toEqual([12 * 60]);

  // Add pages: the day, and the Revised sheet over it, saying the timer's minutes go with the pages.
  await app.act(async () => nav(app).navigate('ActivityDay', { date: DAY, addRevised: { sitting: saved.sessionId, minutes: 12 } }));
  await app.until(() => has(app, 'add-revised-sheet') && has(app, 'add-revised-body'), 'the Revised sheet', 15_000);
  expect(text(app, 'elsewhere-sitting-minutes')).toBe('With your timer’s 12 min');
  await press(app, 'juz-cell-1');
  await press(app, 'add-revised-add');
  await app.untilSynced();
  await app.idle(400);
  const added = (await listServerDocs(`users/${uid}/revisions`)).filter((d) => String(d.id).startsWith('manual-'));
  expect(added.map((d) => d.minutes)).toEqual([12]);
  expect(await listServerDocs(`users/${uid}/readingSessions`)).toEqual([]);
  expect((await listServerDocs(`users/${uid}/reads`)).length).toBe(0);
  await app.close();
});

it('[SESS-14] [SESS-13] a timer in a revision session: its time is the revision\u2019s; left with nobody there, it stops there too', async () => {
  const { phone } = await account();
  setNow(`${DAY} 09:00`);
  const app = await phone.open(devStack);
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  await app.act(async () => clock(app).start('stopwatch', null));
  expect(clock(app).timer.purpose).toBe('revision');
  setNow(`${DAY} 09:06`);
  await session.swipe();
  // Gone at 09:06 after that page, back at 09:40: it stopped at 09:16.
  setNow(`${DAY} 09:40`);
  await app.background();
  await app.foreground();
  await app.until(() => clock(app).timer?.runningSince == null, 'the timer to have stopped');
  expect(clock(app).timer.accumulatedMs).toBe(16 * 60_000);
  const saved = await app.act(async () => clock(app).finish());
  expect(saved.into).toBe('revision');
  await app.close();
});

it('[SESS-14] under 15 seconds is not kept and says so once; 15 seconds is kept, as a minute (Majd, Dec 5 2026)', async () => {
  const { phone, uid } = await account();
  setNow(`${DAY} 09:00`);
  const app = await phone.open(devStack);
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  const { Alert } = app.mods.require<typeof import('react-native')>('react-native');
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const tooShort = () => app.act(async () => app.mods.require<any>('src/components/timer/sessionSavedAlert').sayTooShortOnce());

  // 14 seconds in the revision: not kept; End says so (TimerControls.v2.test), the first time only.
  await app.act(async () => clock(app).start('stopwatch', null));
  setNow(`${DAY} 09:00:14`);
  expect(await app.act(async () => clock(app).finish())).toEqual({ sessionId: null, into: 'none' });
  await tooShort();
  await tooShort();
  expect(alert.mock.calls.map((c) => c.slice(0, 2))).toEqual([['Not saved', 'Under 15 seconds isn’t kept.']]);
  alert.mockRestore();

  // 15 seconds: kept, the revision's, and a minute in its day once a page is marked.
  setNow(`${DAY} 09:01:00`);
  await app.act(async () => clock(app).start('stopwatch', null));
  setNow(`${DAY} 09:01:15`);
  expect((await app.act(async () => clock(app).finish())).into).toBe('held');
  await session.swipe();
  await session.back();
  await app.untilSynced();
  await app.until(() => app.app.pendingChanges === 0, 'sent');
  expect(await listServerDocs(`users/${uid}/readingSessions`)).toEqual([]);
  const day = (await getServerDoc(`users/${uid}/sessions/${DAY}`)) as { durationMinutes?: number | null; timed?: { minutes: number }[] };
  expect([day.durationMinutes, day.timed?.map((x) => x.minutes)]).toEqual([1, [1]]);
  await app.close();
});
