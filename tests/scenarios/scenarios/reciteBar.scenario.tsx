// The take's bar on a small iPhone (BEHAVIOUR.md, RECITE-34): with the page hidden and a score, an SE had 3 pt for the
// words beside the clock, and a stray dot showed. The real session screen, opened from Home, in Revisely Dev, against the
// emulators. The checker is a stand-in at its socket (lib/reciteLive/socket), and the phone's layout is an SE's widths as
// captured (jest lays nothing out), the outermost edges.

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

const say = (app: OpenApp, e: LiveEvent) => app.act(async () => mockChecker.onEvent?.(e));

it('[RECITE-34] page hidden on an SE: the clock steps aside for the word said last; with the page shown it is back, and on a Pro Max it never goes; after Stop it never lies over the score', async () => {
  setZone(ZONES.kolkata);
  setNow('2026-11-29 20:00');
  const phone = new Phone();
  const setup = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  await markPreviewTester(setup.uid);
  await setup.until(() => setup.app.user?.previewTester === true, 'the account to be a tester');
  await setServerDoc(`entitlements/${setup.uid}`, { premium: { source: 'dev', grantedAt: Date.now(), until: null } });
  await setup.close();

  setNow('2026-11-29 21:00');
  const app = await phone.open(homeStack);
  const fixture = app.mods.require('src/lib/recite/__fixtures__/quranWords');
  app.mods.require('src/lib/recite/quranWords').setQuranWordsForTests(fixture.wordsData());
  app.mods.require('expo-audio').getRecordingPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: false });
  app.mods.require('src/lib/reciteCheck/settings').setReciteCheckSettings(setup.uid, { noticeSeen: true, amberExplained: true });
  const { StyleSheet } = app.mods.require('react-native');
  const { fireEvent } = app.mods.rtl;
  const all = { includeHiddenElements: true };
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  await session.tapPage();
  await app.until(() => app.screen.queryByTestId('recite-mic') != null, 'the mic in the controls');
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('recite-mic', all));
  });
  await app.until(() => mockChecker.start != null, 'the take to start');
  const words = fixture.quranWords();
  const first = words.verseFirstWord(1, 1);
  await say(app, { type: 'ready', take: 't1', protocol: 6 });
  await say(app, { type: 'locked', w: first, s: 1, a: 1 });
  await say(app, { type: 'at', w: first + 3 });
  await say(app, { type: 'said', upTo: first + 3 });
  await app.until(() => app.screen.queryByTestId('recite-words', all) != null, 'the words in the bar');

  const laidOut = (middle: number, time: number) =>
    app.act(async () => {
      const layout = (width: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width, height: 30 } } });
      fireEvent(app.screen.getByTestId('recite-middle', all), 'layout', layout(middle));
      fireEvent(app.screen.getByTestId('recite-clock', all), 'layout', layout(time));
    });
  const clock = () => StyleSheet.flatten(app.screen.getByTestId('recite-clock', all).props.style).display !== 'none';
  const wordsShown = () =>
    ['current', 'said', 'wrong', 'slip'].reduce((n, tone) => n + app.screen.queryAllByTestId(`recite-word-${tone}`, all).length, 0);

  // Shown, on an SE: the clock and the words.
  await laidOut(132, 43.5);
  expect(clock()).toBe(true);
  const both = wordsShown();
  expect(both).toBe(2);
  // Hidden: 3 pt are left beside the clock. It steps aside, and the word said last has its place.
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('recite-eye', all));
  });
  await laidOut(56.5, 43.5);
  expect(clock()).toBe(false);
  expect(wordsShown()).toBe(1);
  expect(app.screen.getByTestId('recite-middle', all).props.accessibilityLabel).toMatch(/^\d+:\d\d/);
  // Shown again: the clock is back.
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('recite-eye', all));
  });
  await laidOut(132, 0);
  expect(clock()).toBe(true);
  expect(wordsShown()).toBe(2);
  // A Pro Max, hidden: nothing changes.
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('recite-eye', all));
  });
  await laidOut(122, 43);
  expect(clock()).toBe(true);

  // Stop, on an SE with the page hidden: the result has the room, the clock doesn't lie over the score.
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('recite-stop', all));
  });
  await say(app, { type: 'done', result: { v: 2, take: 't1', from: first, to: first + 7, secs: 20, marks: [], score: null, start: first } });
  await app.until(() => app.screen.queryByTestId('recite-result', all) != null, 'the result in the bar');
  await laidOut(104.5, 43.5);
  await app.act(async () => {
    fireEvent(app.screen.getByTestId('recite-measure', all), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 125, height: 18 } } });
  });
  expect(clock()).toBe(false);
  expect(StyleSheet.flatten(app.screen.getByTestId('recite-result', all).props.style)).toMatchObject({ flexShrink: 1 });
  // A Pro Max has room for both.
  await laidOut(170, 31);
  expect(clock()).toBe(true);
  await app.close();
});
