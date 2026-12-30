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
      play(this: { volume: number }) {
        mockLog.push(`heard:${name}${this.volume < 1 ? ' softly' : ''}`);
      },
    };
  }),
}));

const real = Platform.OS;
let os = 'ios';
const on = (next: string) => ((Platform as { OS: string }).OS = os = next);
/** The module anew: its players are made once and kept. */
const load = (): typeof import('../takeCue').takeCue => {
  let cue!: typeof import('../takeCue').takeCue;
  jest.isolateModules(() => {
    const P = require('react-native').Platform;
    P.OS = os;
    Object.defineProperty(P, 'isPad', { configurable: true, get: () => pad });
    require('../../release/tapsAndSounds').setTapsForTests('takeCues', switched);
    cue = require('../takeCue').takeCue;
  });
  return cue;
};
let switched = true;
let pad = false;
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
    expect(await since()).toEqual(['heard:start']);
    // iOS mutes vibration while the microphone is on: nothing yet.
    cue.stopping();
    expect(await since()).toEqual([]);
    cue.stopped(true);
    expect(await since()).toEqual(['felt:impact', 'loaded:stop', 'heard:stop']);
  });

  it('Android: Stop is felt at the tap, once', async () => {
    on('android');
    const cue = load();
    cue.stopping();
    expect(await since()).toEqual(['felt:impact']);
    cue.stopped(true);
    expect(await since()).toEqual(['loaded:stop', 'heard:stop']);
  });

  it('from a loudspeaker (Android, an iPad) the start sound is soft: the microphone is beside it, already listening', async () => {
    on('android');
    load().listening(true);
    expect(await since()).toEqual(['loaded:start', 'heard:start softly']);
    on('ios');
    pad = true;
    load().listening(true);
    expect(await since()).toEqual(['loaded:start', 'heard:start softly']);
  });

  it('“Sound on a mistake” off: felt, never heard', async () => {
    on('ios');
    const cue = load();
    cue.tapped(false);
    cue.listening(false);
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
      cue.stopping();
      cue.stopped(true);
      expect(await since()).toEqual([]);
    }
  });
});
