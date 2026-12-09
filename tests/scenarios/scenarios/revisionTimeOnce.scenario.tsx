// A revision's time counts each moment once (BEHAVIOUR.md SESS-11; Majd, Dec 5 2026: "id imagine it'd be additive so it'd just add up all
// the time spent from today's journal and it'd be mindful of duplicates"), and it is what its rows say, added up (ACT-64; Majd, Dec 7 2026:
// "i dont rly get how the 24min for today's revised is derived ... idk what numbers on there to add up to give me 24"): its timers'. A take's
// minutes are Recited's, and the day's time counts them once (dayFacts). The real session screen in Revisely Dev, the app's own timer,
// outbox and rules, against the emulators. A take is given to the revision as its record does when kept (useRememberTake, whose test
// covers that it does).

import type { ReactElement } from 'react';
import { advance, MINUTE, setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { Home, flatText } from '../harness/screens';
import { getServerDoc, setServerDoc } from '../harness/serverDocs';
import { Phone, type Booted, type OpenApp, ramadanIntroSeen, revoMomentSeen } from '../harness/phone';

jest.mock('../../../src/lib/variant', () => ({ ...jest.requireActual('../../../src/lib/variant'), isDevVariant: () => true }));
// Recite's takes on the day's page need the microphone's stream (reciteLiveForAccount): a phone has it.
jest.mock('../../../src/lib/recite/micSource', () => ({ ...jest.requireActual('../../../src/lib/recite/micSource'), isMicStreamAvailable: () => true }));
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

/** A take's record, as Recite keeps it (reciteMemory/store), on Yusuf's 13th and 14th pages. */
const keep = (app: OpenApp, uid: string, id: string, from: string, secs: number) =>
  app.act(async () => {
    const at = Date.parse(`${DAY}T${from}:00-06:00`);
    const record = { id, kind: 'take', take: null, createdAt: at, rev: at, day: DAY, level: 'words', hidden: false, from: 31413, to: 31458, secs, mistakes: 0, tajweed: 0, unclear: 0, accuracy: 1, marks: [], passed: [], recordingId: null };
    await app.mods.require<any>('src/lib/reciteMemory/store').remember(uid, record);
    return takeIn(app, uid, id, from, new Date(at + secs * 1000).toLocaleTimeString('en-GB', { timeZone: 'America/Chicago', hour: '2-digit', minute: '2-digit' }));
  });

it('[SESS-11] [SESS-12] with the timer off and time not counted, a take made in the revision is a row of it, its minutes its time, its pages’ their seconds', async () => {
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
  expect(await minutes(uid)).toBe(12);
  // [SESS-12] Its pages have their seconds, for Pace (Majd, Dec 6 2026: "pace is still messed up seems like it wasn't fixed").
  expect(await pageSecs(uid)).toMatchObject({ 1: 300, 2: 420 });
  await app.close();
});

it('[ACT-64] [SESS-11] Majd’s Dec 7: takes of 5 and 7 minutes, then a timer of 11, are one Revised of three rows in time order, 23 min', async () => {
  // He recited his revision with Mark mistakes, then timed the rest (Dec 8 2026: "this was a mix of doing recorded sessions and later
  // doing (on its own) timer sessions"). From Dec 7 the page said Revised 11 min and Recited 12 min, the card 23.
  const { phone, uid } = await account();
  setNow(`${DAY} 09:00`);
  const app = await phone.open(devStack);
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  setNow(`${DAY} 09:12:15`);
  await keep(app, uid, 'k1', '09:07', 315);
  setNow(`${DAY} 09:21`);
  await keep(app, uid, 'k2', '09:13', 438);
  setNow(`${DAY} 09:23`);
  await app.act(async () => clock(app).start('stopwatch', null));
  setNow(`${DAY} 09:30`);
  await presence(app);
  setNow(`${DAY} 09:34`);
  await app.act(async () => clock(app).finish());
  await session.swipe();
  await session.back();
  await app.untilSynced();
  await app.until(() => app.app.pendingChanges === 0, 'sent');
  const doc = (await getServerDoc(`users/${uid}/sessions/${DAY}`)) as { durationMinutes?: number; timed?: { id: string; minutes: number; added: number }[] };
  expect(doc.timed?.map((x) => [x.id.startsWith('take:') ? x.id : 'timer', x.minutes, x.added])).toEqual([
    ['take:k1', 5, 5],
    ['take:k2', 7, 7],
    ['timer', 11, 11],
  ]);
  expect(doc.durationMinutes).toBe(23);

  // The day: one Revised, its rows in time order, 23 min; no Recited block, the takes being the revision's. Opened again, as the day's
  // page is the next time (the takes kept on the phone and the account).
  await app.close();
  const again = await phone.open(devStack);
  await new Home(again).ready();
  await again.act(async () => again.mods.require('src/lib/recite/quranWords').setQuranWordsForTests(again.mods.require('src/lib/recite/__fixtures__/quranWords').wordsData()));
  await again.act(async () => nav(again).navigate('ActivityDay', { date: DAY }));
  const store = again.mods.require<any>('src/lib/reciteMemory/store');
  await again.until(() => store.memoryRecords(uid).length === 2, 'the takes on the phone', 30_000);
  await again.until(() => has(again, 'activity-revision-take-k1'), 'the takes under Revised', 30_000);
  expect(text(again, 'activity-block-revised')).toMatch(/23 min/);
  const order = all(again, 'activity-block-revised')
    .at(-1)!
    .findAll((n: any) => typeof n.props?.testID === 'string' && /^activity-(revision-take|timer)-/.test(n.props.testID), { deep: true })
    .map((n: any) => n.props.testID.replace(/activity-timer-.*/, 'timer'));
  expect([...new Set(order)]).toEqual(['activity-revision-take-k1', 'activity-revision-take-k2', 'timer']);
  expect(has(again, 'activity-block-recited')).toBe(false);
  await again.close();
});

it('[ACT-64] [SESS-11] Majd’s Dec 8: with Count my time on the clock counts through a take; what it counted besides is a row of its own, and Revised is its rows added up', async () => {
  // He recited three takes while Count my time ran (Dec 8 2026). The takes added nothing, the clock having counted them, and Revised said
  // 28 over rows of 3, 12 and 8: the other 5 had no row.
  const { phone, uid } = await account();
  await setServerDoc(`users/${uid}`, { countTime: true });
  setNow(`${DAY} 09:00`);
  const app = await phone.open(devStack);
  const home = new Home(app);
  await home.ready();
  await app.until(() => app.app.user?.countTime === true, 'Count my time on');
  const session = await home.startSession();
  advance(2 * MINUTE);
  await session.swipe();
  // A take of three minutes, from 09:02, while the clock counts.
  advance(3 * MINUTE);
  await keep(app, uid, 'k1', '09:02', 180);
  await session.swipe();
  advance(2 * MINUTE);
  await session.swipe();
  await session.back();
  await app.untilSynced();
  await app.until(() => app.app.pendingChanges === 0, 'sent');
  const doc = (await getServerDoc(`users/${uid}/sessions/${DAY}`)) as { durationMinutes?: number; timed?: { id: string; minutes: number; added: number }[] };
  expect(doc.timed?.map((x) => [x.id, x.minutes, x.added])).toEqual([['take:k1', 3, 0]]);
  expect(doc.durationMinutes).toBe(7);

  // The day: the take's row, then the rest of what the clock counted, 3 + 4 = Revised's 7.
  await app.close();
  const again = await phone.open(devStack);
  await new Home(again).ready();
  await again.act(async () => again.mods.require('src/lib/recite/quranWords').setQuranWordsForTests(again.mods.require('src/lib/recite/__fixtures__/quranWords').wordsData()));
  await again.act(async () => nav(again).navigate('ActivityDay', { date: DAY }));
  const store = again.mods.require<any>('src/lib/reciteMemory/store');
  await again.until(() => store.memoryRecords(uid).length === 1, 'the take on the phone', 30_000);
  await again.until(() => has(again, 'activity-revision-rest'), 'the rest of the revision under Revised', 30_000);
  expect(text(again, 'activity-block-revised')).toMatch(/7 min/);
  const order = all(again, 'activity-block-revised')
    .at(-1)!
    .findAll((n: any) => typeof n.props?.testID === 'string' && /^activity-(revision-take|revision-rest|timer)/.test(n.props.testID), { deep: true })
    .map((n: any) => n.props.testID);
  expect([...new Set(order)]).toEqual(['activity-revision-take-k1', 'activity-revision-rest']);
  expect(text(again, 'activity-revision-rest')).toMatch(/Rest of the revision.*4 min/);
  await again.close();
});
