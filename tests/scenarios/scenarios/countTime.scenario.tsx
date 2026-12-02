// Counting time, with one switch, off by default (BEHAVIOUR.md SET-9, SESS-10, SESS-11, ACT-53; Majd, Nov 30 2026: "Automatic, with
// one switch to turn it off … but the default should be that the switch is turned off by default"): the real Settings, session,
// timer and Activity of a Revisely Dev phone, against the emulators and the real rules.

import type { ReactElement } from 'react';
import { advance, MINUTE, setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester, resetAccount } from '../harness/admin';
import { withAuthRetry } from '../harness/authRetry';
import { getServerDoc, listServerDocs, setServerDoc, timestamp } from '../harness/serverDocs';
import { Home, flatText, type Session } from '../harness/screens';
import { plain } from '../harness/words';
import { Phone, type Booted, type OpenApp, ramadanIntroSeen, revoMomentSeen } from '../harness/phone';

jest.mock('../../../src/lib/release/memorizing', () => ({ ...jest.requireActual('../../../src/lib/release/memorizing'), memorizingEnabled: () => true }));
jest.mock('../../../src/lib/release/homeV3', () => ({ ...jest.requireActual('../../../src/lib/release/homeV3'), homeV3Enabled: () => true, useHomeV3: () => true }));
jest.mock('../../../src/lib/release/homeRing', () => ({ ...jest.requireActual('../../../src/lib/release/homeRing'), homeRingEnabled: () => true }));
jest.mock('../../../src/lib/release/activityOneTab', () => ({ ...jest.requireActual('../../../src/lib/release/activityOneTab'), activityOneTabEnabled: () => true, useActivityOneTab: () => true }));
jest.mock('../../../src/lib/release/journalDesign', () => ({ ...jest.requireActual('../../../src/lib/release/journalDesign'), journalDesignEnabled: () => true }));

const TODAY = '2026-11-25';
const HIDDEN = { includeHiddenElements: true } as const;

const timerNow: { of: any } = { of: null };
const stack =
  (variant: 'dev' | null) =>
  (mods: Booted): ReactElement => {
    const { React, require: req } = mods;
    req<{ default: { expoConfig: { extra: Record<string, unknown> } } }>('expo-constants').default.expoConfig.extra.variant = variant;
    const { NavigationContainer } = req<any>('@react-navigation/native');
    const { createNativeStackNavigator } = req<any>('@react-navigation/native-stack');
    const nav = req<{ navigation: { current: unknown } }>('./navRef');
    const { ReadingTimerProvider, useReadingTimer } = req<any>('src/context/ReadingTimerContext');
    // The timer as its card drives it (the card measures itself before it opens, which a scenario has no layout for).
    const Timer = () => {
      const timer = useReadingTimer();
      React.useEffect(() => void (timerNow.of = timer));
      return null;
    };
    const Stack = createNativeStackNavigator();
    const h = React.createElement;
    const screens: [string, unknown][] = [
      ['Dashboard', req<any>('src/screens/main/DashboardScreen').default],
      ['Activity', req<any>('src/screens/activity/ActivityScreen').default],
      ['ActivitySection', req<any>('src/screens/activity/ActivitySectionScreen').default],
      ['Settings', req<any>('src/screens/main/SettingsScreen').default],
      ['ActiveRevision', req<any>('src/screens/revision/ActiveRevisionScreen').default],
      ...['PlanEdit', 'PlanDayEdit', 'ActivityAll', 'ActivityDay', 'ActivityMonth', 'Insights', 'QuranReader', 'LastRevised', 'PagesByStrength', 'Memorization'].map((n): [string, unknown] => [n, () => null]),
    ];
    return h(
      ReadingTimerProvider,
      null,
      h(Timer, { key: 'timer' }),
      h(
        NavigationContainer,
        { key: 'nav', ref: (r: unknown) => (nav.navigation.current = r) },
        h(Stack.Navigator, { screenOptions: { headerShown: false, animation: 'none' } }, ...screens.map(([name, component]) => h(Stack.Screen, { key: name, name, component }))),
      ),
    );
  };

const has = (app: OpenApp, id: string) => app.screen.queryByTestId(id, HIDDEN) != null;
const nav = (app: OpenApp) => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current;
async function go(app: OpenApp, how: (n: any) => void): Promise<void> {
  await app.act(async () => how(nav(app)));
  await app.idle(50);
}

