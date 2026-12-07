// Pace, "One number" (BEHAVIOUR.md ACT-65, one of ACT-66's versions; Majd, Dec 6 2026: "i rly just wanna how long it takes me to x on y
// thing in a simple manner"): the real Activity and Pace's page of a Revisely Dev phone with this version picked, against the emulators,
// as time comes in: nothing timed, one page, a surah, a juz, and days from months back (all time: Majd, Dec 7 2026, "shouldn't it just be
// all time always?"). How it is drawn and touched: OneNumberPace.test; what it says: lib/pace.

import type { ReactElement } from 'react';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setServerDoc, timestamp } from '../harness/serverDocs';
import { Home } from '../harness/screens';
import { plain } from '../harness/words';
import { Phone, type Booted, type OpenApp, ramadanIntroSeen, revoMomentSeen } from '../harness/phone';

jest.mock('../../../src/lib/release/memorizing', () => ({ ...jest.requireActual('../../../src/lib/release/memorizing'), memorizingEnabled: () => true }));
jest.mock('../../../src/lib/release/homeV3', () => ({ ...jest.requireActual('../../../src/lib/release/homeV3'), homeV3Enabled: () => true, useHomeV3: () => true }));
jest.mock('../../../src/lib/release/homeRing', () => ({ ...jest.requireActual('../../../src/lib/release/homeRing'), homeRingEnabled: () => true }));
jest.mock('../../../src/lib/release/activityOneTab', () => ({ ...jest.requireActual('../../../src/lib/release/activityOneTab'), activityOneTabEnabled: () => true, useActivityOneTab: () => true }));
jest.mock('../../../src/lib/release/journalDesign', () => ({ ...jest.requireActual('../../../src/lib/release/journalDesign'), journalDesignEnabled: () => true }));

const TODAY = '2026-12-06';
const ago = (k: number) => new Date(Date.UTC(2026, 11, 6 - k)).toISOString().slice(0, 10);

