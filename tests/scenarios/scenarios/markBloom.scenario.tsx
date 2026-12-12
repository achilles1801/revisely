// A new mistake blooms once where it lands (BEHAVIOUR.md RECITE-42, Revisely Dev): a mark comes about 3 s after its word,
// a few words behind the reciter, and its sound sent the eye hunting for a still wash. The real session screen, opened
// from Home, against the emulators; the checker is a stand-in at its socket (lib/reciteLive/socket), the outermost edge of
// an outside service.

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
const count = (app: OpenApp, id: string) => app.screen.queryAllByTestId(id, { includeHiddenElements: true }).length;

it('[RECITE-42] a new mistake blooms once where it lands; never sent again, never Not clear, never on a word still hidden', async () => {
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

  // A wrong word, a few words behind the reciter: it blooms, its wash under it as always, and the bloom goes.
  const wrong: Mark = { id: 'w', w: first + 1, ayah: [1, 1], kind: 'word', sure: 'clear', heard: 'ٱللَّهُ', heardExact: true };
  await say(app, { type: 'mark', mark: wrong });
  await app.until(() => count(app, 'mark-bloom-word') === 1, 'the bloom');
  expect(count(app, 'live-highlight-word')).toBe(1);
  // Its glow fades with it: the view that fades carries none, the wash and its glow are inside it (Majd's Dev take, Dec 11
  // 2026: on his iPhone a glow on the fading view itself stayed on a hidden page, a black pill in an amber ring).
  const { StyleSheet } = app.mods.require('react-native');
  const bloom = app.screen.getAllByTestId('mark-bloom-word', { includeHiddenElements: true })[0];
  expect(StyleSheet.flatten(bloom.props.style).boxShadow).toBeUndefined();
  expect(StyleSheet.flatten(bloom.findByProps({ testID: 'mark-bloom-word-wash' }).props.style).boxShadow).toBeTruthy();
  await app.until(() => count(app, 'mark-bloom-word') === 0, 'the bloom to go');
  expect(count(app, 'live-highlight-word')).toBe(1);

  // Sent again (a resume): no second bloom. Not clear: none.
  await say(app, { type: 'mark', mark: wrong });
  await say(app, { type: 'mark', mark: { id: 'u', w: first + 2, ayah: [1, 1], kind: 'harakat', sure: 'likely', slip: { expected: 'ِ', heard: 'ُ' } } });
  await app.idle(100);
  expect(count(app, 'mark-bloom-word') + count(app, 'mark-bloom-slip')).toBe(0);

  // The page hidden: a mark on a word still hidden doesn't bloom (it would give its place away).
  await app.act(async () => {
    fireEvent.press(app.screen.getAllByLabelText('Hide the page')[0]);
  });
  await say(app, { type: 'mark', mark: { id: 'ahead', w: first + 20, ayah: [1, 5], kind: 'word', sure: 'clear', heard: 'ٱللَّهُ', heardExact: true } });
  await app.idle(100);
  expect(count(app, 'mark-bloom-word')).toBe(0);
  await app.close();
});