/** Juz 30, five pages a day, of a tester. */
async function account(): Promise<{ phone: Phone; uid: string }> {
  setZone(ZONES.chicago);
  setNow(`${TODAY} 08:00`);
  const phone = new Phone();
  const app = await newAccount(phone, { memorized: pagesRange(582, 604), user: { dailyPageCapacity: 5 } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  await markPreviewTester(uid);
  revoMomentSeen(phone, uid);
  ramadanIntroSeen(phone);
  setNow(`${TODAY} 09:00`);
  return { phone, uid };
}
async function open(phone: Phone, variant: 'dev' | null = 'dev'): Promise<OpenApp> {
  const app = await phone.open(stack(variant));
  await new Home(app).ready();
  await app.until(() => app.app.user?.previewTester === true, 'the account');
  return app;
}
/** Settings, Revision, Count my time. */
async function turn(app: OpenApp, on: boolean): Promise<void> {
  await go(app, (n) => n.navigate('Settings', { page: 'revision' }));
  await app.until(() => has(app, 'count-time-switch'), 'the switch');
  const row = app.screen.getByTestId('count-time-switch', HIDDEN);
  expect(row.props.value).toBe(!on);
  await app.act(async () => void app.mods.rtl.fireEvent(row, 'valueChange', on));
  await app.until(() => (app.app.user?.countTime === true) === on, 'the switch kept');
  await go(app, (n) => n.goBack());
}
/** A page every `minutes`, `n` of them, as someone revising does: each swipe is after its time. */
async function pages(session: Session, n: number, minutes: number): Promise<void> {
  for (let k = 0; k < n; k++) {
    advance(minutes * MINUTE);
    await session.swipe();
  }
}
/** The day's session and its item, once everything here has reached the server. */
async function day(app: OpenApp, uid: string) {
  await app.untilSynced();
  const s = await getServerDoc(`users/${uid}/sessions/${TODAY}`);
  const item = await getServerDoc(`users/${uid}/revisions/${TODAY}`);
  return { minutes: s?.durationMinutes ?? null, pages: (s?.pagesRevised as number[] | undefined)?.length ?? 0, timed: (s?.timedPages as number[] | undefined) ?? null, itemMinutes: item?.minutes ?? null };
}
const readings = async (uid: string) => (await listServerDocs(`users/${uid}/readingSessions`)).map((r) => r.durationSeconds);
const timer = async (app: OpenApp, what: 'start' | 'pause' | 'resume' | 'finish' | 'discard'): Promise<void> => {
  await app.act(async () => void (await (what === 'start' ? timerNow.of.start('stopwatch', null) : timerNow.of[what]())));
  await app.idle(50);
};

it('[SET-9] off by default: a revision keeps its pages and no minutes, not one; the switch is off in Settings', async () => {
  const { phone, uid } = await account();
  const app = await open(phone);
  await go(app, (n) => n.navigate('Settings', { page: 'revision' }));
  await app.until(() => has(app, 'count-time-row'), 'the switch’s row');
  expect(app.screen.getByTestId('count-time-switch', HIDDEN).props.value).toBe(false);
  await go(app, (n) => n.goBack());
  const session = await new Home(app).startSession();
  await pages(session, 3, 4);
  await session.back();
  expect(await day(app, uid)).toEqual({ minutes: null, pages: 3, timed: null, itemMinutes: null });
  expect(await readings(uid)).toEqual([]);
  await app.close();
});

it('[SET-9] the store app has no switch and counts as it always has, whatever the account says', async () => {
  const { phone, uid } = await account();
  let app = await open(phone);
  await turn(app, true);
  await app.untilSynced();
  await app.close();
  app = await open(phone, null);
  await go(app, (n) => n.navigate('Settings', { page: 'revision' }));
  await app.idle(50);
  expect(has(app, 'count-time-row')).toBe(false);
  await go(app, (n) => n.goBack());
  const session = await new Home(app).startSession();
  await pages(session, 2, 4);
  await session.back();
  const d = await day(app, uid);
  expect(d.minutes).toBeGreaterThanOrEqual(8);
  expect(d.timed).toBeNull();
  await app.close();
});

it('[SET-9] [SESS-10] on: the time the pages were in front, in seconds, over two openings, offline too; nothing while the app is away', async () => {
  const { phone, uid } = await account();
  let app = await open(phone);
  await turn(app, true);
  let session = await new Home(app).startSession();
  // Two pages of a minute and a half: three minutes, and not two or four. With the pages, as they are saved (every few seconds).
  await pages(session, 2, 1.5);
  await app.until(() => app.app.logs.some((l) => l.date === TODAY && l.durationMinutes === 3), 'the time saved with its pages');
  await app.background();
  advance(40 * MINUTE);
  await app.foreground();
  await session.back();
  expect(await day(app, uid)).toMatchObject({ minutes: 3, pages: 2, itemMinutes: 3 });
  await app.close();

  app = await open(phone);
  await phone.goOffline();
  session = await new Home(app).startSession();
  await pages(session, 2, 2.25);
  await session.back();
  await phone.goOnline();
  const d = await day(app, uid);
  // 3 and 4.5: seven and a half, said once as eight (to half a minute).
  expect(d).toMatchObject({ minutes: 8, pages: 4, itemMinutes: 8 });
  expect([...(d.timed ?? [])].sort((a, b) => a - b)).toEqual(session.pages().slice(0, 4).sort((a, b) => a - b));
  await app.close();
});

it('[SESS-10] a phone put down on a page counts ten minutes of it, not two hours; a page left before it is done counts with the next', async () => {
  const { phone, uid } = await account();
  const app = await open(phone);
  await turn(app, true);
  let session = await new Home(app).startSession();
  await pages(session, 1, 2);
  advance(120 * MINUTE);
  await session.swipe();
  await session.back();
  expect(await day(app, uid)).toMatchObject({ minutes: 12, pages: 2 });
  // Three minutes on a page, and back before it is done.
  session = await new Home(app).startSession();
  advance(3 * MINUTE);
  await session.back();
  expect(await day(app, uid)).toMatchObject({ minutes: 15, pages: 2 });
  await app.close();
});

it('[SESS-11] off: a timer run in a revision is revising time of the pages marked while it ran, and no reading beside it', async () => {
  const { phone, uid } = await account();
  const app = await open(phone);
  const session = await new Home(app).startSession();
  await pages(session, 1, 5);
  await timer(app, 'start');
  await pages(session, 2, 2);
  await timer(app, 'finish');
  await pages(session, 1, 5);
  await session.back();
  const d = await day(app, uid);
  expect(d).toMatchObject({ minutes: 4, pages: 4, itemMinutes: 4 });
  expect(d.timed).toHaveLength(2);
  expect(await readings(uid)).toEqual([]);
  await app.close();
});

it('[SESS-11] on: the timer’s number is the one kept for its stretch; discarded, what was counted stays', async () => {
  const { phone, uid } = await account();
  const app = await open(phone);
  await turn(app, true);
  const session = await new Home(app).startSession();
  await pages(session, 1, 3);
  await timer(app, 'start');
  await pages(session, 1, 2);
  // Paused for six minutes on the page: theirs not to count.
  await timer(app, 'pause');
  advance(6 * MINUTE);
  await timer(app, 'finish');
  await pages(session, 1, 1);
  // Started by mistake, and thrown away after four: those four were revised.
  await timer(app, 'start');
  await pages(session, 1, 4);
  await timer(app, 'discard');
  await session.back();
  expect(await day(app, uid)).toMatchObject({ minutes: 10, pages: 4 });
  expect(await readings(uid)).toEqual([]);
  await app.close();
});

it('[SESS-11] a timer ended before any page is marked waits for the mark; left with none, it is the reading it would have been', async () => {
  const { phone, uid } = await account();
  const app = await open(phone);
  let session = await new Home(app).startSession();
  await timer(app, 'start');
  advance(4 * MINUTE);
  await timer(app, 'finish');
  await session.back();
  await app.untilSynced();
  await app.until(() => app.app.pendingChanges === 0, 'everything sent');
  expect(await readings(uid)).toEqual([240]);
  expect((await day(app, uid)).minutes).toBeNull();

  session = await new Home(app).startSession();
  await timer(app, 'start');
  advance(5 * MINUTE);
  await timer(app, 'finish');
  await session.swipe();
  await session.back();
  expect(await day(app, uid)).toMatchObject({ minutes: 5, pages: 1 });
  expect(await readings(uid)).toEqual([240]);
  await app.close();
});

// ── How long each page took (SESS-12) ──────────────────────────────────
/** The day's times by page, by phone, and its item's. */
async function pageTimes(app: OpenApp, uid: string) {
  await app.untilSynced();
  const s = await getServerDoc(`users/${uid}/sessions/${TODAY}`);
  const item = await getServerDoc(`users/${uid}/revisions/${TODAY}`);
  return { session: (s?.pageSecs as Record<string, Record<string, number>> | undefined) ?? null, item: (item?.pageSecs as Record<string, number> | undefined) ?? null };
}
/** Near enough: a page turns in a moment of the test clock's own. */
const near = (secs: number | undefined, minutes: number) => expect(Math.abs((secs ?? -999) - minutes * 60)).toBeLessThanOrEqual(3);

it('[SESS-12] counted, each page has its own time, over two openings, beside another phone’s; its item has them together', async () => {
  const { phone, uid } = await account();
  let app = await open(phone);
  await turn(app, true);
  let session = await new Home(app).startSession();
  const [first, second] = session.pages();
  await pages(session, 1, 4);
  await pages(session, 1, 1);
  await session.back();
  let t = await pageTimes(app, uid);
  const [mine] = Object.keys(t.session ?? {});
  expect(mine).toMatch(/^[A-Za-z0-9]{20}$/);
  near(t.session?.[mine][first], 4);
  near(t.session?.[mine][second], 1);
  expect(t.item).toEqual(t.session?.[mine]);
  await app.close();

  // Another phone's, and this one opened again: the same phone still, and each has its own.
  await setServerDoc(`users/${uid}/sessions/${TODAY}`, { pageSecs: { ...t.session, otherPhone: { [first]: 30 } } });
  app = await open(phone);
  session = await new Home(app).startSession();
  await pages(session, 1, 2);
  await session.back();
  t = await pageTimes(app, uid);
  expect(Object.keys(t.session ?? {}).sort()).toEqual([mine, 'otherPhone'].sort());
  expect(t.session?.otherPhone).toEqual({ [first]: 30 });
  near(t.item?.[first], 4.5);
  await app.close();
});

it('[SESS-12] not counted, a page has its time only while a timer runs; the store app keeps none', async () => {
  const { phone, uid } = await account();
  let app = await open(phone);
  const session = await new Home(app).startSession();
  const [, second] = session.pages();
  await pages(session, 1, 5);
  await timer(app, 'start');
  await pages(session, 1, 3);
  await timer(app, 'finish');
  await pages(session, 1, 5);
  await session.back();
  const t = await pageTimes(app, uid);
  const [mine] = Object.values(t.session ?? {});
  near(mine[second], 3);
  // The moment a page turns may be on the next one, and nothing is on the ones before it.
  expect(Object.entries(mine).filter(([p, secs]) => Number(p) !== second && secs > 3)).toEqual([]);
  await app.close();

  const store = await account();
  await setServerDoc(`users/${store.uid}`, { countTime: true });
  app = await open(store.phone, null);
  const there = await new Home(app).startSession();
  await pages(there, 2, 4);
  await there.back();
  expect(await pageTimes(app, store.uid)).toEqual({ session: null, item: null });
  await app.close();
});

it('[SESS-12] with twenty phones on the day already, this one’s times are left out and its minutes and pages are not', async () => {
  const { phone, uid } = await account();
  const app = await open(phone);
  await turn(app, true);
  let session = await new Home(app).startSession();
  await pages(session, 1, 1);
  await session.back();
  expect(await day(app, uid)).toMatchObject({ minutes: 1, pages: 1 });
  const full = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`phone${i}`, { 582: 5 }]));
  await setServerDoc(`users/${uid}/sessions/${TODAY}`, { pageSecs: full });
  session = await new Home(app).startSession();
  await pages(session, 2, 4);
  await session.back();
  expect(await day(app, uid)).toMatchObject({ minutes: 9, pages: 3, itemMinutes: 9 });
  const t = await pageTimes(app, uid);
  expect(Object.keys(t.session ?? {}).sort()).toEqual(Object.keys(full).sort());
  expect(app.app.pendingChanges).toBe(0);
  await app.close();
});

