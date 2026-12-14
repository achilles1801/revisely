// Verse-by-verse recitation for "Play" on a held verse.
//
// One player for the whole app: starting a verse stops whatever was playing.
// Playback continues verse by verse to the end of its range (Audio Options; the
// juz by default) wherever the user goes in the app, and with the app in the
// background or the phone locked (UIBackgroundModes audio), shown on the lock
// screen and in Control Center (Now Playing). iOS pauses it for a call, Siri or
// headphones unplugged, and resumes it after an interruption; a verse that does
// not start within LOAD_TIMEOUT_MS (offline) gives up. The screens showing it
// take it over in turn (`adopt`); elsewhere a mini player stands in
// (components/player/MiniPlayer). On Android the lock screen's controls are a
// media notification that, on binaries before 1.0.4, can outlive its service; see
// lib/mediaNotification for what that needs here.
//
// Audio comes from EveryAyah (everyayah.com), one file per verse named
// SSSAAA.mp3, in a folder per reciter and style. Every folder listed was checked
// to have the first and last verse of all 114 surahs plus a random sample.

import { AppState, Platform } from 'react-native';
import { createAudioPlayer, type AudioPlayer, type AudioStatus } from 'expo-audio';
import { afterVerse, pauseMs, previousInRange } from './playbackPlan';
import NowPlayingCommands from '../../modules/now-playing-commands';
import { claimAudio, onAudioClaimed, setAudioMode } from './audioFocus';
import { nextVerseInJuz, previousVerse, VerseKey } from './verses';
import type { VerseRange } from './playbackPlan';
import { getSurahDisplay } from './quranData';
import { lockScreenArtwork } from './nowPlayingArtwork';
import { logger } from './logger';
import {
  dismissNotifications,
  mediaControlsLevel,
  onTrackCommand,
  readMediaNotifications,
  stillOnLockScreen,
} from './mediaNotification';
import { between, t } from '../i18n';
import { LAB_RECITERS, labHas, labReciterOf, labRecitersAllowed, labSource, refreshLabAccess, type LabReciter } from './labReciters';

/**
 * How a reciter recites. Per-verse audio is organised by these styles, not by
 * maqam (a reciter moves between maqamat within one recitation).
 */
export type RecitationStyle = 'murattal' | 'mujawwad' | 'muallim';

/** A style's words (src/i18n/en/verse.ts, `styles`). */
const styleInfo = (style: RecitationStyle) => ({
  get label() {
    return t(`verse.styles.${style}`);
  },
  get description() {
    return t(`verse.styles.${style}Sub`);
  },
});

export const STYLE_INFO: Record<RecitationStyle, { label: string; description: string }> = {
  murattal: styleInfo('murattal'),
  mujawwad: styleInfo('mujawwad'),
  muallim: styleInfo('muallim'),
};

export interface ReciterInfo {
  id: string;
  name: string;
  /** For tight spaces, e.g. "Al-Husary". */
  short: string;
  styles: { style: RecitationStyle; folder: string }[];
}

