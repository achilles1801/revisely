// Recite's start and stop, felt and heard (BEHAVIOUR.md RECITE-53): what each moment does, on each platform.
import { Platform } from 'react-native';
import { setTapsForTests } from '../../release/tapsAndSounds';

const mockLog: string[] = [];
jest.mock('../../../design/haptics', () => ({ hapticOf: jest.fn(async (kind: string) => void mockLog.push(`felt:${kind}`)) }));
jest.mock('../../../../assets/audio/take-start.wav', () => 'start');
jest.mock('../../../../assets/audio/take-stop.wav', () => 'stop');
jest.mock('expo-audio', () => ({
  createAudioPlayer: jest.fn((name: string, options: unknown) => {
    mockLog.push(`loaded:${name}`);
    expect(options).toEqual({ keepAudioSessionActive: true });
    return {
      volume: 1,
      seekTo: async () => undefined,
      play() {
        mockLog.push(`heard:${name}`);
      },
    };
  }),
}));

// Read here, once: inside load() the name means that copy's own.
const main = Platform;
const real = Platform.OS;
let os = 'ios';
const on = (next: string) => ((Platform as { OS: string }).OS = os = next);
/** The module anew: its players are made once and kept. */
const load = (): typeof import('../takeCue').takeCue => {
  let cue!: typeof import('../takeCue').takeCue;
  jest.isolateModules(() => {
    // The module asks for the platform when a moment comes, from either copy: both say the same.
    for (const P of [require('react-native').Platform, main]) {
      P.OS = os;
      Object.defineProperty(P, 'isPad', { configurable: true, get: () => pad });
    }
    require('../../release/tapsAndSounds').setTapsForTests('takeCues', switched);
    cue = require('../takeCue').takeCue;
  });
  return cue;
};
let switched = true;
let pad = false;
/** A tenth of a second of the microphone at about `db` dBFS, the voice in its second half only when `late`. */
const heardAt = (db: number, late = false) =>
  Int16Array.from({ length: 1600 }, (_, i) => (late && i < 800 ? 0 : Math.SQRT2 * 32767 * 10 ** (db / 20) * Math.sin(i * 0.3)));
const QUIET = heardAt(-50);
const since = async () => {
  await new Promise((r) => setTimeout(r, 0));
  return mockLog.splice(0);
};

beforeEach(() => {
  mockLog.length = 0;
  switched = true;
  pad = false;
});
afterEach(() => {
  on(real);
  setTapsForTests('takeCues', undefined);
});

describe('[RECITE-53] a take’s start and stop', () => {
  it('iPhone: felt at the tap, heard once it listens; Stop felt and heard only once the microphone is off', async () => {
    on('ios');
    const cue = load();
    cue.tapped(true);
    expect(await since()).toEqual(['felt:impact', 'loaded:start']);
    cue.listening(true);
    // The microphone is on, and nothing has come from it yet.
    expect(await since()).toEqual([]);
    cue.audio(QUIET);
    cue.audio(QUIET);
    expect(await since()).toEqual(['heard:start']);
    // iOS mutes vibration while the microphone is on: nothing yet.
    cue.stopping();
    expect(await since()).toEqual([]);
    cue.stopped(true);
    expect(await since()).toEqual(['felt:impact', 'loaded:stop', 'heard:stop']);
  });

  it('someone reciting already hears no start sound: it would sit on their first word', async () => {
    on('ios');
    const cue = load();
    for (const voice of [heardAt(-20), heardAt(-34), heardAt(-30, true)]) {
      cue.listening(true);
      cue.audio(voice);
      // Nor later in the take.
      cue.audio(QUIET);
      expect(await since()).toEqual([]);
    }
  });

  it('stopped before the microphone gave anything: the start sound never plays, not in the next take’s place either', async () => {
    on('ios');
    const cue = load();
    cue.listening(true);
    cue.stopping();
    cue.audio(QUIET);
    expect(await since()).toEqual([]);
  });

  it('from a loudspeaker (Android, an iPad), beside the microphone: the start is felt and not heard, the stop both', async () => {
    on('android');
    const cue = load();
    cue.tapped(true);
    cue.listening(true);
    cue.audio(QUIET);
    cue.stopping();
    // At the tap, once: Android vibrates while the microphone is on.
    expect(await since()).toEqual(['felt:impact', 'felt:impact']);
    cue.stopped(true);
    expect(await since()).toEqual(['loaded:stop', 'heard:stop']);
    on('ios');
    pad = true;
    const pads = load();
    pads.listening(true);
    pads.audio(QUIET);
    expect(await since()).toEqual([]);
    pads.stopped(true);
    expect(await since()).toEqual(['felt:impact', 'loaded:stop', 'heard:stop']);
  });

  it('“Sounds while you recite” off: felt, never heard', async () => {
    on('ios');
    const cue = load();
    cue.tapped(false);
    cue.listening(false);
    cue.audio(QUIET);
    cue.stopping();
    cue.stopped(false);
    expect(await since()).toEqual(['felt:impact', 'felt:impact']);
  });

  it('Stop on a paused take is felt, not heard: the microphone was off already', async () => {
    on('ios');
    const cue = load();
    cue.stopped(true, false);
    expect(await since()).toEqual(['felt:impact']);
  });

  it('switched off (the store app): nothing', async () => {
    switched = false;
    for (const each of ['ios', 'android']) {
      on(each);
      const cue = load();
      cue.tapped(true);
      cue.listening(true);
      cue.audio(QUIET);
      cue.stopping();
      cue.stopped(true);
      expect(await since()).toEqual([]);
    }
  });
});