it('[SESS-12] offline, and the app closed before it is sent: once, whole', async () => {
  const { phone, uid } = await account();
  let app = await open(phone);
  await turn(app, true);
  await app.untilSynced();
  await phone.goOffline();
  const session = await new Home(app).startSession();
  const [first, second] = session.pages();
  await pages(session, 1, 3);
  await pages(session, 1, 2);
  await session.back();
  await app.close();
  await phone.goOnline();
  app = await open(phone);
  const t = await pageTimes(app, uid);
  expect(Object.keys(t.session ?? {})).toHaveLength(1);
  near(t.item?.[first], 3);
  near(t.item?.[second], 2);
  expect(await day(app, uid)).toMatchObject({ minutes: 5, pages: 2 });
  await app.close();
});

it('[SESS-10] counted while the switch was on, sent after another phone turned it off: it stays, and nothing is counted from then', async () => {
  const { phone, uid } = await account();
  let app = await open(phone);
  await turn(app, true);
  await app.untilSynced();
  await phone.goOffline();
  let session = await new Home(app).startSession();
  await pages(session, 2, 3);
  await session.back();
  await app.until(() => app.app.pendingChanges > 0, 'held on this phone');
  // Meanwhile, on another phone.
  await setServerDoc(`users/${uid}`, { countTime: false });
  await phone.goOnline();
  await app.until(() => app.app.user?.countTime === false, 'off here too');
  expect(await day(app, uid)).toMatchObject({ minutes: 6, pages: 2, itemMinutes: 6 });
  session = await new Home(app).startSession();
  await pages(session, 2, 5);
  await session.back();
  expect(await day(app, uid)).toMatchObject({ minutes: 6, pages: 4, itemMinutes: 6 });
  await app.close();
  // Nor at the next start.
  app = await open(phone);
  await app.untilSynced();
  expect(await day(app, uid)).toMatchObject({ minutes: 6, pages: 4, itemMinutes: 6 });
  await app.close();
});

