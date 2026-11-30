// The memorizing page (BEHAVIOUR.md MEM-16, Revisely Dev; Majd, Nov 30 2026: "just make sure that page that opens up has the same
// controls on the bottom as a normal mushaf page cuz the user might wanna record it or listen to the reciter or time it etc"): the
// real reader opened from the real Home, the real timer, outbox and rules.

import type { ReactElement } from 'react';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { getServerDoc, listServerDocs, setServerDoc } from '../harness/serverDocs';
import { Home, flatText } from '../harness/screens';
import { plain } from '../harness/words';
import { Phone, type Booted, type OpenApp, ramadanIntroSeen, revoMomentSeen } from '../harness/phone';
import { ayahsOnPage } from '../../../src/lib/ayahKeys';

jest.mock('../../../src/lib/release/memorizing', () => ({ ...jest.requireActual('../../../src/lib/release/memorizing'), memorizingEnabled: () => true }));
jest.mock('../../../src/lib/release/memorizedInSettings', () => ({ ...jest.requireActual('../../../src/lib/release/memorizedInSettings'), memorizedInSettingsEnabled: () => true }));
jest.mock('../../../src/lib/release/homeV3', () => ({ ...jest.requireActual('../../../src/lib/release/homeV3'), homeV3Enabled: () => true, useHomeV3: () => true }));
jest.mock('../../../src/lib/release/homeRing', () => ({ ...jest.requireActual('../../../src/lib/release/homeRing'), homeRingEnabled: () => true }));

const MONDAY = '2026-11-02';

/** Home with the real Activity, a section's page, a day and Memorized pages behind it, as Revisely Dev. */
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
  // The app's timer, for the tests to start and end as its chip does.
  const { useReadingTimer } = req<any>('src/context/ReadingTimerContext');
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
        h(Stack.Screen, { name: 'Activity', component: req<any>('src/screens/activity/ActivityScreen').default }),
        h(Stack.Screen, { name: 'ActivitySection', component: req<any>('src/screens/activity/ActivitySectionScreen').default }),
        h(Stack.Screen, { name: 'ActivityDay', component: req<any>('src/screens/activity/ActivityDayScreen').default }),
        h(Stack.Screen, { name: 'QuranReader', component: req<any>('src/screens/read/QuranReaderScreen').default }),
        h(Stack.Screen, { name: 'Memorization', component: req<any>('src/screens/main/MemorizationScreen').default }),
        ...['ActiveRevision', 'Settings', 'PlanEdit', 'PlanDayEdit', 'ActivityAll', 'ActivityMonth', 'Insights', 'LastRevised', 'PagesByStrength'].map((name) =>
          h(Stack.Screen, { key: name, name, component: Elsewhere }),
        ),
      ),
    ),
  );
}

const has = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID, { includeHiddenElements: true }) != null;
const text = (app: OpenApp, testID: string) => {
  const el = app.screen.queryByTestId(testID, { includeHiddenElements: true });
  return el ? plain(flatText(el)) : null;
};
async function tap(app: OpenApp, testID: string): Promise<void> {
  await app.until(() => has(app, testID), testID);
  await app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getByTestId(testID, { includeHiddenElements: true })));
  await app.idle(50);
}
async function press(app: OpenApp, label: string): Promise<void> {
  await app.until(() => app.screen.queryByText(label) != null, label);
  await app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getByText(label)));
  await app.idle(50);
}
const nav = (app: OpenApp) => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current;
const route = (app: OpenApp) => nav(app).getCurrentRoute().name as string;
const goal = () => ({ goal: { kind: 'pages', n: 2 }, rest: [], hidden: false, pausedOn: null, past: [] });

