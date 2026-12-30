// Recite's start and stop, felt and heard (RECITE-53, Revisely Dev; a user report, Dec 30 2026: "when you click the recite
// button for mistake detection your phone should have a lil tactile press", "add sounds for starting and stopping").
//
// - The tap vibrates at once, before the microphone opens: it opens a quarter to half a second later (24 Dev takes,
//   RECITE-50's times), and iOS mutes vibration while an app uses the microphone (AVAudioSession's
//   allowHapticsAndSystemSoundsDuringRecording is NO by default, and nothing here turns it on). For the same reason
//   Stop's and Pause's vibration on an iPhone waits until the microphone is off. Android mutes nothing: at the tap.
// - The start sound plays once the microphone is on, never before: it says "I hear you now". Playing it first would make
//   listening wait, or call someone to recite a moment too early. So the microphone hears it, over the take's first
//   0.2 s. Measured Dec 30 2026: mixed into the start of 34 kept takes whose voice begins at once, through the checker.
//   At -28 dBFS or less in the microphone no mark changed; at -22 and above, one take's first word got a mark. An
//   iPhone plays it from the earpiece, which reaches the microphone at -37 dBFS or less (the mistake sounds in kept
//   takes, as loud). Android and an iPad play it from the loudspeaker, about 25 dB louder there: at START_FROM_SPEAKER.
// - The stop sound plays once the microphone is off, so nothing hears it. Pause stops listening and Resume starts it
//   again, with the same sounds. A take that ends by itself (a call, the app left) says nothing.
// - The sounds follow Settings → Mushaf and Recite → "Sounds while you recite" ("Sound on a mistake" while these are off):
//   off, a take makes no sound at all. The vibration isn't a sound and stays; iOS's System Haptics turns it off. In silent
//   mode they play, as the mistake sound.

import { Platform } from 'react-native';
import { hapticOf } from '../../design/haptics';
import { tapsOn } from '../release/tapsAndSounds';
import { makeCue } from './cuePlayer';

/** The start sound's volume from a loudspeaker: 18 dB down, so the microphone hears it at about -28 dBFS or less. */
const START_FROM_SPEAKER = 0.13;
/** While the microphone is on, only an iPhone plays from an earpiece. */
const fromSpeaker = Platform.OS !== 'ios' || Platform.isPad;

const start = makeCue(() => require('../../../assets/audio/take-start.wav'), fromSpeaker ? START_FROM_SPEAKER : 1, 'start');
const stop = makeCue(() => require('../../../assets/audio/take-stop.wav'), 1, 'stop');

/** The vibration of a tap that starts or stops listening. */
const press = () => void hapticOf('impact').catch(() => undefined);

/** Whether a vibration is felt while the microphone is on: not on an iPhone (see above). */
const feltWhileListening = () => Platform.OS !== 'ios';

export const takeCue = {
  /** The mic (or Resume) tapped: felt at once, and the start sound made ready. */
  tapped(sound: boolean): void {
    if (!tapsOn('takeCues')) return;
    press();
    if (sound) start.warm();
  },
  /** The microphone is on. */
  listening(sound: boolean): void {
    if (sound && tapsOn('takeCues')) start.play();
  },
  /** Stop or Pause tapped, the microphone still on. */
  stopping(): void {
    if (tapsOn('takeCues') && feltWhileListening()) press();
  },
  /** The microphone is off after Stop or Pause. `heard`: it was on until now (Stop on a paused take has nothing to say). */
  stopped(sound: boolean, heard = true): void {
    if (!tapsOn('takeCues')) return;
    if (!feltWhileListening()) press();
    if (sound && heard) stop.play();
  },
};
