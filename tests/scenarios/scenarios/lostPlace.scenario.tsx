// The take has lost the reciter's place (BEHAVIOUR.md RECITE-46, Revisely Dev): once the checker's search (`seek`) has
// been open 3 seconds, the bar says "Finding your place…" and the cursor steps aside until the place is found. The real
// session screen, opened from Home, against the emulators; the checker is a stand-in at its socket
// (lib/reciteLive/socket), the outermost edge of an outside service.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setServerDoc } from '../harness/serverDocs';
import { Home, homeStack } from '../harness/screens';
import { OpenApp, Phone } from '../harness/phone';
import type { LiveEvent, Mark } from '../../../src/lib/reciteLive/contract';

jest.mock('../../../src/lib/variant', () => ({ ...jest.requireActual('../../../src/lib/variant'), isDevVariant: () => true }));
jest.mock('../../../src/lib/recite/micSource', () => ({
  ...jest.requireActual('../../../src/lib/recite/micSource'),
  isMicStreamAvailable: () => true,
  startMicStream: jest.fn(async () => ({ stop: jest.fn(async () => undefined) })),
}));
// The checker sleeps on Cloud Run; nothing here reaches it.
jest.mock('../../../src/lib/reciteCheck/service', () => ({ ...jest.requireActual('../../../src/lib/reciteCheck/service'), warmUpReciteCheck: jest.fn() }));
const mockChecker: { start?: Record<string, unknown>; onEvent?: (e: LiveEvent) => void; sent: Record<string, unknown>[] } = { sent: [] };
jest.mock('../../../src/lib/reciteLive/socket', () => ({
  ...jest.requireActual('../../../src/lib/reciteLive/socket'),
  socketFeed: () => (start: Record<string, unknown>, handlers: { onEvent: (e: LiveEvent) => void }) => {
    mockChecker.start = start;
    mockChecker.onEvent = handlers.onEvent;
    return { sendAudio: () => undefined, send: (f: Record<string, unknown>) => mockChecker.sent.push(f), close: () => undefined, audioClip: () => new Int16Array(0) };
  },
}));

const say = (app: OpenApp, e: LiveEvent) => app.act(async () => mockChecker.onEvent?.(e));
const note = (app: OpenApp) => app.screen.queryByTestId('recite-note', { includeHiddenElements: true });

it('[RECITE-46] a search open 3 s says "Finding your place…" and puts the cursor aside; open 10 s, to turn to their page; a shorter one shows nothing; found, the cursor is back', async () => {
  setZone(ZONES.kolkata);
  setNow('2026-12-09 20:00');
  const phone = new Phone();
  const setup = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  await markPreviewTester(setup.uid);
  await setup.until(() => setup.app.user?.previewTester === true, 'the account to be a tester');
  await setServerDoc(`entitlements/${setup.uid}`, { premium: { source: 'dev', grantedAt: Date.now(), until: null } });
  await setup.close();

  setNow('2026-12-09 21:00');
  const app = await phone.open(homeStack);
  const fixture = app.mods.require('src/lib/recite/__fixtures__/quranWords');
  app.mods.require('src/lib/recite/quranWords').setQuranWordsForTests(fixture.wordsData());
  app.mods.require('expo-audio').getRecordingPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: false });
  app.mods.require('src/lib/reciteCheck/settings').setReciteCheckSettings(setup.uid, { noticeSeen: true, amberExplained: true });
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  const { fireEvent } = app.mods.rtl;
  const words = fixture.quranWords();
  const box = () => app.screen.queryAllByTestId('live-word-box', { includeHiddenElements: true }).length;
  const finding = () => note(app)?.props.accessibilityLabel === 'Finding your place…' || app.screen.queryByText('Finding your place…', { includeHiddenElements: true }) != null;

  await session.tapPage();
  await app.until(() => app.screen.queryByTestId('recite-mic-badge-check') != null, 'the mic to mark mistakes');
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('recite-mic'));
  });
  await app.until(() => mockChecker.start != null, 'the take to start');
  const first = words.verseFirstWord(1, 1);
  await say(app, { type: 'ready', take: 't1', protocol: 6 });
  await say(app, { type: 'locked', w: first, s: 1, a: 1 });
  await say(app, { type: 'at', w: first + 4 });
  await app.until(() => box() === 1, 'the cursor on its word');

  // A short search, closed on its own within a second: nothing shows.
  await say(app, { type: 'seek', on: true, t: 10 });
  await app.idle(800);
  await say(app, { type: 'seek', on: false, t: 10.8 });
  await app.idle(3000);
  expect(finding()).toBe(false);
  expect(box()).toBe(1);

  // Open past 3 s: the bar says so and the cursor steps aside.
  await say(app, { type: 'seek', on: true, t: 20 });
  await app.until(() => finding(), 'Finding your place');
  expect(box()).toBe(0);

  // The place moves on: found again, the line goes and the cursor is back.
  await say(app, { type: 'at', w: first + 6 });
  await app.until(() => !finding() && box() === 1, 'the cursor back where they are');

  // A long search: open 10 s, the line says how to help (a page turned by hand is looked on at once, RECITE-1).
  const turn = 'Finding your place: turn to your page';
  const helping = () => app.screen.queryByText(turn, { includeHiddenElements: true }) != null;
  const opened = performance.now();
  await say(app, { type: 'seek', on: true, t: 40 });
  await app.until(() => finding(), 'Finding your place');
  expect(helping()).toBe(false);
  await app.until(() => helping(), 'how to help', 12_000);
  expect(performance.now() - opened).toBeGreaterThanOrEqual(9_500);
  // VoiceOver reads the whole of it with the bar's time.
  expect(String(app.screen.getByTestId('recite-middle', { includeHiddenElements: true }).props.accessibilityLabel)).toMatch(
    /\. Finding your place\. Turn to the page you’re reciting, and it looks for you there\.$/,
  );
  // They turn to their page: the checker is sent to look for them there.
  mockChecker.sent = [];
  await session.swipe();
  await app.until(() => mockChecker.sent.some((f) => f.type === 'seek'), 'the checker sent to look on that page');
  // Found there: the line goes.
  await say(app, { type: 'locked', w: words.pageRange(2)[0], s: 2, a: 1 });
  await app.until(() => !helping() && !finding(), 'the line gone');
  await app.close();
});
