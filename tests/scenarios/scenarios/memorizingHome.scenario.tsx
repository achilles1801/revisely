// Memorizing on Home as 1.0.5 ships it (BEHAVIOUR.md HOME-11, HOME-12, HOME-14, HOME-16): no ring of its own; with a goal, the
// memorizing card under the ring says where they left off and today's goal, with Memorize; the offer of a goal is in Today, the sheet
// the ring opens (HOME-15). The real Home, outbox and rules. What guards everyone else comes first: without a goal Home has none of it.
// (Until 1.0.5 Revisely Dev had an inner ring and lines under the revision's; no app has them now.)

import type { ReactElement } from 'react';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { getServerDoc, setServerDoc } from '../harness/serverDocs';
import { ActivityDayView, Home, flatText } from '../harness/screens';
import { plain } from '../harness/words';
import { Phone, type Booted, type OpenApp, ramadanIntroSeen, revoMomentSeen } from '../harness/phone';

// 5 pages a day over pages 1-20 from Monday Nov 2 2026.
const MONDAY = '2026-11-02';

/** Home with the real Activity, a section's page, a day and Memorized pages behind it, as the store app has them. */
function stack(mods: Booted): ReactElement {
  const { React, require: req } = mods;
  // The store app's memorizing card from 1.0.5 is Gold thread (HOME-17, lib/release/devFeatures' picks); under Jest it is Original
  // unless picked. Both say the same things under the same names.
  req<typeof import('../../../src/lib/release/homeMemorizingCard')>('src/lib/release/homeMemorizingCard').setHomeCardForTests('thread');
  // Memorization's page as the store app ships it from 1.0.5: Surah as hero (MEM-20, lib/release/devFeatures' picks); under Jest it
  // is Original unless picked. Set in this phone's own modules (each boot loads them afresh).
  req<typeof import('../../../src/lib/release/memorizationPage')>('src/lib/release/memorizationPage').setMemorizationPageForTests('surahHero');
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
        ...['ActiveRevision', 'Settings', 'PlanEdit', 'PlanDayEdit', 'ActivityAll', 'ActivityMonth', 'Insights', 'QuranReader', 'LastRevised', 'PagesByStrength', 'SurahSets'].map((name) =>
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
/** The memorizing card (HOME-16): its name, where (or how far), today's goal and its button. */
const card = (app: OpenApp) => ({
  name: text(app, 'today-active-name'),
  where: text(app, 'today-active-progress'),
  goal: text(app, 'today-active-goal'),
});
const goalSays = (app: OpenApp) => text(app, 'today-active-goal');
/** The card's button, its words alone (a link's chevron after them). */
const button = (app: OpenApp) => {
  const said = text(app, 'today-active-continue') ?? '';
  return ['Memorize', 'Pick up', 'I’m back', 'Continue'].find((w) => said.startsWith(w)) ?? said;
};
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
/** Today, the sheet the ring opens (HOME-15). */
const openToday = (app: OpenApp) => new Home(app).openToday();
async function closeToday(app: OpenApp): Promise<void> {
  await app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getByTestId('backdrop', HIDDEN)));
  await app.until(() => !has(app, 'today-sheet'), 'Today to close');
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
  const app = await phone.open(stack);
  await new Home(app).ready();
  return app;
}
const withCard = async (phone: Phone, at?: string) => {
  const app = await open(phone, at);
  await app.until(() => has(app, 'today-active-surah'), 'the memorizing card on Home');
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
/** Nothing of memorizing on Home: no card, no Choose a surah, no ring of its own. */
const nothingOfIt = (app: OpenApp) => ['today-active-surah', 'today-choose-surah', 'today-inner-track', 'memorizing-lines', 'memorizing-hadith'].filter((id) => has(app, id));

it('[HOME-11] without a goal (its offer dismissed), hidden, taken away, or with the whole Qur’an memorized, Home has nothing of memorizing, the same each time, and nothing is kept for it', async () => {
  const { phone, uid } = await account({ memorizing: DISMISSED });
  const dismissed = await open(phone);
  await dismissed.until(() => dismissed.app.user?.memorizing?.hidden === true, 'the offer, dismissed');
  await dismissed.idle(300);
  const before = drawn(dismissed);
  expect(nothingOfIt(dismissed)).toEqual([]);
  expect(before).toContain('today-ring-button');
  const storage = dismissed.mods.require<any>('@react-native-async-storage/async-storage');
  const AsyncStorage = storage.default ?? storage;
  expect(await AsyncStorage.getItem('@revisely_memorized_today:v1')).toBeNull();
  await dismissed.close();

  await setServerDoc(`users/${uid}`, { memorizing: goal({ hidden: true }) });
  const hidden = await open(phone);
  await hidden.until(() => hidden.app.user?.memorizing?.hidden === true && hidden.app.user?.memorizing?.goal != null, 'the goal, hidden');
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

  const whole = await account({ memorizing: goal() }, pagesRange(1, 604));
  const app = await open(whole.phone);
  await app.until(() => app.app.user?.memorizing != null, 'its goal');
  await app.idle(300);
  expect(nothingOfIt(app)).toEqual([]);
  await app.close();
});

it('[HOME-11] [HOME-16] the card follows what they mark, at once and offline, through a restart; over the goal it says so; a deleted entry takes it back', async () => {
  const { phone } = await account({ memorizing: goal() });
  const app = await withCard(phone);
  // No surah chosen: the card stands for the goal, where they left off.
  expect(card(app)).toEqual({ name: 'Memorizing', where: 'Juz 1, last page', goal: 'Today’s goal: 2 pages' });
  expect(button(app)).toBe('Memorize');
  expect(text(app, 'today-cta')).toBe('Start revision');
  // No ring of its own (HOME-11), and nothing of it under the ring but the card.
  expect([has(app, 'today-inner-track'), has(app, 'memorizing-lines'), has(app, 'today-memorize'), has(app, 'today-timeline')]).toEqual([false, false, false, false]);

  // Waiting on the phone (held: the emulator takes a transaction even with the network off), the card says it already.
  const sync = app.mods.require<typeof import('../../../src/lib/offline/sync')>('src/lib/offline/sync');
  sync.holdSync(app.uid);
  await mark(app, 300, MONDAY);
  await app.until(() => goalSays(app) === '50% of today’s goal', 'half, not sent yet');
  expect(app.app.pendingChanges).toBe(1);
  await phone.goOffline();
  await app.close();

  const again = await withCard(phone, `${MONDAY} 10:00`);
  await again.until(() => goalSays(again) === '50% of today’s goal', 'half, after a restart with no connection');
  await phone.goOnline();
  await again.untilSynced();
  await again.idle(200);
  expect(goalSays(again)).toBe('50% of today’s goal');

  await mark(again, 301, MONDAY);
  await again.until(() => goalSays(again) === '2 pages today, done', 'done');
  await mark(again, 302, MONDAY);
  await again.until(() => goalSays(again) === '3 pages today, goal 2 pages', 'over, in words');
  await again.untilSynced();

  // Deleted from its day: nothing of today's goal again when Home is back.
  const day = new ActivityDayView(again);
  await day.open(MONDAY);
  await day.waitMemorized();
  await day.deleteMemorized();
  await go(again, (n) => n.goBack());
  await again.until(() => goalSays(again) === 'Today’s goal: 2 pages', 'nothing done again');
  await again.close();
});

it('[HOME-11] the revision’s ring, lines, button and streak don’t move with it', async () => {
  const { phone } = await account({ memorizing: goal() });
  const app = await withCard(phone);
  const revision = () => ['today-ring-count', 'today-ring-label', 'today-title', 'today-detail', 'today-cta', 'today-ring-header'].map((id) => text(app, id));
  const before = revision();
  expect(has(app, 'today-ring-arc')).toBe(false);
  await mark(app, 300, MONDAY);
  await mark(app, 301, MONDAY);
  await app.until(() => goalSays(app) === '2 pages today, done', 'the goal done');
  expect(revision()).toEqual(before);
  expect(has(app, 'today-ring-arc')).toBe(false);
  await app.untilSynced();
  expect(app.app.user?.streak ?? 0).toBe(0);
  await app.close();
});

it('[HOME-11] a day off says so; coming back says where they left off, and Pick up', async () => {
  // Monday off.
  const { phone, uid } = await account({ memorizing: goal({ rest: [1] }) });
  const rest = await withCard(phone);
  expect(goalSays(rest)).toBe('Rest day for memorizing');
  await mark(rest, 300, MONDAY);
  await rest.until(() => goalSays(rest) === '50% of today’s goal', 'a mark on a day off');
  await rest.untilSynced();
  await rest.close();

  // Page 21 marked on Wednesday 4 November; Saturday is the third day after it.
  await setServerDoc(`users/${uid}`, { memorizing: goal() });
  const wednesday = await withCard(phone, '2026-11-04 09:00');
  await wednesday.act(() => wednesday.app.updatePages(wednesday.app.pages.map((p) => (p.pageNumber === 21 ? { ...p, status: 'memorized' as const, dateMemorized: new Date().toISOString() } : p)), [21]));
  await mark(wednesday, 21, '2026-11-04');
  await wednesday.untilSynced();
  await wednesday.until(() => card(wednesday).where === 'Juz 2, first page', 'on from page 21');
  await wednesday.close();
  const friday = await withCard(phone, '2026-11-06 09:00');
  expect(button(friday)).toBe('Memorize');
  await friday.close();
  const back = await withCard(phone, '2026-11-07 09:00');
  expect([goalSays(back), button(back)]).toEqual(['Where you left off', 'Pick up']);
  await back.close();
});

it('[HOME-11] Memorize opens their page; there is no Timeline on Home; hidden from ⋯ the card goes, and comes back with Show on Home', async () => {
  const { phone } = await account({ memorizing: goal() });
  const app = await withCard(phone);
  await tap(app, 'today-active-continue');
  expect(nav(app).getCurrentRoute()).toMatchObject({ name: 'QuranReader', params: { pageNumber: 21 } });
  await go(app, (n) => n.goBack());
  expect(has(app, 'today-timeline')).toBe(false);

  await go(app, (n) => n.navigate('ActivitySection', { section: 'memorization' }));
  await tap(app, 'memorizing-menu');
  await app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getByText('Hide from Home')));
  await app.idle(100);
  await go(app, (n) => n.goBack());
  await app.until(() => has(app, 'today-ring-button') && !has(app, 'today-active-surah'), 'Home without it');
  await app.untilSynced();
  expect(app.app.user?.memorizing).toEqual(goal({ hidden: true }));

  await go(app, (n) => n.navigate('ActivitySection', { section: 'memorization' }));
  await tap(app, 'memorizing-menu');
  await app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getByText('Show on Home')));
  await app.idle(100);
  await go(app, (n) => n.goBack());
  await app.until(() => has(app, 'today-active-surah'), 'Home with it again');
  await app.close();
});

