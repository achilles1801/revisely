// Memorization, "Surah as hero" (BEHAVIOUR.md MEM-20's picker; Revisely Dev): the surah he is memorizing as its own pages, the ayahs
// memorized in gold, the days under it, and Continue. Against the emulators, through Activity's real section page: with none chosen,
// with a few days, with a break; what is marked while he is away written in when he comes back, the page turned, and the surah
// closed into its gold card at its last ayah.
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
// Settings › Testing's pick on this phone: Surah as hero.
jest.mock('../../../src/lib/release/memorizationPage', () => ({
  ...jest.requireActual('../../../src/lib/release/memorizationPage'),
  memorizationPage: () => 'surahHero',
  useMemorizationPage: () => 'surahHero',
}));

const MONDAY = '2026-11-02';

/** Home, Activity's real section page, and stand-ins for the reader and Your surahs that say how they were opened. */
function devStack(mods: Booted): ReactElement {
  const { React, require: req } = mods;
  req<{ default: { expoConfig: { extra: Record<string, unknown> } } }>('expo-constants').default.expoConfig.extra.variant = 'dev';
  const { NavigationContainer } = req<any>('@react-navigation/native');
  const { createNativeStackNavigator } = req<any>('@react-navigation/native-stack');
  const { Text } = req<typeof import('react-native')>('react-native');
  const nav = req<{ navigation: { current: unknown } }>('./navRef');
  const { ReadingTimerProvider } = req<any>('src/context/ReadingTimerContext');
  const Stack = createNativeStackNavigator();
  const h = React.createElement;
  const Elsewhere = () => null;
  const opened = (name: string) =>
    function Opened({ route }: { route: { params?: Record<string, unknown> } }) {
      return h(Text, { testID: `opened-${name}` }, JSON.stringify(route.params ?? {}));
    };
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
        h(Stack.Screen, { name: 'QuranReader', component: opened('reader') }),
        h(Stack.Screen, { name: 'SurahSets', component: opened('surah-sets') }),
        ...['ActiveRevision', 'Settings', 'Memorization', 'Activity', 'ActivityDay', 'PlanEdit', 'PlanDayEdit', 'ActivityAll', 'Insights', 'LastRevised', 'ActivityMonth', 'PagesByStrength'].map(
          (name) => h(Stack.Screen, { key: name, name, component: Elsewhere }),
        ),
      ),
    ),
  );
}

const has = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID) != null;
const text = (app: OpenApp, testID: string) => {
  const el = app.screen.queryByTestId(testID);
  return el ? flatText(el).replace(/ /g, ' ').replace(/‑/g, '-') : null;
};
const label = (app: OpenApp, testID: string) => (app.screen.getByTestId(testID).props.accessibilityLabel as string).replace(/‑/g, '-');
const nav = (app: OpenApp) => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current;
async function go(app: OpenApp, how: (n: any) => void): Promise<void> {
  await app.act(async () => how(nav(app)));
  await app.idle(50);
}
async function tap(app: OpenApp, testID: string): Promise<void> {
  await app.until(() => has(app, testID), testID);
  await app.act(async () => {
    app.mods.rtl.fireEvent.press(app.screen.getByTestId(testID));
  });
  await app.idle(50);
}
/** Al-Isra's ayahs `from` to `to` marked memorized on `day`, as the memorizing page's Mark does (MEM-16). */
async function mark(app: OpenApp, from: number, to: number, day: string): Promise<void> {
  const { markAyahs } = app.mods.require<typeof import('../../../src/lib/memorizing/mark')>('src/lib/memorizing/mark');
  const { ayahKey } = app.mods.require<typeof import('../../../src/lib/ayahKeys')>('src/lib/ayahKeys');
  await app.act(async () => {
    await markAyahs(
      Array.from({ length: to - from + 1 }, (_, i) => ayahKey(17, from + i)),
      {
        uid: app.uid,
        day,
        pages: () => app.app.pages,
        user: () => app.app.user,
        updatePages: (pages, changed) => app.app.updatePages(pages, changed),
        saveUser: (user) => app.app.saveUser(user),
      },
      new Date(`${day}T15:00:00Z`),
    );
  });
  await app.idle(50);
}

/** An account with pages 1–20 memorized at sign-up, a goal, Al-Isra among his picks, and (`active`) the one he is memorizing. */
async function account(active: boolean): Promise<Phone> {
  setZone(ZONES.chicago);
  setNow(`2026-10-12 08:00`);
  const phone = new Phone();
  const app = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  await markPreviewTester(uid);
  await setServerDoc(`users/${uid}`, {
    memorizing: { goal: { kind: 'pages', n: 2 }, rest: [], hidden: false, pausedOn: null, past: [] },
    memorizingPicks: [17, 18],
    sealsSeen: [],
    ...(active ? { activeSurah: 17 } : {}),
  });
  revoMomentSeen(phone, uid);
  ramadanIntroSeen(phone);
  return phone;
}
async function memorizationPage(phone: Phone, at: string): Promise<OpenApp> {
  setNow(at);
  const app = await phone.open(devStack);
  await new Home(app).ready();
  await go(app, (n) => n.navigate('ActivitySection', { section: 'memorization' }));
  await app.until(() => has(app, 'surah-hero'), 'Surah as hero');
  return app;
}

