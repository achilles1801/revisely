// Recite's start and stop, felt and heard (RECITE-53, Revisely Dev; a user report, Dec 30 2026: "when you click the recite
// button for mistake detection your phone should have a lil tactile press", "add sounds for starting and stopping").
//
// - The tap vibrates at once, before the microphone opens: it opens a quarter to half a second later (24 Dev takes,
//   RECITE-50's times), and iOS mutes vibration while an app uses the microphone (AVAudioSession's
//   allowHapticsAndSystemSoundsDuringRecording is NO by default, and nothing here turns it on). For the same reason
//   Stop's and Pause's vibration on an iPhone waits until the microphone is off. Android mutes nothing: at the tap.
// - The start sound (an iPhone) says "I hear you now": it plays after the microphone's first tenth of a second, and not at
//   all when a voice is in it already (VOICE), since then nobody is waiting for it. Playing it before the microphone is on
//   would make listening wait, or call someone to recite a moment too early. The microphone hears it, from the earpiece,
//   at -37 dBFS or less. Measured Dec 31 2026 at -38 dBFS: 252 beginnings cut from 34 kept takes, the voice starting 0 to
//   0.3 s after the microphone, through the checker. It would play in 130, and one changed: a softly started first word
//   was lost, with the mark on it. Faint hiss in its place changed one too. Of 80 kept takes, 5 start that soon.
// - No start sound on Android: its loudspeaker is beside the microphone, louder in it than the voice. At that level 8 of 98
//   beginnings lost their first word, and 3 of 98 with the sound turned down by 16 dB. The vibration at the tap says it. An
//   iPad would be the same.
// - The stop sound plays once the microphone is off, so nothing hears it. Pause stops listening and Resume starts it
//   again, with the same sounds. A take that ends by itself (a call, the app left) says nothing.
// - The sounds follow Settings → Mushaf and Recite → "Sounds while you recite" ("Sound on a mistake" while these are off):
//   off, a take makes no sound at all. The vibration isn't a sound and stays; iOS's System Haptics turns it off. In silent
//   mode they play, as the mistake sound.

import { Platform } from 'react-native';
import { hapticOf } from '../../design/haptics';
import { tapsOn } from '../release/tapsAndSounds';
import { makeCue } from './cuePlayer';

/** A voice in the microphone, in dBFS: kept takes' voices pass it within a tenth of a second, a quiet room doesn't. */
const VOICE = -38;

const start = makeCue(() => require('../../../assets/audio/take-start.wav'), 1, 'start');
const stop = makeCue(() => require('../../../assets/audio/take-stop.wav'), 1, 'stop');

/** Whether a take's start is heard as well as felt: only where the microphone barely hears it (see above). */
export const startIsHeard = (): boolean => tapsOn('takeCues') && Platform.OS === 'ios' && !Platform.isPad;

/** Whether samples hold a voice: the louder half of them, so one that starts midway counts. */
export function hasVoice(pcm: Int16Array): boolean {
  const half = pcm.length >> 1;
  const power = (from: number, to: number) => {
    let sum = 0;
    for (let i = from; i < to; i++) sum += pcm[i] * pcm[i];
    return to > from ? sum / (to - from) : 0;
  };
  return Math.max(power(0, half), power(half, pcm.length)) > (32768 * 10 ** (VOICE / 20)) ** 2;
}

/** The start sound waits for the microphone's first audio. */
let toSay = false;

/** The vibration of a tap that starts or stops listening. */
const press = () => void hapticOf('impact').catch(() => undefined);

/** Whether a vibration is felt while the microphone is on: not on an iPhone (see above). */
const feltWhileListening = () => Platform.OS !== 'ios';

export const takeCue = {
  /** The mic (or Resume) tapped: felt at once, and the start sound made ready. */
  tapped(sound: boolean): void {
    if (!tapsOn('takeCues')) return;
    press();
    if (sound && startIsHeard()) start.warm();
  },
  /** The microphone is on: its first audio says whether the start sound has anything to add. */
  listening(sound: boolean): void {
    toSay = sound && startIsHeard();
  },
  /** The microphone's audio, as it comes. */
  audio(pcm: Int16Array): void {
    if (!toSay || pcm.length === 0) return;
    toSay = false;
    if (!hasVoice(pcm)) start.play();
  },
  /** Stop or Pause tapped, the microphone still on. */
  stopping(): void {
    toSay = false;
    if (tapsOn('takeCues') && feltWhileListening()) press();
  },
  /** The microphone is off after Stop or Pause. `heard`: it was on until now (Stop on a paused take has nothing to say). */
  stopped(sound: boolean, heard = true): void {
    toSay = false;
    if (!tapsOn('takeCues')) return;
    if (!feltWhileListening()) press();
    if (sound && heard) stop.play();
  },
};