export const RECITERS: ReciterInfo[] = [
  {
    id: 'husary',
    get name() {
      return t('reciters.husary');
    },
    get short() {
      return t('reciters.husaryShort');
    },
    styles: [
      { style: 'murattal', folder: 'Husary_64kbps' },
      { style: 'mujawwad', folder: 'Husary_Mujawwad_64kbps' },
      { style: 'muallim', folder: 'Husary_Muallim_128kbps' },
    ],
  },
  {
    id: 'minshawi',
    get name() {
      return t('reciters.minshawi');
    },
    get short() {
      return t('reciters.minshawiShort');
    },
    styles: [
      { style: 'murattal', folder: 'Minshawy_Murattal_128kbps' },
      // The 64 kbps folder is missing surahs 44-46.
      { style: 'mujawwad', folder: 'Minshawy_Mujawwad_192kbps' },
    ],
  },
  {
    id: 'abdulbasit',
    get name() {
      return t('reciters.abdulbasit');
    },
    get short() {
      return t('reciters.abdulbasitShort');
    },
    styles: [
      { style: 'murattal', folder: 'Abdul_Basit_Murattal_64kbps' },
      { style: 'mujawwad', folder: 'Abdul_Basit_Mujawwad_128kbps' },
    ],
  },
  {
    id: 'alafasy',
    get name() {
      return t('reciters.alafasy');
    },
    get short() {
      return t('reciters.alafasyShort');
    },
    styles: [{ style: 'murattal', folder: 'Alafasy_64kbps' }],
  },
  {
    id: 'sudais',
    get name() {
      return t('reciters.sudais');
    },
    get short() {
      return t('reciters.sudaisShort');
    },
    styles: [{ style: 'murattal', folder: 'Abdurrahmaan_As-Sudais_64kbps' }],
  },
  {
    id: 'shuraim',
    get name() {
      return t('reciters.shuraim');
    },
    get short() {
      return t('reciters.shuraimShort');
    },
    styles: [{ style: 'murattal', folder: 'Saood_ash-Shuraym_64kbps' }],
  },
  {
    id: 'muaiqly',
    get name() {
      return t('reciters.muaiqly');
    },
    get short() {
      return t('reciters.muaiqlyShort');
    },
    styles: [{ style: 'murattal', folder: 'MaherAlMuaiqly128kbps' }],
  },
  {
    id: 'ghamdi',
    get name() {
      return t('reciters.ghamdi');
    },
    get short() {
      return t('reciters.ghamdiShort');
    },
    styles: [{ style: 'murattal', folder: 'Ghamadi_40kbps' }],
  },
  {
    id: 'ajamy',
    get name() {
      return t('reciters.ajamy');
    },
    get short() {
      return t('reciters.ajamyShort');
    },
    styles: [{ style: 'murattal', folder: 'ahmed_ibn_ali_al_ajamy_128kbps' }],
  },
  {
    id: 'shatri',
    get name() {
      return t('reciters.shatri');
    },
    get short() {
      return t('reciters.shatriShort');
    },
    styles: [{ style: 'murattal', folder: 'Abu_Bakr_Ash-Shaatree_64kbps' }],
  },
  {
    id: 'hudhaify',
    get name() {
      return t('reciters.hudhaify');
    },
    get short() {
      return t('reciters.hudhaifyShort');
    },
    styles: [{ style: 'murattal', folder: 'Hudhaify_128kbps' }],
  },
  {
    id: 'ayyub',
    get name() {
      return t('reciters.ayyub');
    },
    get short() {
      return t('reciters.ayyubShort');
    },
    styles: [{ style: 'murattal', folder: 'Muhammad_Ayyoub_64kbps' }],
  },
  {
    id: 'tablawi',
    get name() {
      return t('reciters.tablawi');
    },
    get short() {
      return t('reciters.tablawiShort');
    },
    styles: [{ style: 'murattal', folder: 'Mohammad_al_Tablaway_64kbps' }],
  },
  {
    id: 'dossari',
    get name() {
      return t('reciters.dossari');
    },
    get short() {
      return t('reciters.dossariShort');
    },
    styles: [{ style: 'murattal', folder: 'Yasser_Ad-Dussary_128kbps' }],
  },
];

/** A saved choice: `<reciter id>:<style>`, e.g. 'husary:mujawwad'. */
export const DEFAULT_VOICE = 'husary:murattal';

export interface Voice {
  reciter: ReciterInfo;
  style: RecitationStyle;
  folder: string;
  /** The choice as saved. */
  id: string;
}

/** The voice for a saved choice; unknown reciters or styles fall back sensibly. */
export function resolveVoice(choice: string | null | undefined): Voice {
  const [reciterId, style] = (choice ?? '').split(':');
  // Lab reciters (lib/labReciters) only for the accounts that may hear them; for others a lab choice is the default.
  const pool: readonly ReciterInfo[] = labRecitersAllowed() ? [...RECITERS, ...LAB_RECITERS] : RECITERS;
  const reciter = pool.find((r) => r.id === reciterId) ?? RECITERS[0];
  const entry = reciter.styles.find((s) => s.style === style) ?? reciter.styles[0];
  return { reciter, style: entry.style, folder: entry.folder, id: `${reciter.id}:${entry.style}` };
}

