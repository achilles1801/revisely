// A take and the first answer about Premium (BEHAVIOUR.md RECITE-38). On an account's first time on a phone nothing is kept, and the
// answer comes from the server a moment after the session opens. A tap on the mic before it started a take with no marks and said
// nothing. Found in CI (Nov 30 2026): the store app's two scenarios with marks failed by about 200 ms, in #1183's and #1187's runs.
// The real session screen, opened from Home, against the emulators; the answer's arrival is the test's to say. The checker is a
// stand-in at its socket, as in reciteCorrected.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setServerDoc } from '../harness/serverDocs';
import { Home, homeStack } from '../harness/screens';
import { OpenApp, Phone } from '../harness/phone';

let mockDev = true;
jest.mock('../../../src/lib/variant', () => ({ ...jest.requireActual('../../../src/lib/variant'), isDevVariant: () => mockDev }));
// Home, as in the store app, doesn't ask about Premium: the session is the first to.
jest.mock('../../../src/lib/release/accountDesign', () => ({ ...jest.requireActual('../../../src/lib/release/accountDesign'), accountDesignEnabled: () => false }));
jest.mock('../../../src/lib/recite/micSource', () => ({
  ...jest.requireActual('../../../src/lib/recite/micSource'),
  isMicStreamAvailable: () => true,
  startMicStream: jest.fn(async () => ({ stop: jest.fn(async () => undefined) })),
}));
jest.mock('../../../src/lib/reciteCheck/service', () => ({ ...jest.requireActual('../../../src/lib/reciteCheck/service'), warmUpReciteCheck: jest.fn() }));
const mockChecker: { start?: Record<string, unknown>; onEvent?: (e: unknown) => void } = {};
jest.mock('../../../src/lib/reciteLive/socket', () => ({
  ...jest.requireActual('../../../src/lib/reciteLive/socket'),
  socketFeed: () => (start: Record<string, unknown>, handlers: { onEvent: (e: unknown) => void }) => {
    mockChecker.start = start;
    mockChecker.onEvent = handlers.onEvent;
    return { sendAudio: () => undefined, send: () => undefined, close: () => undefined, audioClip: () => new Int16Array(0) };
  },
}));
/** Premium's answers are held until the test lets them through. */
const mockPremium: { held: boolean; waiting: (() => void)[] } = { held: true, waiting: [] };
jest.mock('firebase/firestore', () => {
  const real = jest.requireActual('firebase/firestore');
  return {
    ...real,
    onSnapshot: (ref: { path?: string }, next: (snap: unknown) => void, ...rest: unknown[]) =>
      String(ref?.path ?? '').startsWith('entitlements/')
        ? real.onSnapshot(ref, (snap: unknown) => (mockPremium.held ? void mockPremium.waiting.push(() => next(snap)) : next(snap)), ...rest)
        : real.onSnapshot(ref, next, ...rest),
  };
});
const answer = (app: OpenApp) =>
  app.act(async () => {
    mockPremium.held = false;
    mockPremium.waiting.splice(0).forEach((go) => go());
  });

const WAIT_MS = 3000;
const has = (app: OpenApp, id: string) => app.screen.queryByTestId(id, { includeHiddenElements: true }) != null;

beforeEach(() => {
  delete mockChecker.start;
  mockPremium.held = true;
  mockPremium.waiting = [];
  mockDev = true;
});

/** A session on an account's first time on this phone, the mic in its controls, Premium's answer still to come. */
async function atTheMic(opts: { premium?: boolean; kept?: boolean; marks?: boolean } = {}) {
  setZone(ZONES.kolkata);
  setNow('2026-11-27 20:00');
  const phone = new Phone();
  const setup = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  await markPreviewTester(setup.uid);
  await setup.until(() => setup.app.user?.previewTester === true, 'the account to be a tester');
  const grant = { source: 'dev', grantedAt: Date.now(), until: null };
  if (opts.premium !== false) await setServerDoc(`entitlements/${setup.uid}`, { premium: grant });
  if (opts.kept) {
    const mod = setup.mods.require('@react-native-async-storage/async-storage');
    const storage = mod.default ?? mod;
    await storage.setItem(`@revisely_premium:v1:${setup.uid}`, JSON.stringify({ grant, early: false, where: null }));
  }
  await setup.close();

  setNow('2026-11-27 21:00');
  const app = await phone.open(homeStack);
  const fixture = app.mods.require('src/lib/recite/__fixtures__/quranWords');
  app.mods.require('src/lib/recite/quranWords').setQuranWordsForTests(fixture.wordsData());
  app.mods.require('expo-audio').getRecordingPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: false });
  app.mods.require('src/lib/reciteCheck/settings').setReciteCheckSettings(setup.uid, { noticeSeen: true, ...(opts.marks === false ? { markMistakes: false } : {}) });
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  await session.tapPage();
  await app.until(() => has(app, 'recite-mic'), 'the mic in the controls');
  const { fireEvent } = app.mods.rtl;
  const tap = () =>
    app.act(async () => {
      fireEvent.press(app.screen.getByTestId('recite-mic', { includeHiddenElements: true }));
    });
  const starting = () => app.screen.getByTestId('recite-mic', { includeHiddenElements: true }).props.accessibilityState?.disabled === true;
  return { app, session, tap, starting };
}

