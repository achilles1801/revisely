// A take's start and stop, felt and heard (BEHAVIOUR.md RECITE-53, Revisely Dev; a user report, Dec 30 2026: "when you
// click the recite button for mistake detection your phone should have a lil tactile press", "add sounds for starting and
// stopping"). The order is the rule: the vibration before the microphone opens (iOS mutes it after), the start sound only
// once it is on and nobody is reciting yet, the stop sound only once it is off. The real session screen, opened from Home,
// against the emulators; the microphone, the player and the vibrator are stand-ins that write down when each was asked, and
// the checker is a stand-in at its socket.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setServerDoc } from '../harness/serverDocs';
import { Home, homeStack } from '../harness/screens';
import { OpenApp, Phone } from '../harness/phone';
import type { LiveEvent } from '../../../src/lib/reciteLive/contract';

const mockLog: string[] = [];
const mockMic: { hear?: (pcm: Int16Array) => void } = {};
jest.mock('../../../src/lib/recite/micSource', () => ({
  ...jest.requireActual('../../../src/lib/recite/micSource'),
  isMicStreamAvailable: () => true,
  startMicStream: jest.fn(async (handlers: { onAudio: (pcm: Int16Array) => void }) => {
    mockLog.push('mic on');
    mockMic.hear = handlers.onAudio;
    return { stop: jest.fn(async () => void mockLog.push('mic off')) };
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

jest.mock('expo-haptics', () => ({ ...jest.requireActual('expo-haptics'), impactAsync: jest.fn(async () => void mockLog.push('felt')) }));
// Which sound a player was made for.
jest.mock('../../../assets/audio/take-start.wav', () => 'start');
jest.mock('../../../assets/audio/take-stop.wav', () => 'stop');

const say = (app: OpenApp, e: LiveEvent) => app.act(async () => mockChecker.onEvent?.(e));
/** A tenth of a second from the microphone: a quiet room, or a voice. */
const hear = (app: OpenApp, voice = false) =>
  app.act(async () => mockMic.hear?.(Int16Array.from({ length: 1600 }, (_, i) => (voice ? 4000 : 60) * Math.sin(i * 0.3))));
/** What happened since the last look, in order. */
const since = () => mockLog.splice(0);

it('[RECITE-53] the mic is felt before it listens and heard once it does; Pause, Resume and Stop too; no start sound over a voice; no sound at all with “Sounds while you recite” off', async () => {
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
  app.mods.require('src/lib/release/tapsAndSounds').setTapsForTests('takeCues', true);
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
  const settings = app.mods.require('src/lib/reciteCheck/settings');
  settings.setReciteCheckSettings(setup.uid, { noticeSeen: true, amberExplained: true });
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  const { fireEvent } = app.mods.rtl;
  const press = (id: string) =>
    app.act(async () => {
      fireEvent.press(app.screen.getByTestId(id));
    });
  const first = fixture.quranWords().verseFirstWord(1, 1);
  const begin = async () => {
    mockChecker.start = undefined;
    await press('recite-mic');
    await app.until(() => mockChecker.start != null, 'the take to start');
    await say(app, { type: 'ready', take: 't1', protocol: 6 });
    await say(app, { type: 'locked', w: first, s: 1, a: 1 });
    await say(app, { type: 'at', w: first + 4 });
  };

  await session.tapPage();
  await app.until(() => app.screen.queryByTestId('recite-mic-badge-check') != null, 'the mic to mark mistakes');
  since();
  await begin();
  // Nothing until the microphone has given something: a quiet room, so the start sound has something to say.
  expect(mockLog).toEqual(['felt', 'mic on']);
  await hear(app);
  await hear(app);
  await app.until(() => mockLog.includes('start sound'), 'the start sound');
  expect(since()).toEqual(['felt', 'mic on', 'start sound']);

  // Pause: the take stays open, its microphone off. Resume: the same again.
  await press('recite-pause');
  await app.until(() => mockLog.includes('stop sound'), 'the pause to be heard');
  expect(since()).toEqual(['mic off', 'felt', 'stop sound']);
  await press('recite-resume');
  await app.until(() => mockLog.includes('mic on'), 'the microphone on again');
  await hear(app);
  await app.until(() => mockLog.includes('start sound'), 'the resume to be heard');
  expect(since()).toEqual(['felt', 'mic on', 'start sound']);

  // Reciting already as the microphone comes on: no start sound over their first word, then or later.
  await press('recite-pause');
  await app.until(() => mockLog.includes('stop sound'), 'the pause to be heard');
  since();
  await press('recite-resume');
  await app.until(() => mockLog.includes('mic on'), 'the microphone on again');
  await hear(app, true);
  await hear(app);
  await app.idle(100);
  expect(since()).toEqual(['felt', 'mic on']);

  // "Sounds while you recite" off: still felt, and no sound at all.
  await app.act(async () => settings.setReciteCheckSettings(setup.uid, { mistakeSound: false }));
  await press('recite-pause');
  await app.until(() => mockLog.includes('felt'), 'the pause to be felt');
  await press('recite-resume');
  await app.until(() => mockLog.includes('mic on'), 'the microphone on again');
  await hear(app);
  await app.idle(100);
  expect(since()).toEqual(['mic off', 'felt', 'felt', 'mic on']);
  await app.act(async () => settings.setReciteCheckSettings(setup.uid, { mistakeSound: true }));

  await press('recite-stop');
  await app.until(() => mockLog.includes('stop sound'), 'the stop to be heard');
  expect(since()).toEqual(['mic off', 'felt', 'stop sound']);
  await say(app, { type: 'done', result: { v: 2, take: 't1', from: first, to: first + 4, secs: 9, marks: [], score: null } as never });
  await app.idle(100);
  expect(since()).toEqual([]);
  await app.close();
});
