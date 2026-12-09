// The clock on the page (BEHAVIOUR.md SESS-16, Revisely Dev; Majd, Dec 9 2026: "should we restrict the timer feature to only be visible
// in the mushaf and just make the automatic timer the default but display a simple ui piece for it that can be paused manually?"):
// Settings › Testing › Clock, One clock, on the real Settings, session and timer of a Revisely Dev phone, against the emulators and rules.

import type { ReactElement } from 'react';
import { advance, MINUTE, setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { getServerDoc } from '../harness/serverDocs';
import { Home, flatText, type Session } from '../harness/screens';
import { plain } from '../harness/words';
import { Phone, type Booted, type OpenApp, ramadanIntroSeen, revoMomentSeen } from '../harness/phone';

jest.mock('../../../src/lib/release/homeV3', () => ({ ...jest.requireActual('../../../src/lib/release/homeV3'), homeV3Enabled: () => true, useHomeV3: () => true }));
jest.mock('../../../src/lib/release/homeRing', () => ({ ...jest.requireActual('../../../src/lib/release/homeRing'), homeRingEnabled: () => true }));

const TODAY = '2026-11-25';
const HIDDEN = { includeHiddenElements: true } as const;

function stack(mods: Booted): ReactElement {
  const { React, require: req } = mods;
  req<{ default: { expoConfig: { extra: Record<string, unknown> } } }>('expo-constants').default.expoConfig.extra.variant = 'dev';
  const { NavigationContainer } = req<any>('@react-navigation/native');
  const { createNativeStackNavigator } = req<any>('@react-navigation/native-stack');
  const nav = req<{ navigation: { current: unknown } }>('./navRef');
  const { ReadingTimerProvider } = req<any>('src/context/ReadingTimerContext');
  const Stack = createNativeStackNavigator();
  const h = React.createElement;
  const screens: [string, unknown][] = [
    ['Dashboard', req<any>('src/screens/main/DashboardScreen').default],
    ['Settings', req<any>('src/screens/main/SettingsScreen').default],
    ['ActiveRevision', req<any>('src/screens/revision/ActiveRevisionScreen').default],
    ...['Activity', 'ActivitySection', 'PlanEdit', 'PlanDayEdit', 'ActivityAll', 'ActivityDay', 'ActivityMonth', 'Insights', 'QuranReader', 'LastRevised', 'PagesByStrength', 'Memorization'].map(
      (n): [string, unknown] => [n, () => null],
    ),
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
}

const has = (app: OpenApp, id: string) => app.screen.queryByTestId(id, HIDDEN) != null;
const shown = (app: OpenApp) => plain(flatText(app.screen.getByTestId('clock-chip-clock', HIDDEN)));
const nav = (app: OpenApp) => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current;
async function go(app: OpenApp, how: (n: any) => void): Promise<void> {
  await app.act(async () => how(nav(app)));
  await app.idle(50);
}
/** A tap on the clock, as someone does: the controls hide while reading, and a tap on the page brings them back. */
async function tap(app: OpenApp, session: Session, id: string): Promise<void> {
  await app.until(() => has(app, id), id);
  if (!app.screen.queryByTestId(id)) await session.tapPage();
  await app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getByTestId(id)));
  await app.idle(50);
}

/** Juz 30, five pages a day, of a tester; Count my time never touched. */
async function account(): Promise<Phone> {
  setZone(ZONES.chicago);
  setNow(`${TODAY} 08:00`);
  const phone = new Phone();
  const app = await newAccount(phone, { memorized: pagesRange(582, 604), user: { dailyPageCapacity: 5 } });
  await app.untilSynced();
  await app.close();
  await markPreviewTester(app.uid);
  revoMomentSeen(phone, app.uid);
  ramadanIntroSeen(phone);
  setNow(`${TODAY} 09:00`);
  return phone;
}
/** The app, with Settings › Testing › Clock as picked. */
async function open(phone: Phone, clock: 'current' | 'clock'): Promise<OpenApp> {
  const app = await phone.open(stack);
  app.mods.require<typeof import('../../../src/lib/release/clockOnPage')>('src/lib/release/clockOnPage').setClockForTests(clock);
  await new Home(app).ready();
  await app.until(() => app.app.user?.previewTester === true, 'the account');
  return app;
}
async function page(app: OpenApp, session: Session, minutes: number): Promise<void> {
  advance(minutes * MINUTE);
  await session.swipe();
  await app.idle(50);
}

it('[SESS-16] One clock: Count my time is on until turned off; the revision’s clock is in the timer’s place, and a tap pauses it', async () => {
  const phone = await account();
  const app = await open(phone, 'clock');
  const uid = app.uid;
  await go(app, (n) => n.navigate('Settings', { page: 'revision' }));
  await app.until(() => has(app, 'count-time-switch'), 'Count my time');
  expect(app.screen.getByTestId('count-time-switch', HIDDEN).props.value).toBe(true);
  await go(app, (n) => n.goBack());

  const session = await new Home(app).startSession();
  await app.until(() => has(app, 'clock-chip-running'), 'the clock');
  expect(has(app, 'timer-chip-idle')).toBe(false);
  await page(app, session, 2);
  expect(shown(app)).toBe('2:00');

  // Paused: five minutes and a page turned count nothing.
  await tap(app, session, 'clock-chip-running');
  await app.until(() => has(app, 'clock-chip-paused'), 'paused');
  await page(app, session, 5);
  expect(shown(app)).toBe('2:00');

  // Going on: it counts again.
  await tap(app, session, 'clock-chip-paused');
  await app.until(() => has(app, 'clock-chip-running'), 'counting again');
  await page(app, session, 1);
  expect(shown(app)).toBe('3:00');
  await session.back();
  await app.untilSynced();
  expect((await getServerDoc(`users/${uid}/sessions/${TODAY}`))?.durationMinutes).toBe(3);
  await app.close();
});

it('[SESS-16] Count my time turned off, or Current picked: the timer as before', async () => {
  const phone = await account();
  let app = await open(phone, 'clock');
  await go(app, (n) => n.navigate('Settings', { page: 'revision' }));
  await app.until(() => has(app, 'count-time-switch'), 'Count my time');
  await app.act(async () => void app.mods.rtl.fireEvent(app.screen.getByTestId('count-time-switch', HIDDEN), 'valueChange', false));
  await app.until(() => app.app.user?.countTime === false, 'turned off');
  await go(app, (n) => n.goBack());
  let session = await new Home(app).startSession();
  await app.until(() => has(app, 'timer-chip-idle'), 'the timer');
  expect(has(app, 'clock-chip-running')).toBe(false);
  await session.back();
  await app.close();

  app = await open(phone, 'current');
  session = await new Home(app).startSession();
  await app.until(() => has(app, 'timer-chip-idle'), 'the timer');
  expect(has(app, 'clock-chip-running')).toBe(false);
  await session.back();
  await app.close();
});