it('[RECITE-38] a tap before the answer waits for it, and the take is marked', async () => {
  const { app, tap, starting } = await atTheMic();
  await tap();
  await app.idle(800);
  // Nothing has started, and the mic says it is starting.
  expect(mockChecker.start).toBeUndefined();
  expect(starting()).toBe(true);
  // Another tap meanwhile changes nothing.
  await tap();
  expect(mockChecker.start).toBeUndefined();

  await answer(app);
  await app.until(() => mockChecker.start != null, 'the take to start');
  expect(mockChecker.start).toMatchObject({ follow: false, namesAfter: true });
  expect(has(app, 'recite-note')).toBe(false);
  await app.close();
});

it('[RECITE-38] an account with no Premium: the answer says so, and it is Recite, with nothing to say', async () => {
  const { app, tap } = await atTheMic({ premium: false });
  await tap();
  await app.idle(300);
  expect(mockChecker.start).toBeUndefined();
  await answer(app);
  await app.until(() => mockChecker.start != null, 'the take to start');
  expect(mockChecker.start).toMatchObject({ follow: true });
  expect(has(app, 'recite-note')).toBe(false);
  await app.close();
});

it('[RECITE-38] no answer in three seconds: a take all the same, and its bar says it has no marks, for a moment', async () => {
  const { app, tap } = await atTheMic();
  await tap();
  const from = performance.now();
  await app.until(() => mockChecker.start != null, 'the take to start', 10_000);
  expect(performance.now() - from).toBeGreaterThanOrEqual(WAIT_MS - 100);
  expect(mockChecker.start).toMatchObject({ follow: true });
  await app.act(async () => mockChecker.onEvent?.({ type: 'ready', take: 't1', protocol: 10 }));
  await app.until(() => has(app, 'recite-note'), 'the bar to say so');
  expect(app.screen.getByText('No marks: couldn’t check Premium', { includeHiddenElements: true })).toBeTruthy();
  await app.until(() => !has(app, 'recite-note'), 'the note to go', 10_000);
  await app.close();
});

it('[RECITE-38] the answer kept on the phone: no wait, whatever the server does', async () => {
  const { app, tap } = await atTheMic({ kept: true });
  await app.until(() => has(app, 'recite-mic-badge-check'), 'the mic to mark mistakes');
  const from = performance.now();
  await tap();
  await app.until(() => mockChecker.start != null, 'the take to start');
  expect(performance.now() - from).toBeLessThan(WAIT_MS / 2);
  expect(mockChecker.start).toMatchObject({ follow: false });
  await app.close();
});

it('[RECITE-38] [RECITE-32] Mark mistakes turned off: Premium changes nothing, so there is nothing to wait for', async () => {
  const { app, tap } = await atTheMic({ marks: false });
  await tap();
  await app.until(() => mockChecker.start != null, 'the take to start', WAIT_MS / 2);
  expect(mockChecker.start).toMatchObject({ follow: true });
  await app.close();
});

it('[RECITE-38] left before the answer: nothing starts behind Home', async () => {
  const { app, session, tap } = await atTheMic();
  await tap();
  await session.back();
  await answer(app);
  await app.idle(WAIT_MS + 500);
  expect(mockChecker.start).toBeUndefined();
  await app.close();
});

it('[RECITE-38] another screen opened over the session before the answer: nothing starts behind it, nor on coming back', async () => {
  const { app, tap, starting } = await atTheMic();
  const nav = app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
  await tap();
  expect(starting()).toBe(true);
  const session = nav.current.getCurrentRoute().name;
  await app.act(async () => nav.current.navigate('Settings'));
  await app.until(() => nav.current.getCurrentRoute().name === 'Settings', 'Settings');
  await answer(app);
  await app.idle(WAIT_MS + 500);
  expect(mockChecker.start).toBeUndefined();
  await app.act(async () => nav.current.goBack());
  await app.until(() => nav.current.getCurrentRoute().name === session, 'the session again');
  await app.idle(300);
  expect(mockChecker.start).toBeUndefined();
  expect(starting()).toBe(false);
  await app.close();
});

it('[RECITE-38] the store app waits too, as 1.0.5 ships it: a tap before the answer starts nothing until it comes, and the take is marked', async () => {
  mockDev = false;
  const { app, tap, starting } = await atTheMic();
  await tap();
  await app.idle(800);
  expect(mockChecker.start).toBeUndefined();
  expect(starting()).toBe(true);
  await answer(app);
  await app.until(() => mockChecker.start != null, 'the take to start');
  expect(mockChecker.start).toMatchObject({ follow: false });
  expect(has(app, 'recite-note')).toBe(false);
  await app.close();
});
