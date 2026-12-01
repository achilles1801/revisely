// Memorizing on Home's ring (BEHAVIOUR.md HOME-11, Revisely Dev; Majd, Nov 30 2026: "i like the inner ring idea"): the real Home,
// outbox and rules. What guards everyone else comes first: without a goal Home is exactly as it was.

import type { ReactElement } from 'react';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { getServerDoc, setServerDoc } from '../harness/serverDocs';
import { ActivityDayView, Home, flatText } from '../harness/screens';
import { plain } from '../harness/words';
import { Phone, type Booted, type OpenApp, ramadanIntroSeen, revoMomentSeen } from '../harness/phone';

let mockMemorizing = true;
let mockBeginner = false;
jest.mock('../../../src/lib/release/memorizing', () => ({ ...jest.requireActual('../../../src/lib/release/memorizing'), memorizingEnabled: () => mockMemorizing }));
jest.mock('../../../src/lib/release/memorizedInSettings', () => ({ ...jest.requireActual('../../../src/lib/release/memorizedInSettings'), memorizedInSettingsEnabled: () => true }));
jest.mock('../../../src/lib/release/beginnerPath', () => ({ ...jest.requireActual('../../../src/lib/release/beginnerPath'), beginnerPathEnabled: () => mockBeginner }));
jest.mock('../../../src/lib/release/homeV3', () => ({ ...jest.requireActual('../../../src/lib/release/homeV3'), homeV3Enabled: () => true, useHomeV3: () => true }));
jest.mock('../../../src/lib/release/homeRing', () => ({ ...jest.requireActual('../../../src/lib/release/homeRing'), homeRingEnabled: () => true }));

// 5 pages a day over pages 1-20 from Monday Nov 2 2026.
const MONDAY = '2026-11-02';

beforeEach(() => {
  mockMemorizing = true;
  mockBeginner = false;
});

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
        h(Stack.Screen, { name: 'Activity', component: req<any>('src/screens/activity/ActivityScreen').default }),
        h(Stack.Screen, { name: 'ActivitySection', component: req<any>('src/screens/activity/ActivitySectionScreen').default }),
        h(Stack.Screen, { name: 'ActivityDay', component: req<any>('src/screens/activity/ActivityDayScreen').default }),
        h(Stack.Screen, { name: 'Memorization', component: req<any>('src/screens/main/MemorizationScreen').default }),
        ...['ActiveRevision', 'Settings', 'PlanEdit', 'PlanDayEdit', 'ActivityAll', 'ActivityMonth', 'Insights', 'QuranReader', 'LastRevised', 'PagesByStrength'].map((name) =>
          h(Stack.Screen, { key: name, name, component: Elsewhere }),
        ),
      ),
    ),
  );
}

const HIDDEN = { includeHiddenElements: true } as const;
const has = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID, HIDDEN) != null;
const text = (app: OpenApp, testID: string) => {
  const el = app.screen.queryByTestId(testID, HIDDEN);
  return el ? plain(flatText(el)) : null;
};
/** How far the inner ring is filled, 0 to 1; null with no arc. */
function filled(app: OpenApp): number | null {
  const arc = app.screen.queryByTestId('today-inner-arc', HIDDEN);
  if (!arc) return null;
  const [on, of] = String(arc.props.strokeDasharray).split(/[ ,]+/).map(Number);
  return Math.round((on / of) * 100) / 100;
}
async function tap(app: OpenApp, testID: string): Promise<void> {
  await app.until(() => has(app, testID), testID);
  await app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getByTestId(testID)));
  await app.idle(50);
}
const nav = (app: OpenApp) => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current;
async function go(app: OpenApp, how: (n: any) => void): Promise<void> {
  await app.act(async () => how(nav(app)));
  await app.idle(50);
}
async function mark(app: OpenApp, page: number, day: string): Promise<void> {
  const { queueChange } = app.mods.require<typeof import('../../../src/lib/offline/queue')>('src/lib/offline/queue');
  await app.act(async () => void (await queueChange({ kind: 'memorization.mark', day, pages: [page], at: Date.now() })));
  await app.idle(50);
}

const goal = (over: object = {}) => ({ goal: { kind: 'pages', n: 2 }, rest: [], hidden: false, pausedOn: null, past: [], ...over });