it('[HOME-14] the hadith is never on Home; in the goal’s sheet it stands under the days, whole, with its reference: in English on an English phone, in Arabic on an Arabic one', async () => {
  const ENGLISH = ['The acts most pleasing to Allah are those which are done continuously, even if they are small.', 'Sahih Muslim 783'];
  const ARABIC = ['أَحَبُّ الْأَعْمَالِ إِلَى اللَّهِ تَعَالَى أَدْوَمُهَا وَإِنْ قَلَّ', 'صحيح مسلم ٧٨٣'];
  const { phone, uid } = await account();
  const app = await open(phone);
  await app.idle(300);
  expect(has(app, 'memorizing-hadith')).toBe(false);
  // The goal's sheet, from Today's offer.
  await openToday(app);
  await tap(app, 'home-set-goal');
  await app.until(() => has(app, 'goal-sheet'), 'the goal’s sheet');
  const said = () => ['words', 'reference'].map((part) => flatText(app.screen.getByTestId(`memorizing-hadith-${part}`, HIDDEN)));
  await app.until(() => has(app, 'memorizing-hadith'), 'the hadith');
  expect(said()).toEqual(ENGLISH);
  // After the days.
  const order = drawn(app);
  const at = (id: string) => order.indexOf(`"testID":"${id}"`);
  expect(at('memorizing-hadith')).toBeGreaterThan(at('goal-day-6'));
  expect(at('goal-day-6')).toBeGreaterThan(-1);

  const { i18n } = app.mods.require<typeof import('../../../src/i18n')>('src/i18n');
  await app.act(async () => void (await i18n.changeLanguage('ar')));
  await app.until(() => said()[0] === ARABIC[0], 'the Arabic');
  expect(said()).toEqual(ARABIC);
  expect(app.screen.getByTestId('memorizing-hadith', HIDDEN).props).toMatchObject({ accessibilityLabel: ARABIC.join('\n'), accessibilityLanguage: 'ar' });
  await app.act(async () => void (await i18n.changeLanguage('en')));
  await tap(app, 'goal-pages-1');
  await tap(app, 'goal-save');
  await app.until(() => has(app, 'today-active-surah'), 'the card');
  // With a goal and its card, Home still has none.
  expect(has(app, 'memorizing-hadith')).toBe(false);
  await app.untilSynced();
  expect(((await getServerDoc(`users/${uid}`))?.memorizing as { goal?: unknown } | undefined)?.goal).toEqual({ kind: 'pages', n: 1 });
  await app.close();
});

