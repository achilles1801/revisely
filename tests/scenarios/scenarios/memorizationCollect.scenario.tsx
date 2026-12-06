// Memorization, "Collect and seal" (BEHAVIOUR.md MEM-21; Revisely Dev, one of Settings › Testing's Memorization pages): his surahs as
// cards with one button under them, the days as one line of coins ending at today, a tapped day in one line, and his seals, against
// the emulators.
import type { ReactElement } from 'react';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { Home, flatText } from '../harness/screens';
import { Phone, type Booted, type OpenApp, ramadanIntroSeen, revoMomentSeen } from '../harness/phone';

jest.mock('../../../src/lib/release/memorizing', () => ({ ...jest.requireActual('../../../src/lib/release/memorizing'), memorizingEnabled: () => true }));
jest.mock('../../../src/lib/release/memorizedInSettings', () => ({ ...jest.requireActual('../../../src/lib/release/memorizedInSettings'), memorizedInSettingsEnabled: () => true }));
jest.mock('../../../src/lib/release/surahSets', () => ({ ...jest.requireActual('../../../src/lib/release/surahSets'), surahSetsEnabled: () => true }));
// Settings › Testing's pick on this phone (MEM-20): Collect and seal.
jest.mock('../../../src/lib/release/memorizationPage', () => ({
  ...jest.requireActual('../../../src/lib/release/memorizationPage'),
  memorizationPage: () => 'collectSeal',
  useMemorizationPage: () => 'collectSeal',
}));

function devStack(mods: Booted): ReactElement {
  const { React, require: req } = mods;
  req<{ default: { expoConfig: { extra: Record<string, unknown> } } }>('expo-constants').default.expoConfig.extra.variant = 'dev';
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
        h(Stack.Screen, { name: 'ActivitySection', component: req<any>('src/screens/activity/ActivitySectionScreen').default }),
        h(Stack.Screen, { name: 'SurahSets', component: req<any>('src/screens/activity/SurahSetsScreen').default }),
        h(Stack.Screen, { name: 'Memorization', component: req<any>('src/screens/main/MemorizationScreen').default }),
        ...['ActiveRevision', 'Activity', 'ActivityDay', 'PlanEdit', 'PlanDayEdit', 'ActivityAll', 'Insights', 'QuranReader', 'LastRevised', 'ActivityMonth', 'Settings'].map(
          (name) => h(Stack.Screen, { key: name, name, component: Elsewhere }),
        ),
      ),
    ),
  );
}
const has = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID) != null;
const text = (app: OpenApp, testID: string) => {
  const el = app.screen.queryByTestId(testID);
  return el ? flatText(el).replace(/ /g, ' ') : null;
};
/** The testIDs matching `pattern`, the earliest first (the line is drawn newest first and mirrored, as an inverted list is). */
const order = (app: OpenApp, pattern: RegExp) => [...new Set(app.screen.queryAllByTestId(pattern).map((n) => n.props.testID as string))].reverse();
async function tap(app: OpenApp, testID: string): Promise<void> {
  await app.until(() => app.screen.queryByTestId(testID) != null, testID);
  await app.act(async () => {
    app.mods.rtl.fireEvent.press(app.screen.getByTestId(testID));
  });
  await app.idle(50);
}
async function go(app: OpenApp, how: (nav: any) => void): Promise<void> {
  const { navigation } = app.mods.require<{ navigation: { current: any } }>('./navRef');
  await app.act(async () => {
    how(navigation.current);
  });
  await app.idle(50);
}
/** Alerts answered: "When did you memorize these?" with Today, a switch of surah with `switchWith`; each title is kept. */
function answer(app: OpenApp, switchWith: 'Switch' | 'Cancel' = 'Switch'): string[] {
  const asked: string[] = [];
  const { Alert } = app.mods.require<typeof import('react-native')>('react-native');
  (Alert as { alert: unknown }).alert = (title: string, _m?: string, buttons?: { text?: string; onPress?: () => void }[]) => {
    asked.push(title);
    buttons?.find((b) => b.text === (title === 'When did you memorize these?' ? 'Today' : switchWith))?.onPress?.();
  };
  return asked;
}
async function markPage(app: OpenApp, juz: number, surah: number, page: number): Promise<void> {
  await go(app, (n) => n.navigate('Memorization'));
  await app.until(() => has(app, 'memorized-pages'), 'Memorized pages');
  await tap(app, `memorized-juz-${juz}-open`);
  await tap(app, `memorized-page-${surah}-${page}`);
  answer(app);
  await tap(app, 'memorized-save');
  await app.until(() => !has(app, 'memorized-save'), 'the save to finish');
  await app.untilSynced();
}
const openPage = async (app: OpenApp) => {
  await new Home(app).ready();
  await go(app, (n) => n.navigate('ActivitySection', { section: 'memorization' }));
  await app.until(() => has(app, 'memorization-collect'), 'Collect and seal');
};

