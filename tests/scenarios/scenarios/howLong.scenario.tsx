// How long things take (BEHAVIOUR.md ACT-49 to ACT-52, HOME-13; Majd, Nov 30 2026: "build both options and make a toggle for me to
// pick one in dev", "it should be easy to open the page and figure out how long they typically spend on x"): the real Settings, Home
// and Activity of a Revisely Dev phone, against the emulators. What guards everyone else comes first.

import type { ReactElement } from 'react';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setServerDoc, timestamp } from '../harness/serverDocs';
import { Home, flatText } from '../harness/screens';
import { plain } from '../harness/words';
import { Phone, type Booted, type OpenApp, ramadanIntroSeen, revoMomentSeen } from '../harness/phone';

jest.mock('../../../src/lib/release/memorizing', () => ({ ...jest.requireActual('../../../src/lib/release/memorizing'), memorizingEnabled: () => true }));
jest.mock('../../../src/lib/release/memorizedInSettings', () => ({ ...jest.requireActual('../../../src/lib/release/memorizedInSettings'), memorizedInSettingsEnabled: () => true }));
jest.mock('../../../src/lib/release/homeV3', () => ({ ...jest.requireActual('../../../src/lib/release/homeV3'), homeV3Enabled: () => true, useHomeV3: () => true }));
jest.mock('../../../src/lib/release/homeRing', () => ({ ...jest.requireActual('../../../src/lib/release/homeRing'), homeRingEnabled: () => true }));
jest.mock('../../../src/lib/release/activityOneTab', () => ({ ...jest.requireActual('../../../src/lib/release/activityOneTab'), activityOneTabEnabled: () => true, useActivityOneTab: () => true }));
jest.mock('../../../src/lib/release/journalDesign', () => ({ ...jest.requireActual('../../../src/lib/release/journalDesign'), journalDesignEnabled: () => true }));

const TODAY = '2026-11-25';
const KEY = '@revisely_how_long:v1';
const ago = (k: number) => new Date(Date.UTC(2026, 10, 25 - k)).toISOString().slice(0, 10);

const stack =
  (variant: 'dev' | null) =>
  (mods: Booted): ReactElement => {
    const { React, require: req } = mods;
    req<{ default: { expoConfig: { extra: Record<string, unknown> } } }>('expo-constants').default.expoConfig.extra.variant = variant;
    const { NavigationContainer } = req<any>('@react-navigation/native');
    const { createNativeStackNavigator } = req<any>('@react-navigation/native-stack');
    const nav = req<{ navigation: { current: unknown } }>('./navRef');
    const { ReadingTimerProvider } = req<any>('src/context/ReadingTimerContext');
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
      h(
        NavigationContainer,
        { ref: (r: unknown) => (nav.navigation.current = r) },
        h(Stack.Navigator, { screenOptions: { headerShown: false, animation: 'none' } }, ...screens.map(([name, component]) => h(Stack.Screen, { key: name, name, component }))),
      ),
    );
  };

const HIDDEN = { includeHiddenElements: true } as const;
const has = (app: OpenApp, id: string) => app.screen.queryByTestId(id, HIDDEN) != null;
const text = (app: OpenApp, id: string) => {
  const all = app.screen.queryAllByTestId(id, HIDDEN);
  // A screen under another stays mounted: the one on top is the last.
  return all.length > 0 ? plain(flatText(all[all.length - 1])) : null;
};
const nav = (app: OpenApp) => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current;
async function go(app: OpenApp, how: (n: any) => void): Promise<void> {
  await app.act(async () => how(nav(app)));
  await app.idle(50);
}
async function tap(app: OpenApp, id: string): Promise<void> {
  await app.until(() => has(app, id), id);
  const all = app.screen.getAllByTestId(id);
  await app.act(async () => void app.mods.rtl.fireEvent.press(all[all.length - 1]));
  await app.idle(50);
}
/** The sheet acts once iOS reports it gone (SHEET-1), which the harness's Modal leaves to the test. */
async function choose(app: OpenApp, mode: string): Promise<void> {
  await tap(app, 'settings-how-long');
  await tap(app, `sheet-action-${mode}`);
  await app.act(async () => {
    const { Modal } = app.mods.require<any>('react-native');
    app.screen.UNSAFE_queryAllByType(Modal).forEach((m: { props: { onDismiss?: () => void } }) => m.props.onDismiss?.());
  });
  await app.idle(50);
}