export function voiceLabel(voice: Voice): string {
  return voice.reciter.styles.length > 1
    ? `${voice.reciter.name}${between()}${STYLE_INFO[voice.style].label}`
    : voice.reciter.name;
}

/** Short, for tight places (the reader's controls): "Al-Husary (Mu'allim)". */
export function shortVoiceLabel(voice: Voice): string {
  return voice.reciter.styles.length > 1
    ? `${voice.reciter.short} (${STYLE_INFO[voice.style].label})`
    : voice.reciter.short;
}

export function recitationUrl(
  v: VerseKey,
  choice: string | null | undefined = DEFAULT_VOICE,
): string {
  const pad = (n: number) => String(n).padStart(3, '0');
  return `https://everyayah.com/data/${resolveVoice(choice).folder}/${pad(v.sura)}${pad(v.ayah)}.mp3`;
}

export type RecitationStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error';

/** "Al-Baqarah 2:13": the mini player's and the lock screen's title. */
export function verseTitle(v: VerseKey): string {
  return `${getSurahDisplay(v.sura)?.nameDisplay ?? t('common.surahN', { n: v.sura })} ${v.sura}:${v.ayah}`; // i18n-ignore (a name, then its numbers)
}

// A second of silence, looped through the pause after a verse: with nothing
// playing, iOS suspends an app in the background and the next verse never
// comes.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const SILENCE = require('../../assets/audio/silence.m4a');

export interface RecitationState {
  status: RecitationStatus;
  verse: VerseKey | null;
  /** Which screen started it: screens stay mounted under other tabs, and each
   *  reacts only to its own recitation. */
  owner?: string;
}

export const LOAD_TIMEOUT_MS = 15_000;

/** Android, the app in front: how long after a stop the notification is checked again. */
export const NOTIFICATION_CHECK_MS = 1_500;
/** Android, the app away: how long after a stop it keeps looking (React Native's timers stand still then). */
export const NOTIFICATION_SWEEP_MS = 2_000;
const NOTIFICATION_SWEEP_READS = 60;
// However long the first reads take (the screens are coming down then).
const NOTIFICATION_SWEEP_MIN_READS = 3;
/** Android: a notification younger than this may not be up yet. */
export const NOTIFICATION_SETTLE_MS = 3_000;

const isAndroid = () => Platform.OS === 'android';

/** How each verse plays (Audio Options; lib/playbackPlan). */
export interface RecitationOptions {
  speed: number;
  /** Plays of each verse; Infinity loops it until stopped. */
  repeat: number;
  /** Pause after each verse, as a share of its own length. */
  pauseFactor: number;
}

type Listener = (state: RecitationState) => void;

export class Recitation {
  private player: AudioPlayer | null = null;
  private state: RecitationState = { status: 'idle', verse: null };
  private listeners = new Set<Listener>();
  private advance: (v: VerseKey) => VerseKey | null = nextVerseInJuz;
  private loadTimer: ReturnType<typeof setTimeout> | null = null;
  private owner: string | undefined;
  // Whether the current verse has started playing; a pause before that (e.g.
  // backgrounded while loading) resumes by loading it again.
  private started = false;

  private voice: string = DEFAULT_VOICE;
  private options: RecitationOptions = { speed: 1, repeat: 1, pauseFactor: 0 };
  /** Which play of the current verse this is (from 1). */
  private round = 1;
  /** The current verse's length in seconds, for the pause after it. */
  private duration = 0;
  // The pause after a verse: what comes next waits here. A pause or an
  // interruption keeps it for resume.
  private gapTimer: ReturnType<typeof setTimeout> | null = null;
  private pending: (() => void) | null = null;
  /** The ayahs being played (From–To), so whoever shows it steps within them. */
  private range: VerseRange | null = null;
  private silence: AudioPlayer | null = null;
  private onLockScreen = false;
  /** When the player went on the lock screen. */
  private lockScreenSince = 0;
  private appActive = true;
  private checking = false;
  private recheck = false;
  /** Android: the binary carries expo-audio's notification fix (1.0.4 on; lib/mediaNotification). */
  private readonly nativeFix = isAndroid() && mediaControlsLevel() >= 1;

