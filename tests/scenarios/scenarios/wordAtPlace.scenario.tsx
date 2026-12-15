// Settings → Testing → "Show each word as you reach it" (BEHAVIOUR.md RECITE-51; Majd, Dec 9 2026, on build 34: "It should
// like real time always follow what I'm saying on the page"): with the page hidden, the word the take has the reciter on
// shows at once, not once the next word begins (RECITE-6). The real session screen, opened from Home, in Revisely Dev,
// against the emulators; the checker is a stand-in at its socket.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setServerDoc } from '../harness/serverDocs';
import { Home, homeStack } from '../harness/screens';
import { OpenApp, Phone } from '../harness/phone';
import type { LiveEvent } from '../../../src/lib/reciteLive/contract';

// Revisely Dev: Settings › Testing's "Show each word as you reach it" (RECITE-51), Revisely Dev's alone.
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

/** The hidden page's covers, where each is: what of the page is hidden. */
const covers = (app: OpenApp) =>
  JSON.stringify(
    app.screen
      .queryAllByTestId('hidden-cover', hidden)
      .map((c) => {
        const st = (Array.isArray(c.props.style) ? Object.assign({}, ...c.props.style.flat(3).filter(Boolean)) : c.props.style) as Record<string, number>;
        return [st.left, st.top, st.width, st.height];
      })
      .sort(),
  );

it('[RECITE-51] with the switch on, a hidden page shows the word the place is on at once, and the bar names it', async () => {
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
  app.mods.require('src/lib/reciteCheck/settings').setReciteCheckSettings(setup.uid, { noticeSeen: true, amberExplained: true, wordAtPlace: true });
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  const words = fixture.quranWords();
  const first = words.verseFirstWord(1, 1);
  const barSays = () => String(app.screen.getByTestId('recite-middle', hidden).props.accessibilityLabel);

  await session.tapPage();
  await app.until(() => shows(app, 'recite-mic-badge-check'), 'the mic to mark mistakes');
  await press(app, 'recite-mic');
  await app.until(() => mockChecker.start != null, 'the take to start');
  await say(app, { type: 'ready', take: 'p1', protocol: 6 });
  await say(app, { type: 'locked', w: first, s: 1, a: 1 });
  await press(app, 'recite-eye');
  await app.until(() => shows(app, 'hidden-cover'), 'the page hidden');
  await say(app, { type: 'at', w: first + 1 });
  await app.idle(30);
  const before = covers(app);
  // The place reaches the third word: it shows at once (well inside RECITE-6's 0.7 s wait), and the bar names it.
  await say(app, { type: 'at', w: first + 2 });
  await app.idle(30);
  expect(covers(app)).not.toEqual(before);
  expect(barSays()).toContain(words.uthmani(first + 2));
  expect(barSays()).not.toContain(words.uthmani(first + 3));
  // Already shown: the checker deciding it later changes nothing on the page (without the switch it is what shows it).
  const atPlace = covers(app);
  await say(app, { type: 'said', upTo: first + 2 });
  await app.idle(30);
  expect(covers(app)).toEqual(atPlace);
  await app.close();
});