/** Home's "Set a memorizing goal" dismissed (HOME-12). */
const DISMISSED = { goal: null, rest: [], hidden: true, pausedOn: null, past: [] };

/** An account with pages 1-20 memorized at sign-up (no day), and what else its user document has. */
async function account(fields: Record<string, any> = {}, memorized = pagesRange(1, 20)): Promise<{ phone: Phone; uid: string }> {
  setZone(ZONES.chicago);
  setNow(`${MONDAY} 08:00`);
  const phone = new Phone();
  const app = await newAccount(phone, { memorized, user: { dailyPageCapacity: 5 } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  await markPreviewTester(uid);
  if (Object.keys(fields).length > 0) await setServerDoc(`users/${uid}`, fields);
  revoMomentSeen(phone, uid);
  ramadanIntroSeen(phone);
  return { phone, uid };
}
async function open(phone: Phone, at = `${MONDAY} 09:00`): Promise<OpenApp> {
  setNow(at);
  const app = await phone.open(devStack);
  await new Home(app).ready();
  return app;
}
const withRing = async (phone: Phone, at?: string) => {
  const app = await open(phone, at);
  await app.until(() => has(app, 'memorizing-lines'), 'memorizing on Home');
  return app;
};

/** Home as drawn: every element, with each plain prop, its style and its words. (Functions, refs and gesture tags are made anew.) */
function drawn(app: OpenApp): string {
  const { StyleSheet } = app.mods.require<typeof import('react-native')>('react-native');
  const plainProp = (v: unknown) => ['string', 'number', 'boolean'].includes(typeof v);
  const walk = (n: any): unknown =>
    n == null || typeof n !== 'object'
      ? n
      : Array.isArray(n)
        ? n.map(walk)
        : {
            type: n.type,
            props: Object.fromEntries(Object.entries(n.props ?? {}).filter(([k, v]) => k !== 'handlerTag' && k !== 'screenId' && plainProp(v)).sort(([a], [b]) => (a < b ? -1 : 1))),
            style: JSON.stringify(StyleSheet.flatten(n.props?.style) ?? null, (_k, v) => (typeof v === 'function' || (v && typeof v === 'object' && '_listeners' in v) ? undefined : v)),
            children: walk(n.children),
          };
  return JSON.stringify(walk(app.screen.toJSON()));
}

it('[HOME-11] without a goal, its line dismissed, Home is exactly as with the switch off, and nothing is kept for it; nor hidden, nor for a whole Qur’an', async () => {
  const { phone, uid } = await account({ memorizing: DISMISSED });
  mockMemorizing = false;
  const off = await open(phone);
  await off.idle(300);
  const before = drawn(off);
  await off.close();

  mockMemorizing = true;
  const on = await open(phone);
  await on.idle(300);
  expect(on.app.user?.memorizing).toEqual(DISMISSED);
  expect(drawn(on)).toBe(before);
  expect(before).toContain('today-ring');
  expect(before).not.toContain('today-inner');
  const storage = on.mods.require<any>('@react-native-async-storage/async-storage');
  const AsyncStorage = storage.default ?? storage;
  expect(await AsyncStorage.getItem('@revisely_memorized_today:v1')).toBeNull();
  await on.close();

  await setServerDoc(`users/${uid}`, { memorizing: goal({ hidden: true }) });
  const hidden = await open(phone);
  await hidden.until(() => hidden.app.user?.memorizing?.hidden === true, 'the goal, hidden');
  await hidden.idle(300);
  expect(drawn(hidden)).toBe(before);
  await hidden.close();

  // A goal taken away (a null goal, what went with it kept) is no goal.
  await setServerDoc(`users/${uid}`, { memorizing: goal({ goal: null, rest: [5], pausedOn: MONDAY, past: [{ to: '2026-10-01', rest: [5], paused: false }] }) });
  const away = await open(phone);
  await away.until(() => away.app.user?.memorizing?.goal === null, 'the goal, taken away');
  await away.idle(300);
  expect(drawn(away)).toBe(before);
  await away.close();

  // A goal, and the switch off: the store app.
  await setServerDoc(`users/${uid}`, { memorizing: goal() });
  mockMemorizing = false;
  const store = await open(phone);
  await store.until(() => store.app.user?.memorizing?.hidden === false, 'the goal');
  await store.idle(300);
  expect(drawn(store)).toBe(before);
  await store.close();
  mockMemorizing = true;

  const whole = await account({ memorizing: goal() }, pagesRange(1, 604));
  const app = await open(whole.phone);
  await app.until(() => app.app.user?.memorizing != null, 'its goal');
  await app.idle(300);
  expect([has(app, 'memorizing-lines'), has(app, 'today-inner-track')]).toEqual([false, false]);
  await app.close();
});

it('[HOME-11] it fills as they mark, at once and offline, through a restart; over the goal it says so; a deleted entry takes it back', async () => {
  const { phone } = await account({ memorizing: goal() });
  const app = await withRing(phone);
  expect(has(app, 'today-inner-track')).toBe(true);
  expect(text(app, 'memorizing-place')).toBe('Juz 1, last page');
  expect(text(app, 'memorizing-status')).toBe('2 pages today');
  expect(text(app, 'today-memorize')).toBe('Memorize');
  expect(text(app, 'today-cta')).toBe('Start revision');

  // Waiting on the phone (held: the emulator takes a transaction even with the network off), it is on the ring already.
  const sync = app.mods.require<typeof import('../../../src/lib/offline/sync')>('src/lib/offline/sync');
  sync.holdSync(app.uid);
  await mark(app, 300, MONDAY);
  await app.until(() => filled(app) === 0.5, 'half, not sent yet');
  expect(app.app.pendingChanges).toBe(1);
  expect(text(app, 'memorizing-status')).toBe('50% of today’s goal');
  await phone.goOffline();
  await app.close();

  const again = await withRing(phone, `${MONDAY} 10:00`);
  await again.until(() => filled(again) === 0.5, 'half, after a restart with no connection');
  await phone.goOnline();
  await again.untilSynced();
  await again.idle(200);
  expect(filled(again)).toBe(0.5);

  await mark(again, 301, MONDAY);
  await again.until(() => filled(again) === 1, 'full');
  expect(text(again, 'memorizing-status')).toBe('2 pages today, done');
  await mark(again, 302, MONDAY);
  await again.until(() => text(again, 'memorizing-status') === '3 pages today, goal 2 pages', 'over, in words');
  expect(filled(again)).toBe(1);
  await again.untilSynced();

  // Deleted from its day: the ring is empty again when Home is back.
  const day = new ActivityDayView(again);
  await day.open(MONDAY);
  await day.waitMemorized();
  await day.deleteMemorized();
  await go(again, (n) => n.goBack());
  await again.until(() => has(again, 'memorizing-lines') && filled(again) == null, 'empty again');
  await again.close();
});

it('[HOME-11] the revision’s ring, lines, button and streak don’t move with it', async () => {
  const { phone } = await account({ memorizing: goal() });
  const app = await withRing(phone);
  const revision = () => ['today-ring-count', 'today-ring-label', 'today-title', 'today-detail', 'today-cta', 'today-ring-header'].map((id) => text(app, id));
  const before = revision();
  expect(has(app, 'today-ring-arc')).toBe(false);
  await mark(app, 300, MONDAY);
  await mark(app, 301, MONDAY);
  await app.until(() => filled(app) === 1, 'full');
  expect(revision()).toEqual(before);
  expect(has(app, 'today-ring-arc')).toBe(false);
  await app.untilSynced();
  expect(app.app.user?.streak ?? 0).toBe(0);
  await app.close();
});

it('[HOME-11] a day off is dots; coming back says where they left off, and Pick up', async () => {
  // Monday off.
  const { phone, uid } = await account({ memorizing: goal({ rest: [1] }) });
  const rest = await withRing(phone);
  expect(has(rest, 'today-inner-rest')).toBe(true);
  expect(text(rest, 'memorizing-status')).toBe('Rest day for memorizing');
  await mark(rest, 300, MONDAY);
  await rest.until(() => filled(rest) === 0.5, 'a mark on a day off');
  await rest.untilSynced();
  await rest.close();

  // Page 21 marked on Wednesday 4 November; Saturday is the third day after it.
  await setServerDoc(`users/${uid}`, { memorizing: goal() });
  const wednesday = await withRing(phone, '2026-11-04 09:00');
  await wednesday.act(() => wednesday.app.updatePages(wednesday.app.pages.map((p) => (p.pageNumber === 21 ? { ...p, status: 'memorized' as const, dateMemorized: new Date().toISOString() } : p)), [21]));
  await mark(wednesday, 21, '2026-11-04');
  await wednesday.untilSynced();
  expect(text(wednesday, 'memorizing-place')).toBe('Juz 2, first page');
  await wednesday.close();
  const friday = await withRing(phone, '2026-11-06 09:00');
  expect(text(friday, 'today-memorize')).toBe('Memorize');
  await friday.close();
  const back = await withRing(phone, '2026-11-07 09:00');
  expect([text(back, 'memorizing-status'), text(back, 'today-memorize')]).toEqual(['Where you left off', 'Pick up']);
  expect(has(back, 'memorizing-words')).toBe(true);
  await back.close();
});

it('[HOME-11] Memorize opens their page, Timeline opens Memorization’s; hidden from ⋯ it goes, and comes back with Show on Home', async () => {
  const { phone } = await account({ memorizing: goal() });
  const app = await withRing(phone);
  await tap(app, 'today-memorize');
  expect(nav(app).getCurrentRoute()).toMatchObject({ name: 'QuranReader', params: { pageNumber: 21 } });
  await go(app, (n) => n.goBack());
  await tap(app, 'today-timeline');
  expect(nav(app).getCurrentRoute()).toMatchObject({ name: 'ActivitySection', params: { section: 'memorization' } });

  await tap(app, 'memorizing-menu');
  await app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getByText('Hide from Home')));
  await app.idle(100);
  await go(app, (n) => n.goBack());
  await app.until(() => has(app, 'today-ring') && !has(app, 'memorizing-lines'), 'Home without it');
  await app.untilSynced();
  expect(app.app.user?.memorizing).toEqual(goal({ hidden: true }));

  await go(app, (n) => n.navigate('ActivitySection', { section: 'memorization' }));
  await tap(app, 'memorizing-menu');
  await app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getByText('Show on Home')));
  await app.idle(100);
  await go(app, (n) => n.goBack());
  await app.until(() => has(app, 'memorizing-lines'), 'Home with it again');
  await app.close();
});