/** Juz 30, five pages a day; for twelve days before today five pages in ten minutes each, but one day missed and one by hand. */
async function account(): Promise<{ phone: Phone; uid: string }> {
  setZone(ZONES.chicago);
  setNow(`${ago(14)} 08:00`);
  const phone = new Phone();
  const app = await newAccount(phone, { memorized: pagesRange(582, 604), user: { dailyPageCapacity: 5 } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  await markPreviewTester(uid);
  for (let k = 13; k >= 1; k--) {
    if (k === 3) continue;
    const day = ago(k);
    const at = `${day}T18:00:00.000Z`;
    const pages = pagesRange(582, 586);
    const hand = k === 5;
    if (!hand)
      await setServerDoc(`users/${uid}/sessions/${day}`, {
        id: day, date: day, state: 'COMPLETED', createdAt: timestamp(at), updatedAt: timestamp(at), completedAt: timestamp(at), durationMinutes: 10,
        assignedPages: pages, totalAssignedPages: 5, pagesRevised: pages, pagesSkipped: [], weaknessUpdates: [], completionPercentage: 100,
      });
    await setServerDoc(`users/${uid}/revisions/${hand ? 'hand' : day}`, {
      id: hand ? 'hand' : day, uid, day, occurredAt: Date.parse(at), countsFor: day, source: hand ? 'manual' : 'session', pages, skipped: [], assigned: hand ? [] : pages, minutes: hand ? null : 10, recordings: [],
    });
  }
  revoMomentSeen(phone, uid);
  ramadanIntroSeen(phone);
  setNow(`${TODAY} 09:00`);
  return { phone, uid };
}
async function open(phone: Phone, variant: 'dev' | null = 'dev'): Promise<OpenApp> {
  const app = await phone.open(stack(variant));
  await new Home(app).ready();
  await app.until(() => app.app.user?.previewTester === true && app.app.logs.length === 11, 'the account and its sessions');
  return app;
}
const activity = async (app: OpenApp) => {
  await go(app, (n) => n.navigate('Activity'));
  await app.until(() => has(app, 'insights-row-consistency-figure'), 'Activity’s rows, with their figures');
  await app.until(() => (text(app, 'calendar-week-line') ?? ' ') !== ' ', 'the week');
};
const settings = async (app: OpenApp) => {
  await go(app, (n) => n.navigate('Settings', { page: 'testing' }));
  await app.until(() => has(app, 'settings-how-long'), 'Testing');
};

it('[ACT-50] until one is chosen Revisely Dev has Pace as it is; the store app has it whatever the phone kept, and no choice', async () => {
  const { phone } = await account();
  let app = await open(phone);
  expect(text(app, 'today-detail')).not.toMatch(/about/);
  await activity(app);
  expect(has(app, 'insights-row-pace')).toBe(true);
  expect(has(app, 'calendar-week-time')).toBe(false);
  await settings(app);
  expect(text(app, 'settings-how-long')).toMatch(/Pace, as it is/);
  await app.close();
  for (const kept of ['time', 'rings', 'hour', 'home']) {
    phone.storage.set(KEY, kept);
    app = await open(phone, null);
    expect(text(app, 'today-detail')).not.toMatch(/about/);
    await activity(app);
    expect([kept, has(app, 'insights-row-pace'), has(app, 'calendar-week-time')]).toEqual([kept, true, false]);
    await go(app, (n) => n.navigate('Settings', { page: 'testing' }));
    await app.idle(50);
    expect(has(app, 'settings-how-long')).toBe(false);
    await app.close();
  }
});

it('[ACT-50] [ACT-49] [ACT-51] a ring a day, at once and for the next start: no Pace row, and Consistency’s page leads with how long a page takes', async () => {
  const { phone } = await account();
  let app = await open(phone);
  await activity(app);
  await settings(app);
  await choose(app, 'rings');
  expect(text(app, 'settings-how-long')).toMatch(/A ring a day/);
  await go(app, (n) => n.goBack());
  expect(has(app, 'insights-row-pace')).toBe(false);
  // Edit sections, and the line for what shows later, don't name it either.
  await tap(app, 'activity-edit-sections');
  expect(has(app, 'sections-item-pace')).toBe(false);
  await app.close();

  app = await open(phone);
  await activity(app);
  expect(has(app, 'insights-row-pace')).toBe(false);
  await tap(app, 'insights-row-consistency');
  await app.until(() => has(app, 'how-long-rings'), 'the rings');
  expect([text(app, 'how-long-revise-value'), text(app, 'how-long-revise-of')]).toEqual(['2 min', 'to revise a page']);
  expect(text(app, 'how-long-line')).toBe('About 10 minutes on a day you revise.');
  // Thirteen days since the first, today's not begun: one missed, one by hand.
  expect([text(app, 'clock-figure'), text(app, 'clock-words')]).toEqual(['12', 'of 14 days']);
  expect(String(app.screen.getByTestId('how-long-rings-path', HIDDEN).props.d).match(/M/g)).toHaveLength(11);
  expect(has(app, 'how-long-rings-dots')).toBe(true);
  // No range; the list button is Consistency as it is, with its range.
  expect(has(app, 'section-range')).toBe(false);
  await tap(app, 'how-long-weeks');
  await app.until(() => has(app, 'consistency-page'), 'Consistency as it is');
  expect(has(app, 'section-range')).toBe(true);
  await app.close();
});

/** What the turned page says at rest, and of what is lit. */
const says = (app: OpenApp, id: 'time-rest' | 'time-lit-words') => {
  const all = app.screen.queryAllByTestId(id, HIDDEN);
  return all.length > 0 ? plain(String(all[all.length - 1].props.accessibilityLabel)).replace(/‑/g, '-') : null;
};
async function step(app: OpenApp, actionName: 'increment' | 'decrement'): Promise<void> {
  await app.act(async () => void app.mods.rtl.fireEvent(app.screen.getByTestId('time-sun', HIDDEN), 'accessibilityAction', { nativeEvent: { actionName } }));
  await app.idle(50);
}

it('[ACT-50] [ACT-58] [ACT-59] Consistency and Pace as one: no Pace row; a page’s time first, then their days, juz and surahs, and what their plan takes', async () => {
  const { phone } = await account();
  const app = await open(phone);
  await activity(app);
  await settings(app);
  await choose(app, 'time');
  expect(text(app, 'settings-how-long')).toMatch(/Consistency and Pace as one/);
  await go(app, (n) => n.goBack());
  expect(has(app, 'insights-row-pace')).toBe(false);
  await tap(app, 'insights-row-consistency');
  await app.until(() => has(app, 'time-sun'), 'the drawing');
  expect([text(app, 'how-long-revise-value'), text(app, 'how-long-revise-of')]).toEqual(['2 min', 'to revise a page']);
  // Twelve of the fourteen days, one of them by hand.
  expect(text(app, 'time-sun-number')).toBe('12');
  expect(text(app, 'time-sun-unit')).toMatch(/^(of 14 )?days$/);
  expect(has(app, 'time-dots')).toBe(true);
  // Juz 30 at five pages a day, two minutes a page.
  expect(says(app, 'time-rest')).toBe('About 10 minutes. for your 5 pages a day. All 23 pages: about 45 minutes, over 5 days');
  await step(app, 'increment');
  expect(says(app, 'time-lit-words')).toBe('Wednesday 25 November. Nothing that day');
  await step(app, 'increment');
  expect(says(app, 'time-lit-words')).toBe('Tuesday 24 November. 10 minutes revising. 5 pages');
  // Five pages of the juz's 23 were ever timed: of the juz it says nothing, and it isn't offered. Of their surahs it does.
  expect(['day', 'juz', 'surah'].map((c) => has(app, `time-cut-${c}`))).toEqual([true, false, true]);
  await tap(app, 'time-cut-surah');
  await step(app, 'increment');
  expect(says(app, 'time-lit-words')).toMatch(/^An-Naba\. About 3 minutes to revise\. 2 pages, timed on 11 days$/);
  // Edit schedule is one tap away, and no range; the list button is Consistency as it is.
  await app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getByTestId('time-turned')));
  await app.idle(50);
  await tap(app, 'time-schedule');
  expect(nav(app).getCurrentRoute().name).toBe('PlanEdit');
  await go(app, (n) => n.goBack());
  expect(has(app, 'section-range')).toBe(false);
  await tap(app, 'how-long-weeks');
  await app.until(() => has(app, 'consistency-page'), 'Consistency as it is');
  await app.close();
});

