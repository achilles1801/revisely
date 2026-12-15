// A memorizing goal (BEHAVIOUR.md MEM-17, Revisely Dev; Majd, Nov 30 2026: "i thought a goal would be a pre req to memorizing ...
// then we’d need to build a way or ui for users to create a goal"): the real Activity, Memorization's page and the day, the real
// outbox, and the real rules on the field.

import type { ReactElement } from 'react';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { getServerDoc, setServerDoc } from '../harness/serverDocs';
import { Home, flatText } from '../harness/screens';
import { Phone, type Booted, type OpenApp, ramadanIntroSeen, revoMomentSeen } from '../harness/phone';

// Every phone has modules of its own, so the switches are mocked with variables (setXForTests in this file would do nothing).
let mockMemorizing = true;
let mockBeginner = false;
jest.mock('../../../src/lib/release/memorizing', () => ({ ...jest.requireActual('../../../src/lib/release/memorizing'), memorizingEnabled: () => mockMemorizing }));
jest.mock('../../../src/lib/release/memorizedInSettings', () => ({ ...jest.requireActual('../../../src/lib/release/memorizedInSettings'), memorizedInSettingsEnabled: () => true }));
jest.mock('../../../src/lib/release/activityOneTab', () => ({ ...jest.requireActual('../../../src/lib/release/activityOneTab'), activityOneTabEnabled: () => true, useActivityOneTab: () => true }));
jest.mock('../../../src/lib/release/beginnerPath', () => ({ ...jest.requireActual('../../../src/lib/release/beginnerPath'), beginnerPathEnabled: () => mockBeginner }));

const MONDAY = '2026-11-02';

beforeEach(() => {
  mockMemorizing = true;
  mockBeginner = false;
});

/** Home with the real Activity, a section's page, a day and Memorized pages behind it, as the store app has them from 1.0.5. */
function devStack(mods: Booted): ReactElement {
  const { React, require: req } = mods;
  // Memorization's page as the store app ships it from 1.0.5: Surah as hero (MEM-20, lib/release/devFeatures' picks); under Jest it
  // is Original unless picked. Set in this phone's own modules (each boot loads them afresh).
  req<typeof import('../../../src/lib/release/memorizationPage')>('src/lib/release/memorizationPage').setMemorizationPageForTests('surahHero');
  const { NavigationContainer } = req<any>('@react-navigation/native');
  const { createNativeStackNavigator } = req<any>('@react-navigation/native-stack');
  const nav = req<{ navigation: { current: unknown } }>('./navRef');
  const { ReadingTimerProvider } = req<any>('src/context/ReadingTimerContext');
  const Stack = createNativeStackNavigator();
  const h = React.createElement;
  const Elsewhere = () => null;
  return h(
    ReadingTimerProvider,
    null,
    h(
      NavigationContainer,
      { ref: (r: unknown) => (nav.navigation.current = r) },
      h(
        Stack.Navigator,
        { screenOptions: { headerShown: false, animation: 'none' } },
        h(Stack.Screen, { name: 'Dashboard', component: req<any>('src/screens/main/DashboardScreen').default }),
        h(Stack.Screen, { name: 'Activity', component: req<any>('src/screens/activity/ActivityScreen').default }),
        h(Stack.Screen, { name: 'ActivitySection', component: req<any>('src/screens/activity/ActivitySectionScreen').default }),
        h(Stack.Screen, { name: 'ActivityDay', component: req<any>('src/screens/activity/ActivityDayScreen').default }),
        h(Stack.Screen, { name: 'Memorization', component: req<any>('src/screens/main/MemorizationScreen').default }),
        ...['ActiveRevision', 'Settings', 'PlanEdit', 'PlanDayEdit', 'ActivityAll', 'ActivityMonth', 'Insights', 'QuranReader', 'LastRevised', 'PagesByStrength'].map((name) =>
          h(Stack.Screen, { key: name, name, component: Elsewhere }),
        ),
      ),
    ),
  );
}

const has = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID) != null;
const text = (app: OpenApp, testID: string) => {
  const el = app.screen.queryByTestId(testID);
  return el ? flatText(el).replace(/ /g, ' ') : null;
};
async function tap(app: OpenApp, testID: string): Promise<void> {
  await app.until(() => has(app, testID), testID);
  await app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getByTestId(testID)));
  await app.idle(50);
}
async function go(app: OpenApp, how: (nav: any) => void): Promise<void> {
  const { navigation } = app.mods.require<{ navigation: { current: any } }>('./navRef');
  await app.act(async () => how(navigation.current));
  await app.idle(50);
}
const onServer = async (uid: string) => (await getServerDoc(`users/${uid}`))?.memorizing;