it('[HOME-14] the hadith stands last under the ring, whole, with its reference: in English on an English phone, in Arabic on an Arabic one; with nothing of memorizing on Home it isn’t there', async () => {
  const ENGLISH = ['The acts most pleasing to Allah are those which are done continuously, even if they are small.', 'Sahih Muslim 783'];
  const ARABIC = ['أَحَبُّ الْأَعْمَالِ إِلَى اللَّهِ تَعَالَى أَدْوَمُهَا وَإِنْ قَلَّ', 'صحيح مسلم ٧٨٣'];
  const { phone, uid } = await account();
  const without = await open(phone);
  expect(has(without, 'memorizing-hadith')).toBe(false);
  await without.close();

  await setServerDoc(`users/${uid}`, { memorizing: goal() });
  const app = await withRing(phone);
  const said = () => ['words', 'reference'].map((part) => flatText(app.screen.getByTestId(`memorizing-hadith-${part}`)));
  expect(said()).toEqual(ENGLISH);
  // After everything else under the ring, and before today's ayah.
  const order = drawn(app);
  const at = (id: string) => order.indexOf(`"testID":"${id}"`);
  expect(at('memorizing-hadith')).toBeGreaterThan(at('today-timeline'));
  expect(at('home-ayah')).toBeGreaterThan(at('memorizing-hadith-reference'));

  const { i18n } = app.mods.require<typeof import('../../../src/i18n')>('src/i18n');
  await app.act(async () => void (await i18n.changeLanguage('ar')));
  await mark(app, 300, MONDAY);
  await app.until(() => said()[0] === ARABIC[0], 'the Arabic');
  expect(said()).toEqual(ARABIC);
  expect(app.screen.getByTestId('memorizing-hadith').props).toMatchObject({ accessibilityLanguage: 'ar', accessibilityLabel: ARABIC.join('\n') });
  await app.act(async () => void (await i18n.changeLanguage('en')));
  await app.untilSynced();
  await app.close();

  await setServerDoc(`users/${uid}`, { memorizing: goal({ hidden: true }) });
  const hidden = await open(phone);
  await hidden.until(() => !has(hidden, 'memorizing-lines'), 'Home without it');
  expect(has(hidden, 'memorizing-hadith')).toBe(false);
  await hidden.close();
});