it('[ACT-58] [SESS-12] with each page’s own time kept, a juz says its time and no "about"; read from the sessions, offline too; the store app reads none of it', async () => {
  const { phone, uid } = await account();
  // Juz 30 over five days, each page two minutes by itself, but the last day's three: the phone that counted them has them on the session.
  const juz = pagesRange(582, 604);
  for (let k = 13; k >= 9; k--) {
    const day = ago(k);
    const at = `${day}T18:00:00.000Z`;
    const pages = juz.slice((13 - k) * 5, (13 - k) * 5 + 5);
    const secs = Object.fromEntries(pages.map((p) => [p, k === 9 ? 180 : 120]));
    await setServerDoc(`users/${uid}/sessions/${day}`, {
      id: day, date: day, state: 'COMPLETED', createdAt: timestamp(at), updatedAt: timestamp(at), completedAt: timestamp(at), durationMinutes: 10,
      assignedPages: pages, totalAssignedPages: pages.length, pagesRevised: pages, pagesSkipped: [], weaknessUpdates: [], completionPercentage: 100, pageSecs: { aPhone: secs, another: { 9999: 5, [pages[0]]: -3 } },
    });
    await setServerDoc(`users/${uid}/revisions/${day}`, {
      id: day, uid, day, occurredAt: Date.parse(at), countsFor: day, source: 'session', pages, skipped: [], assigned: pages, minutes: 10, recordings: [], pageSecs: secs,
    });
  }
  phone.storage.set(KEY, 'time');
  let app = await open(phone);
  await activity(app);
  await tap(app, 'insights-row-consistency');
  await app.until(() => has(app, 'time-cut-juz'), 'the juz');
  await tap(app, 'time-cut-juz');
  await step(app, 'increment');
  // 20 pages of two minutes and 3 of three, and the later days' five (no times of their own) change nothing of them.
  expect(says(app, 'time-lit-words')).toMatch(/^Juz 30\. 50 minutes to revise\. 23 pages, timed on \d+ days$/);
  await app.close();
  await phone.goOffline();
  app = await phone.open(stack('dev'));
  await new Home(app).ready();
  await activity(app);
  await tap(app, 'insights-row-consistency');
  await app.until(() => has(app, 'time-cut-juz'), 'the juz, offline');
  await tap(app, 'time-cut-juz');
  await step(app, 'increment');
  expect(says(app, 'time-lit-words')).toMatch(/^Juz 30\. 50 minutes to revise\./);
  await app.close();
  await phone.goOnline();
  app = await open(phone, null);
  expect(app.app.logs.some((l) => 'pageSecs' in l)).toBe(false);
  await app.close();
});

