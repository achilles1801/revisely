// A mistake marked on a page not on screen (BEHAVIOUR.md RECITE-43, Revisely Dev). Marks come about 3 s after their word
// and the page turns at its last ayah (RECITE-30), so a slip in a page's last words is marked on the page just left: the
// bar says so, and a tap opens the mark's card there, the page staying where the reciter is. The real session screen,
// opened from Home, against the emulators; the checker is a stand-in at its socket (lib/reciteLive/socket), the outermost
// edge of an outside service.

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
const note = (app: OpenApp) => app.screen.queryByTestId('recite-note', { includeHiddenElements: true });

it('[RECITE-43] a mistake marked after its page has turned says so in the bar, and a tap opens it without turning back', async () => {
  setZone(ZONES.kolkata);
  setNow('2026-12-09 20:00');
  const phone = new Phone();
  const setup = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  await markPreviewTester(setup.uid);
  await setup.until(() => setup.app.user?.previewTester === true, 'the account to be a tester');
  // It has Mark mistakes: Premium, as Revisely Dev's Get Premium gives it (written by the server, never the app).
  await setServerDoc(`entitlements/${setup.uid}`, { premium: { source: 'dev', grantedAt: Date.now(), until: null } });
  await setup.close();

  setNow('2026-12-09 21:00');
  const app = await phone.open(homeStack);
  const fixture = app.mods.require('src/lib/recite/__fixtures__/quranWords');
  app.mods.require('src/lib/recite/quranWords').setQuranWordsForTests(fixture.wordsData());
  app.mods.require('expo-audio').getRecordingPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: false });
  // The AI notice was agreed to, and amber explained, before: the bar's line is this rule's alone.
  app.mods.require('src/lib/reciteCheck/settings').setReciteCheckSettings(setup.uid, { noticeSeen: true, amberExplained: true });
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  expect(session.pages()).toEqual([1, 2, 3, 4, 5]);
  const { fireEvent } = app.mods.rtl;
  const words = fixture.quranWords();

  await session.tapPage();
  await app.until(() => app.screen.queryByTestId('recite-mic-badge-check') != null, 'the mic to mark mistakes');
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('recite-mic'));
  });
  await app.until(() => mockChecker.start != null, 'the take to start');
  await say(app, { type: 'ready', take: 't1', protocol: 6 });
  await say(app, { type: 'locked', w: words.verseFirstWord(1, 1), s: 1, a: 1 });

  // A mark on page 1 while page 1 shows: the page shows it, the bar says nothing more.
  const last1 = words.pageRange(1)[1] - 1;
  const red = (id: string, w: number): Mark => ({ id, w, ayah: [1, 7], kind: 'word', sure: 'clear', heard: 'ٱللَّهُ', heardExact: true });
  await say(app, { type: 'at', w: last1 - 3 });
  await say(app, { type: 'mark', mark: red('early', last1 - 5) });
  await app.idle(50);
  expect(note(app)).toBeNull();

  // The page's last ayah said: page 2 shows (RECITE-30). Then, about 3 s on, the mark on its last words comes.
  await say(app, { type: 'at', w: last1 });
  await say(app, { type: 'said', upTo: last1 });
  await app.until(() => session.current() === 2, 'the take to turn to page 2');
  await say(app, { type: 'at', w: words.pageRange(2)[0] + 1 });
  await say(app, { type: 'mark', mark: red('late', last1 - 1) });
  await app.until(() => note(app) != null, 'the bar to say so');
  expect(note(app)?.props.accessibilityLabel).toBe('1 mistake on page 1');
  expect(note(app)?.props.accessibilityHint).toBe('Shows the mistake');

  // Another on page 1 counts with it; Not clear and a mark on the page shown change nothing.
  await say(app, { type: 'mark', mark: red('late2', last1) });
  await say(app, { type: 'mark', mark: { id: 'unclear', w: last1 - 2, ayah: [1, 7], kind: 'harakat', sure: 'likely', slip: { expected: 'َ', heard: 'ُ' } } });
  await say(app, { type: 'mark', mark: red('here', words.pageRange(2)[0]) });
  await app.until(() => note(app)?.props.accessibilityLabel === '2 mistakes on page 1', 'two on page 1');

  // Not a mistake on one of them: the count follows.
  await app.act(async () => {
    fireEvent.press(note(app)!);
  });
  await app.until(() => app.screen.queryByTestId('mark-card-dismiss', { includeHiddenElements: true }) != null, 'the mark’s card');
  // The page stays where the reciter is: never turned back, so the checker never looks for them on page 1 (RECITE-1).
  expect(session.current()).toBe(2);
  // The tap put the line away; the card is the mark's.
  expect(note(app)).toBeNull();
  await app.close();
});