it('[MEM-14] where they left off is after their latest entry: going on with a page begun before another one, Home and the page say that page', async () => {
  const { phone } = await account({ memorizing: goal() });
  const KAHF = 300;
  const IMRAN = 50;
  async function markSome(day: string, page: number, from: number, to: number): Promise<OpenApp> {
    const app = await withRing(phone, `${day} 09:00`);
    const { markAyahs } = app.mods.require<typeof import('../../../src/lib/memorizing/mark')>('src/lib/memorizing/mark');
    const { ayahsOnPage } = app.mods.require<typeof import('../../../src/lib/ayahKeys')>('src/lib/ayahKeys');
    await app.act(
      async () =>
        void (await markAyahs(ayahsOnPage(page).slice(from, to), {
          uid: app.uid,
          day,
          pages: () => app.app.pages,
          user: () => app.app.user,
          updatePages: (pages, changed) => app.app.updatePages(pages, changed),
          saveUser: (user) => app.app.saveUser(user),
        })),
    );
    await app.untilSynced();
    await app.idle(100);
    return app;
  }
  await (await markSome('2026-11-02', KAHF, 0, 3)).close();
  const imran = await markSome('2026-11-03', IMRAN, 0, 5);
  await imran.until(() => /^Ali 'Imran, 1st page/.test(text(imran, 'memorizing-place') ?? ''), 'Ali ‘Imran');
  await imran.close();

  // On with Al-Kahf: its page was begun before Ali 'Imran's.
  const kahf = await markSome('2026-11-04', KAHF, 3, 5);
  await kahf.until(() => /^Al-Kahf, 8th page/.test(text(kahf, 'memorizing-place') ?? ''), 'Al-Kahf');
  await tap(kahf, 'today-memorize');
  expect(nav(kahf).getCurrentRoute()).toMatchObject({ name: 'QuranReader', params: { pageNumber: KAHF } });
  await go(kahf, (n) => n.goBack());
  await tap(kahf, 'today-timeline');
  await kahf.until(() => /Al-Kahf, 8th page/.test(text(kahf, 'memorizing-timeline') ?? ''), 'the timeline');
  expect(text(kahf, 'memorizing-timeline')).toMatch(/^Where you left off\s*Al-Kahf, 8th page/);
  await kahf.close();

  // Started again with no connection, from what the phone kept.
  await phone.goOffline();
  const offline = await withRing(phone, '2026-11-04 12:00');
  await offline.until(() => /^Al-Kahf, 8th page/.test(text(offline, 'memorizing-place') ?? ''), 'Al-Kahf, offline');
  await phone.goOnline();
  await offline.close();
});

it('[HOME-11] a beginner’s Home keeps Learn next, with no ring of its own for a goal kept from before', async () => {
  const { phone } = await account({ memorizing: goal(), path: 'beginner', beginnerHome: 'on' }, pagesRange(603, 604));
  mockBeginner = true;
  const app = await open(phone);
  await app.until(() => app.app.user?.memorizing != null, 'its goal');
  await app.idle(300);
  expect([has(app, 'memorizing-lines'), has(app, 'today-inner-track'), has(app, 'today-memorize')]).toEqual([false, false, false]);
  await app.close();
  mockBeginner = false;
  const usual = await withRing(phone);
  await usual.close();
});

const onServer = async (uid: string) => (await getServerDoc(`users/${uid}`))?.memorizing;
const press = (app: OpenApp, words: string) => app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getByText(words)));
async function keptToday(app: OpenApp): Promise<string | null> {
  const storage = app.mods.require<any>('@react-native-async-storage/async-storage');
  return (storage.default ?? storage).getItem('@revisely_memorized_today:v1');
}

