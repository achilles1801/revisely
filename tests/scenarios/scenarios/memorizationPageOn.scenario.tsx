// Memorization, "The page you're on" (BEHAVIOUR.md MEM-22; Revisely Dev, picked in Settings › Testing): the surah being memorized as
// its mushaf pages, what is memorized lit, the week's days driving the page, and Continue. Against the emulators, through Activity's
// real section page: with nothing memorized of the surah, with a few days, and across a break.
import type { ReactElement } from 'react';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setServerDoc } from '../harness/serverDocs';
import { Home, flatText } from '../harness/screens';
import { Phone, type Booted, type OpenApp, ramadanIntroSeen, revoMomentSeen } from '../harness/phone';

jest.mock('../../../src/lib/release/memorizing', () => ({ ...jest.requireActual('../../../src/lib/release/memorizing'), memorizingEnabled: () => true }));
jest.mock('../../../src/lib/release/memorizedInSettings', () => ({ ...jest.requireActual('../../../src/lib/release/memorizedInSettings'), memorizedInSettingsEnabled: () => true }));
jest.mock('../../../src/lib/release/surahSets', () => ({ ...jest.requireActual('../../../src/lib/release/surahSets'), surahSetsEnabled: () => true }));
// Settings › Testing's pick on this phone.
jest.mock('../../../src/lib/release/memorizationPage', () => ({
  ...jest.requireActual('../../../src/lib/release/memorizationPage'),
  memorizationPage: () => 'pageYoureOn',
  useMemorizationPage: () => 'pageYoureOn',
}));

/** Home with Activity's section page behind it, as Revisely Dev; the memorizing page and Your surahs are places to arrive at. */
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
        ...['ActiveRevision', 'Activity', 'ActivityDay', 'Settings', 'Memorization', 'PlanEdit', 'PlanDayEdit', 'ActivityAll', 'Insights', 'QuranReader', 'SurahSets', 'LastRevised', 'ActivityMonth'].map(
          (name) => h(Stack.Screen, { key: name, name, component: Elsewhere }),
        ),
      ),
    ),
  );
}

