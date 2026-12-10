// With the page hidden, the following ink goes back with the reciter (BEHAVIOUR.md RECITE-20; Majd, Dec 9 2026, on build 34:
// "it doesn't even follow me if I go back at all. It only follows me if I continue reciting forward"). It stayed on the
// furthest word shown, since `said` never moves back, until they passed it again. The real session screen, opened from
// Home, against the emulators; the checker is a stand-in at its socket.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setServerDoc } from '../harness/serverDocs';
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

/** Where the following ink is drawn (its box's left edge on the page), or null when none is. */
const inkAt = (app: OpenApp): number | null => {
  const ink = app.screen.queryAllByTestId('live-follow-ink', hidden)[0];
  if (!ink) return null;
  const st = (Array.isArray(ink.props.style) ? Object.assign({}, ...ink.props.style.flat(3).filter(Boolean)) : ink.props.style) as Record<string, number>;
  return st.left;
};

it('[RECITE-20] with the page hidden, going back to a word already shown, the following ink goes back with the reciter', async () => {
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
  const words = fixture.quranWords();
  const first = words.verseFirstWord(1, 1);

  await session.tapPage();
  await app.until(() => shows(app, 'recite-mic-badge-check'), 'the mic to mark mistakes');
  await press(app, 'recite-mic');
  await app.until(() => mockChecker.start != null, 'the take to start');
  await say(app, { type: 'ready', take: 'b1', protocol: 6 });
  await say(app, { type: 'locked', w: first, s: 1, a: 1 });
  await press(app, 'recite-eye');
  await app.until(() => shows(app, 'hidden-cover'), 'the page hidden');
  // Said up to the fifth word, on the sixth: the ink on the fifth.
  await say(app, { type: 'said', upTo: first + 4 });
  await say(app, { type: 'at', w: first + 5 });
  await app.until(() => inkAt(app) != null, 'the following ink');
  const furthest = inkAt(app);
  const shownBefore = covers(app);
  // They go back to the third word: the ink goes with them; what was shown stays shown.
  await say(app, { type: 'at', w: first + 2 });
  await app.until(() => inkAt(app) !== furthest, 'the ink to go back');
  const back = inkAt(app);
  expect(covers(app)).toEqual(shownBefore);
  // And on from there: the fourth, then past the furthest again.
  await say(app, { type: 'at', w: first + 3 });
  await app.until(() => inkAt(app) !== back, 'the ink to move on');
  const onFourth = inkAt(app);
  // On the seventh, the sixth shows and takes the ink, past where it was before they went back.
  await say(app, { type: 'at', w: first + 6 });
  await app.until(() => ![furthest, back, onFourth].includes(inkAt(app)), 'the ink past where it was');
  expect(inkAt(app)).not.toBeNull();
  await app.close();
});