it('[MEM-21] Memorization, Collect and seal: his surahs as cards with one button, the days as one line of coins with a break as one gap, a tapped day in one line, the seals; Continue and the switch that asks', async () => {
  setZone(ZONES.chicago);
  setNow('2026-11-02 08:00');
  const phone = new Phone();
  // Juz 17 (pages 322–341), 29 and 30 (562–604): three whole juz.
  const first = await newAccount(phone, { memorized: [...pagesRange(322, 341), ...pagesRange(562, 604)], user: { dailyPageCapacity: 5 } });
  const uid = first.uid;
  await first.untilSynced();
  await first.close();
  await markPreviewTester(uid);
  revoMomentSeen(phone, uid);
  ramadanIntroSeen(phone);

  // Nothing picked, nothing memorized by day: the way to his picks, a week of days with nothing, today the last, and the seals.
  setNow('2026-11-02 09:00');
  let app = await phone.open(devStack);
  await openPage(app);
  expect(has(app, 'memorizing-timeline')).toBe(false);
  expect(has(app, 'collect-none')).toBe(true);
  expect(has(app, 'collect-deck')).toBe(false);
  expect(order(app, /^collect-(day|gap)-/)).toEqual(['27', '28', '29', '30', '31'].map((d) => `collect-day-2026-10-${d}`).concat(['collect-day-2026-11-01', 'collect-day-2026-11-02']));
  expect(text(app, 'collect-line-text')).toBe('Today · Nothing memorized');
  expect(text(app, 'collect-figure')).toMatch(/^3 of 30 juz · 63\s*pages$/);
  expect(has(app, 'collect-edit')).toBe(true);
  // His picks, and Al-Isra's first page today.
  await tap(app, 'collect-choose');
  await app.until(() => has(app, 'surah-pick-17'), 'the picks');
  for (const s of [17, 24, 56]) await tap(app, `surah-pick-${s}`);
  await app.untilSynced();
  await markPage(app, 15, 17, 282);
  await app.close();
  // Two days on its second, and, after more than a week with nothing, its third.
  for (const [at, page] of [['2026-11-04 09:00', 283], ['2026-11-13 09:00', 284]] as const) {
    setNow(at);
    app = await phone.open(devStack);
    await new Home(app).ready();
    await markPage(app, 15, 17, page);
    await app.close();
  }

  setNow('2026-11-13 10:00');
  app = await phone.open(devStack);
  const route = () => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current.getCurrentRoute();
  await openPage(app);
  // None chosen yet: the first of his picks not memorized is in the middle, and the button starts it.
  expect(text(app, 'collect-card')).toMatch(/Al.Isra/);
  expect(text(app, 'collect-button')).toMatch(/^Start Al.Isra$/);
  const asked = answer(app);
  await tap(app, 'collect-button');
  await app.until(() => route()?.name === 'QuranReader', 'the memorizing page');
  // Its first ayah not memorized is on its fourth page.
  expect(route().params).toEqual({ pageNumber: 285, memorizing: true });
  expect(asked).toEqual([]);
  await go(app, (n) => n.goBack());
  await app.untilSynced();
  // Now it is the one he is memorizing: Continue, the same place.
  await app.until(() => text(app, 'collect-button') === 'Continue', 'Continue');
  expect(text(app, 'collect-card')).toMatch(/Al.Isra.*of 11\.\d pages/);
  await tap(app, 'collect-button');
  await app.until(() => route()?.name === 'QuranReader', 'the memorizing page');
  expect(route().params).toEqual({ pageNumber: 285, memorizing: true });
  await go(app, (n) => n.goBack());

  // The days: the 2nd, a day with nothing, the 4th, eight days as one gap, today.
  expect(order(app, /^collect-(day|gap)-/)).toEqual(['collect-day-2026-11-02', 'collect-day-2026-11-03', 'collect-day-2026-11-04', 'collect-gap-2026-11-05', 'collect-day-2026-11-13']);
  expect(text(app, 'collect-line-text')).toMatch(/^Today · .+ so far · .*Al.Isra/);
  await tap(app, 'collect-day-2026-11-04');
  expect(text(app, 'collect-line-text')).toMatch(/^Wed 4 Nov · .+ · .*Al.Isra/);
  await tap(app, 'collect-day-2026-11-03');
  expect(text(app, 'collect-line-text')).toBe('Tue 3 Nov · Nothing memorized');
  await tap(app, 'collect-gap-2026-11-05');
  expect(text(app, 'collect-line-text')).toMatch(/^5.12 Nov.* · No memorizing for 8 days$/);
  // A day with something opens its day.
  await tap(app, 'collect-day-2026-11-04');
  await tap(app, 'collect-line');
  await app.until(() => route()?.name === 'ActivityDay', 'the day');
  expect(route().params).toMatchObject({ date: '2026-11-04' });
  await go(app, (n) => n.goBack());

  // Another surah in the middle: the button switches to it, asking first as Your surahs does (SEAL-8). Cancel changes nothing.
  await tap(app, 'collect-card-24');
  await app.until(() => /^Switch to An.Nur$/.test(text(app, 'collect-button') ?? ''), 'An-Nur in the middle');
  const cancelled = answer(app, 'Cancel');
  await tap(app, 'collect-button');
  expect(cancelled.join()).toMatch(/^Switch to An.Nur\?$/);
  expect(route().name).toBe('ActivitySection');
  const switched = answer(app, 'Switch');
  await tap(app, 'collect-button');
  await app.until(() => route()?.name === 'QuranReader', 'the memorizing page');
  expect(switched.join()).toMatch(/^Switch to An.Nur\?$/);
  expect(route().params).toEqual({ pageNumber: 350, memorizing: true });
  await go(app, (n) => n.goBack());
  await app.until(() => text(app, 'collect-button') === 'Continue' && /An.Nur/.test(text(app, 'collect-card') ?? ''), 'An-Nur, the one he is memorizing');

  // The foot: his seals and the juz he is memorizing in, the pages, and Your seals behind them.
  expect(text(app, 'collect-figure')).toMatch(/^3 of 30 juz · 66\s*pages$/);
  expect(has(app, 'collect-next-seal')).toBe(true);
  await tap(app, 'collect-seals');
  await app.until(() => route()?.name === 'SurahSets', 'Your seals');
  expect(route().params).toEqual({ view: 'seals' });
  await app.close();
});
