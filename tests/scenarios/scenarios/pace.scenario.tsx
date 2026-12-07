// Pace, a question answered on a clock (BEHAVIOUR.md ACT-63, with a part's time ACT-58 and SESS-12; Majd, Dec 1 2026: "A: a question, answered on a clock: Chosen"): the real
// Activity and Pace's page of a Revisely Dev phone, against the emulators. How it is drawn and touched: PacePage.test; what it says:
// lib/pace.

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


const words = (app: OpenApp) => {
  const all = app.screen.queryAllByTestId('pace-words');
  const said = all[all.length - 1]?.props.accessibilityLabel as string | undefined;
  return said == null ? null : plain(said);
};
const says = (app: OpenApp, what: RegExp) => app.until(() => what.test(words(app) ?? ''), `the words ${what} (they are "${words(app)}")`);
/** An ActionSheet's row: it runs once iOS reports the sheet gone (SHEET-1). */
async function pick(app: OpenApp, key: string): Promise<void> {
  await tap(app, `sheet-action-${key}`);
  await app.act(async () => {
    const { Modal } = app.mods.require<any>('react-native');
    app.screen.UNSAFE_queryAllByType(Modal).forEach((m: { props: { onDismiss?: () => void } }) => m.props.onDismiss?.());
  });
  await app.idle(50);
}
async function pace(app: OpenApp): Promise<void> {
  await activity(app);
  await tap(app, 'insights-row-pace');
  await app.until(() => has(app, 'pace-page'), 'Pace’s page');
}