it('[ACT-58] [SESS-12] reading and memorizing have their pages’ own times too: a sitting’s, and all a page was given up to its mark', async () => {
  const { phone, uid } = await account();
  for (let k = 5; k >= 1; k--) {
    const day = ago(k);
    const at = Date.parse(`${day}T20:00:00.000Z`);
    // Ten minutes on two pages: six and two of them in front of them, whatever the ten divided would say.
    await setServerDoc(`users/${uid}/reads/r${k}`, { id: `r${k}`, uid, day, occurredAt: at, source: 'auto', pages: [293, 294], minutes: 10, recordings: [], readingSessionId: `r${k}`, pageSecs: { 293: 360, 294: 120 } });
  }
  for (const [k, page] of [[12, 590], [10, 591], [8, 592]] as const) {
    const day = ago(k);
    const at = Date.parse(`${day}T20:00:00.000Z`);
    await setServerDoc(`users/${uid}/memorizations/${day}`, { id: day, uid, day, occurredAt: at, source: 'auto', pages: [page], minutes: 30, recordings: [] });
    // The page was worked on the day before as well.
    for (const [d, secs] of [[ago(k + 1), 900], [day, 1500]] as const)
      await setServerDoc(`users/${uid}/memorizing/s${d}`, { v: 1, day: d, startedAt: at, endedAt: at + secs * 1000, timedSecs: 0, heldSecs: secs, pages: [page], ayahs: [], recordings: [], takes: [], listened: null, pageSecs: { [String(page)]: secs }, updatedAt: timestamp(`${d}T20:00:00.000Z`) });
  }
  phone.storage.set(KEY, 'time');
  const app = await open(phone);
  await activity(app);
  await tap(app, 'insights-row-consistency');
  await app.until(() => has(app, 'how-long-read') && has(app, 'how-long-memorize'), 'reading and memorizing');
  await tap(app, 'how-long-read');
  await app.until(() => has(app, 'time-cut-juz'), 'the juz read');
  await tap(app, 'time-cut-juz');
  await step(app, 'increment');
  expect(says(app, 'time-lit-words')).toBe('Juz 15. 8 minutes to read. 2 of its 20 pages, timed on 5 days');
  await tap(app, 'how-long-memorize');
  await app.until(() => has(app, 'time-cut-juz'), 'the juz memorized');
  await step(app, 'increment');
  // 40 minutes for each of the three: fifteen the day before and twenty-five the day it was marked.
  expect(says(app, 'time-lit-words')).toMatch(/^Juz 30\. 2 hours to memorize\. 3 of its 23 pages, timed on 3 days$/);
  await app.close();
});