async function account(withGoal = true): Promise<{ phone: Phone; uid: string }> {
  setZone(ZONES.chicago);
  setNow(`${MONDAY} 08:00`);
  const phone = new Phone();
  const app = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  await markPreviewTester(uid);
  if (withGoal) await setServerDoc(`users/${uid}`, { memorizing: goal() });
  revoMomentSeen(phone, uid);
  ramadanIntroSeen(phone);
  return { phone, uid };
}
/** The app on the memorizing page, opened from Home. */
async function memorizingPage(phone: Phone, at = `${MONDAY} 09:00`): Promise<OpenApp> {
  setNow(at);
  const app = await phone.open(devStack);
  await new Home(app).ready();
  await tap(app, 'today-memorize');
  await app.until(() => has(app, 'memorizing-mark'), 'Mark');
  return app;
}
const entry = async (uid: string, day = MONDAY) => await getServerDoc(`users/${uid}/memorizations/${day}`);
const readings = async (uid: string) => await listServerDocs(`users/${uid}/readingSessions`);
const sessions = async (uid: string) => (await listServerDocs(`users/${uid}/memorizing`)).sort((a, b) => Number(a.startedAt) - Number(b.startedAt));
const PAGE = ayahsOnPage(21);

/** Times `minutes` on the page with the app's own timer (what the capsule's chip starts and ends), and ends it there. */
async function time(app: OpenApp, minutes: number, from = `${MONDAY} 09:00`): Promise<void> {
  const clock = () => app.mods.require<{ timer: any }>('./navRef').timer;
  await app.act(async () => clock().start('stopwatch', null));
  expect(clock().timer.purpose).toBe('memorizing');
  const [h, m] = from.slice(11).split(':').map(Number);
  setNow(`${MONDAY} ${String(h + Math.floor((m + minutes) / 60)).padStart(2, '0')}:${String((m + minutes) % 60).padStart(2, '0')}`);
  await app.act(async () => void (await clock().finish()));
  await app.idle(100);
}

it('[MEM-16] Memorize opens the reader at their page with Mark and the same controls; the whole page is marked today, Home says it and its ring fills', async () => {
  const { phone, uid } = await account();
  const app = await memorizingPage(phone);
  expect(route(app)).toBe('QuranReader');
  // The reader's own foot and header, as anywhere.
  expect(has(app, 'reader-back')).toBe(true);
  expect(has(app, 'help-button-reader')).toBe(true);
  await tap(app, 'memorizing-mark');
  expect(app.screen.queryByText('How far did you get?')).toBeTruthy();
  await press(app, 'The whole page');
  await app.until(() => route(app) === 'Dashboard', 'back on Home');
  await app.until(() => app.screen.queryByText(/^Memorized: /) != null, 'the note');
  expect(plain(flatText(app.screen.getByText(/^Memorized: /)))).toBe('Memorized: Juz 1, last page');
  await app.until(() => text(app, 'memorizing-status') === '50% of today’s goal', 'the ring’s words');
  await app.untilSynced();
  expect(await entry(uid)).toMatchObject({ day: MONDAY, pages: [21], verses: PAGE });
  expect((await entry(uid))?.minutes ?? null).toBeNull();
  expect(app.app.pages.find((p) => p.pageNumber === 21)?.status).toBe('memorized');
  expect(await readings(uid)).toEqual([]);
  await app.close();
});

it('[MEM-16] the ayah they reached: what is before it on the page is marked, and Undo takes back exactly that, beside what was there', async () => {
  const { phone, uid } = await account();
  // Page 30 marked earlier the same day: Undo must leave it.
  await setServerDoc(`users/${uid}/memorizations/${MONDAY}`, { day: MONDAY, pages: [30], verses: ayahsOnPage(30), occurredAt: 0, updatedAt: 0, v: 1 });
  const app = await memorizingPage(phone);
  await tap(app, 'memorizing-mark');
  await press(app, 'Tap the ayah I reached');
  await app.until(() => has(app, 'memorized-picker-cancel'), 'the picker');
  const picker = app.screen.UNSAFE_root.findAll((n: any) => typeof n.props?.onDone === 'function' && typeof n.props?.openPage === 'number')[0];
  expect(picker.props.openPage).toBe(21);
  await app.act(async () => {
    picker.props.onDone({ from: PAGE[0], to: PAGE[2] }, null);
    picker.props.onClose();
  });
  await app.until(() => route(app) === 'Dashboard', 'back on Home');
  await app.untilSynced();
  expect((await entry(uid))?.verses).toEqual([...PAGE.slice(0, 3), ...ayahsOnPage(30)].sort((a, b) => a - b));
  expect(app.app.pages.find((p) => p.pageNumber === 21)).toMatchObject({ status: 'in_progress', verses: PAGE.slice(0, 3) });
  await press(app, 'Undo');
  await app.until(() => app.app.pages.find((p) => p.pageNumber === 21)?.status === 'not_memorized', 'the page as it was');
  await app.untilSynced();
  expect(await entry(uid)).toMatchObject({ pages: [30], verses: ayahsOnPage(30) });
  await app.close();
});