/** On the phone as if the app had closed on a revision: twelve minutes timed, no page of the day marked. */
const left = (): string => {
  const at = Date.now();
  const session = { date: TODAY, startedAt: at - 12 * MINUTE, endedAt: at, durationSeconds: 720, mode: 'stopwatch', targetSeconds: null, pages: [], pagesVisited: [] };
  return JSON.stringify({ day: TODAY, ms: 12 * MINUTE, added: 0, pages: [], under: { ms: 0, pages: [] }, sending: null, held: [{ id: 'heldTimerOfTheOldData', session }], made: { mark: null, at } });
};
/** The open app's own storage (the phone's is written as it closes). */
const stored = (app: OpenApp) => {
  const mod = app.mods.require<any>('@react-native-async-storage/async-storage');
  return (mod.default ?? mod) as { getItem(k: string): Promise<string | null>; setItem(k: string, v: string): Promise<void> };
};
const MEM_TIMED = (uid: string) => `@revisely_memorizing_timed:v1:${uid}`;
const MEM_SESSION = (uid: string) => `@revisely_memorizing_session:v1:${uid}:s1`;
/** The rest of what a phone holds of time: ten minutes timed for a mark, and a memorizing session the app closed on. */
const leftMemorizing = (): [(uid: string) => string, string][] => {
  const at = Date.now();
  const session = { date: TODAY, startedAt: at - 10 * MINUTE, endedAt: at, durationSeconds: 600, mode: 'stopwatch', targetSeconds: null, pages: [], pagesVisited: [] };
  const clock = { mode: 'stopwatch', targetSeconds: null, startedAt: at - 8 * MINUTE, date: TODAY, accumulatedMs: 8 * MINUTE, runningSince: null, pagesVisited: [300], pageTimes: { 300: 8 * MINUTE }, purpose: 'reading', pagesRevised: [] };
  return [
    [MEM_TIMED, JSON.stringify([{ id: 'heldForMemorizingOld', session }])],
    [MEM_SESSION, JSON.stringify({ draft: { id: 's1', day: TODAY, startedAt: at - 8 * MINUTE, seenAt: at, clock, listenedMs: 0, reciter: null } })],
  ];
};
const memorizing = async (uid: string) => (await listServerDocs(`users/${uid}/memorizing`)).length;
const TIME_KEY = (uid: string) => `@revisely_revising_time:v1:${uid}`;