it('[ACT-63] Pace is a question answered on a clock: a surah by its own days, a page, all of it with what it asks of a day, and another amount that changes nothing', async () => {
  const { phone, uid } = await account();
  const app = await open(phone);
  await activity(app);
  // The row: a usual day of revising.
  expect(text(app, 'insights-row-pace-figure')).toMatch(/^10\s*min a day$/);
  await tap(app, 'insights-row-pace');
  await app.until(() => has(app, 'pace-page'), 'Pace’s page');
  // Five of Juz 30's 23 pages, ten minutes a day on eleven days: too little of the juz to say it, so the surah timed most lately.
  await says(app, /^Revising An-Naba takes about \d+ minutes\. on 11 days in the last 3 months$/);
  expect(has(app, 'pace-chip-juz')).toBe(false);
  expect(has(app, 'pace-kind-read')).toBe(false);
  // The magnifier: the surahs with a time, and Juz 30 not among what can be asked.
  await tap(app, 'pace-find');
  await app.until(() => has(app, 'find-sheet'), 'the magnifier');
  expect(app.screen.getAllByTestId('find-juz-30').pop()!.props.accessibilityState).toEqual({ disabled: true });
  await tap(app, 'find-surah-row-79');
  await says(app, /^Revising An-Nazi'at /);
  await tap(app, 'pace-chip-page');
  await says(app, /^Revising a page takes about 2 minutes\. on 11 days in the last 3 months$/);
  await tap(app, 'pace-chip-all');
  await says(app, /^Revising all 23 pages takes about 45 minutes\. at 5 pages a day\. 10 minutes a day, for 5 days$/);
  await tap(app, 'pace-words-rate');
  await pick(app, 'rate-2');
  await says(app, /at 2 pages a day\. would be 4 minutes a day, for 12 days$/);
  await app.untilSynced();
  // Nothing of the schedule changed.
  expect(app.app.user?.dailyPageCapacity).toBe(5);
  await app.close();
  void uid;
});

it('[ACT-63] another period is that period’s days; the days open as a month with their minutes; offline from the phone’s copy', async () => {
  const { phone } = await account();
  let app = await open(phone);
  await pace(app);
  await says(app, /^Revising An-Naba /);
  await tap(app, 'pace-words-period');
  await pick(app, 'week');
  // This week, from Sunday 22 November: the 23rd and the 24th (nothing was revised on the 22nd).
  await says(app, /on 2 days in this week$/);
  await tap(app, 'pace-words-days');
  await app.until(() => has(app, 'pace-calendar'), 'the month');
  expect(app.screen.getByTestId(`pace-calendar-${ago(1)}`).props.accessibilityLabel).toMatch(/^24 November, \d+ minutes$/);
  expect(text(app, 'pace-calendar-total')).toMatch(/^\d+ minutes revising An-Naba in November$/);
  await app.untilSynced();
  await app.close();
  await phone.goOffline();
  app = await open(phone);
  await pace(app);
  await says(app, /^Revising /);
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
  let app = await open(phone);
  await pace(app);
  await tap(app, 'pace-chip-juz');
  // 20 pages of two minutes and 3 of three, and the later days' five (no times of their own) change nothing of them.
  await says(app, /^Revising Juz 30 takes 50 minutes\. /);
  await app.close();
  await phone.goOffline();
  app = await phone.open(stack('dev'));
  await new Home(app).ready();
  await pace(app);
  await tap(app, 'pace-chip-juz');
  await says(app, /^Revising Juz 30 takes 50 minutes\. /);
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
  const app = await open(phone);
  await pace(app);
  await tap(app, 'pace-kind-read');
  await tap(app, 'pace-chip-juz');
  await says(app, /^Reading Juz 15 takes 8 minutes\. /);
  await tap(app, 'pace-kind-memorize');
  await tap(app, 'pace-chip-juz');
  // 40 minutes for each of the three: fifteen the day before and twenty-five the day it was marked.
  await says(app, /^Memorizing Juz 30 takes 2 hours\. /);
  await app.close();
});

// "Answer first" (ACT-68): Pace's version picked in Settings › Testing.
const answerFirst = (app: OpenApp) => app.mods.require<{ setPaceVariantForTests: (id: string | undefined) => void }>('src/lib/release/paceVariant').setPaceVariantForTests('answer');
const said = (app: OpenApp, id: string) => {
  const all = app.screen.queryAllByTestId(id, HIDDEN);
  const el = all[all.length - 1];
  return el ? plain(flatText(el)) : null;
};

it('[ACT-68] Answer first opens on the surah being revised, says how long in one line, and one sheet changes what is asked', async () => {
  const { phone } = await account();
  const app = await open(phone);
  await app.act(async () => answerFirst(app));
  await pace(app).catch(() => undefined);
  await app.until(() => has(app, 'pace-answer-page'), 'Answer first');
  await app.until(() => /^Revising An-Naba$/.test(said(app, 'pace-answer-question') ?? ''), 'the surah being revised');
  expect(said(app, 'pace-answer-time')).toMatch(/^about \d+ min$/);
  expect(said(app, 'pace-answer-where')).toBe('on 11 days in the last 3 months');
  // One sheet: a page, all of it, and the search.
  await tap(app, 'pace-answer-question');
  await app.until(() => has(app, 'pace-answer-sheet'), 'the sheet');
  expect(has(app, 'pace-answer-kind-revise')).toBe(false);
  // A row's name starts a line: "All 23 pages", not "all 23 pages" (the iOS pictures, Dec 7 2026).
  expect(said(app, 'pace-answer-row-all')).toMatch(/^All 23 pages/);
  // The search stays above the rows' own scroll view: in one with the field, a result's first tap with the keyboard up only put the
  // keyboard away (the iOS E2E app log, Dec 7 2026).
  const rows = app.screen.getAllByTestId('pace-answer-rows', HIDDEN).pop()!;
  expect(app.mods.rtl.within(rows).queryAllByTestId('pace-answer-search', HIDDEN)).toHaveLength(0);
  expect(app.mods.rtl.within(rows).queryAllByTestId('pace-answer-row-all', HIDDEN)).toHaveLength(1);
  await tap(app, 'pace-answer-row-page');
  await app.until(() => said(app, 'pace-answer-question') === 'Revising a page', 'a page');
  expect(said(app, 'pace-answer-time')).toBe('about 2 min');
  await tap(app, 'pace-answer-question');
  await tap(app, 'pace-answer-row-all');
  await app.until(() => said(app, 'pace-answer-question') === 'Revising all 23 pages', 'all of it');
  expect(said(app, 'pace-answer-time')).toBe('about 45 min');
  await tap(app, 'pace-answer-question');
  await app.act(async () => app.mods.rtl.fireEvent.changeText(app.screen.getAllByTestId('pace-answer-search').pop()!, 'nazi'));
  expect(has(app, 'pace-answer-row-surah-79')).toBe(true);
  expect(has(app, 'pace-answer-row-surah-78')).toBe(false);
  await tap(app, 'pace-answer-row-surah-79');
  await app.until(() => said(app, 'pace-answer-question') === "Revising An-Nazi'at", 'a surah found');
  // Nothing written.
  expect(app.app.user?.dailyPageCapacity).toBe(5);
  await app.close();
});

it('[ACT-68] Answer first with nothing timed says so; with one page timed, its surah’s share and the page', async () => {
  setZone(ZONES.chicago);
  setNow(`${ago(2)} 08:00`);
  const phone = new Phone();
  const first = await newAccount(phone, { memorized: pagesRange(582, 604), user: { dailyPageCapacity: 5 } });
  const uid = first.uid;
  await first.untilSynced();
  await first.close();
  await markPreviewTester(uid);
  revoMomentSeen(phone, uid);
  ramadanIntroSeen(phone);
  setNow(`${TODAY} 09:00`);
  let app = await phone.open(stack('dev'));
  await new Home(app).ready();
  await app.until(() => app.app.user?.previewTester === true, 'the account');
  await app.act(async () => answerFirst(app));
  await go(app, (n) => n.navigate('ActivitySection', { section: 'pace' }));
  await app.until(() => has(app, 'pace-answer-empty'), 'nothing timed');
  await app.close();
  // One page, one day: that day's own minutes, no "about".
  const day = ago(1);
  const at = `${day}T18:00:00.000Z`;
  await setServerDoc(`users/${uid}/revisions/${day}`, { id: day, uid, day, occurredAt: Date.parse(at), countsFor: day, source: 'session', pages: [604], skipped: [], assigned: [604], minutes: 3, recordings: [] });
  app = await phone.open(stack('dev'));
  await new Home(app).ready();
  await app.act(async () => answerFirst(app));
  await go(app, (n) => n.navigate('ActivitySection', { section: 'pace' }));
  await app.until(() => has(app, 'pace-answer-time'), 'an answer');
  // Page 604 is three short surahs: the one it opens on has its share of the day's 3 minutes; the page, all 3.
  expect(said(app, 'pace-answer-question')).toMatch(/^Revising (Al-Ikhlas|Al-Falaq|An-Nas)$/);
  expect(said(app, 'pace-answer-time')).toBe('about 1 min');
  // One day is named.
  expect(said(app, 'pace-answer-where')).toBe('on 24 November in the last 3 months');
  await tap(app, 'pace-answer-question');
  await tap(app, 'pace-answer-row-page');
  await app.until(() => said(app, 'pace-answer-question') === 'Revising a page', 'a page');
  expect(said(app, 'pace-answer-time')).toBe('about 3 min');
  await app.close();
});

it('[ACT-68] Answer first gives a surah and a juz with only a few of their pages timed, from those pages, and says so', async () => {
  setZone(ZONES.chicago);
  setNow(`${ago(2)} 08:00`);
  const phone = new Phone();
  // Al-Baqarah's first 20 pages memorized (Juz 1 less Al-Fatihah); 4 of them revised, 20 minutes.
  const first = await newAccount(phone, { memorized: pagesRange(2, 21), user: { dailyPageCapacity: 5 } });
  const uid = first.uid;
  await first.untilSynced();
  await first.close();
  await markPreviewTester(uid);
  revoMomentSeen(phone, uid);
  ramadanIntroSeen(phone);
  const day = ago(1);
  await setServerDoc(`users/${uid}/revisions/${day}`, { id: day, uid, day, occurredAt: Date.parse(`${day}T18:00:00.000Z`), countsFor: day, source: 'session', pages: [2, 3, 4, 5], skipped: [], assigned: [2, 3, 4, 5], minutes: 20, recordings: [] });
  setNow(`${TODAY} 09:00`);
  const app = await phone.open(stack('dev'));
  await new Home(app).ready();
  await app.until(() => app.app.user?.previewTester === true, 'the account');
  await app.act(async () => answerFirst(app));
  await go(app, (n) => n.navigate('ActivitySection', { section: 'pace' }));
  await app.until(() => has(app, 'pace-answer-time'), 'an answer');
  // Not hidden for being under half timed: the 20 pages at the 4's pace, never exact.
  expect(said(app, 'pace-answer-question')).toBe('Revising Al-Baqarah');
  expect(said(app, 'pace-answer-time')).toBe('about 1 h 40 min');
  expect(said(app, 'pace-answer-where')).toMatch(/^From 4 of your 20 pages timed ?on \d+ \w+ in the last 3 months$/);
  await tap(app, 'pace-answer-question');
  await app.until(() => has(app, 'pace-answer-row-juz-1'), 'the juz in the sheet');
  expect(has(app, 'pace-answer-row-surah-2')).toBe(true);
  await tap(app, 'pace-answer-row-juz-1');
  await app.until(() => said(app, 'pace-answer-question') === 'Revising Juz 1', 'the juz');
  expect(said(app, 'pace-answer-time')).toBe('about 1 h 40 min');
  expect(said(app, 'pace-answer-where')).toMatch(/^From 4 of your 20 pages timed/);
  await app.close();
});
