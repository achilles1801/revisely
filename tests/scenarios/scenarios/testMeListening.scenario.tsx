// Test me says it is starting and listening, as any take does (BEHAVIOUR.md RECITE-8, Revisely Dev). Its bar used to say
// the test's length ("1 page") from the tap, where "Starting…" and "Listening…" go: with the page hidden but for its
// verse, nothing told the reciter the microphone was on or that they hadn't been found yet. The real reader, opened from
// Home, against the emulators; the checker is a stand-in at its socket (lib/reciteLive/socket), the outermost edge of an
// outside service.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setServerDoc } from '../harness/serverDocs';
import { Home, readerStack } from '../harness/screens';
import { OpenApp, Phone } from '../harness/phone';
import type { LiveEvent } from '../../../src/lib/reciteLive/contract';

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

const say = (app: OpenApp, e: LiveEvent) => app.act(async () => mockChecker.onEvent?.(e));
const hidden = { includeHiddenElements: true };
const nav = (app: OpenApp) => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current;
const status = (app: OpenApp) => app.screen.queryByTestId('recite-status', hidden)?.props.children as string | undefined;

it('[RECITE-8] Test me says “Starting…” and “Listening…” until the reciter is found, then its length where no word shows', async () => {
  setZone(ZONES.kolkata);
  setNow('2026-12-09 20:00');
  const phone = new Phone();
  const setup = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  await markPreviewTester(setup.uid);
  await setup.until(() => setup.app.user?.previewTester === true, 'the account to be a tester');
  // Test me is Premium: as Revisely Dev's Get Premium gives it (written by the server, never the app).
  await setServerDoc(`entitlements/${setup.uid}`, { premium: { source: 'dev', grantedAt: Date.now(), until: null } });
  await setup.close();

  setNow('2026-12-09 21:00');
  const app = await phone.open(readerStack);
  const fixture = app.mods.require('src/lib/recite/__fixtures__/quranWords');
  app.mods.require('src/lib/recite/quranWords').setQuranWordsForTests(fixture.wordsData());
  app.mods.require('expo-audio').getRecordingPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: false });
  app.mods.require('src/lib/reciteCheck/settings').setReciteCheckSettings(setup.uid, { noticeSeen: true, amberExplained: true });
  const { fireEvent } = app.mods.rtl;
  const words = fixture.quranWords();
  const home = new Home(app);
  await home.ready();
  await app.act(async () => nav(app).navigate('QuranReader', { pageNumber: 2 }));
  // A tap on the page brings up its controls.
  await app.until(() => app.screen.queryByLabelText('The page') != null, 'the page');
  await app.act(async () => {
    fireEvent.press(app.screen.getByLabelText('The page'));
  });

  // The mic held: Test me, then Start on its sheet.
  await app.until(() => app.screen.queryByTestId('recite-mic') != null, 'the mic');
  await app.act(async () => {
    fireEvent(app.screen.getByTestId('recite-mic'), 'longPress');
  });
  await app.until(() => app.screen.queryByTestId('recite-mode-test', hidden) != null, 'the mic’s menu');
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('recite-mode-test', hidden));
  });
  await app.until(() => app.screen.queryByTestId('test-me-start', hidden) != null, 'Test me’s sheet');
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('test-me-start', hidden));
  });
  await app.until(() => mockChecker.start != null, 'the test’s take to start');
  // A test: its progress line under the header, the page hidden but for its verse.
  await app.until(() => app.screen.queryByTestId('test-progress', hidden) != null, 'the test’s progress line');

  // The checker not ready yet: starting, as any take.
  await app.until(() => status(app) != null, 'the bar');
  expect(status(app)).toBe('Starting…');
  // Ready: listening, until the reciter is found.
  await say(app, { type: 'ready', take: 't1', protocol: 6 });
  await app.until(() => status(app) === 'Listening…', 'Listening…');

  // Found where they carried on after the verse shown: the test's length where no word shows yet.
  const [s, a] = mockChecker.start!.startBy as [number, number];
  const next = words.verseFirstWord(s, a);
  await say(app, { type: 'locked', w: next, s, a });
  await app.until(() => status(app) === '1 page', 'the test’s length');

  // Said: the words have the place.
  await say(app, { type: 'at', w: next + 2 });
  await say(app, { type: 'said', upTo: next + 1 } as LiveEvent);
  await app.until(() => status(app) == null, 'the words in the bar');
  await app.close();
});