it('[SESS-11] a timer waiting for its page when the app closed is a reading at the next start: what the next three must never see', async () => {
  const { phone, uid } = await account();
  phone.storage.set(TIME_KEY(uid), left());
  for (const [key, kept] of leftMemorizing()) phone.storage.set(key(uid), kept);
  const app = await open(phone);
  await app.untilSynced();
  await app.until(() => app.app.pendingChanges === 0, 'sent');
  expect(await readings(uid)).toEqual([720]);
  // The ten minutes held for memorizing went with the session, as what it was.
  expect(await memorizing(uid)).toBe(1);
  await app.close();
});

it.each(['reset', 'scenario'])('[RESET-2] [RESET-3] [SESS-11] the account’s data %s here: the time counted and the timer waiting go with the old data, and never come back', async (what) => {
  const { phone, uid } = await account();
  let app = await open(phone);
  await app.untilSynced();
  await stored(app).setItem(TIME_KEY(uid), left());
  for (const [key, kept] of leftMemorizing()) await stored(app).setItem(key(uid), kept);
  await timer(app, 'start');
  expect(timerNow.of.timer).not.toBeNull();
  await app.act(async () => {
    if (what === 'reset') await withAuthRetry(() => app.mods.require<typeof import('../../../src/lib/testerReset')>('src/lib/testerReset').resetMyData());
    else await withAuthRetry(() => app.mods.require<typeof import('../../../src/lib/testScenarios')>('src/lib/testScenarios').loadTestScenario('beginner', app.app.user));
  });
  for (const key of [TIME_KEY, MEM_TIMED, MEM_SESSION]) expect([key(uid), await stored(app).getItem(key(uid))]).toEqual([key(uid), null]);
  // The timer too, unsaved.
  expect(await stored(app).getItem('@revisely_reading_timer')).toBeNull();
  expect(timerNow.of.timer).toBeNull();
  const before = await readings(uid);
  expect(before).not.toContain(720);
  expect(before).not.toContain(600);
  const sessions = await memorizing(uid);
  await app.close();
  app = await phone.open(stack('dev'));
  await app.until(() => app.app.user != null && !app.app.loading, 'the account to load');
  await app.untilSynced();
  expect(await readings(uid)).toEqual(before);
  expect(await memorizing(uid)).toBe(sessions);
  await app.close();
});

