// The beginner path in Revisely Dev (BEHAVIOUR.md PATH-1, BEGIN-1 to BEGIN-9; Majd, Nov 28 2026: "build C then A -- just
// make sure there's literally no regression anywhere and this whole new "path" is treated completely independent of the
// normal current existing path"). Setup's "None yet, or a few surahs" leads to the beginner's own setup and Home; today's
// answers, and every account set up before, stay on today's path, exactly as they were.

import type { ReactElement } from 'react';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { createAccountPartWay, memorizedOnServer } from '../harness/admin';
import { getServerDoc, listServerDocs } from '../harness/serverDocs';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { holdFrom, installQuranEnc, publishVersion, quranEnc, releaseHeld, resetQuranEnc, serveWhole } from '../harness/quranenc';
import { setPhoneFolder } from '../harness/fileSystem';
import { Home, Onboarding, flatText, onboardingFlow } from '../harness/screens';
import { Phone, type Booted, type OpenApp, ramadanIntroSeen, revoMomentSeen } from '../harness/phone';
import { memorizedSurahs, type PageMemorization } from '../../../src/lib/memorizedAyahs';

// Revisely Dev's Home: v3 with the ring, which the beginner's Home is drawn with. The beginner path's switch can be turned
// off, as the store app has it.
let mockBeginnerPath = true;
jest.mock('../../../src/lib/release/homeV3', () => ({
  ...jest.requireActual('../../../src/lib/release/homeV3'),
  homeV3Enabled: () => true,
  useHomeV3: () => true,
}));
jest.mock('../../../src/lib/release/homeRing', () => ({
  ...jest.requireActual('../../../src/lib/release/homeRing'),
  homeRingEnabled: () => true,
}));
jest.mock('../../../src/lib/release/beginnerPath', () => ({
  ...jest.requireActual('../../../src/lib/release/beginnerPath'),
  beginnerPathEnabled: () => mockBeginnerPath,
}));

beforeAll(() => installQuranEnc());
beforeEach(() => {
  mockBeginnerPath = true;
  resetQuranEnc();
});

// A Thursday: no Al-Kahf post under today.
const DAY = '2026-11-19';
const newEmail = () => `beginner-${Date.now()}-${Math.round(Math.random() * 1e6)}@example.com`;

/** Home with Your surahs behind it, as Revisely Dev. */
function devHome(mods: Booted): ReactElement {
  const { React, require: req } = mods;
  req<{ default: { expoConfig: { extra: Record<string, unknown> } } }>('expo-constants').default.expoConfig.extra.variant = 'dev';
  // As Revisely Dev has it: the ring is the button (HOME-15).
  req<typeof import('../../../src/lib/release/ringOpens')>('src/lib/release/ringOpens').setRingOpensForTests(true);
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
        h(Stack.Screen, { name: 'YourSurahs', component: req<any>('src/screens/main/YourSurahsScreen').default }),
        h(Stack.Screen, { name: 'LearnSurah', component: req<any>('src/screens/main/LearnSurahScreen').default }),
        h(Stack.Screen, { name: 'Settings', component: req<any>('src/screens/main/SettingsScreen').default }),
        ...['ActiveRevision', 'Activity', 'ActivityDay', 'PlanEdit', 'PlanDayEdit', 'Memorization', 'ActivityAll', 'Insights', 'QuranReader'].map(
          (name) => h(Stack.Screen, { key: name, name, component: Elsewhere }),
        ),
      ),
    ),
  );
}

// The ring is a picture to VoiceOver (HOME-10): its figures are looked for among hidden elements too.
const HIDDEN = { includeHiddenElements: true };
const has = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID, HIDDEN) != null;
const checked = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID, HIDDEN)?.props.accessibilityState?.checked;
const text = (app: OpenApp, testID: string) => {
  const el = app.screen.queryByTestId(testID, HIDDEN);
  return el ? flatText(el).replace(/[ ‑]/g, (c) => (c === ' ' ? ' ' : '-')) : null;
};

async function tap(app: OpenApp, testID: string): Promise<void> {
  await app.until(() => app.screen.queryByTestId(testID) != null, testID);
  await app.act(async () => {
    app.mods.rtl.fireEvent.press(app.screen.getByTestId(testID));
  });
  await app.idle(50);
}

const route = (app: OpenApp) => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current.getCurrentRoute();

/**
 * A new account through the real setup, from the welcome, with today's answers or the beginner's: the short list's ticks,
 * then `also` (testIDs in the classic picker, "Choose from all 114", BEGIN-9) pressed in order.
 */
async function setUp(how: { beginner: number[]; also?: string[] } | 'part'): Promise<{ phone: Phone; app: OpenApp; email: string }> {
  setZone(ZONES.london);
  setNow(`${DAY} 08:00`);
  const email = newEmail();
  createAccountPartWay(email, 'scenario-password', 604);
  const phone = new Phone('phone');
  const app = await phone.open(onboardingFlow);
  await app.act(() => app.auth.signIn(email, 'scenario-password'));
  await app.until(() => app.app.pages.length === 604, 'the pages');
  const flow = new Onboarding(app);
  await flow.press('welcome-begin');
  await flow.reach('journey-select');
  if (how === 'part') {
    await flow.press('journey-part');
    await flow.reach('juz-selection');
    await app.until(() => flow.summary() === '1 page chosen', 'Al-Fatihah to start chosen');
    await flow.press('juz-continue');
    await flow.reach('daily-amount');
    await flow.press('amount-continue');
  } else {
    await flow.press('journey-beginner');
    await flow.reach('beginner-surahs');
    for (const sura of how.beginner) await flow.press(`beginner-surah-${sura}`);
    if (how.also) {
      await flow.press('beginner-more');
      await flow.reach('beginner-all-sheet');
      for (const id of how.also) {
        await flow.reach(id);
        await flow.press(id);
      }
      await flow.press('beginner-all-done');
    }
    await flow.press('beginner-surahs-continue');
  }
  await flow.reach('day-start');
  await flow.press('day-midnight');
  await flow.reach('reminder');
  await flow.press('reminder-off');
  await app.until(() => app.app.onboardingComplete, 'onboarding to complete');
  await app.untilSynced();
  revoMomentSeen(phone, app.uid);
  ramadanIntroSeen(phone);
  return { phone, app, email };
}

/** A new account in setup, at the beginner's "Which surahs do you know?". */
async function toThePicker(): Promise<{ app: OpenApp; flow: Onboarding }> {
  setZone(ZONES.london);
  setNow(`${DAY} 08:00`);
  const email = newEmail();
  createAccountPartWay(email, 'scenario-password', 604);
  const phone = new Phone('phone');
  const app = await phone.open(onboardingFlow);
  await app.act(() => app.auth.signIn(email, 'scenario-password'));
  await app.until(() => app.app.pages.length === 604, 'the pages');
  const flow = new Onboarding(app);
  await flow.press('welcome-begin');
  await flow.reach('journey-select');
  // One answer a path: the beginner's first, today's two under it.
  expect(['journey-beginner', 'journey-part', 'journey-all'].map((id) => has(app, id))).toEqual([true, true, true]);
  expect(text(app, 'journey-beginner')).toContain('None yet, or a few surahs');
  await flow.press('journey-beginner');
  await flow.reach('beginner-surahs');
  return { app, flow };
}

