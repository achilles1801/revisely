// Memorization, "Surah as hero" (BEHAVIOUR.md MEM-20's picker; Revisely Dev): the surah he is memorizing as its own pages, the ayahs
// memorized in gold, Activity's week under it, and Continue. Against the emulators, through Activity's real section page: with none
// chosen, and with a few days, a week with nothing and a day in another surah. With no day picked the page is where he ended, that
// portion lit; a day tapped turns the page to its portion and lights it, over two pages ending on the last; a day with nothing turns
// nothing. What is marked while he is away is written in when he comes back, and the last ayah closes the surah into its gold card,
// which a day tapped opens again (Majd, Dec 7 2026).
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
/** On the page shown (the pages either side are drawn too, out of sight). */
const onPage = (app: OpenApp, testID: string) => {
  const shown = app.screen.queryByTestId('hero-page-shown');
  return shown != null && app.mods.rtl.within(shown).queryByTestId(testID) != null;
};
/** Lit: a portion's wash behind the ayah, on the page shown. */
const lit = (app: OpenApp, ayah: number) => onPage(app, `hero-gold-${ayah}-wash`);
const page = (app: OpenApp) => label(app, 'hero-page-turner');
async function action(app: OpenApp, testID: string, actionName: string): Promise<void> {
  await app.act(async () => {
    app.screen.getByTestId(testID).props.onAccessibilityAction({ nativeEvent: { actionName } });
  });
  await app.idle(50);
}
/** A sideways flick on the page: right for the next page, as a mushaf's. */
async function swipe(app: OpenApp, dx: number): Promise<void> {
  const { State } = app.mods.require<typeof import('react-native-gesture-handler')>('react-native-gesture-handler');
  const { fireGestureHandler, getByGestureTestId } = app.mods.require<typeof import('react-native-gesture-handler/jest-utils')>('react-native-gesture-handler/jest-utils');
  await app.act(async () => {
    fireGestureHandler(getByGestureTestId('hero-page-swipe'), [
      { state: State.BEGAN },
      { state: State.ACTIVE, translationX: Math.sign(dx) * 14 },
      { state: State.ACTIVE, translationX: dx },
      // A flick: it goes on to the page whatever the screen's width.
      { state: State.END, translationX: dx, velocityX: Math.sign(dx) * 1000 },
    ]);
  });
  await app.idle(50);
}
async function tap(app: OpenApp, testID: string): Promise<void> {
  await app.until(() => has(app, testID), testID);
  await app.act(async () => {
    app.mods.rtl.fireEvent.press(app.screen.getByTestId(testID));
  });
  await app.idle(50);
}
/** A surah's ayahs `from` to `to` (Al-Isra's unless said) marked memorized on `day`, as the memorizing page's Mark does (MEM-16). */
async function mark(app: OpenApp, from: number, to: number, day: string, surah = 17): Promise<void> {
  const { markAyahs } = app.mods.require<typeof import('../../../src/lib/memorizing/mark')>('src/lib/memorizing/mark');
  const { ayahKey } = app.mods.require<typeof import('../../../src/lib/ayahKeys')>('src/lib/ayahKeys');
  await app.act(async () => {
    await markAyahs(
      Array.from({ length: to - from + 1 }, (_, i) => ayahKey(surah, from + i)),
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

it('[MEM-20] Surah as hero with none chosen: the page waiting, Activity’s week with today said, and Continue is Choose a surah', async () => {
  const phone = await account(false);
  const app = await memorizationPage(phone, `${MONDAY} 09:00`);
  expect(has(app, 'hero-empty')).toBe(true);
  expect(has(app, 'hero-name')).toBe(false);
  expect(text(app, 'hero-continue')).toBe('Choose a surah');
  // Nothing memorized: this week, today picked and said, nothing in it.
  expect(text(app, 'calendar-strip-title')).toBe('This week');
  expect(text(app, 'calendar-week-line')).toBe('Nothing memorized yet this week');
  expect(text(app, `calendar-day-${MONDAY}`)).toMatch(/^Today/);
  expect(text(app, 'hero-day-date')).toBe('Today');
  expect(text(app, 'hero-day-detail')).toBe('Nothing memorized');
  await tap(app, 'hero-continue');
  await app.until(() => has(app, 'opened-surah-sets'), 'Your surahs');
  expect(JSON.parse(text(app, 'opened-surah-sets') ?? '{}')).toEqual({ choose: true });
  await app.close();
});

it('[MEM-20] Surah as hero: where he ended, lit; a day tapped turns to its portion and lights it, over two pages ending on the last; a day with nothing stays where he ended; a day in another surah; what is marked meanwhile written in; the gold card, opened again by a day', async () => {
  const phone = await account(true);
  // Two ayahs on Thursday 15 October, nothing the week after, Al-Kahf's first two on Tuesday 27 October, three more on Friday 30.
  {
    setNow('2026-10-15 09:00');
    const app = await phone.open(devStack);
    await new Home(app).ready();
    await mark(app, 1, 2, '2026-10-15');
    setNow('2026-10-27 09:00');
    await mark(app, 1, 2, '2026-10-27', 18);
    setNow('2026-10-30 09:00');
    await mark(app, 3, 5, '2026-10-30');
    await app.untilSynced();
    await app.close();
  }

  const app = await memorizationPage(phone, `${MONDAY} 09:00`);
  expect(text(app, 'hero-name-text')).toBe('Al-Isra');
  expect(text(app, 'hero-progress')).toMatch(/^0\.\d of 11\.7 pages$/);
  // With none picked: where he ended, Friday's three ayahs lit, the next ayah marked; Friday's week, Friday picked.
  expect(page(app)).toBe('Al-Isra, page 1 of 12: 5 of 7 ayahs memorized');
  for (const a of [1, 2, 3, 4, 5]) expect(onPage(app, `hero-gold-${17000 + a}`)).toBe(true);
  expect(onPage(app, 'hero-gold-17006')).toBe(false);
  expect([3, 4, 5].map((a) => lit(app, 17000 + a))).toEqual([true, true, true]);
  expect([1, 2].map((a) => lit(app, 17000 + a))).toEqual([false, false]);
  expect(onPage(app, 'hero-cursor')).toBe(true);
  expect(text(app, 'calendar-strip-title')).toBe('25–31 October');
  expect(text(app, 'calendar-week-line')).toBe('Al-Isra and Al-Kahf · 2 days');
  expect(text(app, 'hero-day-date')).toBe('Friday 30 October');
  expect(text(app, 'hero-day-detail')).toBe('3 ayahs · Al-Isra, 1st page · middle');
  const gold = (day: string) => app.mods.rtl.within(app.screen.getByTestId(`calendar-day-${day}`)).queryByTestId('disc-gold') != null;
  expect(['2026-10-27', '2026-10-29', '2026-10-30'].map(gold)).toEqual([true, false, true]);

  // A day with nothing: said quietly; the page stays where he ended, that portion lit.
  await tap(app, 'calendar-day-2026-10-29');
  expect(text(app, 'hero-day-detail')).toBe('Nothing memorized');
  expect(page(app)).toBe('Al-Isra, page 1 of 12: 5 of 7 ayahs memorized');
  expect([1, 2, 3, 4, 5].map((a) => lit(app, 17000 + a))).toEqual([false, false, true, true, true]);

  // A day in another surah: its page, its portion lit.
  await tap(app, 'calendar-day-2026-10-27');
  await app.until(() => /^Al-Kahf, page 1 of 12: 2 of \d+ ayahs memorized$/.test(page(app)), 'Al-Kahf’s page');
  expect(lit(app, 18001) && lit(app, 18002)).toBe(true);
  expect(text(app, 'hero-day-detail')).toMatch(/^2 ayahs · Al-Kahf/);

  // A week back, nothing in it: its weekday, said, and the page back from Al-Kahf to where he ended; two back, the day in it, its
  // page and its two ayahs lit.
  await action(app, 'calendar-strip-title', 'decrement');
  expect(text(app, 'calendar-strip-title')).toBe('18–24 October');
  expect(text(app, 'calendar-week-line')).toBe('Nothing memorized this week');
  expect(text(app, 'hero-day-date')).toBe('Tuesday 20 October');
  expect(text(app, 'hero-day-detail')).toBe('Nothing memorized');
  await app.until(() => page(app).startsWith('Al-Isra, page 1 of 12') && lit(app, 17005), 'where he ended');
  await action(app, 'calendar-strip-title', 'decrement');
  await app.until(() => page(app).startsWith('Al-Isra, page 1 of 12'), 'Thursday’s page');
  expect(text(app, 'hero-day-date')).toBe('Thursday 15 October');
  expect(text(app, 'hero-day-detail')).toMatch(/^2 ayahs · Al-Isra, 1st page/);
  expect([1, 2, 3].map((a) => lit(app, 17000 + a))).toEqual([true, true, false]);

  // Today: this week, today picked, nothing yet.
  await tap(app, 'calendar-today');
  expect(text(app, 'calendar-strip-title')).toBe('This week');
  expect(text(app, 'hero-day-date')).toBe('Today');
  expect(text(app, 'hero-day-detail')).toBe('Nothing memorized');

  // Continue: the memorizing page at the next ayah's page.
  await tap(app, 'hero-continue');
  await app.until(() => has(app, 'opened-reader'), 'the memorizing page');
  expect(JSON.parse(text(app, 'opened-reader') ?? '{}')).toEqual({ pageNumber: 282, memorizing: true });

  // Marked there, the 2nd half of the first page and the start of the next: written in when he is back, and the page lands where he
  // ended, today's portion lit.
  await mark(app, 6, 9, MONDAY);
  await go(app, (n) => n.goBack());
  await app.until(() => /^Al-Isra, page 2 of 12: 2 of \d+ ayahs memorized$/.test(page(app)), 'where he ended');
  expect(lit(app, 17008) && lit(app, 17009)).toBe(true);
  expect(text(app, 'hero-day-date')).toBe('Today');
  expect(text(app, 'hero-day-detail')).toMatch(/^4 ayahs so far · Al-Isra/);

  // Today tapped: the two half pages lit in turn, ending on the second.
  await tap(app, `calendar-day-${MONDAY}`);
  await app.until(() => page(app).startsWith('Al-Isra, page 2 of 12') && lit(app, 17009), 'the last page of it');
  expect(lit(app, 17008)).toBe(true);

  // The page turns by a swipe (right: the next page) and back, and by VoiceOver's actions.
  await swipe(app, 320);
  await app.until(() => page(app).startsWith('Al-Isra, page 3 of 12'), 'the next page');
  await swipe(app, -320);
  await app.until(() => page(app).startsWith('Al-Isra, page 2 of 12'), 'back');
  await action(app, 'hero-page-turner', 'decrement');
  await app.until(() => page(app).startsWith('Al-Isra, page 1 of 12'), 'the page before');
  await action(app, 'hero-page-turner', 'increment');
  await app.until(() => page(app).startsWith('Al-Isra, page 2 of 12'), 'the page after');

  // The rest of it, then back: the last ayah closes it into its gold card, and Continue chooses the next surah.
  await tap(app, 'hero-continue');
  await app.until(() => has(app, 'opened-reader'), 'the memorizing page');
  await mark(app, 10, 111, MONDAY);
  await go(app, (n) => n.goBack());
  await app.until(() => has(app, 'hero-gold-card'), 'the gold card');
  expect(text(app, 'hero-progress')).toBe('11.7 of 11.7 pages');
  expect(text(app, 'hero-continue')).toBe('Choose your next surah');
  // A day tapped opens the book again at its portion's end.
  await tap(app, `calendar-day-${MONDAY}`);
  await app.until(() => has(app, 'hero-page-turner') && page(app).startsWith('Al-Isra, page 12 of 12'), 'the last page');
  expect(has(app, 'hero-gold-card')).toBe(false);
  await tap(app, 'hero-continue');
  await app.until(() => has(app, 'opened-surah-sets'), 'Your surahs');
  expect(JSON.parse(text(app, 'opened-surah-sets') ?? '{}')).toEqual({ choose: true });
  await app.close();
});