/** The alerts asked, each answered with `answer`. */
function answer(app: OpenApp, label: string): { title: string; body: string; buttons: string[] }[] {
  const { Alert } = app.mods.require<typeof import('react-native')>('react-native');
  const seen: { title: string; body: string; buttons: string[] }[] = [];
  (Alert as { alert: unknown }).alert = (title: string, body?: string, buttons?: { text?: string; onPress?: () => void }[]) => {
    seen.push({ title, body: body ?? '', buttons: (buttons ?? []).map((b) => b.text ?? '') });
    buttons?.find((b) => b.text === label)?.onPress?.();
  };
  return seen;
}

async function account(memorized = pagesRange(562, 604)): Promise<{ phone: Phone; uid: string }> {
  setZone(ZONES.chicago);
  setNow(`${MONDAY} 08:00`);
  const phone = new Phone();
  const app = await newAccount(phone, { memorized, user: { dailyPageCapacity: 5 } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  await markPreviewTester(uid);
  revoMomentSeen(phone, uid);
  ramadanIntroSeen(phone);
  return { phone, uid };
}

async function openPage(phone: Phone): Promise<OpenApp> {
  const app = await phone.open(devStack);
  await new Home(app).ready();
  await go(app, (n) => n.navigate('ActivitySection', { section: 'memorization' }));
  await app.until(() => has(app, 'insights-memorization'), 'Memorization');
  return app;
}

const HALF = { kind: 'pages', n: 0.5 };
const plain = (over: object = {}) => ({ goal: HALF, rest: [], hidden: false, pausedOn: null, past: [], ...over });

it('[MEM-17] set from Memorization’s page: kept on the server as the rules hold it, in ⋯ in words; days off changed the week after hold from then on', async () => {
  const { phone, uid } = await account();
  setNow(`${MONDAY} 09:00`);
  const app = await openPage(phone);
  expect(has(app, 'memorizing-menu')).toBe(false);
  expect(has(app, 'section-range')).toBe(false);
  expect(text(app, 'memorizing-set-goal')).toContain('Set a memorizing goal');

  await tap(app, 'memorizing-set-goal');
  await app.until(() => has(app, 'goal-sheet'), 'the sheet');
  // An amount or a time: sessions are timed (MEM-19). The tab that shows is what is saved.
  expect(has(app, 'goal-kind')).toBe(true);
  await tap(app, 'goal-kind-time');
  expect(has(app, 'goal-minutes-20')).toBe(true);
  await tap(app, 'goal-kind-amount');
  await tap(app, 'goal-day-5');
  await tap(app, 'goal-save');
  await app.until(() => has(app, 'memorizing-menu'), '⋯');
  expect(has(app, 'memorizing-set-goal')).toBe(false);
  await app.untilSynced();
  expect(await onServer(uid)).toEqual(plain({ rest: [5] }));

  await tap(app, 'memorizing-menu');
  await app.until(() => app.screen.queryByText('Half a page a day, not Fridays') != null, 'the goal in words');
  await app.close();

  setNow('2026-11-11 09:00');
  const later = await openPage(phone);
  await tap(later, 'memorizing-menu');
  await later.act(async () => void later.mods.rtl.fireEvent.press(later.screen.getByText('Goal')));
  await later.until(() => has(later, 'goal-sheet'), 'the sheet, from ⋯');
  expect(later.screen.getByTestId('goal-day-5').props.accessibilityState.checked).toBe(false);
  await tap(later, 'goal-pages-1');
  await tap(later, 'goal-day-5');
  await tap(later, 'goal-day-6');
  await tap(later, 'goal-save');
  await later.idle(50);
  await later.untilSynced();
  expect(await onServer(uid)).toEqual(plain({ goal: { kind: 'pages', n: 1 }, rest: [6], past: [{ to: '2026-11-10', rest: [5], paused: false }] }));
  await later.close();
});

it('[MEM-17] offline it shows at once, is still there after a restart, and is sent later as a change of its own', async () => {
  const { phone, uid } = await account();
  setNow(`${MONDAY} 09:00`);
  const app = await openPage(phone);
  await phone.goOffline();
  await tap(app, 'memorizing-set-goal');
  await tap(app, 'goal-save');
  await app.until(() => has(app, 'memorizing-menu'), '⋯, offline');
  expect(await onServer(uid)).toBeUndefined();
  const outbox = app.mods.require<typeof import('../../../src/lib/offline/outbox')>('src/lib/offline/outbox');
  expect(outbox.pendingEntries(uid).map((e) => e.op)).toEqual([{ kind: 'user', fields: { memorizing: plain() } }]);
  await app.close();

  // Started again with no connection, it's still there.
  const again = await openPage(phone);
  expect(has(again, 'memorizing-menu')).toBe(true);
  await phone.goOnline();
  await again.untilSynced();
  expect(await onServer(uid)).toEqual(plain());
  await again.close();
});

it('[MEM-17] Remove goal takes it away at once, with Undo; what went with it is kept, and a goal set again goes on from it', async () => {
  const { phone, uid } = await account();
  const past = [{ to: '2026-10-01', rest: [5, 6], paused: false }, { to: '2026-10-20', rest: [5], paused: true }];
  await setServerDoc(`users/${uid}`, { memorizing: plain({ rest: [5], past }) });
  setNow(`${MONDAY} 09:00`);
  const app = await openPage(phone);
  await app.until(() => has(app, 'memorizing-menu'), '⋯');
  const asked = answer(app, 'Cancel');
  const remove = async () => {
    await tap(app, 'memorizing-menu');
    await app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getByText('Remove goal')));
    await app.until(() => has(app, 'memorizing-set-goal'), 'the page without one');
  };
  await remove();
  expect(has(app, 'memorizing-menu')).toBe(false);
  expect(app.screen.queryByText('Goal removed')).toBeTruthy();
  await app.untilSynced();
  expect(await onServer(uid)).toEqual(plain({ goal: null, rest: [5], past }));

  await app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getByText('Undo')));
  await app.until(() => has(app, 'memorizing-menu'), 'the goal back');
  await app.untilSynced();
  expect(await onServer(uid)).toEqual(plain({ rest: [5], past }));

  // Away for good: restarted it is still away, the sheet opens on the days off as they were, and what held before is still there.
  await remove();
  await app.untilSynced();
  expect(asked).toEqual([]);
  await app.close();
  const again = await openPage(phone);
  await tap(again, 'memorizing-set-goal');
  expect(again.screen.getByTestId('goal-day-5').props.accessibilityState.checked).toBe(false);
  await tap(again, 'goal-pages-1');
  await tap(again, 'goal-save');
  await again.until(() => has(again, 'memorizing-menu'), '⋯ again');
  await again.untilSynced();
  expect(await onServer(uid)).toEqual(plain({ goal: { kind: 'pages', n: 1 }, rest: [5], past }));
  await again.close();
});