it('[MEM-16] [MEM-19] time kept on the page goes with the mark and its session, not to a reading; undone, the session is worked on by itself', async () => {
  const { phone, uid } = await account();
  const app = await memorizingPage(phone);
  await time(app, 12);
  await app.until(() => app.screen.queryByText('12 minutes, kept for what you mark') != null, 'the page’s note');
  expect(await readings(uid)).toEqual([]);
  await tap(app, 'memorizing-mark');
  await press(app, 'The whole page');
  await app.until(() => route(app) === 'Dashboard', 'back on Home');
  await app.untilSynced();
  expect(await entry(uid)).toMatchObject({ pages: [21], minutes: 12 });
  expect(await sessions(uid)).toEqual([expect.objectContaining({ v: 1, day: MONDAY, timedSecs: 720, pages: [21], ayahs: PAGE, recordings: [], takes: [], listened: null })]);
  expect(Number((await sessions(uid))[0].heldSecs)).toBeGreaterThanOrEqual(720);
  await press(app, 'Undo');
  await app.untilSynced();
  expect(await entry(uid)).toBeNull();
  // What it was about stays, with its time; whether it marked anything is read from the day's entry, which holds none of it now.
  expect(await sessions(uid)).toHaveLength(1);
  expect(await readings(uid)).toEqual([]);
  await app.close();
});

it('[MEM-19] left without marking, it is kept as worked on, with Undo; closed on the page, at the next start; twice in a day are two', async () => {
  const { phone, uid } = await account();
  const app = await memorizingPage(phone);
  await time(app, 7);
  await tap(app, 'memorizing-mark');
  await press(app, 'Nothing yet');
  await app.until(() => route(app) === 'Dashboard', 'Home');
  await app.until(() => app.screen.queryByText('Kept as worked on, 7 minutes') != null, 'the note');
  await app.untilSynced();
  expect(await sessions(uid)).toEqual([expect.objectContaining({ timedSecs: 420, pages: [21], ayahs: [] })]);
  expect([await readings(uid), await entry(uid)]).toEqual([[], null]);
  await app.close();

  const second = await memorizingPage(phone, `${MONDAY} 10:00`);
  await time(second, 5, `${MONDAY} 10:00`);
  await second.close();
  const third = await phone.open(devStack);
  await new Home(third).ready();
  await third.idle(300);
  await third.untilSynced();
  expect((await sessions(uid)).map((x) => [x.timedSecs, x.ayahs])).toEqual([[420, []], [300, []]]);
  expect(await readings(uid)).toEqual([]);

  // A third, taken back.
  setNow(`${MONDAY} 11:00`);
  await third.act(async () => nav(third).navigate('QuranReader', { pageNumber: 21, memorizing: true }));
  await third.until(() => has(third, 'memorizing-mark'), 'the page');
  await time(third, 3, `${MONDAY} 11:00`);
  await tap(third, 'reader-back');
  await third.until(() => third.screen.queryByText('Kept as worked on, 3 minutes') != null, 'the note');
  await third.untilSynced();
  expect(await sessions(uid)).toHaveLength(3);
  await press(third, 'Undo');
  await third.untilSynced();
  expect((await sessions(uid)).map((x) => x.timedSecs)).toEqual([420, 300]);
  await third.close();
});