  constructor() {
    // Previous and next on the lock screen and in Control Center; on Android's
    // notification from 1.0.4 (lib/mediaNotification).
    NowPlayingCommands?.addListener('onRemoteCommand', ({ command }) => this.skip(command === 'next' ? 1 : -1));
    if (isAndroid()) onTrackCommand((direction) => this.skip(direction));
    // A recording starting or playing takes over the audio.
    onAudioClaimed((activity) => {
      if (activity !== 'recitation') this.stop();
    });
    if (isAndroid()) {
      // The notification may have lost its service while the app was away
      // (lib/mediaNotification); an orphan left by an earlier run goes at launch.
      AppState.addEventListener('change', (state) => {
        this.appActive = state === 'active';
        if (this.appActive) void this.checkNotification();
      });
      void this.checkNotification();
    }
  }

  getVoice(): string {
    return this.voice;
  }

  /** Choose the reciter and style; a verse in progress restarts in the new voice. */
  setVoice(choice: string | null | undefined) {
    // A lab choice is kept as it is: before the account's claim is read it would resolve to the default.
    const lab = labReciterOf(choice);
    const next = lab ? `${lab.id}:${lab.styles[0].style}` : resolveVoice(choice).id;
    if (next === this.voice) return;
    this.voice = next;
    const { status, verse } = this.state;
    if (verse && (status === 'playing' || status === 'loading')) this.play(verse, this.advance);
    // A paused verse resumes in the new voice (resume reloads it).
    else if (status === 'paused') this.started = false;
  }

  getState(): RecitationState {
    return this.state;
  }

  getOptions(): RecitationOptions {
    return this.options;
  }

  /** Speed, repeats and the pause after each verse; the speed applies at once. */
  setOptions(next: Partial<RecitationOptions>) {
    this.options = { ...this.options, ...next };
    if (next.speed !== undefined) this.applySpeed();
  }

  // Faster or slower without changing the reciter's pitch.
  private applySpeed() {
    const player = this.player;
    if (!player) return;
    try {
      player.shouldCorrectPitch = true;
      player.setPlaybackRate(this.options.speed, 'high');
    } catch (err) {
      logger.warn('Recitation speed not applied', err);
    }
  }

  private clearGap() {
    if (this.gapTimer) clearTimeout(this.gapTimer);
    this.gapTimer = null;
    this.pending = null;
    this.keepAlive(false);
  }

  // Silence through the pause after a verse (see SILENCE).
  private keepAlive(on: boolean) {
    try {
      if (on) {
        if (!this.silence) {
          this.silence = createAudioPlayer(SILENCE, { keepAudioSessionActive: true });
          this.silence.loop = true;
          this.silence.volume = 0;
        }
        this.silence.play();
      } else {
        this.silence?.pause();
      }
    } catch (err) {
      logger.warn('Recitation keep-alive failed', err);
    }
  }

  /** The verse and the reciter on the lock screen and in Control Center. */
  private showNowPlaying(verse: VerseKey) {
    const player = this.player;
    if (!player) return;
    const metadata = {
      title: verseTitle(verse),
      artist: shortVoiceLabel(resolveVoice(this.voice)),
      albumTitle: 'Revisely', // i18n-ignore (the app's name)
      artworkUrl: lockScreenArtwork(),
    };
    try {
      if (this.onLockScreen) {
        player.updateLockScreenMetadata(metadata);
      } else {
        player.setActiveForLockScreen(true, metadata, { showSeekForward: false, showSeekBackward: false });
        this.onLockScreen = true;
        this.lockScreenSince = Date.now();
        NowPlayingCommands?.setEnabled(true);
      }
    } catch (err) {
      logger.warn('Now Playing not shown', err);
    }
  }