it('[RESET-1] [SESS-11] reset elsewhere while this phone was closed: what it had counted for the old data is not the new one’s', async () => {
  const { phone, uid } = await account();
  let app = await open(phone);
  await app.untilSynced();
  await timer(app, 'start');
  await app.close();
  expect(phone.storage.get('@revisely_reading_timer')).toBeTruthy();
  phone.storage.set(TIME_KEY(uid), left());
  for (const [key, kept] of leftMemorizing()) phone.storage.set(key(uid), kept);
  // Later, elsewhere.
  advance(MINUTE);
  resetAccount(phone.email!);
  app = await phone.open(stack('dev'));
  await app.until(() => app.app.user != null && !app.app.loading && !app.app.onboardingComplete, 'the reset account');
  await app.untilSynced();
  await app.until(() => app.app.pendingChanges === 0, 'nothing waiting');
  expect(await readings(uid)).toEqual([]);
  expect(await memorizing(uid)).toBe(0);
  await app.until(() => timerNow.of.timer == null, 'the old data’s timer gone');
  await app.close();
  app = await phone.open(stack('dev'));
  await app.until(() => app.app.user != null && !app.app.loading, 'the account again');
  await app.untilSynced();
  expect(await readings(uid)).toEqual([]);
  expect([await memorizing(uid), timerNow.of.timer]).toEqual([0, null]);
  await app.close();
});

it('[ACCOUNT-1] [SESS-11] the account deleted: the time counted here for it goes too', async () => {
  const { phone, uid } = await account();
  const app = await open(phone);
  await app.untilSynced();
  await stored(app).setItem(TIME_KEY(uid), left());
  for (const [key, kept] of leftMemorizing()) await stored(app).setItem(key(uid), kept);
  await timer(app, 'start');
  expect(timerNow.of.timer).not.toBeNull();
  await app.act(async () => void (await (app.auth.deleteAccount as () => Promise<void>)()));
  for (const key of [TIME_KEY, MEM_TIMED, MEM_SESSION]) expect([key(uid), await stored(app).getItem(key(uid))]).toEqual([key(uid), null]);
  // The timer too, unsaved.
  expect(await stored(app).getItem('@revisely_reading_timer')).toBeNull();
  expect(timerNow.of.timer).toBeNull();
  await app.close();
});