it('[MEM-14] [HOME-17] where they left off is after their latest entry: going on with a page begun before another one, Home says that page', async () => {
  const { phone } = await account({ memorizing: goal() });
  const KAHF = 300;
  const IMRAN = 50;
  async function markSome(day: string, page: number, from: number, to: number): Promise<OpenApp> {
    const app = await withCard(phone, `${day} 09:00`);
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
  const where = (app: OpenApp) => card(app).where ?? '';
  await (await markSome('2026-11-02', KAHF, 0, 3)).close();
  const imran = await markSome('2026-11-03', IMRAN, 0, 5);
  await imran.until(() => /^Ali 'Imran, 1st page/.test(where(imran)), 'Ali ‘Imran');
  await imran.close();

  // On with Al-Kahf: its page was begun before Ali 'Imran's.
  const kahf = await markSome('2026-11-04', KAHF, 3, 5);
  await kahf.until(() => /^Al-Kahf, 8th page/.test(where(kahf)), 'Al-Kahf');
  await tap(kahf, 'today-active-continue');
  expect(nav(kahf).getCurrentRoute()).toMatchObject({ name: 'QuranReader', params: { pageNumber: KAHF } });
  await go(kahf, (n) => n.goBack());
  // (The timeline's place, Revisely Dev's Original page: memorizingStreak and memorizingPage.)
  await kahf.close();

  // Started again with no connection, from what the phone kept.
  await phone.goOffline();
  const offline = await withCard(phone, '2026-11-04 12:00');
  await offline.until(() => /^Al-Kahf, 8th page/.test(where(offline)), 'Al-Kahf, offline');
  await phone.goOnline();
  await offline.close();
});

it('[HOME-11] a beginner’s Home keeps Learn next, with no card for a goal kept from before', async () => {
  const { phone, uid } = await account({ memorizing: goal(), path: 'beginner', beginnerHome: 'on' }, pagesRange(603, 604));
  const app = await open(phone);
  await app.until(() => app.app.user?.memorizing != null, 'its goal');
  await app.idle(300);
  expect(nothingOfIt(app)).toEqual([]);
  await app.close();
  // Its Home turned off: the card.
  await setServerDoc(`users/${uid}`, { beginnerHome: 'off' });
  const usual = await withCard(phone);
  await usual.close();
});

const onServer = async (uid: string) => (await getServerDoc(`users/${uid}`))?.memorizing;
const press = (app: OpenApp, words: string) => app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getByText(words)));
async function keptToday(app: OpenApp): Promise<string | null> {
  const storage = app.mods.require<any>('@react-native-async-storage/async-storage');
  return (storage.default ?? storage).getItem('@revisely_memorized_today:v1');
}

