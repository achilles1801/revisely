// The surah he is memorizing (BEHAVIOUR.md SEAL-3, SEAL-6, SEAL-8, SEAL-9; Revisely Dev; Majd, Dec 4 2026: "users can only memorize
// one surah at a time. they choose somewhere a surah to memorize so it becomes the active surah and that's what populates the home and
// seal/surah glowing stuff. they can choose a different surah later on and it shouldn't be an issue"): choosing one makes it the one at
// once, Home goes on in it, choosing another switches, and finishing it leaves none chosen. Against the emulators, with Home's ring.
import type { ReactElement } from 'react';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { getServerDoc, setServerDoc } from '../harness/serverDocs';
import { Home, flatText } from '../harness/screens';
import { Phone, type Booted, type OpenApp, ramadanIntroSeen, revoMomentSeen } from '../harness/phone';

jest.mock('../../../src/lib/release/memorizing', () => ({ ...jest.requireActual('../../../src/lib/release/memorizing'), memorizingEnabled: () => true }));
jest.mock('../../../src/lib/release/memorizedInSettings', () => ({ ...jest.requireActual('../../../src/lib/release/memorizedInSettings'), memorizedInSettingsEnabled: () => true }));
jest.mock('../../../src/lib/release/homeV3', () => ({ ...jest.requireActual('../../../src/lib/release/homeV3'), homeV3Enabled: () => true, useHomeV3: () => true }));
jest.mock('../../../src/lib/release/homeRing', () => ({ ...jest.requireActual('../../../src/lib/release/homeRing'), homeRingEnabled: () => true }));
jest.mock('../../../src/lib/release/surahSets', () => ({ ...jest.requireActual('../../../src/lib/release/surahSets'), surahSetsEnabled: () => true }));

const MONDAY = '2026-11-02';