/** The rest of the beginner's setup from the list: Continue, the day at midnight, no reminder. */
async function finish(app: OpenApp, flow: Onboarding): Promise<void> {
  await flow.press('beginner-surahs-continue');
  await flow.reach('day-start');
  await flow.press('day-midnight');
  await flow.reach('reminder');
  await flow.press('reminder-off');
  await app.until(() => app.app.onboardingComplete, 'onboarding to complete');
  await app.untilSynced();
}

const knownSurahs = (pages: readonly PageMemorization[]) => memorizedSurahs(pages);

/** An account made as the app makes one, with these pages memorized, on the beginner path or not. */
async function account(memorized: number[], beginner: boolean): Promise<Phone> {
  setZone(ZONES.london);
  setNow(`${DAY} 08:00`);
  const phone = new Phone();
  const app = await newAccount(phone, { memorized, user: { dailyPageCapacity: 10, ...(beginner ? { path: 'beginner' as const } : {}) } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  revoMomentSeen(phone, uid);
  ramadanIntroSeen(phone);
  return phone;
}

async function openHome(phone: Phone): Promise<OpenApp> {
  setNow(`${DAY} 10:00`);
  const app = await phone.open(devHome);
  await new Home(app).ready();
  return app;
}

/** Saheeh International's surah read and kept on this phone, as the reader and Learn do. */
async function keepSaheeh(app: OpenApp, sura: number, ayah: number): Promise<void> {
  const { getSaheehVerse } = app.mods.require<typeof import('../../../src/lib/saheeh')>('src/lib/saheeh');
  await app.act(async () => {
    await getSaheehVerse(sura, ayah);
  });
}

/** Today's path's Home, as every account set up before the beginner path sees it. */
function expectTodaysHome(app: OpenApp): void {
  expect(has(app, 'beginner-mark')).toBe(false);
  expect(has(app, 'beginner-add')).toBe(false);
  expect(has(app, 'learn-next')).toBe(false);
  expect(text(app, 'today-detail')).not.toMatch(/about \d+ min/);
  expect(has(app, 'home-ayah-translation')).toBe(false);
}

/** The app's Qur'an text on this phone, as it reads it from its asset. */
function quranText(app: OpenApp): void {
  const fixture = jest.requireActual<typeof import('../../../src/lib/recite/__fixtures__/quranWords')>('../../../src/lib/recite/__fixtures__/quranWords');
  app.mods.require<typeof import('../../../src/lib/recite/quranWords')>('src/lib/recite/quranWords').setQuranWordsForTests(fixture.wordsData());
}

describe('the beginner path (Revisely Dev)', () => {
  it('[PATH-1] [BEGIN-1] setup’s third answer: the short surahs (none is fine), the day’s start, the reminder; it saves the surahs by the ayah, 10 pages a day and the path', async () => {
    // Set up with none ticked first ("I don't know any yet"); a second account ticks three.
    const { app, email } = await setUp({ beginner: [] });
    expect(app.app.user).toMatchObject({ path: 'beginner', dailyPageCapacity: 10, scheduleMode: 'pages' });
    expect(app.app.pages.filter((p) => p.status !== 'not_memorized')).toEqual([]);
    expect((await getServerDoc(`users/${app.uid}`))?.path).toBe('beginner');
    expect(memorizedOnServer(email)).toEqual([]);
    await app.close();

    // Three surahs ticked: Al-Fatihah's page memorized, An-Nas and Al-Falaq by their ayahs on the last page (MEM-1).
    const second = await setUp({ beginner: [1, 114, 113] });
    const last = second.app.app.pages.find((p) => p.pageNumber === 604)!;
    expect(second.app.app.pages.find((p) => p.pageNumber === 1)?.status).toBe('memorized');
    expect(last.status).toBe('in_progress');
    expect(last.verses).toEqual([...[1, 2, 3, 4, 5].map((a) => 113000 + a), ...[1, 2, 3, 4, 5, 6].map((a) => 114000 + a)]);
    // Setup's surahs are known from before: nothing is logged on today.
    expect(await listServerDocs(`users/${second.app.uid}/memorizations`)).toEqual([]);
    await second.app.close();
  });

  it('[BEGIN-1] the beginner’s questions: three answers first; Al-Fatihah then An-Nas back to Al-Fil; I don’t know any yet, or Continue', async () => {
    const { app, flow } = await toThePicker();
    // Eleven: Al-Fatihah, then An-Nas back to Al-Fil, and nothing past them; four steps.
    expect(['1', '114', '113', '112', '111', '110', '109', '108', '107', '106', '105'].every((s) => has(app, `beginner-surah-${s}`))).toBe(true);
    expect([has(app, 'beginner-surah-104'), has(app, 'beginner-surah-78'), has(app, 'beginner-also-title')]).toEqual([false, false, false]);
    const steps = app.mods.rtl.within(app.screen.getByTestId('beginner-surahs'));
    expect([steps.queryByTestId('step-4') != null, steps.queryByTestId('step-5') != null]).toEqual([true, false]);
    // Nothing ticked: "Know another surah? Choose from all 114", and the button goes on all the same.
    expect(text(app, 'beginner-more')).toBe('Know another surah? Choose from all 114');
    expect(text(app, 'beginner-surahs-continue')).toBe('I don’t know any yet');
    expect(app.screen.getByTestId('beginner-surahs-continue').props.accessibilityState?.disabled).not.toBe(true);
    // One ticked: "1 surah chosen · Choose another", and Continue.
    await flow.press('beginner-surah-112');
    expect(text(app, 'beginner-surahs-summary')).toBe('1 surah chosen');
    expect(text(app, 'beginner-more')).toBe('1 surah chosen · Choose another');
    expect(text(app, 'beginner-surahs-continue')).toBe('Continue');
    // The whole line in the theme's colour, the dot between its parts too (in dark it was drawn black on black).
    const { paletteV2 } = app.mods.require<any>('src/theme/v2');
    const line = app.mods.require<any>('react-native').StyleSheet.flatten(app.screen.getByTestId('beginner-more-line').props.style);
    expect([paletteV2(false, 'indigo').text, paletteV2(true, 'indigo').text]).toContain(line.color);
    // Taken off again: back to the first words.
    await flow.press('beginner-surah-112');
    expect(text(app, 'beginner-surahs-continue')).toBe('I don’t know any yet');
    await flow.press('beginner-surahs-continue');
    await flow.reach('day-start');
    await app.close();
  });

  it('[BEGIN-1] all eleven: Al-Fatihah’s page, the last three pages whole, and Al-Fil by its ayahs on its page', async () => {
    const { app } = await setUp({ beginner: [1, 114, 113, 112, 111, 110, 109, 108, 107, 106, 105] });
    const status = (n: number) => app.app.pages.find((p) => p.pageNumber === n)!;
    expect([1, 602, 603, 604].map((n) => status(n).status)).toEqual(['memorized', 'memorized', 'memorized', 'memorized']);
    // Al-Fil shares its page with Al-Asr and Al-Humazah: only its five ayahs.
    expect(status(601)).toMatchObject({ status: 'in_progress', verses: [1, 2, 3, 4, 5].map((a) => 105000 + a) });
    expect(app.app.pages.filter((p) => p.status !== 'not_memorized').map((p) => p.pageNumber)).toEqual([1, 601, 602, 603, 604]);
    await app.close();
  });

  it('[BEGIN-9] Choose from all 114 is the classic picker: Al-Mulk there saves by the ayah with the list’s ticks, and shows under Also chosen', async () => {
    const { app, flow } = await toThePicker();
    await flow.press('beginner-surah-1');
    await flow.press('beginner-surah-114');
    await flow.press('beginner-more');
    await flow.reach('beginner-all-sheet');
    // The store app's picker: surahs, juz and hizb, with the list's ticks in it, An-Nas alone on its page.
    expect(['browser-modes', 'surah-2-check', 'surah-67-check'].every((id) => has(app, id))).toBe(true);
    expect(['surah-1-check', 'surah-114-check', 'surah-113-check', 'surah-112-check'].map((id) => checked(app, id))).toEqual([true, true, false, false]);
    await flow.press('surah-67-check');
    expect(text(app, 'beginner-all-summary')).toBe('3 surahs chosen');
    await flow.press('beginner-all-done');
    await app.until(() => has(app, 'beginner-also-67'), 'Al-Mulk under Also chosen');
    expect(text(app, 'beginner-also-title')).toBe('Also chosen');
    expect(checked(app, 'beginner-also-67')).toBe(true);
    expect(text(app, 'beginner-also-67-count')).toBe('30 ayahs');
    expect(text(app, 'beginner-more')).toBe('3 surahs chosen · Choose another');
    await finish(app, flow);
    // Al-Fatihah's page, An-Nas by its ayahs, Al-Mulk by its ayahs (its last page shared with Al-Qalam).
    expect(knownSurahs(app.app.pages)).toEqual([1, 67, 114]);
    expect(app.app.pages.find((p) => p.pageNumber === 562)?.status).toBe('memorized');
    expect(app.app.pages.find((p) => p.pageNumber === 564)?.status).toBe('in_progress');
    expect(await listServerDocs(`users/${app.uid}/memorizations`)).toEqual([]);
    await app.close();
  });

  it('[BEGIN-9] back and forth: a pick in either list shows in the other, and taken off in either is off in both', async () => {
    const { app, flow } = await toThePicker();
    await flow.press('beginner-surah-114');
    await flow.press('beginner-surah-112');
    // Off in the picker: off on the list.
    await flow.press('beginner-more');
    await flow.reach('surah-114-check');
    await flow.press('surah-114-check');
    // On in the picker: on on the list (Al-Falaq, on the same page as the two).
    await flow.press('surah-113-check');
    await flow.press('beginner-all-done');
    await app.until(() => checked(app, 'beginner-surah-113') === true, 'Al-Falaq ticked on the list');
    expect([checked(app, 'beginner-surah-114'), checked(app, 'beginner-surah-112')]).toEqual([false, true]);
    // Off on the list: off in the picker.
    await flow.press('beginner-surah-113');
    await flow.press('beginner-more');
    await flow.reach('surah-113-check');
    expect(['surah-114-check', 'surah-113-check', 'surah-112-check'].map((id) => checked(app, id))).toEqual([false, false, true]);
    // Al-Kahf on, then off again, in the picker: listed under Also chosen only while chosen when it closes.
    await flow.press('surah-18-check');
    await flow.press('surah-18-check');
    await flow.press('beginner-all-done');
    expect(has(app, 'beginner-also-18')).toBe(false);
    expect(text(app, 'beginner-more')).toBe('1 surah chosen · Choose another');
    await finish(app, flow);
    expect(knownSurahs(app.app.pages)).toEqual([112]);
    await app.close();
  });

  it('[BEGIN-9] a juz in the picker: every surah of it on the list or under Also chosen, a part of one counted by its ayahs', async () => {
    const { app, flow } = await toThePicker();
    await flow.press('beginner-more');
    await flow.reach('browser-modes');
    await flow.press('pill-juz');
    await flow.reach('juz-30-check');
    await flow.press('juz-30-check');
    // Juz 1 is Al-Fatihah and Al-Baqarah to its 141st ayah.
    await flow.press('juz-1-check');
    await flow.press('beginner-all-done');
    await app.until(() => has(app, 'beginner-also-78'), 'Juz 30 under Also chosen');
    // The ten of Juz 30 on the list ticked (and Al-Fatihah, by Juz 1); the rest of Juz 30 under Also chosen.
    for (const s of [1, 114, 113, 112, 111, 110, 109, 108, 107, 106, 105]) expect([s, checked(app, `beginner-surah-${s}`)]).toEqual([s, true]);
    for (let s = 78; s <= 104; s++) expect([s, checked(app, `beginner-also-${s}`)]).toEqual([s, true]);
    expect(checked(app, 'beginner-also-2')).toBe('mixed');
    expect(text(app, 'beginner-also-2-count')).toBe('141 of 286 ayahs');
    expect(text(app, 'beginner-surahs-summary')).toBe('39 surahs chosen');
    // Al-Baqarah whole from its row: then all of it.
    await flow.press('beginner-also-2');
    expect(checked(app, 'beginner-also-2')).toBe(true);
    await flow.press('beginner-also-2');
    // Off from its row stays listed, unticked, until the picker next closes.
    expect([has(app, 'beginner-also-2'), checked(app, 'beginner-also-2')]).toEqual([true, false]);
    await finish(app, flow);
    expect(app.app.pages.filter((p) => p.status === 'memorized').map((p) => p.pageNumber)).toEqual([1, ...Array.from({ length: 23 }, (_, i) => 582 + i)]);
    expect(knownSurahs(app.app.pages)).toEqual([1, ...Array.from({ length: 37 }, (_, i) => 78 + i)]);
    await app.close();
  });

  it('[PATH-1] today’s answers in Revisely Dev: no path is saved, and Home is today’s', async () => {
    const { phone, app } = await setUp('part');
    expect(app.app.user?.path).toBeUndefined();
    const doc = await getServerDoc(`users/${app.uid}`);
    expect(doc && 'path' in doc).toBe(false);
    await app.close();
    const home = await openHome(phone);
    expectTodaysHome(home);
    expect(text(home, 'today-title')).toBe('Starts at Al-Fatihah');
    await home.close();
  });

  it('[PATH-1] an account set up before the beginner path is never on it: today’s Home, ayah and help', async () => {
    const phone = await account(pagesRange(582, 604), false);
    const app = await openHome(phone);
    const { pathOf } = app.mods.require<typeof import('../../../src/lib/paths')>('src/lib/paths');
    expect(pathOf(app.app.user, false)).toBe('middle');
    expectTodaysHome(app);
    expect(text(app, 'today-title')).toMatch(/^Starts at /);
    await app.close();
  });

  it('[PATH-1] with the switch off (the store app), a beginner’s account is on today’s path', async () => {
    const phone = await account([], true);
    mockBeginnerPath = false;
    const app = await openHome(phone);
    expect(text(app, 'today-title')).toBe('Nothing to revise yet');
    expect(has(app, 'beginner-mark')).toBe(false);
    await app.close();
  });

  it('[PATH-1] setting up again with today’s answers takes a beginner off the path', async () => {
    const phone = await account([], true);
    const app = await phone.open(onboardingFlow);
    await app.untilLoaded();
    expect(app.app.user?.path).toBe('beginner');
    const flow = new Onboarding(app);
    await flow.press('welcome-begin');
    await flow.reach('journey-select');
    await flow.press('journey-part');
    await flow.reach('juz-selection');
    await app.until(() => flow.continueEnabled(), 'Continue');
    await flow.press('juz-continue');
    await flow.reach('daily-amount');
    await flow.press('amount-continue');
    await flow.reach('day-start');
    await flow.press('day-midnight');
    await flow.reach('reminder');
    await flow.press('reminder-off');
    await app.until(() => app.app.user?.path === undefined, 'the path to go');
    await app.untilSynced();
    expect((await getServerDoc(`users/${app.uid}`))?.path).toBeNull();
    await app.close();
  });

  it('[BEGIN-2] a beginner with nothing memorized: Start with Al-Fatihah, Learn Al-Fatihah, Mark them', async () => {
    const phone = await account([], true);
    const app = await openHome(phone);
    expect(text(app, 'today-title')).toBe('Start with Al-Fatihah');
    expect(text(app, 'today-detail')).toBe('Listen to it ayah by ayah, with its meaning. Mark it once you know it.');
    expect(text(app, 'today-cta')).toBe('Learn Al-Fatihah');
    expect(has(app, 'today-ring-start')).toBe(true);
    expect(app.screen.queryByText('Mark memorized pages')).toBeNull();
    expect(text(app, 'beginner-mark')).toBe('Know some surahs already? Mark them');
    // The start is Learn itself: no Learn next under it (BEGIN-6).
    expect(has(app, 'learn-next')).toBe(false);

    await tap(app, 'today-cta');
    await app.until(() => route(app)?.name === 'LearnSurah', 'Learn');
    expect(route(app).params).toEqual({ sura: 1 });
    await app.act(async () => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current.goBack());
    await tap(app, 'beginner-mark');
    await app.until(() => has(app, 'your-surahs'), 'Your surahs');
    await app.close();
  });

  it('[BEGIN-3] a beginner with surahs: today’s ring with about how long it takes, and Learned another surah? Add it', async () => {
    // Al-Fatihah's page (half a page of text) and the last page: about 3 minutes.
    const phone = await account([1, 604], true);
    const app = await openHome(phone);
    expect(text(app, 'today-ring-count')).toBe('2');
    expect(text(app, 'today-title')).toBe('Starts at Al-Fatihah');
    // One line under the ring (HOME-15): Change is in Today, which the ring opens.
    expect(text(app, 'today-detail')).toMatch(/about 3 min$/);
    expect(text(app, 'beginner-add')).toBe('Learned another surah? Add it');
    await tap(app, 'beginner-add');
    await app.until(() => has(app, 'your-surahs'), 'Your surahs');
    await app.act(async () => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current.goBack());
    await tap(app, 'today-ring-button');
    await app.until(() => has(app, 'today-sheet-detail'), 'Today, opened from the ring');
    expect(text(app, 'today-sheet-detail')).toMatch(/about 3 min · Change$/);
    await app.close();
  });

  it('[BEGIN-4] a beginner’s Home asks QuranEnc for nothing: without the surah on the phone, the Arabic and where it is', async () => {
    serveWhole('english_saheeh');
    const phone = await account([1], true);
    quranEnc.requests.length = 0;
    const app = await openHome(phone);
    await app.until(() => has(app, 'home-ayah-reference'), 'today’s ayah');
    await app.idle(400);
    expect(quranEnc.requests).toEqual([]);
    expect([has(app, 'home-ayah-translation'), has(app, 'home-ayah-credit')]).toEqual([false, false]);
    const { ayahForDay } = app.mods.require<typeof import('../../../src/lib/homeAyah')>('src/lib/homeAyah');
    const { sura, ayah } = ayahForDay(DAY);
    expect(text(app, 'home-ayah-reference')).toMatch(new RegExp(`${sura}:${ayah}$`));
    // Read elsewhere while Home is open (the reader, Learn): there at once.
    await keepSaheeh(app, sura, ayah);
    await app.until(() => has(app, 'home-ayah-translation'), 'its English');
    expect(text(app, 'home-ayah-translation')).toBe(`english_saheeh ${sura}:${ayah}`);
    await app.close();
  });

  it('[BEGIN-4] [TRANS-2] with the surah on the phone, its English and what QuranEnc’s terms ask, still asking for nothing, days later and with a newer version out', async () => {
    serveWhole('english_saheeh');
    const phone = await account([1], true);
    let app = await openHome(phone);
    const { ayahForDay } = app.mods.require<typeof import('../../../src/lib/homeAyah')>('src/lib/homeAyah');
    // Wednesday's ayah, kept today.
    const later = '2026-11-25';
    const { sura, ayah } = ayahForDay(later);
    await keepSaheeh(app, sura, ayah);
    await app.close();
    publishVersion('english_saheeh', '9.0.0');
    quranEnc.requests.length = 0;
    setNow(`${later} 10:00`);
    app = await phone.open(devHome);
    await new Home(app).ready();
    await app.until(() => has(app, 'home-ayah-translation'), 'its English');
    await app.idle(400);
    expect(text(app, 'home-ayah-translation')).toBe(`english_saheeh ${sura}:${ayah}`);
    expect(text(app, 'home-ayah-reference')).toMatch(new RegExp(`${sura}:${ayah}$`));
    expect(text(app, 'home-ayah-credit')).toBe('Saheeh International, issued by Noor International Center · v1.1.2 · QuranEnc.com');
    expect(quranEnc.requests).toEqual([]);
    await app.close();
  });

  it('[BEGIN-5] Your surahs: the memorized ticked and fixed; Save asks when, and Today memorizes them by the ayah and logs them', async () => {
    const phone = await account([1], true);
    const app = await openHome(phone);
    await tap(app, 'beginner-add');
    await app.until(() => has(app, 'your-surahs'), 'Your surahs');
    // Al-Fatihah is memorized: ticked, not tappable.
    expect(app.screen.getByTestId('your-surah-1').props.accessibilityState).toMatchObject({ checked: true, disabled: true });
    expect(has(app, 'your-surahs-save')).toBe(false);
    await tap(app, 'your-surah-112');
    await tap(app, 'your-surah-114');
    expect(text(app, 'your-surahs-save')).toBe('Save 2 surahs');

    const { Alert } = app.mods.require<typeof import('react-native')>('react-native');
    let asked: string[] = [];
    (Alert as { alert: unknown }).alert = (title: string, _m?: string, buttons?: { text?: string; onPress?: () => void }[]) => {
      if (title !== 'When did you memorize these?') return;
      asked = (buttons ?? []).map((b) => b.text ?? '');
      buttons?.find((b) => b.text === 'Today')?.onPress?.();
    };
    await tap(app, 'your-surahs-save');
    await app.until(() => route(app)?.name === 'Dashboard', 'back on Home');
    await app.untilSynced();
    expect(asked).toEqual(['Today', "Before (don't log)", 'Cancel']);
    const last = app.app.pages.find((p) => p.pageNumber === 604)!;
    expect(last.status).toBe('in_progress');
    expect(last.verses).toEqual([...[1, 2, 3, 4].map((a) => 112000 + a), ...[1, 2, 3, 4, 5, 6].map((a) => 114000 + a)]);
    // Logged on today, by those ayahs.
    const items = await listServerDocs(`users/${app.uid}/memorizations`);
    expect(items.map((i) => [i.id, i.pages, i.verses])).toEqual([[DAY, [604], last.verses]]);
    // Home names the last page by its memorized ayahs (MEM-4) and offers its time.
    await app.until(() => /about \d+ min/.test(text(app, 'today-detail') ?? ''), 'Home with the new surahs');
    await app.close();
  });

  it('[BEGIN-6] Learn next: the next surah on the path, its ayahs and how far along, opening Learn on it', async () => {
    const phone = await account([1], true);
    const app = await openHome(phone);
    await app.until(() => has(app, 'learn-next'), 'Learn next');
    expect(text(app, 'learn-next-name')).toBe('An-Nas');
    expect(text(app, 'learn-next-meta')).toBe('Learn next · 6 ayahs');
    expect(text(app, 'learn-next-learned')).toBe('1 of 38 learned');
    await tap(app, 'learn-next-cta');
    await app.until(() => route(app)?.name === 'LearnSurah', 'Learn');
    expect(route(app).params).toEqual({ sura: 114 });
    await app.close();
  });

  it('[BEGIN-7] [BEGIN-8] Learn: an ayah at a time with its meaning, the three steps; I can recite it memorizes it, logs it, and names the next', async () => {
    const phone = await account([1], true);
    const app = await openHome(phone);
    // The app's own Qur'an text, as the phone reads it from its asset.
    const fixture = jest.requireActual<typeof import('../../../src/lib/recite/__fixtures__/quranWords')>('../../../src/lib/recite/__fixtures__/quranWords');
    app.mods.require<typeof import('../../../src/lib/recite/quranWords')>('src/lib/recite/quranWords').setQuranWordsForTests(fixture.wordsData());
    await tap(app, 'learn-next-cta');
    await app.until(() => has(app, 'learn-arabic'), 'An-Nas’s first ayah');
    expect(text(app, 'learn-hint')).toBe('Ayah 1 of 6 · Hear it three times, slowly.');
    expect(text(app, 'learn-arabic')).toMatch(/^قُلْ أَعُوذُ/);
    await app.until(() => has(app, 'learn-meaning'), 'its meaning');
    // QuranEnc's own Saheeh International (recorded, harness/quranenc).
    expect(app.screen.getByTestId('learn-meaning').props.accessibilityLabel).toBe('Say, "I seek refuge in the Lord of mankind,');
    expect(text(app, 'learn-credit')).toBe('Saheeh International, issued by Noor International Center · v1.1.2 · QuranEnc.com');
    expect(text(app, 'learn-voice')).toMatch(/Mu'allim, slowly, three times each$/);
    // The whole surah in order, every ayah numbered; a tap chooses one where it stands.
    const order = () => app.screen.getAllByTestId(/^learn-ayah(-\d+)?$/).map((el) => el.props.testID as string);
    expect(order()).toEqual(['learn-ayah', 'learn-ayah-2', 'learn-ayah-3', 'learn-ayah-4', 'learn-ayah-5', 'learn-ayah-6']);
    expect(text(app, 'learn-arabic')).toMatch(/\ufd3f١\ufd3e$/);
    for (const [n, digit] of [[2, '٢'], [3, '٣'], [4, '٤'], [5, '٥'], [6, '٦']] as const) expect(text(app, `learn-ayah-${n}`)).toContain(`\ufd3f${digit}\ufd3e`);
    // The player at the foot with "I can recite it", never inside the surah.
    const { within } = app.mods.rtl;
    for (const id of ['learn-previous', 'learn-play', 'learn-next-ayah', 'learn-recite']) {
      expect([id, within(app.screen.getByTestId('learn-foot')).queryByTestId(id) != null]).toEqual([id, true]);
      expect([id, within(app.screen.getByTestId('learn-surah')).queryByTestId(id) != null]).toEqual([id, false]);
    }
    await tap(app, 'learn-ayah-3');
    expect(text(app, 'learn-hint')).toBe('Ayah 3 of 6 · Hear it three times, slowly.');
    expect(order()).toEqual(['learn-ayah-1', 'learn-ayah-2', 'learn-ayah', 'learn-ayah-4', 'learn-ayah-5', 'learn-ayah-6']);
    await tap(app, 'learn-next-ayah');
    expect(text(app, 'learn-hint')).toMatch(/^Ayah 4 of 6/);
    await tap(app, 'learn-step-repeat');
    expect(text(app, 'learn-hint')).toBe('Ayah 4 of 6 · Say it after the reciter: a pause follows each time.');
    // Without looking: the ayahs hidden until shown, their numbers not.
    await tap(app, 'learn-step-recall');
    expect(has(app, 'learn-arabic')).toBe(false);
    expect(text(app, 'learn-ayah-6')).toContain('\ufd3f٦\ufd3e');
    expect(text(app, 'learn-ayah-6')).not.toMatch(/[ء-ي]/);
    await tap(app, 'learn-show');
    expect(has(app, 'learn-arabic')).toBe(true);

    await tap(app, 'learn-recite');
    await app.until(() => has(app, 'learn-learned'), 'Learned');
    await app.untilSynced();
    expect(text(app, 'learn-learned-title')).toBe('An-Nas is memorized');
    expect(text(app, 'learn-learned-body')).toBe('It’s part of your revision now. You know 2 surahs.');
    expect(text(app, 'learn-learned-path')).toBe('2 of 38 learned');
    expect(text(app, 'learn-learned-next-name')).toBe('Al-Falaq · 5 ayahs');
    const last = app.app.pages.find((p) => p.pageNumber === 604)!;
    expect(last.verses).toEqual([1, 2, 3, 4, 5, 6].map((a) => 114000 + a));
    // Logged on today by its ayahs, as Your surahs' Today does.
    const items = await listServerDocs(`users/${app.uid}/memorizations`);
    expect(items.map((i) => [i.id, i.verses])).toEqual([[DAY, last.verses]]);

    // Done: Home, where Learn next has moved on.
    await tap(app, 'learn-done');
    await app.until(() => route(app)?.name === 'Dashboard', 'Home');
    await app.until(() => text(app, 'learn-next-name') === 'Al-Falaq', 'Learn next on Al-Falaq');
    expect(text(app, 'learn-next-learned')).toBe('2 of 38 learned');
    await app.close();
  });

  /** A meaning as one line (its accessibility label: the text with its footnote numbers raised in place). */
  const meaning = (app: OpenApp, testID: string): string | null =>
    app.screen.queryByTestId(testID, HIDDEN)?.props.accessibilityLabel ?? null;

  it('[BEGIN-7] every ayah has its meaning, footnotes and all: Al-Fatihah in QuranEnc’s own Saheeh International', async () => {
    // Majd, Nov 28 2026: "there's no translation for some of these verses" (Al-Fatihah's first, second and fourth, whose
    // meanings carry footnotes).
    const phone = await account([], true);
    const app = await openHome(phone);
    quranText(app);
    await tap(app, 'today-cta');
    await app.until(() => has(app, 'learn-meaning'), 'Al-Fatihah’s first meaning');
    expect(meaning(app, 'learn-meaning')).toBe('In the name of Allāh,² the Entirely Merciful, the Especially Merciful.³');
    expect(text(app, 'learn-meaning-footnotes')).toMatch(/^² Allāh is a proper name/);
    // The rest of the surah below, each with its meaning: the second and fourth too.
    expect(meaning(app, 'learn-ayah-2-meaning')).toBe('[All] praise is [due] to Allāh, Lord⁴ of the worlds -');
    expect(meaning(app, 'learn-ayah-4-meaning')).toBe('Sovereign of the Day of Recompense.⁵');
    for (const n of [3, 5, 6, 7]) expect(meaning(app, `learn-ayah-${n}-meaning`)).toBeTruthy();
    // Each ayah in turn, as the one shown.
    for (let n = 2; n <= 7; n++) {
      await tap(app, 'learn-next-ayah');
      expect(text(app, 'learn-hint')).toMatch(new RegExp(`^Ayah ${n} of 7`));
      expect((meaning(app, 'learn-meaning') ?? '').length).toBeGreaterThan(10);
    }
    await app.close();
  });

  it('[BEGIN-7] a meaning still loading says so, and offline before its surah is on the phone, says when it shows', async () => {
    // A phone that has never read Saheeh International.
    setPhoneFolder(fs.mkdtempSync(path.join(os.tmpdir(), 'revisely-phone-')));
    const phone = await account([], true);
    const app = await openHome(phone);
    quranText(app);
    holdFrom('english_saheeh', 1);
    await tap(app, 'today-cta');
    await app.until(() => has(app, 'learn-meaning-loading'), 'the loading line');
    expect(text(app, 'learn-meaning-loading')).toBe('Loading its meaning…');
    releaseHeld();
    await app.until(() => has(app, 'learn-meaning'), 'the meaning, once it arrives');
    await app.close();

    // Offline, on a phone that never read it.
    setPhoneFolder(fs.mkdtempSync(path.join(os.tmpdir(), 'revisely-phone-')));
    const offline = await account([], true);
    const again = await openHome(offline);
    quranText(again);
    await offline.goOffline();
    await tap(again, 'today-cta');
    await again.until(() => has(again, 'learn-meaning-offline'), 'the offline line');
    expect(text(again, 'learn-meaning-offline')).toBe('Its meaning shows once you’re online.');
    await again.close();
  });
});

/** Settings → Revision, as Home's gear and then Revision open it. */
async function revisionSettings(app: OpenApp): Promise<void> {
  await app.act(async () => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current.navigate('Settings', { page: 'revision' }));
  await app.until(() => has(app, 'settings-schedule'), 'Settings → Revision');
}

/** Back to Home from Settings. */
async function backHome(app: OpenApp): Promise<void> {
  await app.act(async () => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current.goBack());
  await app.until(() => route(app)?.name === 'Dashboard', 'Home');
  await new Home(app).ready();
}

/** "Learn new surahs" as Settings shows it: whether it's there, on, and the line under it. */
const learnSurahs = (app: OpenApp) => ({
  shown: has(app, 'learn-surahs-row'),
  on: app.screen.queryByTestId('learn-surahs-switch')?.props.value ?? null,
  line: text(app, 'learn-surahs-line'),
});

type HomeField = 'on' | 'off' | 'switched' | null;

/** Waits until the account on the server holds this `beginnerHome` (BEGIN-10, BEGIN-11); null: none. */
async function landed(app: OpenApp, what: HomeField): Promise<void> {
  for (let i = 0; i < 100 && ((await getServerDoc(`users/${app.uid}`))?.beginnerHome ?? null) !== what; i++) await app.idle(100);
  expect((await getServerDoc(`users/${app.uid}`))?.beginnerHome ?? null).toBe(what);
}

/**
 * Flips the switch, answering the question it asks (if any) with `answer`, and waits for what the account then holds
 * (`lands`: the account's `beginnerHome`, null for none) to reach the server; returns what was asked.
 */
async function flipLearnSurahs(
  app: OpenApp,
  to: boolean,
  answer: string | undefined,
  lands: HomeField,
): Promise<{ title: string; message?: string; buttons: string[] }[]> {
  const { Alert } = app.mods.require<typeof import('react-native')>('react-native');
  const asked: { title: string; message?: string; buttons: string[] }[] = [];
  (Alert as { alert: unknown }).alert = (title: string, message?: string, buttons?: { text?: string; onPress?: () => void }[]) => {
    asked.push({ title, message, buttons: (buttons ?? []).map((b) => b.text ?? '') });
    if (answer) buttons?.find((b) => b.text === answer)?.onPress?.();
  };
  await app.act(async () => {
    app.mods.rtl.fireEvent(app.screen.getByTestId('learn-surahs-switch'), 'valueChange', to);
  });
  await app.until(() => (app.app.user?.beginnerHome ?? null) === lands, `the account’s beginnerHome to be ${lands}`);
  await app.untilSynced();
  await landed(app, lands);
  return asked;
}

/** Marks pages memorized or not, as every route that does (the memorized editor, Learn, Your surahs, Activity) saves it. */
async function setMemorized(app: OpenApp, page: number | number[], memorized: boolean): Promise<void> {
  const pages = new Set(typeof page === 'number' ? [page] : page);
  const status = memorized ? ('memorized' as const) : ('not_memorized' as const);
  const first = [...pages][0];
  const was = app.app.pages.find((p) => p.pageNumber === first);
  // Every change sent from here on, with what it held (SYNC-8).
  const { onApplied } = app.mods.require<typeof import('../../../src/lib/offline/sync')>('src/lib/offline/sync');
  const sent: string[] = [];
  const off = onApplied((_uid, { op, at }) => {
    sent.push(`${op.kind} ${at} ${JSON.stringify(op.kind === 'pages' ? op.pages.slice(0, 3) : op.kind === 'user' ? op.fields : null)}`);
  });
  const next = app.app.pages.map((p) => (pages.has(p.pageNumber) ? { ...p, status, dateMemorized: memorized ? `${DAY}T09:00:00.000Z` : null } : p));
  await app.act(() => app.app.updatePages(next, [...pages]));
  try {
    await app.until(() => app.app.pages.filter((p) => pages.has(p.pageNumber)).every((p) => p.status === status), `pages ${[...pages]} ${status}`);
  } catch (err) {
    // Twice in CI (runs 46314834468 and 46320767382, Nov 29 2026), an unmark just after a mark was lost (SYNC-8). Should a
    // page not change again, TESTING.md ("When develop is red") says what to do with what this prints.
    const held = await getServerDoc(`users/${app.uid}/pages/${first}`);
    throw new Error(
      `${(err as Error).message}\nSYNC-8. Before: ${JSON.stringify(was)}\nSent: ${sent.join(' | ') || 'nothing'}\nThe server holds: ${JSON.stringify(held)}\nOn screen: ${JSON.stringify(app.app.pages.find((p) => p.pageNumber === first))}`,
    );
  } finally {
    off();
  }
  await app.idle(50);
}

/** What the switch must never change (BEGIN-10, BEGIN-11): what is memorized, the plan, the log, the streak. */
async function untouched(app: OpenApp) {
  const u = app.app.user!;
  return {
    pages: app.app.pages.filter((p) => p.status !== 'not_memorized').map((p) => [p.pageNumber, p.status, p.verses ?? null]),
    plan: [u.dailyPageCapacity, u.scheduleMode, u.scheduleAnchorDate, u.customPlan ?? null, u.streak ?? null],
    log: (await listServerDocs(`users/${app.uid}/memorizations`)).map((d) => d.id),
    sessions: (await listServerDocs(`users/${app.uid}/sessions`)).length,
  };
}

const ALL_38 = [1, ...pagesRange(582, 604)];

describe('a beginner’s Home switches off by itself, and Learn new surahs turns it off or on (Revisely Dev)', () => {
  it('[BEGIN-10] with all 38 surahs of the path memorized the Home is today’s: no Learn next, minutes, meaning or Add it', async () => {
    serveWhole('english_saheeh');
    const phone = await account(ALL_38, true);
    const app = await openHome(phone);
    expect(app.app.user?.path).toBe('beginner');
    expectTodaysHome(app);
    expect(text(app, 'today-title')).toMatch(/^Starts at /);
    // Today's ayah is the one quiet line, as everyone else's (it had the English under it on a beginner's Home).
    await app.until(() => has(app, 'home-ayah-reference'), 'today’s ayah');
    expect(text(app, 'home-ayah-reference')).not.toMatch(/Saheeh International/);
    // The account still started on the path: Settings keeps its switch, off, and says the path is done (BEGIN-11).
    await revisionSettings(app);
    expect(learnSurahs(app)).toEqual({
      shown: true,
      on: false,
      line: 'You’ve learned every surah on the path. Turned on, Home also shows how long today takes, and the meaning of today’s ayah when it’s on this phone.',
    });
    // Nothing was written: the switch is the path's own.
    expect((await getServerDoc(`users/${app.uid}`))?.beginnerHome).toBeUndefined();
    await app.close();
  });

  it('[BEGIN-10] [BEGIN-8] learning the path’s last surah: Learned says Home now shows just the revision and where to change it; Done is today’s Home', async () => {
    // Every surah on the path but An-Naba, whose first 30 ayahs are on page 582.
    const phone = await account([1, ...pagesRange(583, 604)], true);
    const app = await openHome(phone);
    quranText(app);
    await app.until(() => text(app, 'learn-next-name') === 'An-Naba', 'Learn next on An-Naba');
    expect(text(app, 'learn-next-learned')).toBe('37 of 38 learned');
    const before = await untouched(app);
    await tap(app, 'learn-next-cta');
    await app.until(() => has(app, 'learn-arabic'), 'An-Naba’s first ayah');
    await tap(app, 'learn-recite');
    await app.until(() => has(app, 'learn-learned'), 'Learned');
    await app.untilSynced();
    expect(text(app, 'learn-learned-path')).toBe('38 of 38 learned');
    expect(has(app, 'learn-learned-next')).toBe(false);
    expect(text(app, 'learn-learned-all')).toBe(
      'That’s every surah on the path. Home now shows just your revision. To change that, turn on “Learn new surahs” in Settings → Revision.',
    );
    // Learned as ever: An-Naba memorized and logged on today.
    expect(app.app.pages.find((p) => p.pageNumber === 582)?.status).toBe('memorized');
    expect((await untouched(app)).log).toEqual([...before.log, DAY]);

    await tap(app, 'learn-done');
    await app.until(() => route(app)?.name === 'Dashboard', 'Home');
    await new Home(app).ready();
    expectTodaysHome(app);
    await landed(app, 'switched');
    await app.close();
  });

  it('[BEGIN-10] switched, Home stays today’s: unmemorizing a surah doesn’t bring the beginner’s Home back, nor does memorizing it again, offline too', async () => {
    // Majd, Nov 29 2026, of all 38 done and one unmarked: "stay on normal home."
    const phone = await account([1, ...pagesRange(583, 604)], true);
    const app = await openHome(phone);
    await app.until(() => text(app, 'learn-next-name') === 'An-Naba', 'Learn next on An-Naba');
    // The last of the 38, from the memorized editor (every route saves what is memorized through updatePages).
    await setMemorized(app, 582, true);
    await app.until(() => !has(app, 'learn-next'), 'today’s Home');
    expectTodaysHome(app);
    await landed(app, 'switched');
    await app.untilSynced();
    const before = await untouched(app);

    await setMemorized(app, 582, false);
    expectTodaysHome(app);
    await revisionSettings(app);
    expect(learnSurahs(app)).toEqual({ shown: true, on: false, line: 'Home suggests the next short surah to learn, with each ayah’s meaning.' });
    await backHome(app);
    await setMemorized(app, 582, true);
    expectTodaysHome(app);
    await app.untilSynced();
    expect(await untouched(app)).toEqual(before);
    await app.close();

    // The same without a connection, on another account: finished and one unmarked before anything is sent.
    const other = await account([1, ...pagesRange(583, 604)], true);
    const away = await openHome(other);
    await away.until(() => has(away, 'learn-next'), 'Learn next');
    await other.goOffline();
    await setMemorized(away, 582, true);
    await setMemorized(away, 582, false);
    expectTodaysHome(away);
    await other.goOnline();
    await away.untilSynced();
    await landed(away, 'switched');
    await away.close();
    const again = await openHome(other);
    expectTodaysHome(again);
    await again.close();
  });

  it('[BEGIN-10] an account already there (all 38 known before the switch was kept) stays there when a surah is unmarked', async () => {
    const phone = await account(ALL_38, true);
    const app = await openHome(phone);
    expectTodaysHome(app);
    await setMemorized(app, 604, false);
    expectTodaysHome(app);
    await landed(app, 'switched');
    await app.close();
  });

  it('[BEGIN-10] [BEGIN-1] the beginner’s answer with Al-Baqarah known: setup goes straight to today’s Home, Settings says why, and only they bring a beginner’s Home back', async () => {
    // Majd, Nov 29 2026, of someone with far more memorized but not all 38: "switch to normal home."
    serveWhole('english_saheeh');
    const { phone, app: setup } = await setUp({ beginner: [1, 114], also: ['surah-2-check'] });
    expect(setup.app.user?.path).toBe('beginner');
    await setup.close();
    setNow(`${DAY} 10:00`);
    const app = await phone.open(devHome);
    // From Home's first draw: no beginner's Home is shown before today's.
    let shown = false;
    await app.until(() => {
      shown ||= ['learn-next', 'beginner-add', 'beginner-mark', 'home-ayah-translation'].some((id) => has(app, id));
      return has(app, 'today-detail');
    }, 'Home');
    await new Home(app).ready();
    expect(shown).toBe(false);
    expectTodaysHome(app);
    expect(has(app, 'learn-learned')).toBe(false);
    await revisionSettings(app);
    expect(learnSurahs(app)).toEqual({
      shown: true,
      on: false,
      line: 'You already know as much as all the short surahs together. Turned on, Home suggests the next one to learn, with each ayah’s meaning.',
    });
    await backHome(app);
    // Less of it than the amount now (Al-Baqarah's first 20 pages, of 24): Home stays today's.
    await setMemorized(app, pagesRange(22, 49), false);
    expectTodaysHome(app);
    await landed(app, 'switched');
    // Their own choice: a beginner's Home, and it stays with all of Al-Baqarah again.
    await revisionSettings(app);
    expect(learnSurahs(app)).toMatchObject({ on: false, line: 'Home suggests the next short surah to learn, with each ayah’s meaning.' });
    expect(await flipLearnSurahs(app, true, undefined, 'on')).toEqual([]);
    await backHome(app);
    await app.until(() => text(app, 'learn-next-name') === 'Al-Falaq', 'Learn next on Al-Falaq');
    await setMemorized(app, pagesRange(22, 49), true);
    await app.idle(200);
    expect(text(app, 'learn-next-name')).toBe('Al-Falaq');
    await app.untilSynced();
    await landed(app, 'on');
    await app.close();
  });

  it('[BEGIN-10] it is what’s outside the path that counts: 23 pages and the path learned to its last stay, the 24th outside ends it at once', async () => {
    // 23 pages of Al-Baqarah and 37 of the 38 surahs (45 pages in all): still a beginner's Home.
    const phone = await account([1, ...pagesRange(2, 24), ...pagesRange(583, 604)], true);
    const app = await openHome(phone);
    await app.until(() => text(app, 'learn-next-name') === 'An-Naba', 'Learn next on An-Naba');
    expect(text(app, 'learn-next-learned')).toBe('37 of 38 learned');
    const before = await untouched(app);
    // The 24th page outside it: today's Home, the plan, the log and the streak as they were.
    await setMemorized(app, 25, true);
    await app.until(() => !has(app, 'learn-next'), 'today’s Home');
    expectTodaysHome(app);
    await landed(app, 'switched');
    const after = await untouched(app);
    expect({ ...after, pages: after.pages.filter(([n]) => n !== 25) }).toEqual(before);
    // And that page off again: it stays.
    await setMemorized(app, 25, false);
    expectTodaysHome(app);
    await app.close();
  });

  it('[BEGIN-11] Learn new surahs is only for accounts that started on the beginner path', async () => {
    const phone = await account(pagesRange(582, 604), false);
    const app = await openHome(phone);
    await revisionSettings(app);
    expect(learnSurahs(app)).toEqual({ shown: false, on: null, line: null });
    // Nor is anything of it ever written to their account, all 38 memorized and some unmarked again.
    await setMemorized(app, 1, true);
    await setMemorized(app, 604, false);
    await app.untilSynced();
    const doc = await getServerDoc(`users/${app.uid}`);
    expect(doc && 'beginnerHome' in doc).toBe(false);
    await app.close();

    // On the beginner path with its switch off (the store app), none either.
    const beginner = await account([1], true);
    mockBeginnerPath = false;
    const off = await openHome(beginner);
    await revisionSettings(off);
    expect(learnSurahs(off).shown).toBe(false);
    await off.close();
  });

  it('[BEGIN-11] off asks first and says what changes, then Home is today’s; on brings the beginner’s Home back; nothing else changes', async () => {
    serveWhole('english_saheeh');
    const phone = await account([1, 604], true);
    const app = await openHome(phone);
    await app.until(() => has(app, 'learn-next'), 'Learn next');
    expect(has(app, 'beginner-add')).toBe(true);
    const today = app.mods.require<typeof import('../../../src/lib/homeAyah')>('src/lib/homeAyah').ayahForDay(DAY);
    await keepSaheeh(app, today.sura, today.ayah);
    const before = await untouched(app);

    await revisionSettings(app);
    expect(learnSurahs(app)).toEqual({
      shown: true,
      on: true,
      line: 'Home suggests the next short surah to learn, with each ayah’s meaning.',
    });
    expect(app.screen.getByTestId('learn-surahs-switch').props.accessibilityLabel).toBe('Learn new surahs');

    // Off asks first; Cancel keeps it on and writes nothing.
    const kept = await flipLearnSurahs(app, false, 'Cancel', null);
    expect(kept).toEqual([
      {
        title: 'Turn off “Learn new surahs”?',
        message: 'Home will show just your revision. Your surahs, plan and history stay as they are. You can turn it back on here, in Settings → Revision.',
        buttons: ['Cancel', 'Turn off'],
      },
    ]);
    expect(learnSurahs(app).on).toBe(true);
    expect((await getServerDoc(`users/${app.uid}`))?.beginnerHome).toBeUndefined();

    // Turn off: off, and still there to turn back on.
    await flipLearnSurahs(app, false, 'Turn off', 'off');
    expect(learnSurahs(app)).toMatchObject({ shown: true, on: false });
    await backHome(app);
    expectTodaysHome(app);
    expect(text(app, 'today-title')).toBe('Starts at Al-Fatihah');
    expect(await untouched(app)).toEqual(before);

    // On again: no question, and the beginner's Home is back. It hadn't switched by itself, so it's given back to the path
    // (null) and still goes at the last surah (BEGIN-10).
    await revisionSettings(app);
    expect(await flipLearnSurahs(app, true, undefined, null)).toEqual([]);
    expect(learnSurahs(app).on).toBe(true);
    expect((await getServerDoc(`users/${app.uid}`))?.beginnerHome).toBeNull();
    await backHome(app);
    await app.until(() => has(app, 'learn-next'), 'Learn next back');
    expect(text(app, 'beginner-add')).toBe('Learned another surah? Add it');
    expect(text(app, 'today-detail')).toMatch(/about \d+ min/);
    await app.until(() => has(app, 'home-ayah-translation'), 'its English back under today’s ayah');
    expect(await untouched(app)).toEqual(before);

    // The next launch reads it from the account.
    await app.close();
    const again = await openHome(phone);
    await again.until(() => has(again, 'learn-next'), 'Learn next after a relaunch');
    await again.close();
  });

  it('[BEGIN-11] turned on once the path is done, the beginner’s Home stays (no Learn next: nothing left on the path)', async () => {
    const phone = await account(ALL_38, true);
    const app = await openHome(phone);
    expectTodaysHome(app);
    const before = await untouched(app);
    await revisionSettings(app);
    expect(await flipLearnSurahs(app, true, undefined, 'on')).toEqual([]);
    await backHome(app);
    await app.until(() => has(app, 'beginner-add'), 'the beginner’s Home');
    expect(has(app, 'learn-next')).toBe(false);
    expect(await untouched(app)).toEqual(before);
    // And off again: today's.
    await revisionSettings(app);
    await flipLearnSurahs(app, false, 'Turn off', 'switched');
    await backHome(app);
    expectTodaysHome(app);
    await app.close();
  });

  it('[BEGIN-11] [BEGIN-10] their own choice wins: turned back on after it switched, with a surah unmarked since, it never goes by itself again', async () => {
    const phone = await account([1, ...pagesRange(583, 604)], true);
    const app = await openHome(phone);
    await setMemorized(app, 582, true);
    await app.untilSynced();
    await landed(app, 'switched');
    // One unmarked: the path isn't done any more, and Home stays today's. They turn it on from there.
    await setMemorized(app, 582, false);
    await revisionSettings(app);
    expect(learnSurahs(app).on).toBe(false);
    expect(await flipLearnSurahs(app, true, undefined, 'on')).toEqual([]);
    await backHome(app);
    await app.until(() => text(app, 'learn-next-name') === 'An-Naba', 'Learn next on An-Naba');
    // All 38 again, through Learn: Home stays theirs, and Learned doesn't say it changed.
    quranText(app);
    await tap(app, 'learn-next-cta');
    await app.until(() => has(app, 'learn-arabic'), 'An-Naba’s first ayah');
    await tap(app, 'learn-recite');
    await app.until(() => has(app, 'learn-learned-all'), 'Learned');
    expect(text(app, 'learn-learned-all')).toBe('That’s every surah on the path. Keep revising them.');
    await tap(app, 'learn-done');
    await app.until(() => has(app, 'beginner-add'), 'the beginner’s Home');
    await app.untilSynced();
    await landed(app, 'on');
    // Off and on again: still theirs.
    await setMemorized(app, 582, false);
    await revisionSettings(app);
    await flipLearnSurahs(app, false, 'Turn off', 'switched');
    await flipLearnSurahs(app, true, undefined, 'on');
    await backHome(app);
    await setMemorized(app, 582, true);
    await app.until(() => !has(app, 'learn-next'), 'nothing left on the path');
    expect(has(app, 'beginner-add')).toBe(true);
    await app.close();
  });

  it('[BEGIN-10] turned off and on before it ever switched, it still switches once at the path’s last surah', async () => {
    const phone = await account([1, ...pagesRange(583, 604)], true);
    const app = await openHome(phone);
    await revisionSettings(app);
    await flipLearnSurahs(app, false, 'Turn off', 'off');
    await flipLearnSurahs(app, true, undefined, null);
    await backHome(app);
    await app.until(() => has(app, 'learn-next'), 'Learn next');
    await setMemorized(app, 582, true);
    await app.until(() => !has(app, 'learn-next'), 'today’s Home');
    expectTodaysHome(app);
    await landed(app, 'switched');
    await app.close();
  });

  it('[BEGIN-10] turned off in Settings, finishing the path and unmarking some of it changes nothing of their choice', async () => {
    const phone = await account([1, ...pagesRange(583, 604)], true);
    const app = await openHome(phone);
    await revisionSettings(app);
    await flipLearnSurahs(app, false, 'Turn off', 'off');
    await backHome(app);
    await setMemorized(app, 582, true);
    await setMemorized(app, 582, false);
    expectTodaysHome(app);
    await app.untilSynced();
    await landed(app, 'off');
    await app.close();
  });
});
