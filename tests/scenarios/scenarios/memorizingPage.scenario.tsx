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

/** Revisely Dev with Memorization's Original page picked (MEM-20), for a test of its timeline (MEM-14); else the store app. */
let original = false;
afterEach(() => {
  original = false;
});

/** Home with the real Activity, a section's page, a day and Memorized pages behind it, as the store app has them from 1.0.5. */
function devStack(mods: Booted): ReactElement {
  const { React, require: req } = mods;
  // Memorization's page: the store app's from 1.0.5 is Surah as hero (MEM-20, lib/release/devFeatures' picks); under Jest it is Original
  // unless picked. The timeline is Original's, Revisely Dev's pick in Settings › Testing. Set in this phone's own modules.
  if (original) req<{ default: { expoConfig: { extra: Record<string, unknown> } } }>('expo-constants').default.expoConfig.extra.variant = 'dev';
  req<typeof import('../../../src/lib/release/memorizationPage')>('src/lib/release/memorizationPage').setMemorizationPageForTests(original ? 'current' : 'surahHero');
  // The store app's memorizing card from 1.0.5 is Gold thread (HOME-17); under Jest it is Original unless picked.
  req<typeof import('../../../src/lib/release/homeMemorizingCard')>('src/lib/release/homeMemorizingCard').setHomeCardForTests('thread');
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
        h(Stack.Screen, { name: 'ActivityAll', component: req<any>('src/screens/activity/ActivityAllScreen').default }),
        ...['ActiveRevision', 'Settings', 'PlanEdit', 'PlanDayEdit', 'ActivityMonth', 'Insights', 'LastRevised', 'PagesByStrength', 'SurahSets'].map((name) =>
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

/** Time is counted (SET-9), as most of these are about; `counts` false: as it is until it is turned on. */
async function account(withGoal = true, kept: ReturnType<typeof goal> = goal(), counts = true): Promise<{ phone: Phone; uid: string }> {
  setZone(ZONES.chicago);
  setNow(`${MONDAY} 08:00`);
  const phone = new Phone();
  const app = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  await markPreviewTester(uid);
  if (counts) await setServerDoc(`users/${uid}`, { countTime: true });
  if (withGoal) await setServerDoc(`users/${uid}`, { memorizing: kept });
  revoMomentSeen(phone, uid);
  ramadanIntroSeen(phone);
  return { phone, uid };
}
/** The app on the memorizing page, opened from Home. */
async function memorizingPage(phone: Phone, at = `${MONDAY} 09:00`): Promise<OpenApp> {
  setNow(at);
  const app = await phone.open(devStack);
  await new Home(app).ready();
  await tap(app, 'today-active-continue');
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

it('[MEM-16] Memorize opens the reader at their page with Mark and the same controls; the whole page is marked today, and Home’s memorizing card says it', async () => {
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
  await app.until(() => text(app, 'today-active-goal') === '50% of today’s goal', 'the ring’s words');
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

it('[MEM-16] back on the memorizing page, what is memorized of the surah in hand is washed, and “You stopped here” is at the next ayah', async () => {
  // Majd, Dec 4 2026: "clicking memorize would take me to the page with the ayah(s) i memorized already highlighted with the you stopped
  // here mark".
  const { phone } = await account();
  const app = await memorizingPage(phone);
  // Al-Baqarah is memorized to the end of page 20: it stopped at page 21's first ayah, and nothing on it is washed.
  const stopped = () => app.screen.getByTestId('memorizing-stopped-here').props.accessibilityLabel as string;
  await app.until(() => has(app, 'memorizing-stopped-here'), 'You stopped here');
  const before = stopped();
  await tap(app, 'memorizing-mark');
  await press(app, 'Tap the ayah I reached');
  await app.until(() => has(app, 'memorized-picker-cancel'), 'the picker');
  const picker = app.screen.UNSAFE_root.findAll((n: any) => typeof n.props?.onDone === 'function' && typeof n.props?.openPage === 'number')[0];
  await app.act(async () => {
    picker.props.onDone({ from: PAGE[0], to: PAGE[2] }, null);
    picker.props.onClose();
  });
  await app.until(() => route(app) === 'Dashboard', 'back on Home');
  await tap(app, 'today-active-continue');
  await app.until(() => has(app, 'memorizing-stopped-here'), 'You stopped here');
  // Three ayahs further on.
  await app.until(() => stopped() !== before, 'the stop moved on');
  expect(stopped()).toMatch(/^You stopped here: Al.Baqarah/);
  const pager = app.screen.UNSAFE_root.findAll((n: any) => Array.isArray(n.props?.pages) && 'highlightedAyah' in (n.props ?? {}))[0];
  const washed = (pager.props.highlightedAyah ?? []).filter((h: { page: number }) => h.page === 21).map((h: { sura: number; ayah: number }) => h.sura * 1000 + h.ayah);
  expect(washed).toEqual(PAGE.slice(0, 3));
  await app.close();
});

it('[READ-6] [MEM-16] “You stopped here” is a mark in the margin beside its line: inside the page, clear of every word (Al-Isra 19, page 284)', async () => {
  // Majd, Dec 7 2026: "found another bug on the mushaf where the text gets cut off -- please ensure this can never happen anywhere
  // again". His page: Al-Isra memorized to 17:18, so he stopped at 17:19, which starts at the far end of page 284's second line; the
  // label ran off the screen over its first words and over the end of the line above.
  setZone(ZONES.chicago);
  setNow(`${MONDAY} 08:00`);
  const phone = new Phone();
  const first = await newAccount(phone, { memorized: pagesRange(282, 283), user: { dailyPageCapacity: 5 } });
  const uid = first.uid;
  await first.untilSynced();
  await first.close();
  await markPreviewTester(uid);
  await setServerDoc(`users/${uid}/pages/284`, { pageNumber: 284, status: 'learning', verses: [17018] });
  await setServerDoc(`users/${uid}`, { countTime: true, memorizing: goal() });
  revoMomentSeen(phone, uid);
  ramadanIntroSeen(phone);
  const app = await memorizingPage(phone);
  await app.until(() => has(app, 'memorizing-stopped-here'), 'You stopped here');
  const mark = app.screen.getByTestId('memorizing-stopped-here', { includeHiddenElements: true });
  expect(mark.props.accessibilityLabel).toMatch(/^You stopped here: Al.Isra/);
  // Where it is drawn, in the page's frame and back in the page's own units, at the scale the pager drew the page.
  const drawn = app.screen.UNSAFE_root.findAll((n: any) => typeof n.props?.scale === 'number' && Array.isArray(n.props?.rects) && typeof n.props?.label === 'string')[0];
  const scale = drawn.props.scale as number;
  const style = app.mods.require<any>('react-native').StyleSheet.flatten(mark.props.style) as Record<string, number | undefined>;
  const width = style.width ?? 0;
  const x0 = style.left ?? 1024 * scale - (style.right ?? 0) - width;
  const box = { x0: x0 / scale, y0: (style.top ?? 0) / scale, x1: (x0 + width) / scale, y1: ((style.top ?? 0) + (style.height ?? 0)) / scale };
  const { clearOfWords } = app.mods.require<{ clearOfWords: (b: typeof box, page: number, scale: number) => boolean }>('src/lib/pageRoom');
  expect(clearOfWords(box, 284, scale)).toBe(true);
  // Beside 17:19's first line.
  const line = app.mods.require<any>('src/lib/ayahBounds').ayahRects(284, 17, 19)[0];
  expect(box.y0).toBeGreaterThanOrEqual(line.y0);
  expect(box.y1).toBeLessThanOrEqual(line.y1);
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
  await tap(app, 'today-active-continue');
  await app.until(() => has(app, 'memorizing-mark'), 'the page again');
  setNow(`${MONDAY} 09:03`);
  await tap(app, 'reader-back');
  await app.until(() => app.screen.queryByText(/^Kept as worked on/) != null, 'the note');
  await app.untilSynced();
  expect(await sessions(uid)).toEqual([expect.objectContaining({ pages: [21], timedSecs: 0, ayahs: [] })]);
  await app.close();
});

it('[SET-9] [MEM-19] until time is counted a session keeps its pages and no time: worked on, said with no minutes; the timer’s is kept', async () => {
  const { phone, uid } = await account(true, goal(), false);
  const app = await memorizingPage(phone);
  setNow(`${MONDAY} 09:07`);
  await tap(app, 'reader-back');
  await app.until(() => text(app, 'today-active-goal') === 'Worked on today, nothing marked yet', 'Home says it');
  expect(app.screen.queryByText('Kept as worked on')).toBeTruthy();
  await app.untilSynced();
  expect(await sessions(uid)).toMatchObject([{ heldSecs: 0, timedSecs: 0, pages: [21] }]);
  await tap(app, 'today-active-continue');
  await app.until(() => has(app, 'memorizing-mark'), 'the page again');
  await time(app, 6, `${MONDAY} 09:07`);
  await tap(app, 'reader-back');
  await app.until(() => app.screen.queryByText('Kept as worked on, 6 minutes') != null, 'the timer’s');
  await app.untilSynced();
  expect((await sessions(uid))[1]).toMatchObject({ heldSecs: 0, timedSecs: 360 });
  await app.close();
});

it('[SESS-12] each page of a session has its own time, counted or timed; a reading has its pages’, only while they were in front', async () => {
  const { phone, uid } = await account();
  const app = await memorizingPage(phone);
  setNow(`${MONDAY} 09:06`);
  await tap(app, 'reader-back');
  await app.untilSynced();
  await app.until(() => app.app.pendingChanges === 0, 'sent');
  const [counted] = await sessions(uid);
  expect(Object.keys(counted.pageSecs as object)).toEqual(['21']);
  expect(Math.abs((counted.pageSecs as Record<string, number>)[21] - 360)).toBeLessThanOrEqual(2);

  // A reading: four minutes on the page, ten with the reader left and the timer running on, two more back on it.
  const clock = () => app.mods.require<{ timer: any }>('./navRef').timer;
  await app.act(async () => nav(app).navigate('QuranReader', { pageNumber: 50 }));
  await app.until(() => route(app) === 'QuranReader', 'the reader');
  await app.act(async () => clock().start('stopwatch', null));
  await app.idle(50);
  setNow(`${MONDAY} 09:10`);
  await app.act(async () => nav(app).navigate('Settings'));
  await app.idle(50);
  // Touching Settings meanwhile: someone is there, so the stopwatch runs on (SESS-13).
  setNow(`${MONDAY} 09:15`);
  await app.act(async () => app.mods.require<{ notePresence: () => void }>('src/lib/time/presence').notePresence());
  setNow(`${MONDAY} 09:20`);
  await app.act(async () => nav(app).goBack());
  await app.idle(50);
  setNow(`${MONDAY} 09:22`);
  await app.act(async () => void (await clock().finish()));
  await app.untilSynced();
  const [reading] = await readings(uid);
  expect(Math.abs(Number(reading.durationSeconds) - 16 * 60)).toBeLessThanOrEqual(2);
  expect(Object.keys(reading.pageSecs as object)).toEqual(['50']);
  expect(Math.abs((reading.pageSecs as Record<string, number>)[50] - 360)).toBeLessThanOrEqual(3);
  const item = (await listServerDocs(`users/${uid}/reads`))[0];
  expect(item.pageSecs).toEqual(reading.pageSecs);
  await app.close();
});

it('[SESS-12] not counted, a session’s pages have the timer’s time alone, and with no timer none', async () => {
  const { phone, uid } = await account(true, goal(), false);
  const app = await memorizingPage(phone);
  setNow(`${MONDAY} 09:07`);
  await tap(app, 'reader-back');
  await app.untilSynced();
  expect((await sessions(uid))[0].pageSecs ?? null).toBeNull();
  await tap(app, 'today-active-continue');
  await app.until(() => has(app, 'memorizing-mark'), 'the page again');
  await time(app, 6, `${MONDAY} 09:07`);
  await tap(app, 'reader-back');
  await app.untilSynced();
  const secs = (await sessions(uid))[1].pageSecs as Record<string, number>;
  expect(Math.abs(secs[21] - 360)).toBeLessThanOrEqual(2);
  await app.close();
});

it('[SESS-10] [MEM-19] on, the page put down counts twenty minutes of it and no more', async () => {
  const { phone, uid } = await account();
  const app = await memorizingPage(phone);
  setNow(`${MONDAY} 11:30`);
  await tap(app, 'reader-back');
  await app.untilSynced();
  await app.until(() => app.app.pendingChanges === 0, 'sent');
  expect(Number((await sessions(uid))[0].heldSecs)).toBe(1200);
  await app.close();
});

it('[MEM-16] offline it is marked at once; the same page again has nothing left to mark; the reader opened any other way has no Mark', async () => {
  const { phone, uid } = await account();
  const app = await memorizingPage(phone);
  const sync = app.mods.require<typeof import('../../../src/lib/offline/sync')>('src/lib/offline/sync');
  sync.holdSync(uid);
  await tap(app, 'memorizing-mark');
  await press(app, 'The whole page');
  await app.until(() => text(app, 'today-active-goal') === '50% of today’s goal', 'the ring, not sent yet');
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

/** Every Alert answered with the button that deletes. */
function confirmDeletes(app: OpenApp): void {
  const { Alert } = app.mods.require<typeof import('react-native')>('react-native');
  (Alert as { alert: unknown }).alert = (_t: string, _m?: string, buttons?: { style?: string; onPress?: () => void }[]) =>
    buttons?.find((b) => b.style === 'destructive')?.onPress?.();
}
const goTo = async (app: OpenApp, name: string, params?: object) => {
  await app.act(async () => nav(app).navigate(name, params));
  await app.idle(100);
};
const home = async (app: OpenApp) => {
  const { StackActions } = app.mods.require<any>('@react-navigation/native');
  await app.act(async () => nav(app).dispatch(StackActions.popToTop()));
  await app.until(() => route(app) === 'Dashboard', 'Home');
};
const dayLabel = (app: OpenApp, day: string) => app.screen.queryByTestId(`memorizing-day-${day}`)?.props.accessibilityLabel as string | undefined;

it('[MEM-19] [HOME-11] [MEM-14] worked on with nothing marked shows at once, before it is sent: Home, the day, the timeline (Revisely Dev’s Original page), All activity; deleted, it leaves them all', async () => {
  original = true;
  const { phone, uid } = await account();
  const app = await memorizingPage(phone);
  confirmDeletes(app);
  const sync = app.mods.require<typeof import('../../../src/lib/offline/sync')>('src/lib/offline/sync');
  sync.holdSync(uid);
  await time(app, 7);
  await tap(app, 'reader-back');
  await app.until(() => text(app, 'today-active-goal') === 'Worked on today, nothing marked yet', 'Home says it, not sent yet');

  // View: the day has it apart from Memorized, with its time, and nothing under Read.
  await tap(app, 'memorized-view');
  await app.until(() => has(app, 'activity-block-worked'), 'the Worked on block');
  expect(text(app, 'activity-block-worked-subline')).toBe('Nothing marked');
  expect(plain(flatText(app.screen.getByTestId(/^session-passage-/)))).toBe('Juz 1, last page');
  expect(plain(flatText(app.screen.getByTestId(/^session-time-/)))).toBe('7 min timed');
  expect([has(app, 'activity-block-memorized'), has(app, 'activity-block-read')]).toEqual([false, false]);
  await home(app);

  await goTo(app, 'ActivitySection', { section: 'memorization' });
  await app.until(() => has(app, 'memorizing-timeline'), 'the timeline');
  expect(dayLabel(app, MONDAY)).toMatch(/worked on$/);
  // Its row says it (MEM-14).
  expect(app.screen.queryAllByText('Worked on').length).toBeGreaterThan(0);
  await home(app);
  await goTo(app, 'ActivityAll');
  await app.until(() => app.screen.queryByTestId(/^item-memorizing-/) != null, 'All activity');
  await tap(app, 'filter-memorizing');
  expect(app.screen.queryAllByTestId(/^item-memorizing-/)).toHaveLength(1);
  await home(app);

  // Sent: still there.
  sync.releaseSync(uid);
  await app.untilSynced();
  expect(await sessions(uid)).toHaveLength(1);
  expect(text(app, 'today-active-goal')).toBe('Worked on today, nothing marked yet');
  await app.close();

  // The next start, from what the phone kept; then deleted from the day.
  const again = await phone.open(devStack);
  confirmDeletes(again);
  await new Home(again).ready();
  expect(text(again, 'today-active-goal')).toBe('Worked on today, nothing marked yet');
  await goTo(again, 'ActivityDay', { date: MONDAY });
  await again.until(() => has(again, 'activity-block-worked'), 'the Worked on block');
  await again.act(async () => void again.mods.rtl.fireEvent(again.screen.getByTestId('activity-block-worked-header'), 'longPress'));
  await press(again, 'Delete this session');
  await again.until(() => !has(again, 'activity-block-worked'), 'it goes from the day');
  await home(again);
  await again.until(() => text(again, 'today-active-goal') === 'Today’s goal: 2 pages', 'and from Home');
  await again.untilSynced();
  expect(await sessions(uid)).toEqual([]);
  await goTo(again, 'ActivitySection', { section: 'memorization' });
  await again.idle(300);
  expect(dayLabel(again, MONDAY)).toBeUndefined();
  await again.close();
});

it('[MEM-19] what a session marked stands under Memorized with its time; undone, the same session is worked on', async () => {
  const { phone } = await account();
  const app = await memorizingPage(phone);
  await time(app, 12);
  await tap(app, 'memorizing-mark');
  await press(app, 'The whole page');
  await app.until(() => text(app, 'today-active-goal') === '50% of today’s goal', 'Home');
  await goTo(app, 'ActivityDay', { date: MONDAY });
  await app.until(() => has(app, 'activity-block-memorized') && app.screen.queryByTestId(/^session-time-/) != null, 'the session under Memorized');
  expect(has(app, 'activity-block-worked')).toBe(false);
  expect(plain(flatText(app.screen.getByTestId(/^session-time-/)))).toBe('12 min timed');
  await home(app);
  await press(app, 'Undo');
  await app.until(() => text(app, 'today-active-goal') === 'Worked on today, nothing marked yet', 'worked on');
  await goTo(app, 'ActivityDay', { date: MONDAY });
  await app.until(() => has(app, 'activity-block-worked'), 'the Worked on block');
  expect(has(app, 'activity-block-memorized')).toBe(false);
  await app.close();
});

it('[MEM-19] [ACT-64] worked on, then marked on the same page: both are Memorized’s rows in time order, its minutes theirs added up', async () => {
  // Majd's Dec 8 2026: four sessions on the page under "Worked on · Nothing marked", the 15 minutes that marked it under Memorized, and
  // no total for the day's memorizing anywhere.
  const { phone } = await account();
  const first = await memorizingPage(phone);
  await time(first, 7);
  await tap(first, 'reader-back');
  await first.until(() => first.screen.queryByText('Kept as worked on, 7 minutes') != null, 'worked on');
  await first.untilSynced();
  await first.close();

  const app = await memorizingPage(phone, `${MONDAY} 10:00`);
  confirmDeletes(app);
  await time(app, 12, `${MONDAY} 10:00`);
  await tap(app, 'memorizing-mark');
  await press(app, 'The whole page');
  await app.until(() => route(app) === 'Dashboard', 'back on Home');
  await app.untilSynced();
  await goTo(app, 'ActivityDay', { date: MONDAY });
  await app.until(() => has(app, 'activity-block-memorized') && app.screen.queryAllByTestId(/^session-time-/).length === 2, 'both under Memorized');
  expect(has(app, 'activity-block-worked')).toBe(false);
  expect(app.screen.getAllByTestId(/^session-time-/).map((n) => plain(flatText(n)))).toEqual(['7 min timed', '12 min timed']);
  // 7 + 12: the mark's 12 joined the entry, and count once.
  // Its time alone under the title (MEM-5's one line, as 1.0.5 ships it).
  expect(text(app, 'activity-block-memorized-subline')).toBe('19 min');
  expect(has(app, 'activity-memorized-rest')).toBe(false);
  // The one that marked nothing has its own Delete in Memorized's menu; deleted, Memorized is the mark's alone.
  await app.act(async () => void app.mods.rtl.fireEvent(app.screen.getByTestId('activity-block-memorized-header'), 'longPress'));
  await press(app, 'Delete 9:00 AM');
  await app.until(() => app.screen.queryAllByTestId(/^session-time-/).length === 1, 'the worked-on session goes');
  expect(text(app, 'activity-block-memorized-subline')).toBe('12 min');
  await app.close();
});

it('[SESS-16] [MEM-19] One clock: the memorizing page’s clock is the session’s, in the timer’s place; paused by a tap, the session keeps only what it counted', async () => {
  // Count my time never touched: with One clock it is on.
  const { phone, uid } = await account(true, goal(), false);
  setNow(`${MONDAY} 09:00`);
  const app = await phone.open((mods) => {
    mods.require<typeof import('../../../src/lib/release/clockOnPage')>('src/lib/release/clockOnPage').setClockForTests('clock');
    return devStack(mods);
  });
  await new Home(app).ready();
  await tap(app, 'today-active-continue');
  await app.until(() => has(app, 'clock-chip-running'), 'the clock on the page');
  expect(has(app, 'timer-chip-idle')).toBe(false);
  setNow(`${MONDAY} 09:03`);
  await app.idle(1100);
  expect(text(app, 'clock-chip-clock')).toBe('3:00');
  await tap(app, 'clock-chip-running');
  await app.until(() => has(app, 'clock-chip-paused'), 'paused');
  setNow(`${MONDAY} 09:13`);
  await app.idle(50);
  expect(text(app, 'clock-chip-clock')).toBe('3:00');
  await tap(app, 'clock-chip-paused');
  setNow(`${MONDAY} 09:15`);
  await tap(app, 'reader-back');
  await app.until(() => app.screen.queryByText('Kept as worked on, 5 minutes') != null, '3 and 2, not 15');
  await app.untilSynced();
  expect((await sessions(uid)).map((x) => [x.timedSecs, x.heldSecs])).toEqual([[0, 300]]);
  await app.close();
});

type TextNode = { type: unknown; props: { children?: unknown; maxFontSizeMultiplier?: number } };
it('[SHEET-3] a menu’s rows stop growing at 1.4 times: Mark’s “how far”, its second lines too', async () => {
  // Dec 9 2026: at the largest text on an SE a four-row menu showed two rows and a scroll; every ⋯ menu is this sheet.
  const { phone } = await account();
  const app = await memorizingPage(phone);
  await tap(app, 'memorizing-mark');
  await app.until(() => has(app, 'sheet-action-whole'), 'the menu');
  const caps = ['reached', 'whole', 'nothing'].flatMap((key) =>
    app.screen
      .getByTestId(`sheet-action-${key}`, { includeHiddenElements: true })
      // Words, not the harness's icons ("[trash-outline]").
      .findAll((n: TextNode) => n.type === 'Text' && typeof n.props.children === 'string' && !/^\[.*\]$/.test(n.props.children))
      .map((n: TextNode) => [n.props.children, n.props.maxFontSizeMultiplier]),
  );
  expect(caps.length).toBeGreaterThanOrEqual(4);
  expect(caps.filter(([, cap]) => cap !== 1.4)).toEqual([]);
  await app.close();
});

it('[HOME-11] [MEM-17] a goal in minutes counts the time on the page, marked or not, each minute once', async () => {
  const { phone, uid } = await account(true, { ...goal(), goal: { kind: 'minutes', n: 20 } });
  const app = await memorizingPage(phone);
  await time(app, 7);
  await tap(app, 'reader-back');
  await app.until(() => text(app, 'today-active-goal') === '7 of 20 minutes today', 'worked on');
  await tap(app, 'today-active-continue');
  await app.until(() => has(app, 'memorizing-mark'), 'the page again');
  setNow(`${MONDAY} 09:10`);
  await time(app, 6, `${MONDAY} 09:10`);
  await tap(app, 'memorizing-mark');
  await press(app, 'The whole page');
  // What was marked says itself before the time (Majd, Dec 4 2026: "the home ring didn't update").
  await app.until(() => text(app, 'today-active-goal') === '1 page memorized · 13 of 20 minutes today', 'and what was marked');
  await app.untilSynced();
  expect(await entry(uid)).toMatchObject({ pages: [21], minutes: 6 });
  // Undone, its time is still today's, and still once.
  await press(app, 'Undo');
  await app.until(() => text(app, 'today-active-goal') === '13 of 20 minutes today', 'nothing marked');
  await app.untilSynced();
  await app.close();
  const again = await phone.open(devStack);
  await new Home(again).ready();
  expect(text(again, 'today-active-goal')).toBe('13 of 20 minutes today');
  await again.close();
});

it('[MEM-16] Pick up, on Memorization’s page (Revisely Dev’s Original), opens the memorizing page with a goal; left, the page it was opened from says what was kept', async () => {
  original = true;
  const { phone, uid } = await account();
  await setServerDoc(`users/${uid}/pages/22`, { pageNumber: 22, status: 'in_progress', verses: ayahsOnPage(22).slice(0, 2), weaknessRating: 3, totalRevisionCount: 0, skipCount: 0, dateMemorized: null, lastRevisedDate: null, nextRevisionDate: null });
  // Memorization's page has its timeline, and Pick up, once something is in it: two weeks before.
  const before = new Date(Date.parse(`${MONDAY}T12:00:00Z`) - 14 * 86_400_000).toISOString().slice(0, 10);
  await setServerDoc(`users/${uid}/memorizations/m-${before}`, { id: `m-${before}`, uid, day: before, pages: [20], minutes: null });
  setNow(`${MONDAY} 09:00`);
  const app = await phone.open(devStack);
  await new Home(app).ready();
  await goTo(app, 'ActivitySection', { section: 'memorization' });
  await tap(app, 'memorizing-pick-up');
  await app.until(() => has(app, 'memorizing-mark'), 'the memorizing page');
  await time(app, 3);
  await tap(app, 'reader-back');
  await app.until(() => route(app) === 'ActivitySection', 'back on Memorization');
  await app.until(() => app.screen.queryAllByText('Kept as worked on, 3 minutes').length > 0, 'it says so');
  await app.untilSynced();
  expect((await sessions(uid)).map((x) => [x.timedSecs, x.ayahs])).toEqual([[180, []]]);
  await app.close();
});

it('[MEM-19] the week, the calendar and the day’s card say a day worked on, with nothing of the revision’s moved; marked, it is that', async () => {
  const { phone, uid } = await account();
  const app = await memorizingPage(phone);
  const sync = app.mods.require<typeof import('../../../src/lib/offline/sync')>('src/lib/offline/sync');
  const cell = () => app.screen.getByTestId(`calendar-day-${MONDAY}`, { includeHiddenElements: true }).props.accessibilityLabel as string;
  sync.holdSync(uid);
  await time(app, 7);
  await tap(app, 'reader-back');
  await app.until(() => text(app, 'today-active-goal') === 'Worked on today, nothing marked yet', 'worked on, not sent yet');
  await goTo(app, 'Activity');
  await app.until(() => has(app, `calendar-day-${MONDAY}`), 'the calendar');
  await app.until(() => /worked on$/.test(cell()), 'today says it');
  expect(cell()).not.toMatch(/revised/);
  await home(app);
  await tap(app, 'today-active-continue');
  await tap(app, 'memorizing-mark');
  await press(app, 'The whole page');
  await app.until(() => text(app, 'today-active-goal') === '50% of today’s goal', 'marked');
  sync.releaseSync(uid);
  await app.untilSynced();
  await goTo(app, 'Activity');
  await app.until(() => /memorized$/.test(cell()), 'today says what was marked');
  expect(cell()).not.toMatch(/worked on/);
  await app.close();
});