function devStack(mods: Booted): ReactElement {
  const { React, require: req } = mods;
  // Home's memorizing card as the store app ships it from 1.0.5: Gold thread (HOME-17); under Jest it is Original unless picked. Set in
  // this phone's own modules (each boot loads them afresh).
  req<typeof import('../../../src/lib/release/homeMemorizingCard')>('src/lib/release/homeMemorizingCard').setHomeCardForTests('thread');
  const { NavigationContainer } = req<any>('@react-navigation/native');
  const { createNativeStackNavigator } = req<any>('@react-navigation/native-stack');
  const nav = req<{ navigation: { current: unknown } }>('./navRef');
  const { ReadingTimerProvider } = req<any>('src/context/ReadingTimerContext');
  const { navigationRef } = req<any>('src/navigation/navigationRef');
  const Stack = createNativeStackNavigator();
  const Inner = createNativeStackNavigator();
  const h = React.createElement;
  const Elsewhere = () => null;
  const SurahSets = req<any>('src/screens/activity/SurahSetsScreen').default;
  // Activity's tab, where a moment's button opens Your surahs (MainNavigator's ActivityTab).
  const ActivityTab = () => h(Inner.Navigator, { screenOptions: { headerShown: false, animation: 'none' } }, h(Inner.Screen, { name: 'SurahSets', component: SurahSets }));
  // The harness's ref (its screens use it) and the app's own (the moments navigate with it).
  const ref = (r: unknown) => {
    nav.navigation.current = r;
    navigationRef.current = r;
  };
  return h(
    ReadingTimerProvider,
    null,
    h(
      NavigationContainer,
      { ref },
      h(
        Stack.Navigator,
        { screenOptions: { headerShown: false, animation: 'none' } },
        h(Stack.Screen, { name: 'Dashboard', component: req<any>('src/screens/main/DashboardScreen').default }),
        h(Stack.Screen, { name: 'SurahSets', component: SurahSets }),
        h(Stack.Screen, { name: 'ActivityTab', component: ActivityTab }),
        ...['ActiveRevision', 'Settings', 'PlanEdit', 'PlanDayEdit', 'ActivityAll', 'ActivityMonth', 'ActivitySection', 'Insights', 'QuranReader', 'LastRevised', 'PagesByStrength'].map(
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
  // Names keep their hyphen whole (U+2011) on Home.
  return el ? flatText(el).replace(/ /g, ' ').replace(/\u2011/g, '-') : null;
};
const label = (app: OpenApp, testID: string) => (app.screen.getByTestId(testID).props.accessibilityLabel as string).replace(/\u2011/g, '-');
const nav = (app: OpenApp) => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current;
async function tap(app: OpenApp, testID: string): Promise<void> {
  await app.until(() => has(app, testID), testID);
  await app.act(async () => {
    app.mods.rtl.fireEvent.press(app.screen.getByTestId(testID));
  });
  await app.idle(50);
}
/** The next Alert answered with `answer`; what it asked is kept. */
function answerAlert(app: OpenApp, answer: string): string[] {
  const asked: string[] = [];
  const { Alert } = app.mods.require<typeof import('react-native')>('react-native');
  (Alert as { alert: unknown }).alert = (title: string, _m?: string, buttons?: { text?: string; onPress?: () => void }[]) => {
    asked.push(title.replace(/\u2011/g, '-'));
    buttons?.find((b) => b.text === answer)?.onPress?.();
  };
  return asked;
}
async function go(app: OpenApp, how: (n: any) => void): Promise<void> {
  await app.act(async () => how(nav(app)));
  await app.idle(50);
}
/** A page's ayahs marked memorized today, as the memorizing page's Mark does (MEM-16). */
async function mark(app: OpenApp, page: number, day: string): Promise<void> {
  const { markAyahs } = app.mods.require<typeof import('../../../src/lib/memorizing/mark')>('src/lib/memorizing/mark');
  const { ayahsOnPage } = app.mods.require<typeof import('../../../src/lib/ayahKeys')>('src/lib/ayahKeys');
  await app.act(async () => {
    await markAyahs(ayahsOnPage(page), {
      uid: app.uid,
      day,
      pages: () => app.app.pages,
      user: () => app.app.user,
      updatePages: (pages, changed) => app.app.updatePages(pages, changed),
      saveUser: (user) => app.app.saveUser(user),
    });
  });
  await app.idle(50);
}
const pageOf = (app: OpenApp, surah: number) => {
  const { ayahKey, pageOfAyah } = app.mods.require<typeof import('../../../src/lib/ayahKeys')>('src/lib/ayahKeys');
  return pageOfAyah(ayahKey(surah, 1));
};

const goal = { goal: { kind: 'pages', n: 2 }, rest: [], hidden: false, pausedOn: null, past: [] };

/** An account with pages 1–20 memorized at sign-up, a goal, his picks, and his seals kept as shown (none). */
async function account(picks: number[], fields: Record<string, unknown> = {}): Promise<{ phone: Phone; uid: string }> {
  setZone(ZONES.chicago);
  setNow(`${MONDAY} 08:00`);
  const phone = new Phone();
  const app = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  await markPreviewTester(uid);
  await setServerDoc(`users/${uid}`, { memorizing: goal, memorizingPicks: picks, sealsSeen: [], ...fields });
  revoMomentSeen(phone, uid);
  ramadanIntroSeen(phone);
  return { phone, uid };
}
async function home(phone: Phone): Promise<OpenApp> {
  setNow(`${MONDAY} 09:00`);
  const app = await phone.open(devStack);
  await new Home(app).ready();
  await app.until(() => has(app, 'today-active-surah'), 'memorizing on Home');
  return app;
}
async function backHome(app: OpenApp): Promise<void> {
  await go(app, (n) => n.navigate('Dashboard'));
  await app.until(() => has(app, 'today-active-surah'), 'Home');
}

it('[HOME-16] Today, the sheet the ring opens, has none of memorizing: Home’s memorizing card has it (Majd, Dec 7 2026: "is the whole memorized stuff even needed on that pop up? it\'s redundant since we already show it on home")', async () => {
  const { phone } = await account([17], { activeSurah: 17 });
  setNow(`${MONDAY} 09:00`);
  // The ring is the button (HOME-15), as 1.0.5 ships it.
  const app = await phone.open(devStack);
  await new Home(app).ready();
  await app.until(() => /^Memorizing Al-Isra/.test(text(app, 'today-active-name') ?? ''), 'the memorizing card on Home');
  expect(text(app, 'today-active-continue')).toMatch(/^Continue/);
  await tap(app, 'today-ring-button');
  await app.until(() => has(app, 'today-sheet-revision'), 'Today, opened from the ring');
  const sheet = app.screen.getByTestId('today-sheet');
  expect(app.mods.rtl.within(sheet).queryAllByTestId(/memoriz|active|choose-surah/).map((el) => el.props.testID)).toEqual([]);
  expect(flatText(sheet)).not.toMatch(/Memoriz|Al-Isra|goal/);
  await app.close();
});

it('[SEAL-3] [SEAL-8] [SEAL-9] choosing a surah makes it the one at once, with nothing marked; Home goes on in it; choosing another switches, and the first keeps what is memorized', async () => {
  const { phone, uid } = await account([17, 24, 56]);
  let app = await home(phone);
  // With Your surahs, memorizing has no ring of its own on Home: the memorize card's bar carries it (Majd, Dec 5 2026: "is it rly needed
  // to have memorize have its own ring? there's already the progress bar on home in the memorize card right").
  expect([has(app, 'today-inner-track'), has(app, 'today-inner-arc')]).toEqual([false, false]);
  // None chosen: Home's card goes on where he left off, and Home offers choosing one.
  expect([text(app, 'today-active-name'), text(app, 'today-active-progress')]).toEqual(['Memorizing', 'Juz 1, last page']);
  await tap(app, 'today-choose-surah');
  expect(nav(app).getCurrentRoute()).toMatchObject({ name: 'SurahSets' });
  // Choosing opens What's next; a card there chooses it and opens the memorizing page at its first ayah. None was chosen: nothing asked.
  const none = answerAlert(app, 'Switch');
  await tap(app, 'surah-next-17');
  expect(none).toEqual([]);
  expect(nav(app).getCurrentRoute()).toMatchObject({ name: 'QuranReader', params: { pageNumber: 282, memorizing: true } });
  await app.until(() => app.app.user?.activeSurah === 17, 'Al-Isra chosen');

  await backHome(app);
  await app.until(() => text(app, 'today-active-name') === 'Memorizing Al-Isra', 'Home on Al-Isra');
  expect(has(app, 'today-choose-surah')).toBe(false);
  // At a glance: its name and how far along (Majd: "i just want it to be clear what my active surah i'm memorizing is").
  expect(text(app, 'today-active-name')).toBe('Memorizing Al-Isra');
  // In pages, by each ayah's share (Majd, Dec 4 2026: "instead of 0 of 111 ayahs, can we track it by pages?").
  const israLength = app.mods.require<typeof import('../../../src/lib/surahSets/model')>('src/lib/surahSets/model').surahLength(17);
  const tenth = (x: number) => (Math.round(x * 10) / 10).toString();
  expect(text(app, 'today-active-progress')).toBe(`0 of ${tenth(israLength)} pages · ${tenth(israLength)} left`);
  await tap(app, 'today-active-continue');
  expect(nav(app).getCurrentRoute()).toMatchObject({ name: 'QuranReader', params: { pageNumber: 282, memorizing: true } });

  // Its first page memorized: Home goes on at the next, and shows how far along it is now.
  await mark(app, 282, MONDAY);
  await backHome(app);
  // Its first page, a whole page of Al-Isra's.
  const share = app.mods.require<typeof import('../../../src/lib/surahSets/model')>('src/lib/surahSets/model').surahMemorizedPages(17, new Set(app.mods.require<typeof import('../../../src/lib/ayahKeys')>('src/lib/ayahKeys').ayahsOnPage(282)));
  const progress = `${tenth(share)} of ${tenth(israLength)} pages · ${tenth(israLength - share)} left`;
  await app.until(() => text(app, 'today-active-progress') === progress, 'its progress on Home');
  await tap(app, 'today-active-continue');
  expect(nav(app).getCurrentRoute()).toMatchObject({ name: 'QuranReader', params: { pageNumber: 283 } });

  // Your surahs leads with it: "Memorizing now", its name, how far along, Continue and Switch surah; its card glowing.
  await go(app, (n) => n.navigate('SurahSets'));
  await app.until(() => text(app, 'surah-sets-next') === 'Continue Al-Isra', 'Continue Al-Isra');
  expect([text(app, 'surah-sets-now'), text(app, 'surah-sets-title'), text(app, 'surah-sets-sub')]).toEqual(['Memorizing now', 'Al-Isra', progress]);
  expect(label(app, 'surah-card-17')).toContain('memorizing now');
  await tap(app, 'surah-sets-switch');
  await app.until(() => has(app, 'surah-next-24'), 'What’s next, from Switch surah');
  await tap(app, 'surah-sets-done-next');

  // Home's memorize card (Majd, Dec 5 2026: "i dont think the button should be "switch" cuz thats not what users are most likely gonna
  // do"): Continue opens the memorizing page where he stopped; the card itself opens Your surahs, where Switch is.
  await backHome(app);
  expect(has(app, 'today-active-switch')).toBe(false);
  await tap(app, 'today-active-continue');
  expect(nav(app).getCurrentRoute()).toMatchObject({ name: 'QuranReader', params: { pageNumber: 283, memorizing: true } });
  await backHome(app);
  await tap(app, 'today-active-name');
  await app.until(() => nav(app).getCurrentRoute()?.name === 'SurahSets', 'Your surahs, from the card');
  // Another surah asks first (Majd, Dec 5 2026: "shouldn't automatically switch my surah there should be some confirmation pop up
  // thing"): Cancel keeps Al-Isra, Switch switches.
  await tap(app, 'surah-sets-switch');
  const kept = answerAlert(app, 'Cancel');
  await tap(app, 'surah-next-56');
  expect(kept).toEqual([expect.stringMatching(/^Switch to Al-Waqi.ah\?$/)]);
  expect(app.app.user?.activeSurah).toBe(17);
  answerAlert(app, 'Switch');
  await tap(app, 'surah-next-56');
  await app.until(() => app.app.user?.activeSurah === 56, 'Al-Waqi’ah chosen');
  await backHome(app);
  await app.until(() => /^Memorizing Al-Waqi/.test(text(app, 'today-active-name') ?? ''), 'Home on Al-Waqi’ah');
  await go(app, (n) => n.navigate('SurahSets'));

  // Another chosen: it is the one now; Al-Isra keeps what is memorized of it, without the glow.
  answerAlert(app, 'Switch');
  await tap(app, 'surah-card-24');
  expect(nav(app).getCurrentRoute()).toMatchObject({ name: 'QuranReader', params: { pageNumber: 350, memorizing: true } });
  await app.until(() => app.app.user?.activeSurah === 24, 'An-Nur chosen');
  await go(app, (n) => n.navigate('SurahSets'));
  await app.until(() => text(app, 'surah-sets-next') === 'Continue An-Nur', 'Continue An-Nur');
  expect(label(app, 'surah-card-24')).toContain('memorizing now');
  expect(label(app, 'surah-card-17')).not.toContain('memorizing now');
  expect(label(app, 'surah-card-17')).toBe(`Al-Isra, ${tenth(share)} of ${tenth(israLength)} pages memorized`);
  await backHome(app);
  await app.until(() => text(app, 'today-active-name') === 'Memorizing An-Nur', 'Home on An-Nur');
  await app.untilSynced();
  await app.close();

  // Kept with the account: another launch has it.
  expect((await getServerDoc(`users/${uid}`))?.activeSurah).toBe(24);
  app = await home(phone);
  await app.until(() => text(app, 'today-active-name') === 'Memorizing An-Nur', 'An-Nur again');
  await app.close();
});

it('[SEAL-3] [SEAL-6] finishing the surah he is memorizing leaves none chosen; its moment asks for the next, and Home offers choosing again', async () => {
  const { phone, uid } = await account([108, 112], { activeSurah: 108 });
  const app = await home(phone);
  expect(has(app, 'today-choose-surah')).toBe(false);
  // Al-Kawthar memorized whole: its moment, and none chosen.
  await mark(app, pageOf(app, 108), MONDAY);
  await app.until(() => has(app, 'surah-moment-surah'), 'Al-Kawthar’s moment');
  expect(text(app, 'surah-moment-next')).toBe('Choose your next surah');
  await app.until(() => app.app.user?.activeSurah == null, 'none chosen');
  // Its button opens What's next, to choose the next.
  await tap(app, 'surah-moment-next');
  await app.until(() => has(app, 'surah-next-112'), 'What’s next');
  expect(has(app, 'surah-next-108')).toBe(false);
  await backHome(app);
  await app.until(() => has(app, 'today-choose-surah'), 'Choose a surah again');
  await app.untilSynced();
  expect((await getServerDoc(`users/${uid}`))?.activeSurah).toBeNull();
  await app.close();
});

it('[SEAL-3] taking the surah he is memorizing out of his picks leaves none chosen', async () => {
  const { phone } = await account([17, 24], { activeSurah: 17 });
  const app = await home(phone);
  await go(app, (n) => n.navigate('SurahSets'));
  await tap(app, 'surah-sets-edit');
  await tap(app, 'surah-pick-17');
  await app.until(() => app.app.user?.activeSurah == null && !(app.app.user?.memorizingPicks ?? []).includes(17), 'Al-Isra unpicked, none chosen');
  await app.close();
});

it('[SEAL-4] What’s next suggests the pick that seals a juz soonest, from what is memorized and his picks', async () => {
  // Majd, Dec 5 2026: "the closest to a full set thing should be based off what i currently already have memorized and it'd see from
  // the ones i picked, which would make me closer to a seal". Al-Isra and Al-Kahf make Juz 15 whole.
  const { phone } = await account([17, 18, 24]);
  const app = await home(phone);
  await go(app, (n) => n.navigate('SurahSets'));
  await app.until(() => /^Al-Isra and 1 more seal Juz 15: [\d.]+ pages to go$/.test(text(app, 'surah-sets-sub') ?? ''), 'the next seal under the headline');
  await tap(app, 'surah-sets-next');
  await app.until(() => has(app, 'surah-next-suggest'), 'What’s next');
  expect(text(app, 'surah-next-suggest')).toMatch(/^Al-Isra and 1 more seal Juz 15: [\d.]+ pages to go$/);
  await app.close();
});

it('[HOME-17] Settings › Testing’s versions of Home’s memorizing card: each says the surah, how far and today’s goal as Original does, with no box of its own; Continue opens the memorizing page', async () => {
  const { phone } = await account([17, 18], { activeSurah: 17 });
  const app = await home(phone);
  const pick = (id: string | undefined) =>
    app.mods.require<{ setHomeCardForTests: (id: string | undefined) => void }>('src/lib/release/homeMemorizingCard').setHomeCardForTests(id);
  const background = () => Object.assign({}, ...[app.screen.getByTestId('today-active-surah').props.style].flat(Infinity).filter(Boolean)).backgroundColor;
  // Original: the card on its grey, and what it says.
  await app.act(async () => pick('original'));
  await app.idle(50);
  await app.until(() => has(app, 'today-active-surah'), 'the memorizing card');
  expect(background()).toBeDefined();
  const said = { name: text(app, 'today-active-name'), progress: text(app, 'today-active-progress'), goal: text(app, 'today-active-goal') };
  expect(said.name).toBe('Memorizing Al-Isra');
  for (const id of ['line', 'thread', 'ring']) {
    await app.act(async () => pick(id));
    await app.idle(50);
    await app.until(() => has(app, 'today-active-surah'), `the card, ${id}`);
    expect([id, background()]).toEqual([id, undefined]);
    expect({ name: text(app, 'today-active-name'), progress: text(app, 'today-active-progress'), goal: text(app, 'today-active-goal') }).toEqual(said);
    // The Gold thread writes the surah's name in Arabic too.
    if (id === 'thread') expect(text(app, 'today-active-arabic')).toBe('الإسراء');
    await tap(app, 'today-active-continue');
    expect(nav(app).getCurrentRoute()).toMatchObject({ name: 'QuranReader', params: { memorizing: true } });
    await backHome(app);
  }
  await app.act(async () => pick(undefined));
  await app.close();
});