  private hideNowPlaying() {
    if (!this.onLockScreen) return;
    this.onLockScreen = false;
    NowPlayingCommands?.setEnabled(false);
    // Android frees the player instead: that ends the session if its service is
    // still there, and does nothing if it isn't, where clearing the lock screen
    // would start the service again with nothing to show and Android would kill
    // the app (lib/mediaNotification). A notification left behind is dismissed.
    if (isAndroid()) {
      this.releasePlayer();
      this.sweepLeftOvers();
      return;
    }
    try {
      this.player?.setActiveForLockScreen(false);
    } catch (err) {
      logger.warn('Now Playing not cleared', err);
    }
  }

  /** Android: the next verse gets a new player (and a new notification). */
  private releasePlayer() {
    const player = this.player;
    this.player = null;
    this.started = false;
    if (!player) return;
    try {
      // remove() only lets go of it on Android; release() frees it.
      player.remove();
      player.release();
    } catch (err) {
      logger.warn('Recitation player not released', err);
    }
  }

  /**
   * Android: whether the notification is still backed by its service
   * (lib/mediaNotification). Off the lock screen, any media notification still
   * on show is left over and dismissed, as are orphans. A recitation whose
   * notification is gone is paused and its player freed, so ▶ starts afresh.
   */
  private async checkNotification() {
    // One at a time; a check asked for meanwhile runs after, on fresh data.
    if (this.checking) {
      this.recheck = true;
      return;
    }
    this.checking = true;
    try {
      do {
        this.recheck = false;
        await this.checkNotificationOnce();
      } while (this.recheck);
    } finally {
      this.checking = false;
    }
  }

  private async checkNotificationOnce() {
    try {
      const { media, orphans } = await readMediaNotifications();
      const leftOver = this.onLockScreen ? orphans : [...media, ...orphans];
      if (leftOver.length) await dismissNotifications(leftOver);
      if (!this.onLockScreen) return;
      if (this.nativeFix) {
        // A notification put away while paused keeps its session (▶ brings it
        // back), so nothing on show proves nothing: the player says whether its
        // controls went (the app's task was removed).
        if (this.player && !stillOnLockScreen(this.player)) this.lostNotification();
        return;
      }
      if (media.length) return;
      const { status } = this.state;
      const settled = Date.now() - this.lockScreenSince >= NOTIFICATION_SETTLE_MS;
      // Playing with no notification may only mean Revisely's notifications are
      // off; an orphan says for sure the service is gone.
      if (orphans.length || (settled && status !== 'playing' && status !== 'loading')) this.lostNotification();
    } catch (err) {
      logger.warn('Media notification not checked', err);
    }
  }

  /**
   * A notification left behind lands a moment after its service goes. With the
   * app in front, checks a moment later find it. With the app away (swiped from
   * recents, the screens unmounting) React Native's timers stand still on
   * Android, so it reads what is on show again and again for a moment instead.
   */
  private sweepLeftOvers() {
    // The fixed service leaves nothing behind.
    if (this.nativeFix) return;
    if (this.appActive) {
      setTimeout(() => void this.checkNotification(), NOTIFICATION_CHECK_MS);
      setTimeout(() => void this.checkNotification(), NOTIFICATION_CHECK_MS * 4);
      return;
    }
    void (async () => {
      const until = Date.now() + NOTIFICATION_SWEEP_MS;
      for (let i = 0; i < NOTIFICATION_SWEEP_READS && (i < NOTIFICATION_SWEEP_MIN_READS || Date.now() < until); i++) {
        await this.checkNotificationOnce();
      }
    })();
  }

  private lostNotification() {
    this.onLockScreen = false;
    NowPlayingCommands?.setEnabled(false);
    this.releasePlayer();
    this.pause();
    // What is left on show goes.
    this.sweepLeftOvers();
  }

  /**
   * A verse back or on, as previous and next on the lock screen do: within the
   * range it was started with (or the juz), and playing. Nothing past either end.
   */
  skip(direction: 1 | -1) {
    const verse = this.state.verse;
    if (!verse || this.state.status === 'idle') return;
    const to =
      direction > 0
        ? this.advance(verse)
        : this.range
          ? previousInRange(this.range, verse)
          : previousVerse(verse);
    if (to) this.start(to, 1);
  }