it('[HOME-12] [HOME-15] someone who has heard of none of it: Today offers a goal; its sheet opens once Today has gone, and saving shows the card; it never comes back', async () => {
  const { phone, uid } = await account();
  const app = await open(phone);
  await app.idle(300);
  // On Home itself nothing: the offer is in Today, and nothing of memorizing is read for it.
  expect([has(app, 'home-set-goal-line'), ...nothingOfIt(app)]).toEqual([false]);
  expect(await keptToday(app)).toBeNull();
  const revision = () => ['today-ring-count', 'today-title', 'today-detail', 'today-cta'].map((id) => text(app, id));
  const before = revision();

  await openToday(app);
  expect(text(app, 'home-set-goal')).toBe('Set a memorizing goal');
  await tap(app, 'home-set-goal');
  // A row of Today acts once Today has gone (HOME-15): the goal's sheet, over Home.
  await app.until(() => has(app, 'goal-sheet') && !has(app, 'today-sheet'), 'the goal’s sheet, Today gone');
  await tap(app, 'goal-pages-1');
  await tap(app, 'goal-save');
  await app.until(() => has(app, 'today-active-surah'), 'the card');
  expect(app.screen.queryByText('Your goal: 1 page a day')).toBeTruthy();
  expect(goalSays(app)).toBe('Today’s goal: 1 page');
  expect(revision()).toEqual(before);
  await app.untilSynced();
  expect(await onServer(uid)).toEqual(goal({ goal: { kind: 'pages', n: 1 } }));
  await openToday(app);
  expect(has(app, 'home-set-goal-line')).toBe(false);
  await closeToday(app);
  await app.close();

  // The goal taken away: Today doesn't offer it again.
  await setServerDoc(`users/${uid}`, { memorizing: goal({ goal: null }) });
  const away = await open(phone);
  await away.until(() => away.app.user?.memorizing?.goal === null, 'the goal, taken away');
  await away.idle(200);
  expect(has(away, 'today-active-surah')).toBe(false);
  await openToday(away);
  expect(has(away, 'home-set-goal-line')).toBe(false);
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
  await openToday(app);
  await tap(app, 'home-set-goal');
  await app.until(() => has(app, 'goal-sheet'), 'the sheet');
  await app.idle(600);
  // The connection goes before Save: what Home shows first can only be what was read while they chose.
  await phone.goOffline();
  const shown: (string | null)[] = [];
  await app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getByTestId('goal-save')));
  await app.until(() => {
    if (has(app, 'today-active-progress')) shown.push(card(app).where);
    return shown.length > 0;
  }, 'a place');
  await app.idle(300);
  shown.push(card(app).where);
  for (const place of shown) expect(place).toMatch(/^Ali 'Imran, 1st page/);
  await phone.goOnline();
  await app.close();
});

