// The page turns back only once the reciter's place holds on the page before (BEHAVIOUR.md RECITE-48, Revisely Dev). A
// step back over a page's edge is mostly the checker's own and gone again within a second, so the page used to flick back
// and forward. The real session screen, opened from Home, against the emulators; the checker is a stand-in at its socket
// (lib/reciteLive/socket), the outermost edge of an outside service.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { Home, homeStack } from '../harness/screens';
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

it('[RECITE-48] a step back over a page’s edge leaves the page; held on the page before for 1.5 s, it turns back', async () => {
  setZone(ZONES.kolkata);
  setNow('2026-12-09 20:00');
  const phone = new Phone();
  const setup = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  await markPreviewTester(setup.uid);
  await setup.until(() => setup.app.user?.previewTester === true, 'the account to be a tester');
  await setup.close();

  setNow('2026-12-09 21:00');
  const app = await phone.open(homeStack);
  const fixture = app.mods.require('src/lib/recite/__fixtures__/quranWords');
  app.mods.require('src/lib/recite/quranWords').setQuranWordsForTests(fixture.wordsData());
  app.mods.require('expo-audio').getRecordingPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: false });
  app.mods.require('src/lib/reciteCheck/settings').setReciteCheckSettings(setup.uid, { noticeSeen: true });
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  expect(session.pages()).toEqual([1, 2, 3, 4, 5]);
  const { fireEvent } = app.mods.rtl;
  const words = fixture.quranWords();

  await session.tapPage();
  await app.until(() => app.screen.queryByTestId('recite-mic') != null, 'the mic');
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('recite-mic'));
  });
  await app.until(() => mockChecker.start != null, 'the take to start');
  await say(app, { type: 'ready', take: 't1', protocol: 6 });
  await say(app, { type: 'locked', w: words.verseFirstWord(1, 1), s: 1, a: 1 });

  // Page 1's last ayah said: page 2 shows (RECITE-30), and the reciter begins it.
  const last1 = words.pageRange(1)[1] - 1;
  const first2 = words.pageRange(2)[0];
  await say(app, { type: 'at', w: last1 });
  await say(app, { type: 'said', upTo: last1 });
  await app.until(() => session.current() === 2, 'the take to turn to page 2');
  await say(app, { type: 'at', w: first2 + 1 });

  // The checker's place steps two words back over the edge and comes back within a second: page 2 stays.
  await say(app, { type: 'at', w: last1 - 1 });
  await app.idle(600);
  expect(session.current()).toBe(2);
  await say(app, { type: 'at', w: first2 + 2 });
  await app.idle(1200);
  expect(session.current()).toBe(2);

  // Back on page 1's last word, however long: that word shows page 2 anyway.
  await say(app, { type: 'at', w: last1 });
  await app.idle(1800);
  expect(session.current()).toBe(2);

  // The reciter goes back into page 1's last ayah and stays there: page 1 shows, 1.5 s from the step back.
  const stepped = performance.now();
  await say(app, { type: 'at', w: last1 - 4 });
  await app.idle(700);
  await say(app, { type: 'at', w: last1 - 3 });
  expect(session.current()).toBe(2);
  await app.until(() => session.current() === 1, 'the take to turn back to page 1', 5000);
  expect(performance.now() - stepped).toBeGreaterThanOrEqual(1400);
  // The take's own turn: the checker isn't sent to look for the reciter on page 1 (RECITE-1's page turned by hand).
  expect(mockChecker.sent.filter((f) => f.type === 'seek')).toEqual([]);

  // On to page 2 again: it shows at once, as before.
  await say(app, { type: 'at', w: first2 });
  await app.until(() => session.current() === 2, 'page 2 at once', 1000);
  await app.close();
});
