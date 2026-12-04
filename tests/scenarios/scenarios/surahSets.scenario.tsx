// Your surahs (BEHAVIOUR.md SEAL-4, SEAL-5, SEAL-7; Revisely Dev): the way in from Memorization's page, his picks chosen in Edit and
// kept with the account, the set it leads with, and the seals cabinet, against the emulators.
import type { ReactElement } from 'react';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { Home, flatText } from '../harness/screens';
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
jest.mock('../../../src/lib/release/surahSets', () => ({
  ...jest.requireActual('../../../src/lib/release/surahSets'),
  surahSetsEnabled: () => mockOn,
}));

const MONDAY = '2026-11-02';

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
        ...['ActiveRevision', 'Activity', 'ActivityDay', 'PlanEdit', 'PlanDayEdit', 'ActivityAll', 'Insights', 'QuranReader', 'LastRevised', 'ActivityMonth', 'Memorization', 'Settings'].map(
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
async function account(): Promise<Phone> {
  setZone(ZONES.chicago);
  setNow(`${MONDAY} 08:00`);
  const phone = new Phone();
  // Juz 17 (pages 322–341), 29 and 30 (562–604): three whole juz.
  const app = await newAccount(phone, { memorized: [...pagesRange(322, 341), ...pagesRange(562, 604)], user: { dailyPageCapacity: 5 } });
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
  for (const s of [23, 24, 25]) await tap(app, `surah-pick-${s}`);
  await app.untilSynced();
  await app.close();

  // Another launch reads them back from the account: Al-Mu'minun, An-Nur and Al-Furqan would seal Juz 18.
  app = await phone.open(devStack);
  await new Home(app).ready();
  await go(app, (n) => n.navigate('SurahSets'));
  // Three picks or fewer stand side by side as cards (SEAL-4).
  await app.until(() => has(app, 'surah-card-23'), 'his picks');
  expect(text(app, 'surah-sets-title')).toBe('Start with any of your 3');
  expect(text(app, 'surah-sets-main')).toContain('Closest to a seal: Juz 18');
  for (const s of [23, 24, 25]) expect(has(app, `surah-card-${s}`)).toBe(true);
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
