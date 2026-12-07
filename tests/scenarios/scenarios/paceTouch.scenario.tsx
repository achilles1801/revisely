// Pace, "Touch to ask" (BEHAVIOUR.md ACT-67, one of Pace's versions, ACT-66): the real Activity and Pace's page of a Revisely Dev phone with that
// version picked, against the emulators: nothing timed, one page, a surah and a juz. How it is drawn and touched: PaceTouch.test; the bow: lib/pace/bow.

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
jest.mock('../../../src/lib/release/paceVariant', () => ({ ...jest.requireActual('../../../src/lib/release/paceVariant'), paceVariant: () => 'touch', usePaceVariant: () => 'touch' }));
jest.mock('../../../src/lib/release/journalDesign', () => ({ ...jest.requireActual('../../../src/lib/release/journalDesign'), journalDesignEnabled: () => true }));

const TODAY = '2026-11-25';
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



const PACE = async (app: OpenApp) => {
  await go(app, (n) => n.navigate('ActivitySection', { section: 'pace' }));
  await app.until(() => has(app, 'pace-touch'), 'Pace, Touch to ask');
};
/** A finger on the bow at a page, as the gesture handler sends it. */
async function touchPage(app: OpenApp, page: number): Promise<void> {
  const { fireGestureHandler, getByGestureTestId } = app.mods.require<any>('react-native-gesture-handler/jest-utils');
  const { State } = app.mods.require<any>('react-native-gesture-handler');
  const { bowLayout, pointAt, along } = app.mods.require<typeof import('../../../src/lib/pace/bow')>('src/lib/pace/bow');
  const all = app.screen.getAllByTestId('pace-touch-bow', HIDDEN);
  const { StyleSheet } = app.mods.require<any>('react-native');
  const bow = bowLayout(StyleSheet.flatten(all[all.length - 1].props.style).width);
  const at = pointAt(bow, along(page - 0.5), false);
  await app.act(async () => fireGestureHandler(getByGestureTestId('pace-touch-pan'), [{ state: State.BEGAN, x: at.x, y: at.y }, { state: State.ACTIVE, x: at.x, y: at.y }, { state: State.END, x: at.x, y: at.y }]));
  await app.idle(50);
}

/** A finger in the bow's middle, where the answer is. */
async function touchMiddle(app: OpenApp): Promise<void> {
  const { fireGestureHandler, getByGestureTestId } = app.mods.require<any>('react-native-gesture-handler/jest-utils');
  const { State } = app.mods.require<any>('react-native-gesture-handler');
  const { bowLayout } = app.mods.require<typeof import('../../../src/lib/pace/bow')>('src/lib/pace/bow');
  const all = app.screen.getAllByTestId('pace-touch-bow', HIDDEN);
  const { StyleSheet } = app.mods.require<any>('react-native');
  const bow = bowLayout(StyleSheet.flatten(all[all.length - 1].props.style).width);
  const [x, y] = [bow.cx, bow.cy - bow.r / 2];
  await app.act(async () => fireGestureHandler(getByGestureTestId('pace-touch-pan'), [{ state: State.BEGAN, x, y }, { state: State.ACTIVE, x, y }, { state: State.END, x, y }]));
  await app.idle(50);
}

it('[ACT-67] a juz and a surah timed: it opens on all they have; a finger on An-Naba asks about it, and Juz asks about Juz 30 at once; each with its time and its days', async () => {
  const { phone } = await account();
  const app = await open(phone);
  await activity(app);
  await PACE(app);
  await app.until(() => /^Revising all 23 pages$/.test(text(app, 'pace-touch-question') ?? ''), 'all they have');
  expect(has(app, 'pace-touch-time')).toBe(true);
  // A finger in the middle asks nothing (Dec 6 2026: it asked about the page at the top of the bow, Al-Kahf).
  await touchMiddle(app);
  expect(text(app, 'pace-touch-question')).toBe('Revising all 23 pages');
  await touchPage(app, 582);
  await app.until(() => text(app, 'pace-touch-question') === 'Revising An-Naba', 'An-Naba');
  expect(text(app, 'pace-touch-time')).toMatch(/min/);
  // Juz asks about the juz under the finger, with no second touch (Dec 6 2026: it kept An-Naba's answer until the next one).
  await tap(app, 'pace-touch-cut-juz');
  await app.until(() => text(app, 'pace-touch-question') === 'Revising Juz 30', 'Juz 30');
  // Five of its 23 pages were timed: it answers all the same, about, from those five.
  expect(has(app, 'pace-touch-about')).toBe(true);
  expect(text(app, 'pace-touch-from')).toBe('from 5 of 23 pages timed');
  await app.close();
});

it('[ACT-67] nothing timed: it says so and how to count; one page timed: it answers for all they have from it, about', async () => {
  setZone(ZONES.chicago);
  setNow(`${ago(3)} 08:00`);
  const phone = new Phone();
  const first = await newAccount(phone, { memorized: pagesRange(600, 604), user: { dailyPageCapacity: 5 } });
  const uid = first.uid;
  await first.untilSynced();
  await first.close();
  await markPreviewTester(uid);
  revoMomentSeen(phone, uid);
  ramadanIntroSeen(phone);
  setNow(`${TODAY} 09:00`);
  const none = await phone.open(stack('dev'));
  await new Home(none).ready();
  await activity(none);
  await PACE(none);
  await none.until(() => has(none, 'pace-touch-empty-line'), 'nothing timed');
  await none.close();

  const day = ago(1);
  const at = `${day}T18:00:00.000Z`;
  await setServerDoc(`users/${uid}/revisions/${day}`, { id: day, uid, day, occurredAt: Date.parse(at), countsFor: day, source: 'session', pages: [604], skipped: [], assigned: [604], minutes: 4, recordings: [] });
  const one = await phone.open(stack('dev'));
  await new Home(one).ready();
  await activity(one);
  await PACE(one);
  await one.until(() => has(one, 'pace-touch-time'), 'a time');
  // All five pages they have, at that one page's 4 minutes: about 20.
  expect([text(one, 'pace-touch-question'), text(one, 'pace-touch-time'), has(one, 'pace-touch-about')]).toEqual(['Revising all 5 pages', '20 minutes', true]);
  await one.close();
});