const HIDDEN = { includeHiddenElements: true } as const;
const has = (app: OpenApp, testID: string) => app.screen.queryAllByTestId(testID, HIDDEN).length > 0;
const text = (app: OpenApp, testID: string) => {
  const el = app.screen.queryByTestId(testID);
  return el ? flatText(el).replace(/ /g, ' ').replace(/‑/g, '-') : null;
};
const nav = (app: OpenApp) => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current;
async function tap(app: OpenApp, testID: string): Promise<void> {
  await app.until(() => has(app, testID), testID);
  await app.act(async () => {
    app.mods.rtl.fireEvent.press(app.screen.getByTestId(testID));
  });
  await app.idle(50);
}
async function go(app: OpenApp, how: (n: any) => void): Promise<void> {
  await app.act(async () => how(nav(app)));
  await app.idle(50);
}
/** An earlier week, as VoiceOver moves them from the line. */
async function weekBack(app: OpenApp): Promise<void> {
  await app.act(async () => {
    app.mods.rtl.fireEvent(app.screen.getByTestId('pageon-line'), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
  });
  await app.idle(50);
}
/** Ayahs marked memorized on `day`, as the memorizing page's Mark does (MEM-16). */
async function mark(app: OpenApp, sura: number, from: number, to: number, day: string): Promise<void> {
  const { markAyahs } = app.mods.require<typeof import('../../../src/lib/memorizing/mark')>('src/lib/memorizing/mark');
  const { ayahKey } = app.mods.require<typeof import('../../../src/lib/ayahKeys')>('src/lib/ayahKeys');
  await app.act(async () => {
    await markAyahs(
      Array.from({ length: to - from + 1 }, (_, i) => ayahKey(sura, from + i)),
      {
        uid: app.uid,
        day,
        pages: () => app.app.pages,
        user: () => app.app.user,
        updatePages: (pages, changed) => app.app.updatePages(pages, changed),
        saveUser: (user) => app.app.saveUser(user),
      },
    );
  });
  await app.idle(50);
}
async function memorization(phone: Phone, at: string): Promise<OpenApp> {
  setNow(at);
  const app = await phone.open(devStack);
  await new Home(app).ready();
  await go(app, (n) => n.navigate('ActivitySection', { section: 'memorization' }));
  await app.until(() => has(app, 'memorization-page-on'), 'The page you’re on');
  return app;
}

it("[MEM-22] The page you're on: the surah's page with what is left on it and Continue; a few days light it and name the week; a break is one page, and the week before it turns the page back", async () => {
  setZone(ZONES.chicago);
  // Monday 12 October 2026. Juz 1's first 20 pages memorized at sign-up; he is memorizing Al-Isra (pages 282 to 293; 17:1–7 on 282).
  setNow('2026-10-12 08:00');
  const phone = new Phone();
  const first = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const uid = first.uid;
  await first.untilSynced();
  await first.close();
  await markPreviewTester(uid);
  await setServerDoc(`users/${uid}`, { memorizingPicks: [17], activeSurah: 17, sealsSeen: [] });
  revoMomentSeen(phone, uid);
  ramadanIntroSeen(phone);

  // Nothing of it memorized: its first page, all of it to go, an empty week, and Continue opens the memorizing page at 17:1.
  let app = await memorization(phone, '2026-10-13 09:00');
  await app.until(() => /^Al-Isra/.test(text(app, 'pageon-surah') ?? ''), 'Al-Isra');
  expect(has(app, 'memorizing-timeline')).toBe(false);
  expect(text(app, 'pageon-sub')).toBe('Page 1 of 12 · 7 ayahs left on it');
  expect(text(app, 'pageon-line-text')).toBe('Nothing memorized yet this week');
  expect(has(app, 'pageon-next-margin')).toBe(true);
  expect(has(app, 'pageon-whole')).toBe(false);
  await tap(app, 'pageon-continue');
  expect(nav(app).getCurrentRoute()).toMatchObject({ name: 'QuranReader', params: { pageNumber: 282, memorizing: true } });
  // He memorizes its first five ayahs there and comes back: two left on the page, the week says so, the day has its number.
  await mark(app, 17, 1, 5, '2026-10-13');
  await go(app, (n) => n.goBack());
  await app.until(() => text(app, 'pageon-sub') === 'Page 1 of 12 · 2 ayahs left on it', 'two ayahs left');
  await app.until(() => text(app, 'pageon-line-text') === 'This week · 5 ayahs', 'the week, with its five ayahs');
  expect(text(app, 'pageon-day-count-2026-10-13')).toBe('5');
  // The surah's name opens Your surahs.
  await tap(app, 'pageon-surah');
  expect(nav(app).getCurrentRoute()).toMatchObject({ name: 'SurahSets' });
  await go(app, (n) => n.goBack());
  // The page's last two: he comes back to it whole, and it turns to where memorizing goes on.
  await mark(app, 17, 6, 7, '2026-10-13');
  await app.until(() => text(app, 'pageon-sub') === 'Page 2 of 12 · 10 ayahs left on it', 'the next page, after the finished one', 15_000);
  await tap(app, 'pageon-continue');
  expect(nav(app).getCurrentRoute()).toMatchObject({ name: 'QuranReader', params: { pageNumber: 283, memorizing: true } });
  await app.untilSynced();
  await app.close();

  // Thursday 5 November, after two whole weeks with nothing: two more ayahs.
  app = await memorization(phone, '2026-11-05 09:00');
  await mark(app, 17, 8, 9, '2026-11-05');
  await app.until(() => text(app, 'pageon-line-text') === 'This week · 2 ayahs', 'this week');
  expect(text(app, 'pageon-sub')).toBe('Page 2 of 12 · 8 ayahs left on it');
  // A tapped day says itself and lights its ayahs on the page; a day still to come does nothing.
  await tap(app, 'pageon-day-2026-11-05');
  expect(text(app, 'pageon-line-text')).toMatch(/^Today · 2 ayahs so far · Al-Isra/);
  expect(has(app, 'pageon-day-box')).toBe(true);
  expect(app.screen.getByTestId('pageon-day-2026-11-07').props.accessibilityState).toMatchObject({ disabled: true });
  // A week back: the two weeks with nothing, one page that says how long. The page stays.
  await weekBack(app);
  await app.until(() => has(app, 'pageon-break-2026-10-18'), 'the break');
  expect(text(app, 'pageon-line-text')).toBe('2 weeks off · 18–31 Oct');
  expect(text(app, 'pageon-sub')).toBe('Page 2 of 12 · 8 ayahs left on it');
  // And the week before it: the page it reached, whole.
  await weekBack(app);
  await app.until(() => text(app, 'pageon-line-text') === '11–17 Oct · 1 page', 'the week of 13 October');
  expect(text(app, 'pageon-sub')).toBe('Page 1 of 12 · All memorized');
  expect(has(app, 'pageon-whole')).toBe(true);
  await app.untilSynced();
  await app.close();
});