const stack = (mods: Booted): ReactElement => {
  const { React, require: req } = mods;
  req<{ default: { expoConfig: { extra: Record<string, unknown> } } }>('expo-constants').default.expoConfig.extra.variant = 'dev';
  req<{ setPaceVariantForTests: (id: string | undefined) => void }>('src/lib/release/paceVariant').setPaceVariantForTests('one-number');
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
    ...['Settings', 'ActiveRevision', 'PlanEdit', 'PlanDayEdit', 'ActivityAll', 'ActivityDay', 'ActivityMonth', 'Insights', 'QuranReader', 'LastRevised', 'PagesByStrength', 'Memorization'].map((n): [string, unknown] => [n, () => null]),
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
const last = (app: OpenApp, id: string) => {
  const all = app.screen.queryAllByTestId(id, HIDDEN);
  return all[all.length - 1];
};
const nav = (app: OpenApp) => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current;
async function tap(app: OpenApp, id: string): Promise<void> {
  await app.until(() => has(app, id), id);
  await app.act(async () => void app.mods.rtl.fireEvent.press(last(app, id)));
  await app.idle(50);
}
const answer = (app: OpenApp) => {
  const said = last(app, 'pace-one-answer')?.props.accessibilityLabel as string | undefined;
  return said == null ? null : plain(said);
};
const says = (app: OpenApp, what: RegExp) => app.until(() => what.test(answer(app) ?? ''), `the answer ${what} (it is "${answer(app)}")`);

/** Juz 30 memorized, nothing revised yet; the account made 200 days ago, so days months back are its own. */
async function account(): Promise<{ phone: Phone; uid: string }> {
  setZone(ZONES.chicago);
  setNow(`${ago(200)} 08:00`);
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
/** A revision of these pages k days ago, in these minutes, as a session's and Activity's (Activity's alone with `itemOnly`). */
async function revised(uid: string, k: number, pages: number[], minutes: number, itemOnly = false): Promise<void> {
  const day = ago(k);
  const at = `${day}T18:00:00.000Z`;
  if (!itemOnly) await setServerDoc(`users/${uid}/sessions/${day}`, {
    id: day, date: day, state: 'COMPLETED', createdAt: timestamp(at), updatedAt: timestamp(at), completedAt: timestamp(at), durationMinutes: minutes,
    assignedPages: pages, totalAssignedPages: pages.length, pagesRevised: pages, pagesSkipped: [], weaknessUpdates: [], completionPercentage: 100,
  });
  await setServerDoc(`users/${uid}/revisions/${day}`, { id: day, uid, day, occurredAt: Date.parse(at), countsFor: day, source: 'session', pages, skipped: [], assigned: pages, minutes, recordings: [] });
}
async function pace(phone: Phone, sessions: number): Promise<OpenApp> {
  const app = await phone.open(stack);
  await new Home(app).ready();
  await app.until(() => app.app.user?.previewTester === true && app.app.logs.length === sessions, 'the account and its sessions');
  await app.act(async () => nav(app).navigate('ActivitySection', { section: 'pace' }));
  await app.idle(50);
  await app.until(() => has(app, 'pace-page'), 'Pace’s page');
  // One screen, sized to fit: no scroll bar, no bounce (Majd, Dec 7 2026: "let's remove the scrolling bar on there").
  const scroll = last(app, 'activity-section-scroll');
  expect(scroll.props.showsVerticalScrollIndicator).toBe(false);
  expect(scroll.props.alwaysBounceVertical).toBe(false);
  return app;
}
const minutesSaid = (said: string | null): number => {
  const m = /(?:(\d+) hours? ?)?(?:(\d+) minutes)?$/.exec(said ?? '');
  return Number(m?.[1] ?? 0) * 60 + Number(m?.[2] ?? 0);
};

it('[ACT-65] One number, as time comes in: nothing timed says how to have it; one page; a surah; a juz, revising beside memorizing; all time', async () => {
  const { phone, uid } = await account();
  // Nothing timed.
  let app = await pace(phone, 0);
  await app.until(() => has(app, 'pace-empty-line'), 'the line for nothing timed');
  expect(has(app, 'pace-one-pick')).toBe(false);
  await app.close();

  // One page, once: page 582 is half of An-Naba (582–583), so it opens on the surah, "about"; a page is in the pill's list.
  await revised(uid, 9, [582], 3);
  app = await pace(phone, 1);
  await says(app, /^Revising An-Naba took about \d+ minutes$/);
  await tap(app, 'pace-one-pick');
  await tap(app, 'find-extra-page');
  await says(app, /^Revising a page takes about 3 minutes$/);
  expect(plain(last(app, 'pace-one-pick').props.accessibilityLabel)).toBe('About A page');
  await app.close();

  // An-Naba (pages 582–583) on three days: the surah timed most lately, its own days.
  await revised(uid, 7, [582, 583], 9);
  await revised(uid, 5, [582, 583], 11);
  app = await pace(phone, 3);
  await says(app, /^Revising An-Naba takes /);
  expect(last(app, 'pace-one-number')).toBeTruthy();
  // Juz 30 can be asked though little of it was timed: its time spread from those two pages, "about", what it is for and what it came from.
  await tap(app, 'pace-one-pick');
  await tap(app, 'find-juz-30');
  await says(app, /^Revising Juz 30 (takes|took) about \d+ (minutes|hours?)( \d+ minutes)?, for all 23 pages, based on the 2 you.ve timed$/);
  expect(plain(String(last(app, 'pace-one-line-0').props.children))).toBe('for all 23 pages');
  expect(plain(String(last(app, 'pace-one-from').props.children))).toBe('based on the 2 you’ve timed');
  await app.close();

  // The whole juz on two days, and memorizing besides: the juz, its time, and each way's own time for it.
  await revised(uid, 3, pagesRange(582, 604), 46);
  await revised(uid, 1, pagesRange(582, 604), 50);
  await setServerDoc(`users/${uid}/memorizations/m2`, { id: 'm2', uid, day: ago(2), occurredAt: Date.parse(`${ago(2)}T20:00:00.000Z`), source: 'auto', pages: [590], minutes: 40, recordings: [] });
  app = await pace(phone, 5);
  await says(app, /^Revising Juz 30 takes (about )?\d+ minutes$/);
  expect(plain(last(app, 'pace-one-way-revise').props.accessibilityLabel)).toMatch(/^Revising, \d+ minutes$/);
  await app.until(() => has(app, 'pace-one-way-memorize'), 'memorizing beside revising');
  await tap(app, 'pace-one-way-memorize');
  await says(app, /^Memorizing Juz 30 /);
  await app.untilSynced();
  await tap(app, 'pace-one-way-revise');
  await says(app, /^Revising Juz 30 takes (about )?\d+ minutes$/);
  const lately = minutesSaid(answer(app));
  await app.close();

  // All time: two slow days with the whole juz, six months back (past the 180 days Pace's page read before), count with the two of this
  // week, and nothing says from when.
  await revised(uid, 190, pagesRange(582, 604), 90, true);
  await revised(uid, 185, pagesRange(582, 604), 90, true);
  app = await pace(phone, 5);
  await tap(app, 'pace-one-way-revise');
  await app.until(
    () => /^Revising Juz 30 takes /.test(answer(app) ?? '') && minutesSaid(answer(app)) > lately,
    `revising Juz 30's time with the days months back (it is "${answer(app)}", was ${lately} minutes)`,
  );
  expect(has(app, 'pace-one-days')).toBe(false);
  // Nothing of theirs was changed by looking.
  expect(app.app.user?.dailyPageCapacity).toBe(5);
  await app.close();
});