it('[ACT-59] today is in it as soon as something is revised, offline too, and the plan’s time is where it was', async () => {
  const { phone } = await account();
  phone.storage.set(KEY, 'time');
  const app = await open(phone);
  await activity(app);
  await tap(app, 'insights-row-consistency');
  await app.until(() => text(app, 'time-sun-number') === '12', 'twelve days');
  await go(app, (n) => n.dispatch({ type: 'POP_TO_TOP' }));
  await phone.goOffline();
  const session = await new Home(app).startSession();
  await session.swipeThrough(3);
  await session.back();
  await go(app, (n) => n.navigate('ActivitySection', { section: 'consistency' }));
  await app.until(() => text(app, 'time-sun-number') === '13', 'today in it');
  await step(app, 'increment');
  expect(says(app, 'time-lit-words')).toMatch(/^Wednesday 25 November\. /);
  expect(says(app, 'time-lit-words')).not.toMatch(/Nothing/);
  await app.close();
});

it('[ACT-51] today’s ring is there as soon as something is revised, offline too', async () => {
  const { phone } = await account();
  phone.storage.set(KEY, 'rings');
  const app = await open(phone);
  await activity(app);
  await tap(app, 'insights-row-consistency');
  await app.until(() => text(app, 'clock-figure') === '12', 'twelve days');
  await go(app, (n) => n.dispatch({ type: 'POP_TO_TOP' }));
  await phone.goOffline();
  const session = await new Home(app).startSession();
  await session.swipeThrough(3);
  await session.back();
  await go(app, (n) => n.navigate('ActivitySection', { section: 'consistency' }));
  await app.until(() => text(app, 'clock-figure') === '13', 'today in it');
  await app.close();
});

it('[ACT-52] today on a clock: no Pace row; the line under This week says the week’s time and opens how long today takes', async () => {
  const { phone } = await account();
  phone.storage.set(KEY, 'hour');
  const app = await open(phone);
  await activity(app);
  expect(has(app, 'insights-row-pace')).toBe(false);
  // Sunday to today, Wednesday: three days before it, one of them missed.
  await app.until(() => text(app, 'calendar-week-line') === '2 of 4 days revised · 20 min', 'the week’s time');
  await tap(app, 'calendar-week-time');
  await app.until(() => has(app, 'how-long-hour'), 'the hour');
  expect(text(app, 'how-long-revise-value')).toBe('2 min');
  expect(text(app, 'how-long-line')).toBe('Today’s 5 pages take about 10 minutes.');
  expect([text(app, 'clock-figure'), text(app, 'clock-words')]).toEqual(['10 min', 'today']);
  expect(has(app, 'section-range')).toBe(false);
  await go(app, (n) => n.dispatch({ type: 'POP_TO_TOP' }));
  const session = await new Home(app).startSession();
  await session.swipeThrough(2);
  await session.back();
  await app.untilSynced();
  await go(app, (n) => n.navigate('ActivitySection', { section: 'pace' }));
  await app.until(() => text(app, 'how-long-line') === 'Today’s 5 pages take about 10 minutes. About 6 minutes left.', 'what is left');
  expect(has(app, 'how-long-done')).toBe(true);
  await app.close();
});

it('[HOME-13] on Home: beside the juz how long today is, then how long is left, and nothing once it is done; no Pace row, and nothing on Activity’s week', async () => {
  const { phone } = await account();
  const app = await open(phone);
  await settings(app);
  await choose(app, 'home');
  await go(app, (n) => n.goBack());
  expect(text(app, 'today-detail')).toMatch(/Juz 30 · about 10 min · Change$/);
  expect(plain(app.screen.getByTestId('today-summary').props.accessibilityLabel)).toMatch(/about 10 min$/);
  await activity(app);
  expect([has(app, 'insights-row-pace'), has(app, 'calendar-week-time')]).toEqual([false, false]);
  await go(app, (n) => n.dispatch({ type: 'POP_TO_TOP' }));
  const home = new Home(app);
  let session = await home.startSession();
  await session.swipeThrough(2);
  await session.back();
  await app.until(() => /about 6 min left/.test(text(app, 'today-detail') ?? ''), 'what is left');
  session = await home.startSession();
  await session.swipeThrough(3);
  await session.back();
  await app.until(() => !/about/.test(text(app, 'today-detail') ?? 'about'), 'nothing once it is done');
  await app.close();
});