it('[HOME-12] closed without saving, Home stays as it was, and so does the offer', async () => {
  const { phone, uid } = await account();
  const app = await open(phone);
  await app.idle(300);
  const before = drawn(app);
  await openToday(app);
  await tap(app, 'home-set-goal');
  await app.until(() => has(app, 'goal-sheet') && !has(app, 'today-sheet'), 'the sheet');
  await app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getByTestId('backdrop', HIDDEN)));
  await app.until(() => !has(app, 'goal-sheet') && drawn(app) === before, 'Home as it was');
  await openToday(app);
  expect(has(app, 'home-set-goal-line')).toBe(true);
  await app.untilSynced();
  expect(await onServer(uid)).toBeUndefined();
  await app.close();
});

it('[HOME-12] × takes it off for good, offline too and through a restart: Home is then exactly as it was, and no day offers a goal; Undo puts it back', async () => {
  const { phone, uid } = await account();
  const app = await open(phone);
  await app.idle(300);
  const before = drawn(app);
  await openToday(app);
  await tap(app, 'home-set-goal-dismiss');
  // Today goes (a row of Today acts once it has gone, HOME-15), and Home's bar says where a goal is set, with Undo.
  await app.until(() => !has(app, 'today-sheet') && app.screen.queryByText('Still in Activity, under Memorization') != null, 'Today gone, the bar on Home');
  await app.untilSynced();
  expect(await onServer(uid)).toEqual(DISMISSED);
  await press(app, 'Undo');
  await app.untilSynced();
  expect(await onServer(uid)).toBeNull();
  await openToday(app);
  await app.until(() => has(app, 'home-set-goal-line'), 'back in Today');

  await phone.goOffline();
  await tap(app, 'home-set-goal-dismiss');
  await app.until(() => !has(app, 'today-sheet') && !has(app, 'home-set-goal-line'), 'gone, offline');
  await app.close();
  const again = await open(phone);
  await again.idle(300);
  await openToday(again);
  expect(has(again, 'home-set-goal-line')).toBe(false);
  await closeToday(again);
  await phone.goOnline();
  await again.untilSynced();
  expect(await onServer(uid)).toEqual(DISMISSED);
  await again.close();

  // Connected, with nothing left to send or say: Home to the last element as it was before.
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
  await last.until(() => has(last, 'today-active-surah'), 'on Home');
  await last.untilSynced();
  // As a first goal is kept: what came before has no days off of its own.
  expect(await onServer(uid)).toEqual(goal({ goal: { kind: 'pages', n: 0.5 }, rest: [5] }));
  await last.close();
});

