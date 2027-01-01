// The mistake sound on Android is for the reciter, not the checker (BEHAVIOUR.md RECITE-15; Dec 31 2026): its
// loudspeaker is in the microphone far over the voice, and words said under it were marked as skipped. The app takes the
// sound out of the microphone's audio before the checker has it. The real session screen, opened from Home, against the
// emulators; the microphone, the player and the vibrator are stand-ins, and the checker is a stand-in at its socket that
// keeps what it's given.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setServerDoc } from '../harness/serverDocs';
import { Home, homeStack } from '../harness/screens';
import { OpenApp, Phone } from '../harness/phone';
import type { LiveEvent, Mark } from '../../../src/lib/reciteLive/contract';

const mockLog: string[] = [];
const mockMic: { hear?: (pcm: Int16Array) => void } = {};
/** What the checker was given. */
const mockHeard: number[] = [];
jest.mock('../../../src/lib/recite/micSource', () => ({
  ...jest.requireActual('../../../src/lib/recite/micSource'),
  isMicStreamAvailable: () => true,
  startMicStream: jest.fn(async (handlers: { onAudio: (pcm: Int16Array) => void }) => {
    mockMic.hear = handlers.onAudio;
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
    return { sendAudio: (pcm: Int16Array) => void mockHeard.push(...pcm), send: () => undefined, close: () => undefined, audioClip: () => new Int16Array(0) };
  },
}));

jest.mock('expo-haptics', () => ({
  ...jest.requireActual('expo-haptics'),
  notificationAsync: jest.fn(async () => void mockLog.push('felt')),
  performAndroidHapticsAsync: jest.fn(async (kind: string) => void mockLog.push(kind === 'reject' ? 'felt' : `felt ${kind}`)),
}));
jest.mock('../../../assets/audio/mistake-word.wav', () => 'red');
jest.mock('../../../assets/audio/mistake-slip.wav', () => 'amber');
jest.mock('../../../assets/audio/mistake-word-full.wav', () => 'fuller red');
jest.mock('../../../assets/audio/mistake-slip-full.wav', () => 'fuller amber');
jest.mock('../../../assets/audio/take-start.wav', () => 'start');
jest.mock('../../../assets/audio/take-stop.wav', () => 'stop');

const say = (app: OpenApp, e: LiveEvent) => app.act(async () => mockChecker.onEvent?.(e));

/** Someone reciting: a buzz with its overtones. */
const voiceAt = (i: number) => {
  let v = 0;
  for (let h = 1; h <= 30; h++) v += Math.sin((2 * Math.PI * 140 * h * i) / 16000 + h * h) / h;
  return 400 * v;
};
/** Red's two notes, each rising over 5 ms as the app's own do, as Android's loudspeaker puts them in the microphone, `i`
 * samples in: far over the voice. */
const bellAt = (i: number) => {
  const note = (hz: number, from: number, s: number) => (i < from ? 0 : 9000 * Math.min(1, (i - from) / 80) * Math.exp((from - i) / 16000 / s) * Math.sin((2 * Math.PI * hz * (i - from)) / 16000));
  return i < 0 || i > 5440 ? 0 : note(1568, 0, 0.06) + note(1175, 1760, 0.09);
};
const loud = (x: number[]) => 10 * Math.log10(x.reduce((n, v) => n + v * v, 0) / x.length + 1e-9);

afterEach(() => {
  jest.restoreAllMocks();
  mockHeard.length = 0;
});

it.each(['android', 'ios'] as const)('[RECITE-15] a mistake’s sound on %s: heard by the reciter, and not over the voice by the checker', async (os) => {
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
  jest.replaceProperty(app.mods.require('react-native').Platform, 'OS', os);
  mockChecker.start = undefined;
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('recite-mic'));
  });
  await app.until(() => mockChecker.start != null, 'the take to start');
  const first = fixture.quranWords().verseFirstWord(1, 1);
  await say(app, { type: 'ready', take: 't1', protocol: 6 });
  await say(app, { type: 'locked', w: first, s: 1, a: 1 });
  await say(app, { type: 'at', w: first + 4 });

  mockLog.splice(0);
  const given: number[] = [];
  const clean: number[] = [];
  /** `tenths` of a second of the microphone, the bell from sample `bell` on. */
  const recite = (tenths: number, bell = Infinity) =>
    app.act(async () => {
      for (let n = 0; n < tenths; n++) {
        const from = clean.length;
        const pcm = Int16Array.from({ length: 1600 }, (_, i) => Math.max(-32768, Math.min(32767, Math.round(voiceAt(from + i) + bellAt(from + i - bell)))));
        for (let i = 0; i < 1600; i++) clean.push(Math.round(voiceAt(from + i)));
        given.push(...pcm);
        mockMic.hear?.(pcm);
      }
    });
  await recite(10);
  // This voice is softer than one that holds the start sound back (RECITE-53), so an iPhone plays it. Android has none.
  if (os === 'ios') await app.until(() => mockLog.length > 0, 'the start sound');
  expect(mockLog.splice(0)).toEqual(os === 'ios' ? ['start sound'] : []);
  const wrong: Mark = { id: 'w', w: first + 1, ayah: [1, 1], kind: 'word', sure: 'clear', heard: 'ٱللَّهُ', heardExact: true };
  await say(app, { type: 'mark', mark: wrong });
  await app.until(() => mockLog.includes('felt'), 'the mistake to be felt');
  // The sound they asked for plays on every phone, the fuller one from an iPhone's earpiece.
  expect([...mockLog].sort()).toEqual(['felt', os === 'ios' ? 'fuller red sound' : 'red sound']);
  // Android's loudspeaker is in the microphone 0.2 s later; an iPhone's earpiece hardly is.
  const at = clean.length + 3200;
  await recite(9, os === 'android' ? at : Infinity);
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('recite-stop'));
  });
  // Stopped while the filter still works: not a sample is lost.
  expect(mockHeard.length).toBe(given.length);
  if (os === 'ios') expect(mockHeard).toEqual(given);
  else {
    const under = (x: number[]) => loud(x.slice(at, at + 5440).map((v, i) => v - clean[at + i])) - loud(clean.slice(at, at + 5440));
    expect(under(given)).toBeGreaterThan(6);
    expect(under(mockHeard)).toBeLessThan(-10);
    expect(mockHeard.slice(0, 16000)).toEqual(given.slice(0, 16000));
  }
  await app.close();
});