it('[MEM-17] Activity’s row is there for someone starting: “Set a memorizing goal” with nothing memorized, its pages with some', async () => {
  const { phone, uid: startingUid } = await account([]);
  setNow(`${MONDAY} 09:00`);
  const row = async (on: Phone) => {
    const app = await on.open(devStack);
    await new Home(app).ready();
    await go(app, (n) => n.navigate('Activity'));
    await app.until(() => has(app, 'insights-rows'), 'the rows');
    await app.idle(300);
    return app;
  };
  const starting = await row(phone);
  await starting.until(() => text(starting, 'insights-row-memorization-name') === 'Set a memorizing goal', 'the row’s words');
  await tap(starting, 'insights-row-memorization');
  await starting.until(() => has(starting, 'memorizing-set-goal'), 'the way in, on the page');
  await starting.close();

  // A goal taken away is no goal: the same words.
  await setServerDoc(`users/${startingUid}`, { memorizing: plain({ goal: null, rest: [5] }) });
  const away = await row(phone);
  await away.until(() => away.app.user?.memorizing?.goal === null, 'the goal, taken away');
  expect(text(away, 'insights-row-memorization-name')).toBe('Set a memorizing goal');
  await away.close();

  // Pages marked at sign-up, with no day: the row was hidden from them, and now says their pages.
  const { phone: before } = await account();
  setNow(`${MONDAY} 09:00`);
  const some = await row(before);
  await some.until(() => /^43/.test(text(some, 'insights-row-memorization-figure') ?? ''), 'the pages');
  expect(text(some, 'insights-row-memorization-name')).toBe('Memorization');
  await some.close();
  // (Memorizing switched off, the store app before 1.0.5, had no row: no app is that now.)
});