it('[MEM-19] left under a minute it is nothing, and nothing is said; after a minute on a page it is kept, and Home says so', async () => {
  const { phone, uid } = await account();
  const app = await memorizingPage(phone);
  // 40 seconds on the page: under a minute, nothing is kept and nothing is said.
  setNow(`${MONDAY} 09:00:40`);
  await tap(app, 'reader-back');
  await app.until(() => route(app) === 'Dashboard', 'Home');
  await app.idle(200);
  await app.untilSynced();
  expect(app.screen.queryByText(/^Kept as worked on/)).toBeNull();
  expect([await sessions(uid), await readings(uid)]).toEqual([[], []]);
  // Two minutes: it is, and Home says so.
  await tap(app, 'today-memorize');
  await app.until(() => has(app, 'memorizing-mark'), 'the page again');
  setNow(`${MONDAY} 09:03`);
  await tap(app, 'reader-back');
  await app.until(() => app.screen.queryByText(/^Kept as worked on/) != null, 'the note');
  await app.untilSynced();
  expect(await sessions(uid)).toEqual([expect.objectContaining({ pages: [21], timedSecs: 0, ayahs: [] })]);
  await app.close();
});

it('[MEM-16] offline it is marked at once; the same page again has nothing left to mark; the reader opened any other way has no Mark', async () => {
  const { phone, uid } = await account();
  const app = await memorizingPage(phone);
  const sync = app.mods.require<typeof import('../../../src/lib/offline/sync')>('src/lib/offline/sync');
  sync.holdSync(uid);
  await tap(app, 'memorizing-mark');
  await press(app, 'The whole page');
  await app.until(() => text(app, 'memorizing-status') === '50% of today’s goal', 'the ring, not sent yet');
  expect(app.app.pendingChanges).toBeGreaterThan(0);
  await app.act(async () => nav(app).navigate('QuranReader', { pageNumber: 21, memorizing: true }));
  await tap(app, 'memorizing-mark');
  await app.until(() => app.screen.queryByText('Already memorized') != null, 'nothing left on it');
  await app.act(async () => nav(app).goBack());
  await app.act(async () => nav(app).navigate('QuranReader', { pageNumber: 40 }));
  await app.idle(200);
  expect(has(app, 'memorizing-mark')).toBe(false);
  sync.releaseSync(uid);
  await app.untilSynced();
  expect(await entry(uid)).toMatchObject({ pages: [21] });
  await app.close();
});

it('[MEM-16] [MEM-19] signed out on the page, what was held is never another account’s: the next to sign in gets none of it, and it is kept for its own', async () => {
  const other = await account(false);
  const otherEmail = other.phone.email!;
  const { phone, uid } = await account();
  const app = await memorizingPage(phone);
  await time(app, 9);
  expect(await readings(uid)).toEqual([]);
  await app.act(() => (app.auth.signOutUser as () => Promise<void>)());
  await app.until(() => !app.auth.firebaseUser && !app.app.user, 'signed out');
  await app.signIn(otherEmail);
  await app.until(() => app.app.user != null, 'the other account');
  await app.idle(300);
  await app.untilSynced();
  expect([await readings(other.uid), await sessions(other.uid)]).toEqual([[], []]);
  expect(await entry(other.uid)).toBeNull();
  await app.act(() => (app.auth.signOutUser as () => Promise<void>)());
  await app.until(() => !app.auth.firebaseUser && !app.app.user, 'signed out again');
  await app.signIn(phone.email!);
  await app.until(() => app.app.user != null, 'their own account');
  await app.close();
  const again = await phone.open(devStack);
  await new Home(again).ready();
  await again.idle(300);
  await again.untilSynced();
  expect((await sessions(uid)).map((x) => [x.timedSecs, x.ayahs])).toEqual([[9 * 60, []]]);
  expect(await readings(uid)).toEqual([]);
  await again.close();
});
