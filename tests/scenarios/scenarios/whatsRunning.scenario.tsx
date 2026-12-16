// What's running is never a guess (BEHAVIOUR.md RECITE-52; Majd, Dec 10 2026: "if i go rn to dev and start a take idk if my
// fixes r in or not"): a take's first seconds say where it runs and how many fixes are on, and a tap lists them. The real
// session screen, opened from Home, in Revisely Dev, against the emulators; the checker is a stand-in at its socket.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setServerDoc } from '../harness/serverDocs';
import { Home, homeStack } from '../harness/screens';
import { OpenApp, Phone } from '../harness/phone';
import type { LiveEvent } from '../../../src/lib/reciteLive/contract';

// Revisely Dev: what's running is a tester's line (RECITE-52); the store app never shows it (QuranReaderRecite.test).
jest.mock('../../../src/lib/variant', () => ({ ...jest.requireActual('../../../src/lib/variant'), isDevVariant: () => true }));
jest.mock('../../../src/lib/recite/micSource', () => ({
  ...jest.requireActual('../../../src/lib/recite/micSource'),
  isMicStreamAvailable: () => true,
  startMicStream: jest.fn(async () => ({ stop: jest.fn(async () => undefined) })),
}));
// The checker sleeps on Cloud Run; nothing here reaches it.
jest.mock('../../../src/lib/reciteCheck/service', () => ({ ...jest.requireActual('../../../src/lib/reciteCheck/service'), warmUpReciteCheck: jest.fn() }));
const mockChecker: { start?: Record<string, unknown>; onEvent?: (e: LiveEvent) => void } = {};
jest.mock('../../../src/lib/reciteLive/socket', () => ({
  ...jest.requireActual('../../../src/lib/reciteLive/socket'),
  socketFeed: () => (start: Record<string, unknown>, handlers: { onEvent: (e: LiveEvent) => void }) => {
    mockChecker.start = start;
    mockChecker.onEvent = handlers.onEvent;
    return { sendAudio: () => undefined, send: () => undefined, close: () => undefined, audioClip: () => new Int16Array(0) };
  },
}));

const hidden = { includeHiddenElements: true };
const say = (app: OpenApp, e: LiveEvent) => app.act(async () => mockChecker.onEvent?.(e));
const shows = (app: OpenApp, testID: string) => app.screen.queryAllByTestId(testID, hidden).length > 0;
async function press(app: OpenApp, testID: string): Promise<void> {
  const { fireEvent } = app.mods.rtl;
  await app.until(() => shows(app, testID), testID);
  await app.act(async () => {
    fireEvent.press(app.screen.getAllByTestId(testID, hidden)[0]);
  });
  await app.idle(50);
}

it('[RECITE-52] a take’s first seconds say where it runs and the fixes on; a tap lists each with its day', async () => {
  setZone(ZONES.kolkata);
  setNow('2026-12-10 20:00');
  const phone = new Phone();
  const setup = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  await markPreviewTester(setup.uid);
  await setup.until(() => setup.app.user?.previewTester === true, 'the account to be a tester');
  await setServerDoc(`entitlements/${setup.uid}`, { premium: { source: 'dev', grantedAt: Date.now(), until: null } });
  await setup.close();

  setNow('2026-12-10 21:00');
  const app = await phone.open(homeStack);
  const fixture = app.mods.require('src/lib/recite/__fixtures__/quranWords');
  app.mods.require('src/lib/recite/quranWords').setQuranWordsForTests(fixture.wordsData());
  app.mods.require('expo-audio').getRecordingPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: false });
  app.mods.require('src/lib/reciteCheck/settings').setReciteCheckSettings(setup.uid, { noticeSeen: true, amberExplained: true, wordAtPlace: true });
  const whatsOn = app.mods.require('src/lib/reciteLive/whatsOn');
  whatsOn.setRunningLineForTests(true);
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  const { fireEvent } = app.mods.rtl;

  await session.tapPage();
  await app.until(() => shows(app, 'recite-mic-badge-check'), 'the mic to mark mistakes');
  await press(app, 'recite-mic');
  await app.until(() => mockChecker.start != null, 'the take to start');
  await say(app, { type: 'ready', take: 'r1', protocol: 6 });
  // The app's fixes and the one Testing switch on.
  const count = whatsOn.APP_FIXES.length + 1;
  await app.until(() => app.screen.queryByText(new RegExp(`^Listening.* · ${count} fixes on$`), hidden) != null, 'what’s running, in the bar');
  await app.act(async () => {
    fireEvent.press(app.screen.getAllByTestId('recite-note', hidden)[0]);
  });
  await app.until(() => shows(app, 'recite-note-popup'), 'the list');
  expect(app.screen.getByText(/Your place goes back with you on a hidden page/, hidden)).toBeTruthy();
  expect(app.screen.getByText(/Show each word as you reach it/, hidden)).toBeTruthy();
  await app.close();
});
