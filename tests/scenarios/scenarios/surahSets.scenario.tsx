// Your surahs (BEHAVIOUR.md SEAL-4, SEAL-5, SEAL-7; Revisely Dev): the way in from Memorization's page, his picks chosen in Edit and
// kept with the account, the set it leads with, and the seals cabinet, against the emulators.
import type { ReactElement } from 'react';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { Home, flatText } from '../harness/screens';
import { setServerDoc } from '../harness/serverDocs';
import { Phone, type Booted, type OpenApp, ramadanIntroSeen, revoMomentSeen } from '../harness/phone';

// The switches, read by every phone the test opens (each has modules of its own).
let mockOn = false;
jest.mock('../../../src/lib/release/memorizing', () => ({
  ...jest.requireActual('../../../src/lib/release/memorizing'),
  memorizingEnabled: () => mockOn,
}));
jest.mock('../../../src/lib/release/memorizedInSettings', () => ({
  ...jest.requireActual('../../../src/lib/release/memorizedInSettings'),
  memorizedInSettingsEnabled: () => true,
}));
// Revisely Dev's one Activity tab (ACT-35), where Memorization is a row of its own.
jest.mock('../../../src/lib/release/activityOneTab', () => ({ ...jest.requireActual('../../../src/lib/release/activityOneTab'), activityOneTabEnabled: () => true, useActivityOneTab: () => true }));
let mockBeginner = false;
jest.mock('../../../src/lib/release/beginnerPath', () => ({
  ...jest.requireActual('../../../src/lib/release/beginnerPath'),
  beginnerPathEnabled: () => mockBeginner,
}));
jest.mock('../../../src/lib/release/surahSets', () => ({
  ...jest.requireActual('../../../src/lib/release/surahSets'),
  surahSetsEnabled: () => mockOn,
}));

const MONDAY = '2026-11-02';

/** The store app as 1.0.5 ships it (Surah as hero); else Revisely Dev with Memorization's Original page picked. */
let store = false;
afterEach(() => {
  store = false;
});