it('[SET-9] [ACT-63] the store app’s Pace, on an account Revisely Dev wrote to, is what it would be without it; Dev’s is a usual day’s minutes', async () => {
  const { phone, uid } = await account();
  // Twelve days of twenty pages, five of them timed: ten minutes.
  const twenty = pagesRange(582, 601);
  const path = (k: number) => new Date(Date.UTC(2026, 10, 25 - k)).toISOString().slice(0, 10);
  const DAYS = Array.from({ length: 12 }, (_, k) => path(k + 1));
  const write = async (timed: { timedPages?: number[] }) => {
    for (const d of DAYS) {
      const at = `${d}T18:00:00.000Z`;
      await setServerDoc(`users/${uid}/sessions/${d}`, {
        id: d, date: d, state: 'COMPLETED', createdAt: timestamp(at), updatedAt: timestamp(at), completedAt: timestamp(at), durationMinutes: 10,
        assignedPages: twenty, totalAssignedPages: 20, pagesRevised: twenty, pagesSkipped: [], weaknessUpdates: [], completionPercentage: 100, ...timed,
      });
      await setServerDoc(`users/${uid}/revisions/${d}`, { id: d, uid, day: d, occurredAt: Date.parse(at), countsFor: d, source: 'session', pages: twenty, skipped: [], assigned: twenty, minutes: 10, recordings: [], ...timed });
    }
  };
  const pace = async (variant: 'dev' | null, expected: string) => {
    const app = await open(phone, variant);
    await app.until(() => app.app.logs.length === 12, 'the days');
    await go(app, (n) => n.navigate('Activity'));
    const said = () => (has(app, 'insights-row-pace-figure') ? plain(flatText(app.screen.getByTestId('insights-row-pace-figure', HIDDEN))) : null);
    await app.until(() => said() != null, `Pace's row (${variant ?? 'store'})`);
    await app.until(() => said() === expected, `Pace's row to say ${expected}, not ${said()} (${variant ?? 'store'})`);
    // As what is read from the server comes in over what the phone kept, too.
    await app.settle(300);
    expect(said()).toBe(expected);
    // Nor in what any screen of the store app is given, the server's copy in by now.
    expect(app.app.logs.some((l) => l.timedPages !== undefined)).toBe(variant === 'dev');
    await app.close();
  };
  await write({});
  await pace(null, '0.5 min a page');
  await write({ timedPages: twenty.slice(0, 5) });
  await pace(null, '0.5 min a page');
  await pace('dev', '10 min a day');
});

it('[ACT-53] off with nothing timed: Pace’s page and Consistency’s say so in one line that says how to turn it on; on, neither does', async () => {
  const { phone } = await account();
  const app = await open(phone);
  const session = await new Home(app).startSession();
  await pages(session, 3, 4);
  await session.back();
  await app.untilSynced();
  await go(app, (n) => n.navigate('Activity'));
  await app.until(() => has(app, 'insights-row-consistency-figure'), 'Activity’s rows');
  await go(app, (n) => n.navigate('ActivitySection', { section: 'pace' }));
  await app.until(() => has(app, 'pace-empty-line'), 'Pace’s line');
  const line = 'Your time isn’t counted. Turn on Count my time in Settings, Revision, or use the timer.';
  const last = (id: string) => plain(flatText(app.screen.getAllByTestId(id, HIDDEN).pop()!));
  expect(last('pace-empty-line')).toBe(line);
  await go(app, (n) => n.dispatch({ type: 'PUSH', payload: { name: 'ActivitySection', params: { section: 'consistency' } } }));
  await app.until(() => has(app, 'consistency-not-counted'), 'Consistency’s line');
  expect(last('consistency-not-counted')).toBe(line);
  expect(has(app, 'consistency-hours')).toBe(false);
  await go(app, (n) => n.dispatch({ type: 'POP_TO_TOP' }));
  await turn(app, true);
  await go(app, (n) => n.navigate('ActivitySection', { section: 'consistency' }));
  await app.until(() => has(app, 'consistency-weeks'), 'Consistency as it is');
  expect(has(app, 'consistency-not-counted')).toBe(false);
  await go(app, (n) => n.dispatch({ type: 'PUSH', payload: { name: 'ActivitySection', params: { section: 'pace' } } }));
  await app.until(() => has(app, 'pace-empty-line'), 'Pace’s line, counted');
  expect(last('pace-empty-line')).not.toBe(line);
  await app.close();
});