it('[HOME-12] someone who has heard of none of it: the line under the ring opens the sheet, and saving shows the inner ring; it never comes back', async () => {
  const { phone, uid } = await account();
  const app = await open(phone);
  await app.until(() => has(app, 'home-set-goal-line'), 'the line');
  expect(text(app, 'home-set-goal')).toBe('Set a memorizing goal');
  // It is only words: no inner ring, and nothing of memorizing is read for it.
  expect([has(app, 'today-inner-track'), has(app, 'memorizing-lines'), has(app, 'today-memorize')]).toEqual([false, false, false]);
  expect(await keptToday(app)).toBeNull();
  const revision = () => ['today-ring-count', 'today-title', 'today-detail', 'today-cta'].map((id) => text(app, id));
  const before = revision();

  await tap(app, 'home-set-goal');
  await app.until(() => has(app, 'goal-sheet'), 'the sheet, over Home');
  await tap(app, 'goal-pages-1');
  await tap(app, 'goal-save');
  await app.until(() => has(app, 'today-inner-track') && has(app, 'memorizing-lines'), 'the inner ring');
  expect(has(app, 'home-set-goal-line')).toBe(false);
  expect(app.screen.queryByText('Your goal: 1 page a day')).toBeTruthy();
  expect(text(app, 'memorizing-status')).toBe('1 page today');
  expect(revision()).toEqual(before);
  await app.untilSynced();
  expect(await onServer(uid)).toEqual(goal({ goal: { kind: 'pages', n: 1 } }));
  await app.close();

  // The goal taken away: no line asks again.
  await setServerDoc(`users/${uid}`, { memorizing: goal({ goal: null }) });
  const away = await open(phone);
  await away.until(() => away.app.user?.memorizing?.goal === null, 'the goal, taken away');
  await away.idle(200);
  expect([has(away, 'home-set-goal-line'), has(away, 'memorizing-lines')]).toEqual([false, false]);
  await away.close();
});

