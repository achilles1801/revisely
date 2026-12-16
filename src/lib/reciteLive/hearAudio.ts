// What a mark's card plays (Revisely Dev): the reciter's ayah ("Hear it") or the reciter's own voice there ("Your
// recitation"), on a player of its own.
//
// Not the app's recitation (lib/recitation). That one is app-wide: the reader adopts it (its verse highlight, in the
// accent: a dark red band in Crimson that read as a mistake), it shows on the lock screen and the mini player, and it
// played on past the take, the card and the reader (Majd's Dev take, Nov 15 2026). This plays one ayah and stops when
// the card closes, the take is closed or a new one starts, or the reader goes (components/reciteLive and the reader).

import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { claimAudio, onAudioClaimed, setAudioMode } from '../audioFocus';
import { getRecitation, recitationUrl } from '../recitation';
import type { VerseKey } from '../verses';
import { logger } from '../logger';
import { writeClip } from './clipFile';
import { CUT_FADE, type HearPart } from './wordTimes';

const OWNER = 'recite-hear';

let player: AudioPlayer | null = null;
let finished: { remove: () => void } | null = null;

// Anything else taking the audio (the player's ▶, a recording, a take's microphone) stops what the card plays.
onAudioClaimed((_activity, owner) => {
  if (owner !== OWNER) stopHearing();
});

/** Stop whatever the card is playing (nothing to stop is fine). */
export function stopHearing(): void {
  finished?.remove();
  finished = null;
  const p = player;
  player = null;
  if (!p) return;
  try {
    p.pause();
    p.remove();
  } catch {
    // Already gone.
  }
}

/** Whether the card is playing something now. */
export function hearingNow(): boolean {
  return player != null;
}

/** How long a clip of an ayah waits for its file before it is given up (a slow connection; the player itself says nothing). */
const LOAD_MS = 10_000;
/** A seek that lands further than this from where it was asked didn't land. */
const SEEK_OFF = 0.4;
/** How often the end of a clip is looked for: it stops within a couple of these. */
const LOOK_MS = 20;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Play seconds [from, to] of a file on the card's player (null `to`: to its end), fading in over CUT_FADE before `from`
 * and out over CUT_FADE after `to`, so the words at either side of the cut come and go quietly. Checked on an Android
 * emulator (run 46323215344) and an iPhone Pro Max simulator (run 46328577744) with made-up tones: each starts where asked
 * (the sound read back) and stops within 20 ms. Not on a real phone, nor with Al-Husary's own files. A file that can't start
 * in the middle plays whole, as before. Nobody has judged the fade by ear.
 */
async function playPart(uri: string, from: number, to: number | null, what: string): Promise<void> {
  stopHearing();
  claimAudio('recording-playback', OWNER);
  await setAudioMode(false);
  let p: AudioPlayer;
  try {
    p = createAudioPlayer({ uri }, { updateInterval: 50, keepAudioSessionActive: true });
  } catch (err) {
    logger.warn(`${what} did not play`, err);
    return;
  }
  player = p;
  finished = p.addListener('playbackStatusUpdate', (s: { didJustFinish?: boolean }) => {
    if (s.didJustFinish && player === p) stopHearing();
  });
  try {
    for (let waited = 0; player === p && !p.isLoaded && waited < LOAD_MS; waited += LOOK_MS) await sleep(LOOK_MS);
    if (player !== p) return;
    if (!p.isLoaded) throw new Error('the file did not load');
    // The fade in is before the first word, so nothing of it is drawn quieter than it was said.
    const start = Math.max(0, from - CUT_FADE);
    const quiet = from > 0;
    const volumeAt = (t: number) => {
      const rise = quiet && t < from ? (from > start ? (t - start) / (from - start) : 1) : 1;
      const fall = to != null && t > to ? 1 - (t - to) / CUT_FADE : 1;
      return Math.max(0, Math.min(1, rise, fall));
    };
    if (from > 0) {
      p.volume = 0;
      await p.seekTo(start, 0, 0);
      if (player !== p) return;
      if (Math.abs(p.currentTime - start) > SEEK_OFF) {
        logger.warn(`${what}: it can't start in the middle, the whole ayah instead`);
        p.volume = 1;
        p.play();
        return;
      }
    }
    p.volume = quiet ? 0 : 1;
    p.play();
    while (to != null && player === p && p.currentTime < to + CUT_FADE) {
      await sleep(LOOK_MS);
      if (player === p) p.volume = volumeAt(p.currentTime);
    }
    // A clip with no end to fade out of (the last words of an ayah) still rises. For a second at most: a stall must never
    // leave it quiet.
    for (let waited = 0; to == null && player === p && p.currentTime < from && waited < 1000; waited += LOOK_MS) {
      await sleep(LOOK_MS);
      if (player === p) p.volume = volumeAt(p.currentTime);
    }
    if (player === p && to == null) p.volume = 1;
    if (to != null && player === p) stopHearing();
  } catch (err) {
    logger.warn(`${what} did not play`, err);
    if (player === p) stopHearing();
  }
}

/** Play a file once on the card's player (playback mode first). */
async function playUri(uri: string, what: string): Promise<void> {
  stopHearing();
  // One audio at a time: the app's recitation and a recording's playback stop.
  claimAudio('recording-playback', OWNER);
  await setAudioMode(false);
  try {
    const p = createAudioPlayer({ uri }, { keepAudioSessionActive: true });
    player = p;
    finished = p.addListener('playbackStatusUpdate', (s: { didJustFinish?: boolean }) => {
      if (s.didJustFinish && player === p) stopHearing();
    });
    p.play();
  } catch (err) {
    logger.warn(`${what} did not play`, err);
    stopHearing();
  }
}

/**
 * "Your recitation": a moment of the take, the reciter's own voice at a mark (16 kHz mono, from the take kept on the
 * phone). Nothing leaves the phone.
 */
export async function playClip(pcm: Int16Array): Promise<void> {
  let uri: string;
  try {
    uri = writeClip(pcm);
  } catch (err) {
    logger.warn('Your recitation: the clip could not be written', err);
    return;
  }
  await playUri(uri, 'Your recitation'); // i18n-ignore (a name for the log)
}

/**
 * The reciter's `verse`, once, in the account's reciter. Playback mode first, so it comes from the speaker rather than
 * the earpiece; the take's microphone must already be paused (a recording session would hear it).
 */
export async function playReference(verse: VerseKey, part?: HearPart): Promise<void> {
  const what = 'Hear it: the reciter’s ayah'; // i18n-ignore (a name for the log)
  // Part of the ayah (RECITE-36): the words Your recitation plays.
  if (part?.from != null) await playPart(recitationUrl(verse, part.voice), part.from, part.to, what);
  else await playUri(recitationUrl(verse, getRecitation().getVoice()), what);
}