it('[MEM-17] offered once, under today’s Memorized entry: the link sets a goal there, and it never comes again', async () => {
  const { phone, uid } = await account();
  setNow(`${MONDAY} 09:00`);
  const app = await phone.open(devStack);
  await new Home(app).ready();
  const { queueChange } = app.mods.require<typeof import('../../../src/lib/offline/queue')>('src/lib/offline/queue');
  // Yesterday's entry is no time to offer it, and takes nothing from today's.
  await app.act(async () => void (await queueChange({ kind: 'memorization.mark', day: '2026-11-01', pages: [560], at: Date.now() })));
  await app.untilSynced();
  await go(app, (n) => n.navigate('ActivityDay', { date: '2026-11-01' }));
  await app.until(() => has(app, 'activity-block-memorized'), 'yesterday’s Memorized block');
  await app.idle(300);
  expect(has(app, 'activity-goal-offer')).toBe(false);
  await go(app, (n) => n.goBack());
  await app.act(async () => void (await queueChange({ kind: 'memorization.mark', day: MONDAY, pages: [561], at: Date.now() })));
  await app.untilSynced();
  await go(app, (n) => n.navigate('ActivityDay', { date: MONDAY }));
  await app.until(() => has(app, 'activity-goal-offer'), 'the offer');
  expect(text(app, 'activity-goal-offer')).toBe('Memorizing most days?');
  await tap(app, 'activity-goal-offer-set');
  await tap(app, 'goal-save');
  await app.until(() => text(app, 'activity-goal-offer') === 'Your goal: half a page a day', 'the goal, in its place');
  expect(has(app, 'activity-goal-offer-set')).toBe(false);
  await app.untilSynced();
  expect(await onServer(uid)).toEqual(plain());
  await app.close();

  // The goal taken away, the offer still doesn't come back, after a restart too.
  await setServerDoc(`users/${uid}`, { memorizing: null });
  const again = await phone.open(devStack);
  await new Home(again).ready();
  await go(again, (n) => n.navigate('ActivityDay', { date: MONDAY }));
  await again.until(() => has(again, 'activity-block-memorized'), 'the Memorized block');
  await again.idle(300);
  expect(has(again, 'activity-goal-offer')).toBe(false);
  await again.close();
});

it('[MEM-17] a beginner’s Home and a whole Qur’an are offered no goal, and one kept from before is out of sight until that changes', async () => {
  const { phone, uid } = await account();
  await setServerDoc(`users/${uid}`, { memorizing: plain(), path: 'beginner' });
  setNow(`${MONDAY} 09:00`);
  const shown = async () => {
    const app = await openPage(phone);
    await app.idle(200);
    const out = { menu: has(app, 'memorizing-menu'), set: has(app, 'memorizing-set-goal') };
    await app.close();
    return out;
  };
  // 43 pages outside its path finish it (BEGIN-10), so its Home is turned on by hand.
  mockBeginner = true;
  await setServerDoc(`users/${uid}`, { beginnerHome: 'on' });
  expect(await shown()).toEqual({ menu: false, set: false });
  await setServerDoc(`users/${uid}`, { beginnerHome: 'off' });
  expect(await shown()).toEqual({ menu: true, set: false });

  const whole = await account(pagesRange(1, 604));
  const app = await openPage(whole.phone);
  await app.idle(200);
  expect([has(app, 'memorizing-menu'), has(app, 'memorizing-set-goal')]).toEqual([false, false]);
  await app.close();
});

it('[MEM-17] with the switch off nothing of it shows, and the page has its range', async () => {
  const { phone, uid } = await account();
  await setServerDoc(`users/${uid}`, { memorizing: plain() });
  mockMemorizing = false;
  setNow(`${MONDAY} 09:00`);
  const app = await openPage(phone);
  await app.idle(200);
  expect([has(app, 'memorizing-menu'), has(app, 'memorizing-set-goal'), has(app, 'section-range')]).toEqual([false, false, true]);
  await app.close();
});
