// A short sound of Recite's, on a player made once and kept: playing it again is a seek and a play. It never takes the
// audio (claimAudio would stop the take) and never lets the audio session go.

import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { Platform } from 'react-native';
import { logger } from '../logger';

/**
 * Whether a sound comes from a loudspeaker while the microphone is on: everywhere but an iPhone, which then plays from its
 * earpiece. There the microphone hears it far louder (kept takes: peaks at -16 to 0 dBFS on Android, over the
 * voice; -37 to -50 from an iPhone's earpiece).
 */
export const fromSpeaker = (): boolean => Platform.OS !== 'ios' || Platform.isPad;

export interface Cue {
  /** Load it ahead, so it plays the moment it's asked for. */
  warm: () => void;
  play: () => void;
}

/** A cue from a bundled file, played at `volume` (0–1). `what` names it in the log. */
export function makeCue(file: () => number, volume: number, what: 'mistake' | 'start' | 'stop'): Cue {
  let player: AudioPlayer | null = null;
  const get = (): AudioPlayer => {
    if (!player) {
      player = createAudioPlayer(file(), { keepAudioSessionActive: true });
      player.volume = volume;
    }
    return player;
  };
  const guard = (fn: () => void) => () => {
    try {
      fn();
    } catch (err) {
      logger.warn(`Recite: the ${what} sound did not play`, err);
    }
  };
  return {
    warm: guard(() => void get()),
    play: guard(() => {
      const p = get();
      const go = guard(() => p.play());
      void p.seekTo(0).then(go, go);
    }),
  };
}