it('[HOME-12] [MEM-14] the first place Home shows after Save is after their latest entry', async () => {
  const { phone, uid } = await account();
  const { ayahsOnPage } = jest.requireActual<typeof import('../../../src/lib/ayahKeys')>('../../../src/lib/ayahKeys');
  // Two pages begun, Ali 'Imran's last, dated by their entries alone (as the test scenarios write them).
  for (const [page, day, n] of [[300, '2026-11-01', 3], [50, MONDAY, 5]] as const) {
    const verses = ayahsOnPage(page).slice(0, n);
    await setServerDoc(`users/${uid}/pages/${page}`, { status: 'learning', verses, dateMemorized: null });
    await setServerDoc(`users/${uid}/memorizations/${day}`, { id: day, uid, day, pages: [page], verses, occurredAt: 1, updatedAt: 1, v: 1, source: 'auto', recordings: [] });
  }
  const app = await open(phone);
  await app.until(() => app.app.pages.find((p) => p.pageNumber === 50)?.status === 'in_progress', 'the pages');
  await tap(app, 'home-set-goal');
  await app.until(() => has(app, 'goal-sheet'), 'the sheet');
  await app.idle(600);
  // The connection goes before Save: what Home shows first can only be what was read while they chose.
  await phone.goOffline();
  const shown: (string | null)[] = [];
  await app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getByTestId('goal-save')));
  await app.until(() => {
    if (has(app, 'memorizing-place')) shown.push(text(app, 'memorizing-place'));
    return shown.length > 0;
  }, 'a place');
  await app.idle(300);
  shown.push(text(app, 'memorizing-place'));
  for (const place of shown) expect(place).toMatch(/^Ali 'Imran, 1st page/);
  await phone.goOnline();
  await app.close();
});

it('[HOME-12] closed without saving, the line stays as it was', async () => {
  const { phone, uid } = await account();
  const app = await open(phone);
  await app.until(() => has(app, 'home-set-goal-line'), 'the line');
  const before = drawn(app);
  await tap(app, 'home-set-goal');
  await app.until(() => has(app, 'goal-sheet'), 'the sheet');
  await app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getByTestId('backdrop', HIDDEN)));
  await app.until(() => !has(app, 'goal-sheet') && drawn(app) === before, 'Home as it was');
  await app.untilSynced();
  expect(await onServer(uid)).toBeUndefined();
  await app.close();
});

