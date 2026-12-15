// Memorized pages off Home, in Settings under Revision, edited Settings-style; Activity's Memorization section opens them and
// charts them by month or by day (BEHAVIOUR.md MEM-9, MEM-10; Revisely Dev; Majd, Nov 27 2026: "not on home page but
// available in settings under its own thing (but id put it under the revision tab not above it)").

import type { ReactElement } from 'react';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setServerDoc } from '../harness/serverDocs';
import { Home, flatText } from '../harness/screens';
import { Phone, type Booted, type OpenApp, ramadanIntroSeen, revoMomentSeen } from '../harness/phone';

// The timeline's switch (MEM-14), read by every phone the test opens (each has modules of its own): off but where a test turns it on.
let mockMemorizing = false;
jest.mock('../../../src/lib/release/memorizing', () => ({
  ...jest.requireActual('../../../src/lib/release/memorizing'),
  memorizingEnabled: () => mockMemorizing,
}));
// The version of Memorization's page (MEM-20), Settings › Testing's pick on this phone: Current but where a test picks another.
let mockPage = 'current';
jest.mock('../../../src/lib/release/memorizationPage', () => ({
  ...jest.requireActual('../../../src/lib/release/memorizationPage'),
  memorizationPage: () => mockPage,
  useMemorizationPage: () => mockPage,
}));
// Your surahs (SEAL-9), for a version's Continue: off but where a test turns it on.
let mockSurahSets = false;
jest.mock('../../../src/lib/release/surahSets', () => ({
  ...jest.requireActual('../../../src/lib/release/surahSets'),
  surahSetsEnabled: () => mockSurahSets,
}));
jest.mock('../../../src/lib/release/memorizedInSettings', () => ({
  ...jest.requireActual('../../../src/lib/release/memorizedInSettings'),
  memorizedInSettingsEnabled: () => true,
}));

const MONDAY = '2026-11-02';

/** Home with the real Settings, Memorized pages and Activity's section page behind it, as Revisely Dev. */
function devStack(mods: Booted): ReactElement {
  const { React, require: req } = mods;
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
        h(Stack.Screen, { name: 'Settings', component: req<any>('src/screens/main/SettingsScreen').default }),
        h(Stack.Screen, { name: 'Memorization', component: req<any>('src/screens/main/MemorizationScreen').default }),
        h(Stack.Screen, { name: 'ActivitySection', component: req<any>('src/screens/activity/ActivitySectionScreen').default }),
        ...['ActiveRevision', 'Activity', 'ActivityDay', 'PlanEdit', 'PlanDayEdit', 'ActivityAll', 'Insights', 'QuranReader', 'LastRevised', 'ActivityMonth'].map(
          (name) => h(Stack.Screen, { key: name, name, component: Elsewhere }),
        ),
      ),
    ),
  );
}

