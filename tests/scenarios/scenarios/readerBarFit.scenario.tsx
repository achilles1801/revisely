// The reader's controls fit its bar (BEHAVIOUR.md READ-5; Majd, Dec 4 2026: "bottom right timer gets messed up when u listen to a
// reciter or even pause it"). On his Pro Max, in Revisely Dev, Al-Isra's first page with a reciter playing, Recite's eye and mic
// and the timer running: the timer was pushed off the bar's end and read "0:0". The real reader in the real app, its bar laid out
// as the phone does (jest/staticFit, which errs wide) at the Pro Max's width; every case of the bar is in
// src/components/reader/__tests__/barFit.test.tsx.

import type { ReactElement } from 'react';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { Home } from '../harness/screens';
import { Phone, type Booted, type OpenApp, ramadanIntroSeen, revoMomentSeen } from '../harness/phone';
import { find, tooWide, widthOf, type HostNode } from '../../../jest/staticFit';

jest.mock('../../../src/lib/variant', () => ({ ...jest.requireActual('../../../src/lib/variant'), isDevVariant: () => true }));
jest.mock('../../../src/lib/recite/micSource', () => ({
  ...jest.requireActual('../../../src/lib/recite/micSource'),
  isMicStreamAvailable: () => true,
  startMicStream: jest.fn(async () => ({ stop: jest.fn(async () => undefined) })),
}));
// The checker sleeps on Cloud Run; nothing here reaches it.
jest.mock('../../../src/lib/reciteCheck/service', () => ({ ...jest.requireActual('../../../src/lib/reciteCheck/service'), warmUpReciteCheck: jest.fn() }));
// An icon is as wide as its size, as the phone draws it.
jest.mock('@expo/vector-icons', () => {
  const { Text } = jest.requireActual('react-native');
  const { createElement } = jest.requireActual('react');
  return {
    Ionicons: ({ name, size, color }: { name: string; size?: number; color?: string }) =>
      createElement(Text, { testID: `icon-${name}`, style: { width: size ?? 22, color } }, name),
  };
});

const DAY = '2026-12-04';
/** An iPhone Pro Max, and the 12 pt the reader's footer keeps each side. */
const PRO_MAX = 440;
const ROOM = PRO_MAX - 2 * 12;

/** Home, and the reader over it, as Revisely Dev; the app's timer kept for the test to start as its chip does. */
function devStack(mods: Booted): ReactElement {
  const { React, require: req } = mods;
  req<{ default: { expoConfig: { extra: Record<string, unknown> } } }>('expo-constants').default.expoConfig.extra.variant = 'dev';
  const { NavigationContainer } = req<any>('@react-navigation/native');
  const { createNativeStackNavigator } = req<any>('@react-navigation/native-stack');
  const nav = req<{ navigation: { current: unknown } }>('./navRef');
  const { ReadingTimerProvider, useReadingTimer } = req<any>('src/context/ReadingTimerContext');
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
        ...['ActiveRevision', 'Settings', 'Activity', 'Memorization', 'PlanEdit'].map((name) => h(Stack.Screen, { key: name, name, component: Elsewhere })),
      ),
    ),
  );
}

const nav = (app: OpenApp) => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current;
const capsule = (app: OpenApp) => find(app.screen.toJSON() as HostNode, 'player-capsule');
/** In the reader's bar (Home's top bar has a timer chip of its own). */
const inBar = (app: OpenApp, testID: string) => find(capsule(app), testID) != null;

/** The bar laid out as the phone lays it out: the capsule as wide as the footer leaves it, what is in it as wide as it asks. */
async function layOut(app: OpenApp): Promise<void> {
  for (let pass = 0; pass < 4; pass++) {
    const bar = capsule(app);
    if (!bar) throw new Error('no capsule');
    const fire: { node: HostNode; width: number }[] = [];
    const walk = (n: HostNode | string | null) => {
      if (!n || typeof n === 'string') return;
      if (typeof n.props.onLayout === 'function') fire.push({ node: n, width: n === bar ? ROOM : widthOf(n, 1) });
      (n.children ?? []).forEach(walk);
    };
    walk(bar);
    if (fire.length === 0) return;
    await app.act(async () => {
      for (const { node, width } of fire) node.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width, height: 44 } } });
    });
  }
}

it('[READ-5] on a Pro Max, a reciter playing (and paused), Recite’s eye and mic and the timer running all fit the bar: the timer is whole', async () => {
  setZone(ZONES.chicago);
  setNow(`${DAY} 16:00`);
  const phone = new Phone();
  const setup = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const uid = setup.uid;
  await setup.untilSynced();
  await setup.close();
  await markPreviewTester(uid);
  revoMomentSeen(phone, uid);
  ramadanIntroSeen(phone);

  setNow(`${DAY} 16:10`);
  const app = await phone.open(devStack);
  await new Home(app).ready();
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  const { Dimensions } = app.mods.require<typeof import('react-native')>('react-native');
  const dims = jest.spyOn(Dimensions, 'get').mockReturnValue({ width: PRO_MAX, height: 956, scale: 3, fontScale: 1 });
  try {
    await app.act(async () => nav(app).navigate('QuranReader', { pageNumber: 282 }));
    await app.until(() => inBar(app, 'recite-mic'), 'Recite’s mic in the bar');
    await app.act(async () => app.mods.require<{ timer: any }>('./navRef').timer.start('stopwatch', null));
    // The reciter from 17:1 (▶ on the page finds its verses in the word data, which doesn't load under Jest); the reader in
    // front takes it over, as it does any recitation of its pages.
    await app.act(async () => app.mods.require<any>('src/lib/recitation').getRecitation().play({ sura: 17, ayah: 1 }));
    await app.until(() => inBar(app, 'player-stop'), 'the reciter’s controls');
    await app.until(() => inBar(app, 'timer-chip-running'), 'the timer in the bar');

    await layOut(app);
    expect(tooWide(capsule(app)!, ROOM, 1)).toEqual([]);
    for (const id of ['player-stop', 'player-play-pause', 'player-options', 'reader-eye', 'recite-mic', 'timer-chip-running', 'timer-chip-clock'])
      expect({ id, shown: inBar(app, id) }).toEqual({ id, shown: true });
    expect((find(capsule(app), 'timer-chip-clock')!.children ?? []).join('')).toMatch(/^\d+:\d\d$/);

    // Paused: the same bar, the timer whole.
    await app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getByTestId('player-play-pause', { includeHiddenElements: true })));
    await app.idle(50);
    await layOut(app);
    expect(tooWide(capsule(app)!, ROOM, 1)).toEqual([]);
    expect(inBar(app, 'timer-chip-running')).toBe(true);
  } finally {
    dims.mockRestore();
  }
  await app.close();
});
