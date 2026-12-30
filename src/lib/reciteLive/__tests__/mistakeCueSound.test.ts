// Which mistake sound plays, and how loud (BEHAVIOUR.md RECITE-15): the store app's as it was, Revisely Dev's fuller.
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

const play = async (os: string, louder: boolean, pad = false) => {
  jest.isolateModules(() => {
    const P = require('react-native').Platform;
    P.OS = os;
    Object.defineProperty(P, 'isPad', { configurable: true, get: () => pad });
    require('../../release/tapsAndSounds').setTapsForTests('loudMistake', louder);
    const { playCueSound } = require('../mistakeCue') as typeof import('../mistakeCue');
    playCueSound('word');
    playCueSound('slip');
  });
  await new Promise((r) => setTimeout(r, 0));
  return mockPlayed.splice(0);
};

describe('[RECITE-15] the mistake sound', () => {
  it('switched off (the store app): the sounds it had, at full volume, on every phone', async () => {
    for (const os of ['ios', 'android']) expect(await play(os, false)).toEqual(['word at 1', 'slip at 1']);
  });

  it('switched on: the fuller ones, at full volume from an iPhone’s earpiece', async () => {
    expect(await play('ios', true)).toEqual(['word full at 1', 'slip full at 1']);
  });

  it('switched on, from a loudspeaker (Android, an iPad): the sounds it had', async () => {
    expect(await play('android', true)).toEqual(['word at 1', 'slip at 1']);
    expect(await play('ios', true, true)).toEqual(['word at 1', 'slip at 1']);
  });
});
