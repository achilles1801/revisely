// A mistake on Android is felt and never heard (BEHAVIOUR.md RECITE-15; Dec 30 2026): the loudspeaker plays the sound louder
// in the microphone than the voice, and in kept takes with it mixed in the checker marked words that were said as skipped.
// An iPhone, whose earpiece barely reaches the microphone, plays it as before. The real session screen, opened from Home,
// against the emulators; the microphone, the player and the vibrator are stand-ins that write down when each was asked, and
// the checker is a stand-in at its socket.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setServerDoc } from '../harness/serverDocs';
import { Home, homeStack } from '../harness/screens';
import { OpenApp, Phone } from '../harness/phone';
import type { LiveEvent, Mark } from '../../../src/lib/reciteLive/contract';

const mockLog: string[] = [];
jest.mock('../../../src/lib/recite/micSource', () => ({
  ...jest.requireActual('../../../src/lib/recite/micSource'),
  isMicStreamAvailable: () => true,
  startMicStream: jest.fn(async () => {
    return { stop: jest.fn(async () => undefined) };
  }),
}));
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

jest.mock('expo-haptics', () => ({
  ...jest.requireActual('expo-haptics'),
  notificationAsync: jest.fn(async () => void mockLog.push('felt')),
  performAndroidHapticsAsync: jest.fn(async (kind: string) => void mockLog.push(kind === 'reject' ? 'felt' : `felt ${kind}`)),
}));
jest.mock('../../../assets/audio/mistake-word.wav', () => 'red');
jest.mock('../../../assets/audio/mistake-slip.wav', () => 'amber');

const say = (app: OpenApp, e: LiveEvent) => app.act(async () => mockChecker.onEvent?.(e));

afterEach(() => jest.restoreAllMocks());

it.each([
  ['android', ['felt']],
  ['ios', ['red sound', 'felt']],
] as const)('[RECITE-15] a mistake during a take on %s: %j', async (os, expected) => {
  setZone(ZONES.kolkata);
  setNow('2026-12-29 20:00');
  const phone = new Phone();
  const setup = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  await markPreviewTester(setup.uid);
  await setup.until(() => setup.app.user?.previewTester === true, 'the account to be a tester');
  await setServerDoc(`entitlements/${setup.uid}`, { premium: { source: 'dev', grantedAt: Date.now(), until: null } });
  await setup.close();

  setNow('2026-12-29 21:00');
  const app = await phone.open(homeStack);
  const fixture = app.mods.require('src/lib/recite/__fixtures__/quranWords');
  app.mods.require('src/lib/recite/quranWords').setQuranWordsForTests(fixture.wordsData());
  const audio = app.mods.require('expo-audio');
  audio.getRecordingPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: false });
  audio.createAudioPlayer.mockImplementation((file: unknown) => ({
    seekTo: async () => undefined,
    play: () => mockLog.push(`${file} sound`),
    pause: () => undefined,
    remove: () => undefined,
    addListener: () => ({ remove: () => undefined }),
  }));
  app.mods.require('src/lib/reciteCheck/settings').setReciteCheckSettings(setup.uid, { noticeSeen: true, amberExplained: true });
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  const { fireEvent } = app.mods.rtl;
  await session.tapPage();
  await app.until(() => app.screen.queryByTestId('recite-mic-badge-check') != null, 'the mic to mark mistakes');
  mockChecker.start = undefined;
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('recite-mic'));
  });
  await app.until(() => mockChecker.start != null, 'the take to start');
  const first = fixture.quranWords().verseFirstWord(1, 1);
  await say(app, { type: 'ready', take: 't1', protocol: 6 });
  await say(app, { type: 'locked', w: first, s: 1, a: 1 });
  await say(app, { type: 'at', w: first + 4 });

  jest.replaceProperty(app.mods.require('react-native').Platform, 'OS', os);
  mockLog.splice(0);
  const wrong: Mark = { id: 'w', w: first + 1, ayah: [1, 1], kind: 'word', sure: 'clear', heard: 'ٱللَّهُ', heardExact: true };
  await say(app, { type: 'mark', mark: wrong });
  await app.until(() => mockLog.includes('felt'), 'the mistake to be felt');
  await app.idle(100);
  expect([...mockLog].sort()).toEqual([...expected].sort());
  expect(app.screen.getAllByTestId('live-highlight-word', { includeHiddenElements: true }).length).toBe(1);
  await app.close();
});