function devStack(mods: Booted): ReactElement {
  const { React, require: req } = mods;
  // Memorization's page with Your surahs' row (SEAL-7) is its Original version: Revisely Dev's pick in Settings › Testing (MEM-20). The
  // store app's, Surah as hero, opens Your surahs from the surah's name or Choose a surah (`store`). Set in this phone's own modules.
  if (!store) req<{ default: { expoConfig: { extra: Record<string, unknown> } } }>('expo-constants').default.expoConfig.extra.variant = 'dev';
  req<typeof import('../../../src/lib/release/memorizationPage')>('src/lib/release/memorizationPage').setMemorizationPageForTests(store ? 'surahHero' : 'current');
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
        h(Stack.Screen, { name: 'Activity', component: req<any>('src/screens/activity/ActivityScreen').default }),
        h(Stack.Screen, { name: 'SurahSets', component: req<any>('src/screens/activity/SurahSetsScreen').default }),
        h(Stack.Screen, { name: 'Memorization', component: req<any>('src/screens/main/MemorizationScreen').default }),
        ...['ActiveRevision', 'ActivityDay', 'PlanEdit', 'PlanDayEdit', 'ActivityAll', 'Insights', 'QuranReader', 'LastRevised', 'ActivityMonth', 'Settings'].map(
          (name) => h(Stack.Screen, { key: name, name, component: Elsewhere }),
        ),
      ),
      // The moments' host, as MainNavigator mounts it (SEAL-6).
      h(req<any>('src/components/surahSets/SurahSetsMoments').SurahSetsMoments),
    ),
  );
}
const has = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID) != null;
const text = (app: OpenApp, testID: string) => {
  const el = app.screen.queryByTestId(testID);
  return el ? flatText(el).replace(/ /g, ' ') : null;
};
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
/** "When did you memorize these?" answered with `answer`. */
function answerWhen(app: OpenApp, answer: string): void {
  const { Alert } = app.mods.require<typeof import('react-native')>('react-native');
  (Alert as { alert: unknown }).alert = (title: string, _m?: string, buttons?: { text?: string; onPress?: () => void }[]) => {
    if (title !== 'When did you memorize these?') return;
    buttons?.find((b) => b.text === answer)?.onPress?.();
  };
}
async function markPage(app: OpenApp, juz: number, surah: number, page: number): Promise<void> {
  await go(app, (n) => n.navigate('Memorization'));
  await app.until(() => has(app, 'memorized-pages'), 'Memorized pages');
  await tap(app, `memorized-juz-${juz}-open`);
  await tap(app, `memorized-page-${surah}-${page}`);
  answerWhen(app, 'Today');
  await tap(app, 'memorized-save');
  await app.until(() => !has(app, 'memorized-save'), 'the save to finish');
}
async function account(extra: number[] = []): Promise<Phone> {
  setZone(ZONES.chicago);
  setNow(`${MONDAY} 08:00`);
  const phone = new Phone();
  // Juz 17 (pages 322–341), 29 and 30 (562–604): three whole juz.
  const app = await newAccount(phone, { memorized: [...pagesRange(322, 341), ...extra, ...pagesRange(562, 604)], user: { dailyPageCapacity: 5 } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  await markPreviewTester(uid);
  revoMomentSeen(phone, uid);
  ramadanIntroSeen(phone);
  return phone;
}

afterEach(() => {
  mockOn = false;
  mockBeginner = false;
});

it('[SEAL-7] [SEAL-4] Memorization’s page leads to Your surahs; picks chosen in Edit are kept with the account and their set leads', async () => {
  const phone = await account();
  mockOn = true;
  setNow(`${MONDAY} 09:00`);
  let app = await phone.open(devStack);
  await new Home(app).ready();
  await go(app, (n) => n.navigate('ActivitySection', { section: 'memorization' }));
  await app.until(() => has(app, 'surah-sets-row'), 'Your surahs’ way in');
  expect(text(app, 'surah-sets-row')).toContain('Pick the surahs you love');
  await tap(app, 'surah-sets-row');
  await app.until(() => has(app, 'surah-sets-main'), 'Your surahs');
  expect(text(app, 'surah-sets-shelf')).toContain('3 of 30 juz');
  await tap(app, 'surah-sets-choose');
  // A length of exactly one page reads "1 page" (Al-Fatihah; it read "1 pages" in E2E run 47290803937).
  expect(text(app, 'surah-pick-1')).toContain('1 page');
  expect(text(app, 'surah-pick-1')).not.toContain('1 pages');
  expect(text(app, 'surah-pick-2')).toContain('48 pages');
  // The last surahs too, at the end of the list (taken back again).
  for (const s of [61, 66, 61, 66, 23, 24, 25]) await tap(app, `surah-pick-${s}`);
  await app.untilSynced();
  await app.close();

  // Another launch reads them back from the account: Al-Mu'minun, An-Nur and Al-Furqan would seal Juz 18.
  app = await phone.open(devStack);
  await new Home(app).ready();
  await go(app, (n) => n.navigate('SurahSets'));
  // Three picks or fewer stand side by side as cards (SEAL-4).
  await app.until(() => has(app, 'surah-card-23'), 'his picks');
  expect(text(app, 'surah-sets-title')).toBe('Start with any of your 3');
  // What is memorized and his picks: the three seal Juz 18 (SEAL-4).
  expect(text(app, 'surah-sets-main')).toMatch(/Al.Mu'minun and 2 more seal Juz 18: [\d.]+ pages to go/);
  for (const s of [23, 24, 25]) expect(has(app, `surah-card-${s}`)).toBe(true);
  await app.close();
});

it('[SEAL-7] a new account on the beginner path, nothing memorized, still has Memorization in Activity, and Your surahs on its page', async () => {
  setZone(ZONES.chicago);
  setNow(`${MONDAY} 08:00`);
  const phone = new Phone();
  mockBeginner = true;
  const made = await newAccount(phone, { memorized: [], user: { dailyPageCapacity: 5, path: 'beginner' } });
  const uid = made.uid;
  await made.untilSynced();
  await made.close();
  await markPreviewTester(uid);
  revoMomentSeen(phone, uid);
  ramadanIntroSeen(phone);
  mockOn = true;
  setNow(`${MONDAY} 09:00`);
  const app = await phone.open(devStack);
  await app.until(() => app.app.user != null, 'the account');
  await go(app, (n) => n.navigate('Activity'));
  await app.until(() => has(app, 'insights-rows'), 'Activity’s rows');
  await app.idle(300);
  await app.until(() => has(app, 'insights-row-memorization'), 'Memorization in Activity');
  await tap(app, 'insights-row-memorization');
  await app.until(() => has(app, 'surah-sets-row'), 'Your surahs’ way in');
  await app.close();
});

it('[SEAL-5] Your seals: the whole juz in gold out of 30, the Qur’an seal with what is left, badges by seals', async () => {
  const phone = await account();
  mockOn = true;
  setNow(`${MONDAY} 09:00`);
  const app = await phone.open(devStack);
  await new Home(app).ready();
  await go(app, (n) => n.navigate('SurahSets', { view: 'seals' }));
  await app.until(() => has(app, 'surah-seals-count'), 'Your seals');
  expect(text(app, 'surah-seals-count')).toBe('3');
  expect(text(app, 'surah-sets-seals')).toContain('27 seals to go');
  const label = (id: string) => app.screen.getByTestId(id).props.accessibilityLabel as string;
  expect(label('surah-seal-17')).toBe('Juz 17, sealed');
  expect(label('surah-seal-18')).toBe('Juz 18, 0% memorized');
  await app.close();
});

it('[SEAL-6] a juz newly whole stamps its seal, once ever: none for what was whole before, none again after it goes and comes back', async () => {
  // Juz 18 (pages 342–361) all but its last page.
  const phone = await account(pagesRange(342, 360));
  mockOn = true;
  setNow(`${MONDAY} 09:00`);
  let app = await phone.open(devStack);
  await new Home(app).ready();
  await go(app, (n) => n.navigate('SurahSets'));
  await app.until(() => has(app, 'surah-sets-main'), 'Your surahs');
  await app.untilSynced();
  // Juz 17, 29 and 30 were whole before: kept as shown, never stamped.
  expect(has(app, 'surah-moment-juz')).toBe(false);
  await markPage(app, 18, 25, 361);
  await app.until(() => has(app, 'surah-moment-juz'), 'Juz 18’s seal');
  expect(text(app, 'surah-moment-juz')).toContain('Juz 18 sealed');
  await tap(app, 'surah-moment-done');
  await app.untilSynced();
  await app.close();

  // Un-marked, the seal goes (SEAL-2); marked again, it comes back without a stamp.
  setNow(`${MONDAY} 10:00`);
  app = await phone.open(devStack);
  await new Home(app).ready();
  await markPage(app, 18, 25, 361);
  await app.untilSynced();
  await go(app, (n) => n.navigate('SurahSets', { view: 'seals' }));
  await app.until(() => has(app, 'surah-seals-count'), 'Your seals');
  expect(text(app, 'surah-seals-count')).toBe('3');
  await markPage(app, 18, 25, 361);
  await app.untilSynced();
  await app.idle(300);
  expect(has(app, 'surah-moment-juz')).toBe(false);
  await go(app, (n) => n.navigate('SurahSets', { view: 'seals' }));
  await app.until(() => text(app, 'surah-seals-count') === '4', 'four seals');
  await app.close();
});

it('[SEAL-8] [SEAL-5] a card starts its surah on the memorizing page at its first open ayah; Start a surah opens What’s next, whose cards start one; a seal opens its juz', async () => {
  const phone = await account();
  mockOn = true;
  setNow(`${MONDAY} 09:00`);
  let app = await phone.open(devStack);
  await new Home(app).ready();
  await go(app, (n) => n.navigate('SurahSets'));
  await tap(app, 'surah-sets-choose');
  for (const s of [17, 24, 56]) await tap(app, `surah-pick-${s}`);
  await app.untilSynced();
  await app.close();

  app = await phone.open(devStack);
  await new Home(app).ready();
  const route = () => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current.getCurrentRoute();
  await go(app, (n) => n.navigate('SurahSets'));
  await app.until(() => has(app, 'surah-card-17'), 'his picks');
  // Nothing under way: the button is Start a surah, and What's next starts one.
  expect(text(app, 'surah-sets-next')).toBe('Start a surah');
  await tap(app, 'surah-sets-next');
  await tap(app, 'surah-next-17');
  await app.until(() => route()?.name === 'QuranReader', 'the memorizing page');
  expect(route().params).toEqual({ pageNumber: 282, memorizing: true });
  await go(app, (n) => n.goBack());
  // A card starts it too.
  // Al-Isra is the one chosen: An-Nur asks first, and Switch goes on (SEAL-8).
  const { Alert } = app.mods.require<typeof import('react-native')>('react-native');
  (Alert as { alert: unknown }).alert = (_t: string, _m?: string, buttons?: { text?: string; onPress?: () => void }[]) => buttons?.find((b) => b.text === 'Switch')?.onPress?.();
  await tap(app, 'surah-card-24');
  await app.until(() => route()?.name === 'QuranReader', 'the memorizing page');
  expect(route().params).toEqual({ pageNumber: 350, memorizing: true });
  await go(app, (n) => n.goBack());
  // A seal opens its juz, on the shelf and in the cabinet, picked or not (SEAL-4, SEAL-5).
  await tap(app, 'surah-shelf-17');
  await app.until(() => route()?.params?.view === 'set', 'Juz 17’s page');
  expect(route().params).toEqual({ view: 'set', juz: 17 });
  await go(app, (n) => n.navigate('SurahSets', { view: 'seals' }));
  await tap(app, 'surah-seal-15');
  await app.until(() => route()?.params?.juz === 15, 'Juz 15’s page');
  // Juz 15: Al-Isra's card (picked) starts it; Al-Kahf's first pages (not picked) can be added.
  await app.until(() => has(app, 'surah-card-17') && has(app, 'surah-set-add-18'), 'Al-Isra and Al-Kahf');
  await app.close();
});

it('[SEAL-7] [MEM-20] the store app’s Memorization page, Surah as hero, reaches Your surahs: Choose a surah with none chosen, the surah’s name with one', async () => {
  const phone = await account();
  store = true;
  mockOn = true;
  setNow(`${MONDAY} 09:00`);
  const app = await phone.open(devStack);
  await new Home(app).ready();
  const route = () => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current.getCurrentRoute();
  await go(app, (n) => n.navigate('ActivitySection', { section: 'memorization' }));
  await app.until(() => has(app, 'surah-hero'), 'Surah as hero');
  // None of Original's: no row of Your surahs, no timeline.
  expect([has(app, 'surah-sets-row'), has(app, 'memorizing-timeline')]).toEqual([false, false]);
  expect(text(app, 'hero-continue')).toBe('Choose a surah');
  await tap(app, 'hero-continue');
  await app.until(() => route()?.name === 'SurahSets', 'Your surahs, to choose');

  // One chosen: its name on the page opens Your surahs.
  await setServerDoc(`users/${app.uid}`, { memorizingPicks: [17], activeSurah: 17 });
  await app.until(() => app.app.user?.activeSurah === 17, 'Al-Isra chosen');
  await go(app, (n) => n.navigate('ActivitySection', { section: 'memorization' }));
  // Names keep their hyphen whole (U+2011).
  await app.until(() => text(app, 'hero-name-text')?.replace(/\u2011/g, '-') === 'Al-Isra', 'Al-Isra on the page');
  await tap(app, 'hero-name');
  await app.until(() => route()?.name === 'SurahSets', 'Your surahs, from its name');
  await app.close();
});