it('[MEM-20] Surah as hero with none chosen: the page waiting, and Continue is Choose a surah, to What’s next', async () => {
  const phone = await account(false);
  const app = await memorizationPage(phone, `${MONDAY} 09:00`);
  expect(has(app, 'hero-empty')).toBe(true);
  expect(has(app, 'hero-name')).toBe(false);
  expect(text(app, 'hero-continue')).toBe('Choose a surah');
  // Nothing memorized lately: the days, none picked.
  expect(has(app, 'hero-strip')).toBe(true);
  expect(has(app, 'strip-amount')).toBe(false);
  await tap(app, 'hero-continue');
  await app.until(() => has(app, 'opened-surah-sets'), 'Your surahs');
  expect(JSON.parse(text(app, 'opened-surah-sets') ?? '{}')).toEqual({ choose: true });
  await app.close();
});

it('[MEM-20] Surah as hero: Al-Isra’s page with its ayahs in gold, the days with a break named, Continue to the memorizing page, what is marked meanwhile written in, the page turned, and the last ayah closing it into its gold card', async () => {
  const phone = await account(true);
  // Two ayahs on Thursday 15 October, then two weeks with nothing, then three on Friday 30 October.
  {
    setNow('2026-10-15 09:00');
    const app = await phone.open(devStack);
    await new Home(app).ready();
    await mark(app, 1, 2, '2026-10-15');
    setNow('2026-10-30 09:00');
    await mark(app, 3, 5, '2026-10-30');
    await app.untilSynced();
    await app.close();
  }

  const app = await memorizationPage(phone, `${MONDAY} 09:00`);
  expect(text(app, 'hero-name-text')).toBe('Al-Isra');
  expect(text(app, 'hero-progress')).toMatch(/^0\.\d of 11\.7 pages$/);
  // Its first page, 17:1–5 in gold, the next ayah where it starts.
  expect(label(app, 'hero-page-turner')).toMatch(/^Al-Isra, page 1 of 12: 5 of 7 ayahs memorized$/);
  for (const a of [1, 2, 3, 4, 5]) expect(has(app, `hero-gold-${17000 + a}`)).toBe(true);
  expect(has(app, 'hero-gold-17006')).toBe(false);
  expect(has(app, 'hero-cursor')).toBe(true);
  // The days: the latest picked, how much over it and its date under it; the two weeks between named.
  await app.until(() => has(app, 'strip-bar-2026-10-30'), 'the days');
  expect(text(app, 'strip-amount')).toBe('3 ayahs');
  expect(text(app, 'strip-date')).toBe('Fri 30 Oct');
  expect(text(app, 'strip-break-2026-10-16')).toBe('2 weeks off');
  // Picking the earlier day: its amount.
  await app.act(async () => {
    app.screen.getByTestId('hero-strip').props.onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } });
  });
  await app.idle(50);
  expect(text(app, 'strip-amount')).toBe('2 ayahs');
  expect(text(app, 'strip-date')).toBe('Thu 15 Oct');

  // Continue: the memorizing page at the next ayah's page.
  await tap(app, 'hero-continue');
  await app.until(() => has(app, 'opened-reader'), 'the memorizing page');
  expect(JSON.parse(text(app, 'opened-reader') ?? '{}')).toEqual({ pageNumber: 282, memorizing: true });

  // Marked there, through the start of the next page: back on the page it is written in, and the page turns to where he goes on.
  await mark(app, 6, 9, MONDAY);
  await go(app, (n) => n.goBack());
  await app.until(() => has(app, 'hero-gold-17009') || /page 2 of 12/.test(label(app, 'hero-page-turner')), 'the gold written in');
  await app.until(() => /^Al-Isra, page 2 of 12: \d+ of \d+ ayahs memorized$/.test(label(app, 'hero-page-turner')), 'the page turned');
  expect(has(app, 'hero-gold-17008')).toBe(true);
  expect(has(app, 'hero-gold-17009')).toBe(true);

  // The rest of it, then back: the last ayah closes it into its gold card, and Continue chooses the next surah.
  await tap(app, 'hero-continue');
  await app.until(() => has(app, 'opened-reader'), 'the memorizing page');
  await mark(app, 10, 111, MONDAY);
  await go(app, (n) => n.goBack());
  await app.until(() => has(app, 'hero-gold-card'), 'the gold card');
  expect(text(app, 'hero-progress')).toBe('11.7 of 11.7 pages');
  expect(text(app, 'hero-continue')).toBe('Choose your next surah');
  await tap(app, 'hero-continue');
  await app.until(() => has(app, 'opened-surah-sets'), 'Your surahs');
  expect(JSON.parse(text(app, 'opened-surah-sets') ?? '{}')).toEqual({ choose: true });
  await app.close();
});