const has = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID) != null;
const text = (app: OpenApp, testID: string) => {
  const el = app.screen.queryByTestId(testID);
  return el ? flatText(el).replace(/ /g, ' ') : null;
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

/** "When did you memorize these?" answered with `answer` (the alert's buttons in order are returned). */
function answerWhen(app: OpenApp, answer: string): { asked: string[] | null } {
  const { Alert } = app.mods.require<typeof import('react-native')>('react-native');
  const seen: { asked: string[] | null } = { asked: null };
  (Alert as { alert: unknown }).alert = (title: string, _m?: string, buttons?: { text?: string; onPress?: () => void }[]) => {
    if (title !== 'When did you memorize these?') return;
    seen.asked = (buttons ?? []).map((b) => b.text ?? '');
    buttons?.find((b) => b.text === answer)?.onPress?.();
  };
  return seen;
}

/** The testIDs on screen, in order. */
function order(app: OpenApp, re: RegExp): string[] {
  return app.screen.UNSAFE_root.findAll((n: { props: Record<string, unknown> }) => typeof n.props.testID === 'string' && re.test(n.props.testID as string))
    .map((n: { props: Record<string, unknown> }) => n.props.testID as string)
    .filter((id: string, i: number, all: string[]) => all.indexOf(id) === i);
}

async function account(start = MONDAY): Promise<Phone> {
  setZone(ZONES.chicago);
  setNow(`${start} 08:00`);
  const phone = new Phone();
  // Juz 29 and 30 (43 pages), five pages a day.
  const app = await newAccount(phone, { memorized: pagesRange(562, 604), user: { dailyPageCapacity: 5 } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  await markPreviewTester(uid);
  revoMomentSeen(phone, uid);
  ramadanIntroSeen(phone);
  return phone;
}

it('[MEM-9] Memorized pages are off Home; Settings has them under Revision, edited Settings-style with Save only after a change', async () => {
  const phone = await account();
  setNow(`${MONDAY} 09:00`);
  const app = await phone.open(devStack);
  const home = new Home(app);
  await home.ready();

  // Home: no memorized line, no juz dots.
  expect(has(app, 'today-memorized')).toBe(false);
  expect(has(app, 'today-dots')).toBe(false);

  // Settings: Memorized pages right under Revision, with its count; the Revision page no longer lists it.
  await go(app, (n) => n.navigate('Settings'));
  await app.until(() => has(app, 'settings-memorized-pages'), 'the Memorized pages row');
  const rows = order(app, /^settings-(page-[a-z]+|memorized-pages)$/);
  expect(rows.indexOf('settings-memorized-pages')).toBe(rows.indexOf('settings-page-revision') + 1);
  expect(app.screen.getByTestId('settings-memorized-pages').props.accessibilityLabel).toBe('Memorized pages, 43 pages');
  await tap(app, 'settings-page-revision');
  await app.until(() => app.screen.queryByText('Smart Tracking') != null, 'the Revision page');
  expect(app.screen.queryByText('Memorized pages')).toBeNull();
  await go(app, (n) => n.goBack());

  // Memorized pages: ready to edit (no ✎), how much is memorized, a row per juz; no bar until something changes.
  await tap(app, 'settings-memorized-pages');
  await app.until(() => has(app, 'memorized-pages'), 'Memorized pages');
  expect(text(app, 'memorized-count')).toBe('43 pages');
  expect(text(app, 'memorized-share')).toBe('7.1% of the Quran');
  expect(has(app, 'memorization-edit')).toBe(false);
  expect(has(app, 'memorized-save')).toBe(false);
  expect(text(app, 'memorized-juz-30-value')).toBe('All');
  expect(text(app, 'memorized-juz-29-value')).toBe('All');
  expect(has(app, 'memorized-juz-28-value')).toBe(false);

  // Juz 28 on its own page: Whole juz off; At-Tahrim's circle marks its two pages, each named by its place in the surah.
  await tap(app, 'memorized-juz-28-open');
  await app.until(() => has(app, 'memorized-group-juz-28'), 'Juz 28');
  expect(app.screen.getByTestId('memorized-whole').props.value).toBe(false);
  expect(text(app, 'memorized-page-66-560')).toBe('1');
  expect(text(app, 'memorized-page-66-561')).toBe('2');
  await tap(app, 'memorized-in-juz-surah-66-check');
  await app.until(() => has(app, 'memorized-save'), 'the Save bar');
  expect(text(app, 'memorized-save')).toBe('Save 2 changes');
  expect(text(app, 'memorized-in-juz-surah-66-value')).toBe('All');

  // Back returns to the list, the change kept.
  await tap(app, 'back');
  await app.until(() => has(app, 'memorized-list'), 'the list');
  expect(text(app, 'memorized-juz-28-value')).toBe('2 of 20');
  expect(text(app, 'memorized-count')).toBe('45 pages');

  // Save asks when they were memorized; Today saves them and logs them.
  const when = answerWhen(app, 'Today');
  await tap(app, 'memorized-save');
  await app.until(() => !has(app, 'memorized-save'), 'the save to finish');
  await app.untilSynced();
  expect(when.asked).toEqual(['Today', "Before (don't log)", 'Cancel']);
  const memorized = new Set(app.app.pages.filter((p: { status: string }) => p.status === 'memorized').map((p: { pageNumber: number }) => p.pageNumber));
  expect([memorized.has(560), memorized.has(561), memorized.size]).toEqual([true, true, 45]);
  await app.close();
});

it('[MEM-10] [MEM-12] Activity’s Memorization opens the memorized pages; its chart starts at the first month or day memorized, by month or by day, opening on Day under two months, in an axis of slots', async () => {
  const phone = await account();
  // Two pages memorized on Monday, one on Thursday (Today), so the days run from Monday, the months from November.
  for (const [at, page] of [[`${MONDAY} 09:00`, 561], ['2026-11-05 09:00', 560]] as const) {
    setNow(at);
    const app = await phone.open(devStack);
    await new Home(app).ready();
    await go(app, (n) => n.navigate('Memorization'));
    await app.until(() => has(app, 'memorized-pages'), 'Memorized pages');
    await tap(app, 'memorized-juz-28-open');
    await tap(app, `memorized-page-66-${page}`);
    answerWhen(app, 'Today');
    await tap(app, 'memorized-save');
    await app.until(() => !has(app, 'memorized-save'), 'the save to finish');
    await app.untilSynced();
    await app.close();
  }

  setNow('2026-11-05 10:00');
  const app = await phone.open(devStack);
  await new Home(app).ready();
  await go(app, (n) => n.navigate('ActivitySection', { section: 'memorization' }));
  // Under two months of memorizing, it opens on Day (MEM-12).
  await app.until(() => has(app, 'insights-memorization') && has(app, 'insights-memorization-bars-day'), 'Memorization, by day');
  expect(has(app, 'insights-edit-memorized')).toBe(true);

  // By month: November alone, no empty months before it, in an axis of six slots (MEM-12).
  await tap(app, 'insights-memorization-month');
  await app.until(() => has(app, 'insights-memorization-bars-month'), 'the months');
  expect(order(app, /^insights-memorization-bar-/)).toEqual(['insights-memorization-bar-2026-11']);
  // Six month slots at least (MEM-12): the one month at the right, five empty before it (TapChart's `-slot-empty`).
  expect(app.screen.queryAllByTestId('insights-memorization-bars-month-slot-empty').length).toBe(5);

  // By day: from Monday, the first day memorized, to today.
  await tap(app, 'insights-memorization-day');
  await app.until(() => has(app, 'insights-memorization-bars-day'), 'the days');
  expect(order(app, /^insights-memorization-bar-/)).toEqual(
    ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05'].map((d) => `insights-memorization-bar-${d}`),
  );
  // A day's bar: the figure is that day, and what was memorized then is listed.
  await tap(app, 'insights-memorization-bar-2026-11-02');
  await app.until(() => has(app, 'insights-memorization-items'), 'the day picked');
  expect(text(app, 'insights-memorization-figure')).toMatch(/^1\s*page on 2 November/);
  expect(has(app, 'insights-memorization-item-2026-11-02')).toBe(true);

  // Edit memorized pages opens them.
  await tap(app, 'insights-edit-memorized');
  await app.until(() => has(app, 'memorized-pages'), 'Memorized pages from Activity');
  await app.close();
});

it('[MEM-14] Memorization opens on where they left off and the timeline: the stretches, the break between, and no chart; off, the page is as it was', async () => {
  const phone = await account();
  mockMemorizing = true;
  try {
    // A page on Monday, then nothing until Thursday: a two-day break between two stretches.
    for (const [at, page] of [[`${MONDAY} 09:00`, 561], ['2026-11-05 09:00', 560]] as const) {
      setNow(at);
      const app = await phone.open(devStack);
      await new Home(app).ready();
      await go(app, (n) => n.navigate('Memorization'));
      await app.until(() => has(app, 'memorized-pages'), 'Memorized pages');
      await tap(app, 'memorized-juz-28-open');
      await tap(app, `memorized-page-66-${page}`);
      answerWhen(app, 'Today');
      await tap(app, 'memorized-save');
      await app.until(() => !has(app, 'memorized-save'), 'the save to finish');
      await app.untilSynced();
      await app.close();
    }

    setNow('2026-11-05 10:00');
    const app = await phone.open(devStack);
    await new Home(app).ready();
    await go(app, (n) => n.navigate('ActivitySection', { section: 'memorization' }));
    await app.until(() => has(app, 'memorizing-timeline'), 'the timeline');
    expect(has(app, 'memorizing-pick-up')).toBe(true);
    expect(order(app, /^memorizing-(stretch|break)-/)).toEqual(['memorizing-stretch-2026-11-05', 'memorizing-break-2026-11-03', 'memorizing-stretch-2026-11-02']);
    expect(has(app, 'memorizing-last')).toBe(false); // memorized today
    expect(has(app, 'insights-memorization-bars-day')).toBe(false);
    expect(has(app, 'insights-edit-memorized')).toBe(true);
    await app.close();
  } finally {
    mockMemorizing = false;
  }
});

it('[MEM-20] Memorization, the week bars picked in Revisely Dev’s Settings › Testing: the week bars, a tapped day in one line, a run of weeks with nothing as one page; off, the timeline as before', async () => {
  const phone = await account('2026-10-12');
  mockMemorizing = true;
  try {
    // At-Tahrim's last page on Tuesday 13 October, its first on Thursday 5 November: two weeks with nothing between.
    for (const [at, page] of [['2026-10-13 09:00', 561], ['2026-11-05 09:00', 560]] as const) {
      setNow(at);
      const app = await phone.open(devStack);
      await new Home(app).ready();
      await go(app, (n) => n.navigate('Memorization'));
      await app.until(() => has(app, 'memorized-pages'), 'Memorized pages');
      await tap(app, 'memorized-juz-28-open');
      await tap(app, `memorized-page-66-${page}`);
      answerWhen(app, 'Today');
      await tap(app, 'memorized-save');
      await app.until(() => !has(app, 'memorized-save'), 'the save to finish');
      await app.untilSynced();
      await app.close();
    }

    // Current: the timeline, as before.
    setNow('2026-11-05 10:00');
    const before = await phone.open(devStack);
    await new Home(before).ready();
    await go(before, (n) => n.navigate('ActivitySection', { section: 'memorization' }));
    await before.until(() => has(before, 'memorizing-timeline'), 'the timeline');
    expect(has(before, 'memorization-weeks')).toBe(false);
    await before.close();

    // Picked in Settings › Testing, which only Revisely Dev has (MEM-20).
    mockPage = 'weekBars';
    const app = await phone.open((mods) => {
      mods.require<{ default: { expoConfig: { extra: Record<string, unknown> } } }>('expo-constants').default.expoConfig.extra.variant = 'dev';
      return devStack(mods);
    });
    await new Home(app).ready();
    await go(app, (n) => n.navigate('ActivitySection', { section: 'memorization' }));
    await app.until(() => has(app, 'memorization-weeks'), 'version B');
    expect(has(app, 'memorizing-timeline')).toBe(false);
    expect(text(app, 'weeks-title')).toBe('This week');
    // Before a day is tapped: the week's surah and its days.
    expect(text(app, 'weeks-line-text')).toMatch(/Tahrim · 1 day$/);
    // A day tapped: when, how much and where, in the one line.
    await tap(app, 'weeks-bar-2026-11-05');
    expect(text(app, 'weeks-line-text')).toMatch(/^Today · .+ so far · .*Tahrim/);
    // A day still to come changes nothing.
    await tap(app, 'weeks-bar-2026-11-07');
    expect(text(app, 'weeks-line-text')).toMatch(/^Today · /);
    // A week back: the two weeks with nothing, one page that says so.
    const back = async () => {
      await app.act(async () => {
        app.mods.rtl.fireEvent(app.screen.getByTestId('weeks-title'), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
      });
      await app.idle(50);
    };
    await back();
    await app.until(() => has(app, 'weeks-break-2026-10-18'), 'the break');
    expect(text(app, 'weeks-break-2026-10-18')).toContain('No memorizing');
    expect(text(app, 'weeks-break-2026-10-18')).toContain('2 weeks');
    expect(has(app, 'weeks-line')).toBe(false);
    // And the week before it, with its day.
    await back();
    await app.until(() => text(app, 'weeks-line-text')?.endsWith('1 day') === true, 'the week of 13 October');
    // The foot: the pages in all and ✎.
    expect(text(app, 'weeks-figure')).toMatch(/^45\s*pages/);
    expect(has(app, 'weeks-edit')).toBe(true);
    // The picker in Settings › Testing: Current and each version, the one picked ticked, one not built yet Coming.
    await go(app, (n) => n.navigate('Settings', { page: 'testing' }));
    await app.until(() => has(app, 'settings-memorization-page-weekBars'), 'the picker');
    expect(order(app, /^settings-memorization-page-[A-Za-z]+$/)).toEqual([
      'settings-memorization-page-current',
      'settings-memorization-page-weekBars',
      'settings-memorization-page-surahHero',
      'settings-memorization-page-pageYoureOn',
      'settings-memorization-page-collectSeal',
      'settings-memorization-page-lineScrub',
      'settings-memorization-page-weekBarsPolished',
    ]);
    expect(app.screen.getByTestId('settings-memorization-page-weekBars').props.accessibilityState).toMatchObject({ selected: true, disabled: false });
    expect(app.screen.getByTestId('settings-memorization-page-surahHero').props.accessibilityState).toMatchObject({ selected: false, disabled: false });
    expect(app.screen.getByTestId('settings-memorization-page-weekBarsPolished').props.accessibilityState).toMatchObject({ selected: false, disabled: true });
    expect(text(app, 'settings-memorization-page-weekBarsPolished')).toContain('Coming');
    await app.close();
  } finally {
    mockMemorizing = false;
    mockPage = 'current';
  }
});

it('[MEM-23] Memorization, the line you scrub picked in Settings › Testing: today alone with nothing; each day a stop with its words, a break one stop; a day opens; Continue', async () => {
  const phone = await account('2026-10-12');
  mockMemorizing = true;
  mockPage = 'lineScrub';
  const nav = (app: OpenApp) => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current;
  const words = (app: OpenApp) => [text(app, 'scrub-much'), text(app, 'scrub-rest')];
  const move = async (app: OpenApp, to: 'increment' | 'decrement') => {
    await app.act(async () => {
      app.mods.rtl.fireEvent(app.screen.getByTestId('scrub-stage'), 'accessibilityAction', { nativeEvent: { actionName: to } });
    });
    await app.idle(50);
  };
  try {
    // Nothing memorized by the day yet: the line is today alone.
    setNow('2026-10-12 09:00');
    const first = await phone.open(devStack);
    const uid = first.uid;
    await new Home(first).ready();
    await go(first, (n) => n.navigate('ActivitySection', { section: 'memorization' }));
    await first.until(() => has(first, 'memorization-scrub'), 'the line');
    expect(has(first, 'memorizing-timeline')).toBe(false);
    expect(words(first)).toEqual(['Nothing memorized', 'Today']);
    expect(has(first, 'scrub-today')).toBe(false);
    expect(first.screen.getByTestId('scrub-stage').props.accessibilityActions).toEqual([]);
    await first.close();

    // At-Tahrim's last page on Tuesday 13 October, its first on Thursday 5 November: 22 days with nothing between.
    for (const [at, page] of [['2026-10-13 09:00', 561], ['2026-11-05 09:00', 560]] as const) {
      setNow(at);
      const app = await phone.open(devStack);
      await new Home(app).ready();
      await go(app, (n) => n.navigate('Memorization'));
      await app.until(() => has(app, 'memorized-pages'), 'Memorized pages');
      await tap(app, 'memorized-juz-28-open');
      await tap(app, `memorized-page-66-${page}`);
      answerWhen(app, 'Today');
      await tap(app, 'memorized-save');
      await app.until(() => !has(app, 'memorized-save'), 'the save to finish');
      await app.untilSynced();
      await app.close();
    }

    // Friday 6 November: 13 Oct | 22 days off | 5 Nov | today. It opens on today.
    setNow('2026-11-06 10:00');
    const app = await phone.open(devStack);
    await new Home(app).ready();
    await go(app, (n) => n.navigate('ActivitySection', { section: 'memorization' }));
    await app.until(() => has(app, 'memorization-scrub'), 'the line');
    expect(words(app)).toEqual(['Nothing memorized', 'Today']);
    expect(text(app, 'scrub-gap-2026-10-14')).toBe('22 days off');
    // A stop earlier: yesterday, how much and where. It opens its day.
    await move(app, 'decrement');
    expect(words(app)[0]).toBe('1 page');
    expect(words(app)[1]).toMatch(/^Yesterday · .*Tahrim/);
    await tap(app, 'scrub-detail');
    expect(nav(app).getCurrentRoute()).toMatchObject({ name: 'ActivityDay', params: { date: '2026-11-05' } });
    await go(app, (n) => n.goBack());
    // The break is one stop: how long and when, and it opens nothing.
    await move(app, 'decrement');
    expect(words(app)).toEqual(['No memorizing', '22 days off · 14 Oct – 4 Nov']);
    expect(app.screen.getByTestId('scrub-detail').props.accessibilityState).toMatchObject({ disabled: true });
    // The line's first day; its month is the one lit, and a tap on November goes to its last stop, today.
    await move(app, 'decrement');
    expect(words(app)[1]).toMatch(/^Tue 13 Oct · .*Tahrim/);
    expect(app.screen.getByTestId('scrub-month-2026-10').props.accessibilityState).toMatchObject({ selected: true });
    await tap(app, 'scrub-month-2026-11');
    expect(words(app)).toEqual(['Nothing memorized', 'Today']);
    await move(app, 'decrement');
    await tap(app, 'scrub-today');
    expect(words(app)).toEqual(['Nothing memorized', 'Today']);
    expect(has(app, 'scrub-today')).toBe(false);
    // The foot: the pages in all and ✎.
    expect(text(app, 'weeks-figure')).toMatch(/^45\s*pages/);
    expect(has(app, 'weeks-edit')).toBe(true);
    await app.close();

    // With Your surahs and Al-Isra the one he is memorizing: Home's card first, Continue the memorizing page at its first ayah.
    await setServerDoc(`users/${uid}`, { memorizingPicks: [17], activeSurah: 17, sealsSeen: [] });
    mockSurahSets = true;
    const sets = await phone.open(devStack);
    await new Home(sets).ready();
    await sets.until(() => sets.app.user?.activeSurah === 17, 'Al-Isra chosen');
    await go(sets, (n) => n.navigate('ActivitySection', { section: 'memorization' }));
    await sets.until(() => has(sets, 'memorization-scrub') && has(sets, 'today-active-continue'), 'the line with the card');
    await tap(sets, 'today-active-continue');
    expect(nav(sets).getCurrentRoute()).toMatchObject({ name: 'QuranReader', params: { pageNumber: 282, memorizing: true } });
    await sets.close();
  } finally {
    mockMemorizing = false;
    mockPage = 'current';
    mockSurahSets = false;
  }
});