it('[HOME-12] × takes it off for good, offline too and through a restart: Home is then as with the switch off, and no day offers a goal; Undo puts it back', async () => {
  const { phone, uid } = await account();
  mockMemorizing = false;
  const off = await open(phone);
  await off.idle(300);
  const before = drawn(off);
  expect(has(off, 'home-set-goal-line')).toBe(false);
  await off.close();
  mockMemorizing = true;

  const app = await open(phone);
  await app.until(() => has(app, 'home-set-goal-line'), 'the line');
  await tap(app, 'home-set-goal-dismiss');
  await app.until(() => !has(app, 'home-set-goal-line'), 'gone');
  expect(app.screen.queryByText('Still in Activity, under Memorization')).toBeTruthy();
  await app.untilSynced();
  expect(await onServer(uid)).toEqual(DISMISSED);
  await press(app, 'Undo');
  await app.until(() => has(app, 'home-set-goal-line'), 'back');
  await app.untilSynced();
  expect(await onServer(uid)).toBeNull();

  await phone.goOffline();
  await tap(app, 'home-set-goal-dismiss');
  await app.until(() => !has(app, 'home-set-goal-line'), 'gone, offline');
  await app.close();
  const again = await open(phone);
  await again.idle(300);
  expect(has(again, 'home-set-goal-line')).toBe(false);
  await phone.goOnline();
  await again.untilSynced();
  expect(await onServer(uid)).toEqual(DISMISSED);
  await again.close();

  // Connected, with nothing left to send or say: Home to the last element as it was before there was a line.
  const last = await open(phone);
  await last.idle(300);
  expect(drawn(last)).toBe(before);
  expect(await keptToday(last)).toBeNull();

  // The day's one offer (MEM-17) isn't made to someone who said no.
  await mark(last, 300, MONDAY);
  await last.untilSynced();
  await go(last, (n) => n.navigate('ActivityDay', { date: MONDAY }));
  await last.until(() => has(last, 'activity-block-memorized'), 'the Memorized block');
  await last.idle(300);
  expect(has(last, 'activity-goal-offer')).toBe(false);
  await go(last, (n) => n.goBack());

  // Still theirs to set, from Memorization's page: it shows on Home.
  await go(last, (n) => n.navigate('ActivitySection', { section: 'memorization' }));
  await tap(last, 'memorizing-set-goal');
  await tap(last, 'goal-day-5');
  await tap(last, 'goal-save');
  await last.until(() => has(last, 'memorizing-menu'), 'the goal');
  await go(last, (n) => n.goBack());
  await last.until(() => has(last, 'memorizing-lines'), 'on Home');
  await last.untilSynced();
  // As a first goal is kept: what came before has no days off of its own.
  expect(await onServer(uid)).toEqual(goal({ goal: { kind: 'pages', n: 0.5 }, rest: [5] }));
  await last.close();
});

it('[HOME-12] a goal set on another phone between × and Undo stays', async () => {
  const { phone, uid } = await account();
  const app = await open(phone);
  await tap(app, 'home-set-goal-dismiss');
  await app.until(() => app.screen.queryByText('Undo') != null, 'Undo');
  await app.untilSynced();
  await setServerDoc(`users/${uid}`, { memorizing: goal() });
  await app.until(() => has(app, 'memorizing-lines'), 'the other phone’s goal');
  await press(app, 'Undo');
  await app.idle(200);
  await app.untilSynced();
  expect(await onServer(uid)).toEqual(goal());
  expect([has(app, 'memorizing-lines'), has(app, 'home-set-goal-line')]).toEqual([true, false]);
  await app.close();
});

it('[HOME-12] never for a beginner’s Home, the whole Qur’an or the store app; with nothing memorized it is there', async () => {
  const shown = async (phone: Phone) => {
    const app = await open(phone);
    await app.idle(300);
    const there = has(app, 'home-set-goal-line');
    await app.close();
    return there;
  };
  mockBeginner = true;
  const beginner = await account({ path: 'beginner', beginnerHome: 'on' }, pagesRange(603, 604));
  expect(await shown(beginner.phone)).toBe(false);
  await setServerDoc(`users/${beginner.uid}`, { beginnerHome: 'off' });
  expect(await shown(beginner.phone)).toBe(true);
  mockBeginner = false;
  const whole = await account({}, pagesRange(1, 604));
  expect(await shown(whole.phone)).toBe(false);
  const starting = await account({}, []);
  expect(await shown(starting.phone)).toBe(true);
  mockMemorizing = false;
  expect(await shown(starting.phone)).toBe(false);
});