  /** The ayahs being played, if a range was given. */
  getRange(): VerseRange | null {
    return this.range;
  }

  /**
   * A screen now showing this recitation takes it over: its controls, its
   * highlight and its page turns follow it. Playback carries on untouched.
   */
  adopt(owner: string) {
    if (this.state.status === 'idle' || this.owner === owner) return;
    this.owner = owner;
    this.set({ ...this.state });
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private set(state: RecitationState) {
    this.state = state.status === 'idle' ? state : { ...state, owner: this.owner };
    const current = this.state;
    this.listeners.forEach((l) => l(current));
  }

  private ensurePlayer(): AudioPlayer {
    if (!this.player) {
      // Keeps the audio session active (see lib/audioFocus).
      this.player = createAudioPlayer(null, { keepAudioSessionActive: true });
      this.player.addListener('playbackStatusUpdate', (s) => this.onStatus(s));
    }
    return this.player;
  }

  private clearLoadTimer() {
    if (this.loadTimer) clearTimeout(this.loadTimer);
    this.loadTimer = null;
  }

  /** Play `verse`, then (by default) the following verses to the end of its juz. */
  play(
    verse: VerseKey,
    advance: (v: VerseKey) => VerseKey | null = nextVerseInJuz,
    owner: string | undefined = this.owner,
    range: VerseRange | null = null,
  ) {
    this.advance = advance;
    this.owner = owner;
    this.range = range;
    this.start(verse, 1);
  }

  /** Load and play `verse`; `round` counts its repeats. */
  private start(verse: VerseKey, round: number) {
    const lab = labReciterOf(this.voice);
    if (lab && labRecitersAllowed() && !labHas(lab, verse)) {
      // A surah the lab reciter has no recording of: on to the next verse it has in the range.
      const to = this.nextLabVerse(lab, verse);
      if (!to) {
        this.clearLoadTimer();
        this.clearGap();
        this.player?.pause();
        this.set({ status: 'error', verse });
        return;
      }
      verse = to;
    }
    // Every time: recording or playing a recording may have changed the mode.
    setAudioMode(false);
    claimAudio('recitation', this.owner ?? 'recitation');
    const player = this.ensurePlayer();
    this.clearLoadTimer();
    this.clearGap();
    this.round = round;
    this.duration = 0;
    this.started = false;
    this.set({ status: 'loading', verse });
    if (lab) {
      this.loadLab(lab, verse, player);
    } else {
      try {
        player.replace({ uri: recitationUrl(verse, this.voice) });
        this.applySpeed();
        player.play();
        this.showNowPlaying(verse);
      } catch (err) {
        logger.warn('Recitation failed to start', err);
        this.set({ status: 'error', verse });
        return;
      }
    }
    this.loadTimer = setTimeout(() => {
      if (this.state.status === 'loading' && this.state.verse === verse) {
        this.player?.pause();
        this.set({ status: 'error', verse });
      }
    }, LOAD_TIMEOUT_MS);
  }

  /** The next verse in the range whose surah the lab reciter recorded. */
  private nextLabVerse(lab: LabReciter, verse: VerseKey): VerseKey | null {
    let to: VerseKey | null = verse;
    while (to && !labHas(lab, to)) to = this.advance(to);
    return to;
  }

  /** A lab reciter's verse: its file needs the account's token (lib/labReciters), so it loads a moment later. */
  private loadLab(lab: LabReciter, verse: VerseKey, player: AudioPlayer) {
    const still = () => this.state.status === 'loading' && this.state.verse === verse;
    (labRecitersAllowed() ? Promise.resolve(true) : refreshLabAccess())
      .then(async (ok) => {
        if (!still()) return;
        // Not allowed (any more): the default reciter, as resolveVoice gives.
        if (!ok) return { uri: recitationUrl(verse, this.voice) };
        if (!labHas(lab, verse)) {
          const to = this.nextLabVerse(lab, verse);
          if (to) this.start(to, this.round);
          else this.set({ status: 'error', verse });
          return;
        }
        return labSource(lab.styles[0].folder, verse);
      })
      .then((source) => {
        if (!source || !still()) return;
        player.replace(source);
        this.applySpeed();
        player.play();
      })
      .catch((err) => {
        logger.warn('Lab recitation failed to start', err);
        if (still()) this.set({ status: 'error', verse });
      });
    this.showNowPlaying(verse);
  }

  pause() {
    if (this.state.status !== 'playing' && this.state.status !== 'loading') return;
    this.clearLoadTimer();
    // In the pause after a verse: keep what comes next for resume.
    if (this.gapTimer) {
      clearTimeout(this.gapTimer);
      this.gapTimer = null;
      this.keepAlive(false);
    }
    this.player?.pause();
    this.set({ status: 'paused', verse: this.state.verse });
  }

  resume() {
    const { status, verse } = this.state;
    if (!verse) return;
    if (status === 'error') return this.start(verse, this.round);
    if (status !== 'paused') return;
    if (this.pending) {
      const go = this.pending;
      this.pending = null;
      return go();
    }
    if (!this.started) return this.start(verse, this.round);
    this.player?.play();
    this.set({ status: 'playing', verse });
  }

  /** Stop playback; with `owner`, only if that screen started it. */
  stop(owner?: string) {
    if (owner !== undefined && this.state.owner !== owner) return;
    if (this.state.status === 'idle') return;
    this.clearLoadTimer();
    this.clearGap();
    this.player?.pause();
    this.hideNowPlaying();
    this.range = null;
    this.set({ status: 'idle', verse: null });
  }

  private onStatus(s: AudioStatus) {
    const { status, verse } = this.state;
    if (!verse || status === 'idle' || status === 'error') return;
    if (s.duration > 0) this.duration = s.duration;
    if (s.didJustFinish) {
      // Only a verse that is playing moves on: a pause just before the end
      // stays paused.
      if (status !== 'playing' || this.gapTimer || this.pending) return;
      const again = afterVerse(this.round, this.options.repeat) === 'again';
      const next = again ? verse : this.advance(verse);
      if (!next) {
        this.stop();
        return;
      }
      const round = again ? this.round + 1 : 1;
      const go = () => this.start(next, round);
      const wait = pauseMs(this.duration, this.options.speed, this.options.pauseFactor);
      if (wait <= 0) return go();
      // The pause after the verse: still "playing" (Pause holds it).
      this.pending = go;
      this.keepAlive(true);
      this.gapTimer = setTimeout(() => {
        this.gapTimer = null;
        const run = this.pending;
        this.pending = null;
        run?.();
      }, wait);
      return;
    }
    // Between verses (the pause after one): the finished player's own updates
    // say nothing about what comes next, unless ▶ on the lock screen asks to go
    // on while that pause is held.
    if (this.gapTimer || this.pending) {
      if (s.playing && status === 'paused' && this.pending) {
        this.player?.pause();
        this.resume();
      }
      return;
    }
    if (s.playbackState === 'failed') {
      this.clearLoadTimer();
      this.set({ status: 'error', verse });
      return;
    }
    // Android: stopped from outside (before 1.0.4, "Hide" on the system's media
    // control sends stop): the verse is no longer loaded, so ▶ loads it again.
    if (isAndroid() && s.playbackState === 'idle' && this.started && status !== 'loading') {
      this.started = false;
      if (status === 'playing') this.set({ status: 'paused', verse });
      return;
    }
    if (s.playing && status === 'loading') {
      this.started = true;
      this.clearLoadTimer();
      this.set({ status: 'playing', verse });
    } else if (!s.playing && status === 'playing' && !s.isBuffering) {
      // Paused from outside: an interruption (call, Siri, another app),
      // headphones unplugged, or Pause on the lock screen (on Android also the
      // app swiped away from recents, after which its screens stop it).
      this.set({ status: 'paused', verse });
    } else if (s.playing && status === 'paused' && this.started) {
      // Playing again from outside: ▶ on the lock screen, or a call ended.
      this.set({ status: 'playing', verse });
    }
  }
}

let shared: Recitation | null = null;
/** The app-wide recitation player. */
export function getRecitation(): Recitation {
  if (!shared) shared = new Recitation();
  return shared;
}
