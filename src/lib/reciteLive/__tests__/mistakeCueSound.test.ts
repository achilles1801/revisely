// Which mistake sound plays, and how loud (BEHAVIOUR.md RECITE-15): the fuller one from an iPhone's earpiece, the first
// one from a loudspeaker.
const mockPlayed: string[] = [];
jest.mock('../../../../assets/audio/mistake-word.wav', () => 'word');
jest.mock('../../../../assets/audio/mistake-slip.wav', () => 'slip');
jest.mock('../../../../assets/audio/mistake-word-full.wav', () => 'word full');
jest.mock('../../../../assets/audio/mistake-slip-full.wav', () => 'slip full');
jest.mock('expo-audio', () => ({
  createAudioPlayer: (name: string) => ({
    volume: 1,
    seekTo: async () => undefined,
    play(this: { volume: number }) {
      mockPlayed.push(`${name} at ${this.volume}`);
    },
  }),
}));

/** The sounds that play, as the store app has them (`off`: with the fuller one's switch off). */
const play = async (os: string, { pad = false, off = false } = {}) => {
  jest.isolateModules(() => {
    const P = require('react-native').Platform;
    P.OS = os;
    Object.defineProperty(P, 'isPad', { configurable: true, get: () => pad });
    if (off) require('../../release/tapsAndSounds').setTapsForTests('loudMistake', false);
    const { playCueSound } = require('../mistakeCue') as typeof import('../mistakeCue');
    playCueSound('word');
    playCueSound('slip');
  });
  await new Promise((r) => setTimeout(r, 0));
  return mockPlayed.splice(0);
};

describe('[RECITE-15] the mistake sound', () => {
  it('with its switch off: the first sounds, at full volume, on every phone', async () => {
    for (const os of ['ios', 'android']) expect(await play(os, { off: true })).toEqual(['word at 1', 'slip at 1']);
  });

  it('the fuller ones, at full volume, from an iPhone’s earpiece', async () => {
    expect(await play('ios')).toEqual(['word full at 1', 'slip full at 1']);
  });

  it('from a loudspeaker (Android, an iPad): the first sounds', async () => {
    expect(await play('android')).toEqual(['word at 1', 'slip at 1']);
    expect(await play('ios', { pad: true })).toEqual(['word at 1', 'slip at 1']);
  });
});