it('[HOME-12] a goal set on another phone between × and Undo stays', async () => {
  const { phone, uid } = await account();
  const app = await open(phone);
  await openToday(app);
  await tap(app, 'home-set-goal-dismiss');
  await app.until(() => !has(app, 'today-sheet') && app.screen.queryByText('Undo') != null, 'Today gone, Undo on Home');
  await app.untilSynced();
  await setServerDoc(`users/${uid}`, { memorizing: goal() });
  await app.until(() => has(app, 'today-active-surah'), 'the other phone’s goal');
  await press(app, 'Undo');
  await app.idle(200);
  await app.untilSynced();
  expect(await onServer(uid)).toEqual(goal());
  expect(has(app, 'today-active-surah')).toBe(true);
  await openToday(app);
  expect(has(app, 'home-set-goal-line')).toBe(false);
  await app.close();
});

it('[HOME-12] never for a beginner’s Home or the whole Qur’an; with nothing memorized it is there', async () => {
  const shown = async (phone: Phone) => {
    const app = await open(phone);
    await app.idle(300);
    if (has(app, 'today-ring-button') || has(app, 'today-tomorrow')) await openToday(app);
    const there = has(app, 'home-set-goal-line');
    await app.close();
    return there;
  };
  const beginner = await account({ path: 'beginner', beginnerHome: 'on' }, pagesRange(603, 604));
  expect(await shown(beginner.phone)).toBe(false);
  await setServerDoc(`users/${beginner.uid}`, { beginnerHome: 'off' });
  expect(await shown(beginner.phone)).toBe(true);
  const whole = await account({}, pagesRange(1, 604));
  expect(await shown(whole.phone)).toBe(false);
  const starting = await account({}, []);
  expect(await shown(starting.phone)).toBe(true);
});
