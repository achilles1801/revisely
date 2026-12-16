// Today with yesterday's leftovers added to it: Activity's day card counts today as Home's ring does (ACT-32, CARRY-2). Before the
// fix the card counted today's own plan alone: on Majd's Revisely Dev (Tue 15 December 2026) Home said "1 of 10 pages" and
// Activity, at the same moment, "0 of 1 revised" over the page he had just caught up, with an empty ring; today's page, "Revised ·
// Al-Fajr · 0 of 1", the pages he revised only in the line under it ("i revised another page and today's journal didn't update").
//
// The "partial-today" test scenario, loaded on Thursday 5 November 2026 at noon in Chicago (D): Juz 29–30 (562–604), five a day
// from D−5; D−5 to D−2 done; D−1 left at 582–584 of 582–586; today 587–591 with 587 and 588 revised.

import { ActivityDayView, flatText, Home, activityStack } from '../harness/screens';
import { setNow } from '../harness/clock';
import { addDays, scenarioPhone } from '../harness/testScenario';
import type { Booted, OpenApp } from '../harness/phone';

jest.mock('../../../src/lib/release/homeV3', () => ({
  ...jest.requireActual('../../../src/lib/release/homeV3'),
  homeV3Enabled: () => true,
  useHomeV3: () => true,
}));
jest.mock('../../../src/lib/release/homeRing', () => ({
  ...jest.requireActual('../../../src/lib/release/homeRing'),
  homeRingEnabled: () => true,
}));

/** Revisely Dev: Home's ring is the button (HOME-15), and Activity is one tab (ACT-35). */
const devPhone = (mods: Booted) => {
  mods.require<{ default: { expoConfig: { extra: Record<string, unknown> } } }>('expo-constants').default.expoConfig.extra.variant = 'dev';
  mods.require<typeof import('../../../src/lib/release/ringOpens')>('src/lib/release/ringOpens').setRingOpensForTests(true);
  mods.require<{ setActivityOneTabForTests: (on: boolean) => void }>('src/lib/release/activityOneTab').setActivityOneTabForTests(true);
  return activityStack(mods);
};

const shows = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID) != null;
const text = (app: OpenApp, testID: string) => {
  // The ring is one button to VoiceOver ("Today: …"): its figure is drawn inside it, hidden from it.
  const el = app.screen.queryByTestId(testID, { includeHiddenElements: true });
  return el ? flatText(el).replace(/ /g, ' ').replace(/‑/g, '-') : null;
};

/** Home's ring, as "3 of 5": its figure over "of 5 pages". */
function homeSays(app: OpenApp): string | null {
  const n = text(app, 'today-ring-count');
  const of = text(app, 'today-ring-label')?.match(/^of (\d+) pages?$/)?.[1];
  return n && of ? `${n} of ${of}` : null;
}

it('[ACT-32] [CARRY-2] [SESS-7] today with yesterday’s leftovers added: Activity’s card and today’s page count it as Home’s ring does, the page caught up and the pages added included, and still the next day', async () => {
  const { phone, app: loaded, D } = await scenarioPhone('partial-today');
  await loaded.close();
  const app = await phone.open(devPhone);
  const home = new Home(app);
  await home.ready();
  await app.until(() => shows(app, 'today-ring-button'), 'the ring as the button');

  // Today, from the ring: yesterday's two pages (585–586) are offered. Add to today (Keep daily amount: they come first).
  await home.tap('today-ring-button');
  await app.until(() => shows(app, 'today-sheet-carry-over'), 'Today, with yesterday’s leftovers');
  await home.tap('today-sheet-carry-over');
  await app.until(() => (app.app.user?.carryOver?.pages ?? []).length > 0, 'the leftovers added to today');
  await app.untilSynced();
  await app.act(async () => {
    const { Modal } = app.mods.require<any>('react-native');
    app.screen.UNSAFE_getAllByType(Modal).forEach((m: { props: { onDismiss?: () => void } }) => m.props.onDismiss?.());
  });

  // One of them revised (585), credited to yesterday (SESS-7).
  const session = await home.startSession();
  expect(session.pages()).toEqual(expect.arrayContaining([585, 586]));
  while (session.current() !== 585) await session.swipeBack();
  await session.swipe();
  await session.back();
  await app.untilSynced();

  // Home's ring: today's pages with the ones added, and what of them is revised (587 and 588 earlier, 585 now).
  await app.until(() => homeSays(app) != null, 'Home’s ring with its figure', 10_000).catch(() => {
    throw new Error(`Home’s ring: ${JSON.stringify(['today-ring-count', 'today-ring-label', 'today-title', 'today-detail', 'today-cta'].map((id) => text(app, id)))}`);
  });
  const onHome = homeSays(app)!;
  expect(onHome).toBe('3 of 5');

  // Activity, today's card: the same day, the same figure, and its ring started.
  const nav = app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
  await app.act(async () => {
    nav.current.navigate('Activity');
  });
  await app.until(() => shows(app, 'calendar-strip'), 'Activity');
  await app.until(() => text(app, 'preview-ring-figure') != null, 'today’s card');
  await app.until(() => text(app, 'preview-ring-figure') === `${onHome} revised`, `today’s card saying “${onHome} revised”, as Home does`, 10_000).catch(() => {
    throw new Error(`Activity says “${text(app, 'preview-ring-figure')}”, Home “${onHome}”`);
  });

  // Today's page: its Revised block, the same figure (the page caught up is still named for yesterday in the line under it).
  await new ActivityDayView(app).open(D);
  const revisedHeader = () => app.screen.queryAllByLabelText(/^Revised, \d+ of \d+$/)[0]?.props.accessibilityLabel as string | undefined;
  await app.until(() => revisedHeader() === `Revised, ${onHome}`, `today’s page saying “${onHome}”, as Home does`, 10_000).catch(() => {
    throw new Error(`Today’s page says “${revisedHeader()}”, Home “${onHome}”`);
  });
  expect(shows(app, 'activity-credit')).toBe(true);

  // The pages added are kept with the day's session, so the day reads the same once it is over (the carry-over moves on).
  await app.until(() => (app.app.logs.find((l) => l.date === D)?.carriedPages ?? []).length > 0, 'the pages added kept with the day');
  await app.untilSynced();
  await app.close();

  // The next day, at noon: the day before, in the week and on its own page, still says what Home said.
  setNow(`${addDays(D, 1)} 12:00`);
  const next = await phone.open(devPhone);
  await new Home(next).ready();
  const nav2 = next.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
  await next.act(async () => {
    nav2.current.navigate('Activity');
  });
  await next.until(() => shows(next, `calendar-day-${D}`), 'the week, with yesterday');
  await next.act(async () => {
    next.mods.rtl.fireEvent.press(next.screen.getByTestId(`calendar-day-${D}`));
  });
  await next.until(() => text(next, 'preview-ring-figure') === `${onHome} revised`, `yesterday’s card saying “${onHome} revised”`, 10_000).catch(() => {
    throw new Error(`The next day, yesterday’s card says “${text(next, 'preview-ring-figure')}”, Home said “${onHome}”`);
  });
  await new ActivityDayView(next).open(D);
  const header2 = () => next.screen.queryAllByLabelText(/^Revised, \d+ of \d+$/)[0]?.props.accessibilityLabel as string | undefined;
  await next.until(() => header2() === `Revised, ${onHome}`, `yesterday’s page saying “${onHome}”`, 10_000).catch(() => {
    throw new Error(`The next day, yesterday’s page says “${header2()}”, Home said “${onHome}”`);
  });
  await next.close();
});
