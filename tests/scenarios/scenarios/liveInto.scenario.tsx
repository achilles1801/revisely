// Where the reciter went, said as it happens (BEHAVIOUR.md RECITE-45, Revisely Dev): a live mark that carries `into` (a
// jump into a similar ayah) names it in the bar at once, where before only the summary did, after Stop. The real session
// screen, opened from Home, against the emulators; the checker is a stand-in at its socket (lib/reciteLive/socket), the
// outermost edge of an outside service.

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

it('[RECITE-45] [RECITE-49] a jump into a similar ayah is named in the bar as it comes, its place first; a tap opens its mark, the page staying', async () => {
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
  app.mods.require('src/lib/reciteCheck/settings').setReciteCheckSettings(setup.uid, { noticeSeen: true, amberExplained: true });
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  const { fireEvent } = app.mods.rtl;
  const words = fixture.quranWords();
  const { plainText } = app.mods.require<typeof import('../../../src/lib/passages')>('src/lib/passages');

  await session.tapPage();
  await app.until(() => app.screen.queryByTestId('recite-mic-badge-check') != null, 'the mic to mark mistakes');
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('recite-mic'));
  });
  await app.until(() => mockChecker.start != null, 'the take to start');
  const first = words.verseFirstWord(1, 1);
  await say(app, { type: 'ready', take: 't1', protocol: 6 });
  await say(app, { type: 'locked', w: first, s: 1, a: 1 });
  await say(app, { type: 'at', w: first + 6 });

  // A wrong word with no `into`: the bar's line says nothing.
  await say(app, { type: 'mark', mark: { id: 'plain', w: first + 2, ayah: [1, 2], kind: 'word', sure: 'clear', heard: 'ٱللَّهُ', heardExact: true } });
  await app.idle(50);
  expect(note(app)).toBeNull();

  // After «ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَـٰلَمِينَ» they went on as Al-An'am 6:46 goes on: the mark names it, and the bar says so at once.
  const jump: Mark = {
    id: 'jump',
    w: words.verseFirstWord(1, 3),
    ayah: [1, 3],
    kind: 'word',
    detail: 'replaced',
    sure: 'clear',
    heard: 'قُلْ أَرَءَيْتُمْ',
    heardExact: true,
    into: { w: words.verseFirstWord(6, 46), ayah: [6, 46] },
  };
  await say(app, { type: 'mark', mark: jump });
  await app.until(() => note(app) != null, 'the bar to name where they went');
  expect(plainText(note(app)!.props.accessibilityLabel)).toMatch(/^You continued with .+, ayah 46, a similar ayah$/);
  // The place first: the bar may have room for little else (RECITE-49).
  expect(plainText(app.mods.rtl.within(note(app)!).getByText(/a similar ayah/).props.children)).toMatch(/^.+ 6:46, a similar ayah$/);

  // A tap opens the mark's card; the page stays where the reciter is, and the line goes.
  await app.act(async () => {
    fireEvent.press(note(app)!);
  });
  await app.until(() => app.screen.queryByTestId('mark-card-dismiss', { includeHiddenElements: true }) != null, 'the mark’s card');
  expect(session.current()).toBe(1);
  expect(note(app)).toBeNull();
  // Sent again (a resume): never said again.
  await say(app, { type: 'mark', mark: jump });
  await app.idle(100);
  expect(note(app)).toBeNull();

  // Another, whose words read the same in other ayat as far as was heard («وَمَا بَيْنَهُمَا فِي سِتَّةِ أَيَّامٍ»): naming
  // one alone would be a guess, so the bar says any of them could be it.
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('mark-card-dismiss', { includeHiddenElements: true }));
  });
  await app.until(() => app.screen.queryByTestId('mark-card-dismiss', { includeHiddenElements: true }) == null, 'the card to close');
  const family: Mark = {
    ...jump,
    id: 'family',
    w: words.verseFirstWord(1, 5),
    ayah: [1, 5],
    heard: 'وَمَا بَيْنَهُمَا',
    into: { w: words.verseFirstWord(25, 59) + 5, ayah: [25, 59], also: [[32, 4], [50, 38]] },
  };
  await say(app, { type: 'mark', mark: family });
  await app.until(() => note(app) != null, 'the bar to name where they went');
  expect(plainText(app.mods.rtl.within(note(app)!).getByText(/like it/).props.children)).toMatch(/^.+ 25:59 or 2 others like it$/);
  expect(plainText(note(app)!.props.accessibilityLabel)).toMatch(/^You continued with .+, ayah 59, a similar ayah, and 2 others$/);
  await app.close();
});
