import { devAreaOn } from '../../lib/release/devFeatures';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, LayoutAnimation } from 'react-native';
import { getAuth } from 'firebase/auth';
import * as Sentry from '@sentry/react-native';
import { getRecordingPermissionsAsync, requestRecordingPermissionsAsync } from 'expo-audio';
import { claimAudio, enterRecordingMode, isAudioSessionError, setAudioMode } from '../../lib/audioFocus';
import { getRecitation } from '../../lib/recitation';
import { logger } from '../../lib/logger';
import { currentRelease } from '../../lib/releaseInfo';
import { versesOnPage } from '../../lib/ayahBounds';
import { ayahKey } from '../../lib/ayahKeys';
import { placeOfAyah, spokenText } from '../../lib/passages';
import { AudioSource, decodePcm, startMicStream } from '../../lib/recite/micSource';
import { SAMPLE_RATE } from '../../lib/recite/segmenter';
import { wordLineOn } from '../../lib/reciteLive/wordLine';
import { BACK_HOLD_MS, cursorTurn } from '../../lib/reciteLive/pageFollow';
import { getQuranWords, loadQuranWords, QuranWords } from '../../lib/recite/quranWords';
import { checkLevel, checksAgainAtStop, keepsTakes, type ReciteCheckSettings } from '../../lib/reciteCheck/settings';
import { sendLabel, warmUpReciteCheck } from '../../lib/reciteCheck/service';
import type { LiveEvent, Mark } from '../../lib/reciteLive/contract';
import type { ClientFrame, LiveConnect, LiveConnection, StartFrame } from '../../lib/reciteLive/feed';
import { CAP_S, chainTakes, chainView, judgedUpTo, LINK_ANSWER_MS, nextLinkStart, nextTakeFrom, ROLL_FROM_S, rolloverDue, settleLink, WARM_NEXT_S, type ChainLink } from '../../lib/reciteLive/chain';
import { socketFeed } from '../../lib/reciteLive/socket';
import { stopHearing } from '../../lib/reciteLive/hearAudio';
import { clipOf, type Clip } from '../../lib/reciteLive/phrase';
import { endsWhereHeard } from '../../lib/reciteLive/wordTimes';
import { hearPhraseEnabled } from '../../lib/release/hearPhrase';
import { spanEndWord, TakeSpan } from '../../lib/reciteLive/span';
import { stopTrace } from '../../lib/reciteLive/stopTrace';
import { createTakeClock } from '../../lib/reciteLive/takeClock';
import { createTakeStats } from '../../lib/reciteLive/takeStats';
import { createCueFilter } from '../../lib/reciteLive/cueFilter';
import { createMistakeCue, playCueSound, playCueTap, soundToKeepOut, type CueSound } from '../../lib/reciteLive/mistakeCue';
import { takeCue } from '../../lib/reciteLive/takeCue';
import { reportLongTake, reportUnfinishedTake } from '../../lib/reciteLive/takeReport';
import { SavedTake, startTakeRecording, TakeRecording } from '../../lib/reciteLive/takeRecording';
import { joinWhere, type WhereAnswer } from '../../lib/reciteLive/where';
import { labelPhoneTake } from '../../lib/onDevice/takeReport';
import { takeFile, type TakeFile } from '../../lib/reciteMemory/takeAudio';
import {
  applyEvent,
  checkerLooks,
  dismissMark,
  restoreMark,
  isUnfinished,
  settleUnfinished,
  withLate,
  LIVE_IDLE,
  liveConnecting,
  LiveState,
  liveStopping,
  seekOnPage,
  asReplayed,
  replayedUpTo,
  SEARCH_OVER,
  slowAfterBeat,
} from '../../lib/reciteLive/state';
import { deviceConnect } from '../../lib/onDevice/engine';
import { isDevVariant } from '../../lib/variant';
import { onDeviceReciteOn } from '../../lib/release/onDeviceRecite';
import { useReduceMotion } from '../../design/motion';
import { t } from '../../i18n';

/** What the mic does while reciting: follow along (free), or follow and mark mistakes (Check). */
export type LiveMode = 'recite' | 'check';

/** The microphone: off, asking for it, on, paused (the take goes on), refused, or failed to start. */
export type MicStatus = 'off' | 'starting' | 'on' | 'paused' | 'denied' | 'error';

/**
 * The checker's events are applied at most this often (ms): the first at once, those that follow within the window
 * together (Revisely Dev's long takes, Nov 20 2026). Each event was a render of the whole reader, and a resume replays
 * every event of the take at once: about 300 for Majd's 3.5 minutes, each a full re-render on the phone.
 */
let LIVE_BATCH_MS = process.env.NODE_ENV === 'test' ? 0 : 100;
/** Tests apply each event at once (the default under Jest, where each event is its own act), or batch as the app does. */
export function setLiveBatchForTests(ms: number): void {
  LIVE_BATCH_MS = ms;
}

/**
 * After Stop, the checker's final answer has this long (ms); then the summary shows what the take found, marked
 * unfinished, and a final answer that comes later replaces it (long takes, Nov 20 2026: Majd's Stop spun until he left).
 */
export const STOP_BUDGET_MS = 5000;
let stopBudgetMs = STOP_BUDGET_MS;
/** Tests shorten the wait (and put it back with no argument). */
export function setStopBudgetForTests(ms: number = STOP_BUDGET_MS): void {
  stopBudgetMs = ms;
}
/** How long Stop waits for the final answer at most: the checking sheet's line fills over it (RECITE-11). */
export function stopBudget(): number {
  return stopBudgetMs;
}

/** Failures a take ends on without what it found being kept: the checker's gate (the Premium page opens instead). */
const GATE_FAILURES = new Set(['check_locked', 'premium_required']);

/** What ended a take: Stop tapped, the app left, iOS took the microphone, or a spot test reached its end. */
type StopWhy = 'tap' | 'background' | 'mic-lost' | 'reached';

/**
 * A take of a long recitation's chain that has rolled over (lib/reciteLive/chain, RECITE-22): its number, its state (its
 * final answer still to come, or come), where its audio began in the chain and how long it ran (s).
 */
interface PriorLink extends ChainLink {
  no: number;
  secs: number;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** E2E builds: a recorded take instead of the microphone and the checker (lib/e2e/reciteLive). */
const e2e = process.env.EXPO_PUBLIC_E2E === '1' ? (require('../../lib/e2e/reciteLive') as typeof import('../../lib/e2e/reciteLive')) : null;

/**
 * Whether to tell the checker about words shown by hand (contract draft 5: a hinted word counts as helped, never as a
 * mistake for being hinted; the server ignores frames it doesn't know).
 */
const SEND_HINTS = true;

/**
 * A take started from the reader starts anywhere on the page (Majd, Nov 14 2026: "it should assume it's anywhere on
 * that page"): the checker finds where (`locked`). A server that doesn't look starts at the page's first ayah, as
 * before, and the phone sees that from its first cursor (lib/reciteLive/state).
 */
export const START_ANYWHERE = true;

/**
 * A take from the reader's mic may start anywhere in the Qur'an (Majd, Nov 15 2026: step 2 of search and follow-along;
 * protocol 7): when the page doesn't match, the checker looks in the whole Qur'an and the reader turns to where it
 * locks. Never for a span (a spot test, a voice search's ayahs): those know where they are.
 */
export const START_IN_QURAN = true;

/** The page's last ayah: the start frame's `startBy`. */
function lastAyahOf(page: number): [number, number] {
  const verses = versesOnPage(page);
  const last = verses[verses.length - 1] ?? { sura: 1, ayah: 1 };
  return [last.sura, last.ayah];
}

let realConnect: LiveConnect | null = null;
/** The checker's live socket, made on first use. */
const defaultConnect: LiveConnect = (start, handlers) => {
  if (!realConnect) {
    const r = currentRelease();
    const server = socketFeed({
      token: async () => (await getAuth().currentUser?.getIdToken()) ?? null,
      app: `${r.version ?? '?'} (${r.build ?? '?'}) ${r.channel ?? 'dev'} ${r.updateShort ?? 'embedded'}`,
    });
    // On the phone's engine when it can (lib/reciteLive/where): Revisely Dev, and the store app once on-device Recite is
    // released (release/onDeviceRecite). Otherwise the server.
    realConnect = onDeviceReciteOn() ? deviceConnect(server) : server;
  }
  return realConnect(start, handlers);
};

/**
 * The start frame for a take on `page`, with the account's settings (contract draft 5): anywhere on the page
 * (`startBy`, the page's last ayah), or from its first ayah; or over a given span (lib/reciteLive/span): a stretch of
 * ayahs (a spot test, from its first ayah to its last), or the ayahs a voice search found (the start
 * looked for only there).
 */
export function startFrameFor(
  page: number,
  mode: LiveMode,
  settings: ReciteCheckSettings,
  anywhere: boolean = START_ANYWHERE,
  span: TakeSpan | null = null,
  /** A long recitation's next take: looked for from this ayah, not the page's first (lib/reciteLive/chain `nextTakeFrom`). */
  startAt: [number, number] | null = null,
): StartFrame {
  const top = versesOnPage(page)[0] ?? { sura: 1, ayah: 1 };
  const first = startAt && !span ? { sura: startAt[0], ayah: startAt[1] } : top;
  const startBy = span ? span.startBy : anywhere ? lastAyahOf(page) : undefined;
  return {
    type: 'start',
    s: span ? span.from[0] : first.sura,
    a: span ? span.from[1] : first.ayah,
    s2: span?.to ? span.to[0] : null,
    a2: span?.to ? span.to[1] : null,
    mon: settings.munfasil,
    mot: settings.muttasil,
    aar: settings.aared,
    letters: true,
    tajweed: checkLevel(settings) === 'strict',
    // "Help improve mistake detection" (RECITE-26): Revisely Dev's, and the store app's once its release switch is on
    // (lib/release/trainingTakes). Until then the store app never asks, and never says a take was kept.
    keep: keepsTakes(settings),
    follow: mode === 'recite',
    // Mark mistakes: the summary at once, where a slip went a moment later (contract draft 8)
    ...(mode === 'check' ? { namesAfter: true } : {}),
    // Revisely Dev's "Check again at Stop" (ONDEV-6): the summary at Stop's B; off, A.
    ...(checksAgainAtStop(mode, settings) ? { stopCheck: true } : {}),
    ...(startBy ? { startBy } : {}),
    ...(startBy && !span && START_IN_QURAN ? { startIn: 'quran' as const } : {}),
    // The checker's guess before it's sure (protocol 9; older checkers ignore the field).
    ...(startBy ? { guess: true } : {}),
    // Each word as it finishes, for the bar's line (RECITE-29); off until the frames are on Dev.
    ...(wordLineOn() ? { words: true } : {}),
    // The audio 4:1 (contract "ADPCM uplink"), if the checker's `ready` agrees; Revisely Dev only until Majd's word.
    ...(devAreaOn('reciteExtras') ? { audio: 'adpcm' as const } : {}),
  };
}

/** The state a take begins in: looking for its start on the page, or at the frame's first ayah. */
function connectingFor(frame: StartFrame, words: QuranWords): LiveState {
  const first = words.verseFirstWord(frame.s, frame.a);
  return liveConnecting(frame.startBy ? { anywhereFrom: first } : { start: first });
}

/**
 * Whether a take keeps its audio (RMEM-6): with Mark mistakes (a take Recite remembers, which the audio stays with),
 * Save recordings on (the default) and a revision day. Recite alone keeps nothing.
 */
export function keepsAudio(mode: LiveMode, saveRecording: boolean, day: string | null): boolean {
  return mode === 'check' && saveRecording && day != null;
}

/** Revisely Dev only: a breadcrumb on each page-turn decision at a page's end (numbers only, never words or audio). */
function turnTrail(step: string, data: Record<string, unknown>): void {
  if (!isDevVariant()) return;
  Sentry.addBreadcrumb({ category: 'recite', message: `page turn: ${step}`, data });
}

/** How long the reciter's place stays on a page's last word before the next page shows anyway (RECITE-30). */
export const LAST_WORD_WAIT_MS = 1500;

/**
 * A live take on the reader (Revisely Dev): the microphone streams to the checker's `/live`, and its events become
 * what the page and the bar show (lib/reciteLive/state). The reciter's place turns the page; a page turned by hand
 * tells the checker where to look (`seek`). Leaving the app ends the take. The take's audio stays on the phone for
 * resuming (lib/reciteLive/socket). A take with Mark mistakes also keeps its audio for that revision day, with the take
 * (lib/reciteLive/takeRecording, `keepsAudio`), whatever ends it: never as a recording of its own.
 */
export function useLiveRecitation({
  settings,
  currentPage,
  onShowPage,
  onRecitedPast,
  onEndOfPages,
  nextPage,
  recordingDay = null,
  onRecordingSaved,
  connect = defaultConnect,
}: {
  settings: ReciteCheckSettings;
  currentPage: number;
  /** Turns the screen to a page; false when it doesn't hold that page (a session's pager holds its day's alone). */
  onShowPage: (page: number) => boolean | void;
  /**
   * The take turned the page because the reciter went on past it: their place moved on from a word of `from`, or `from`'s
   * last ayah was said (RECITE-30). A session marks `from` revised, as a swipe off it does (RECITE-9). A turn to where the
   * checker first found the reciter, or to a page shown by hand, isn't one.
   */
  onRecitedPast?: (from: number, to: number) => void;
  /** The last ayah of `page` said, and the screen holds no next page (a session's last page): RECITE-30's end. */
  onEndOfPages?: (page: number) => void;
  /**
   * The page the screen shows after `page` (null: its pages end there). By default the Qur'an's next. A session's next
   * page need not follow on: a memorizer's pages jump from one surah to another (Majd's run …, 340, 341, then 562).
   */
  nextPage?: (page: number) => number | null;
  /** The revision day a take's audio belongs to (null: nothing is kept). */
  recordingDay?: string | null;
  /** A take's audio was saved (its record notes it). */
  onRecordingSaved?: (saved: SavedTake) => void;
  connect?: LiveConnect;
}) {
  // A long recitation is a chain of takes (lib/reciteLive/chain, RECITE-22): `cur` is the take taking the microphone now,
  // kept in a ref as well so a rollover moves exactly what has been applied; `prior` the takes rolled over. What the
  // screens see (`state`) is one take, `chainView` of both: for a take that never rolls over, `cur` itself.
  const curRef = useRef<LiveState>(LIVE_IDLE);
  const [cur, setCur] = useState<LiveState>(LIVE_IDLE);
  /** Every change to the current take's state goes through here (the ref first, then a render). */
  const update = useCallback((fn: (s: LiveState) => LiveState) => {
    const next = fn(curRef.current);
    if (next === curRef.current) return;
    curRef.current = next;
    setCur(next);
  }, []);
  const priorRef = useRef<PriorLink[]>([]);
  const [priorTick, setPriorTick] = useState(0);
  /** The prior links' connections while their answers are to come, and the timers that settle them without one. */
  const linkConns = useRef(new Map<number, LiveConnection>());
  const linkTimers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  /** The current link's number (a connection's events go to the link it was opened for), and the take's own. */
  const linkNo = useRef(0);
  const takeNo = useRef(0);
  /** When the current take started (performance.now(): a clock for durations, never moved); null before the first. */
  const startedAt = useRef<number | null>(null);
  /** The chain's samples before the current link's first. */
  const linkStart = useRef(0);
  /** The take may roll over: one from the mic, not a span (a spot test, a voice search's ayahs). */
  const chainable = useRef(false);
  /** The link whose next take's instance has been woken (WARM_NEXT_S). */
  const warmedFor = useRef(0);
  const updatePrior = useCallback((no: number, fn: (s: LiveState) => LiveState) => {
    let changed = false;
    priorRef.current = priorRef.current.map((l) => {
      if (l.no !== no) return l;
      const s = fn(l.state);
      if (s === l.state) return l;
      changed = true;
      return { ...l, state: s };
    });
    if (changed) setPriorTick((n) => n + 1);
  }, []);
  /** The chain let go: every prior link's connection closed, its timer cleared. */
  const resetChain = useCallback(() => {
    for (const t of linkTimers.current.values()) clearTimeout(t);
    linkTimers.current.clear();
    const conns = [...linkConns.current.values()];
    linkConns.current.clear();
    if (priorRef.current.length) {
      priorRef.current = [];
      setPriorTick((n) => n + 1);
    }
    linkStart.current = 0;
    savedAudio.current = null;
    for (const c of conns) c.close();
  }, []);
  const state = useMemo(
    () => chainView(priorRef.current, { state: cur, offset: linkStart.current / SAMPLE_RATE }),
    // priorTick: the prior links changed (their refs are read here).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cur, priorTick],
  );
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const reduceMotion = useReduceMotion();
  const reduceMotionRef = useRef(reduceMotion);
  reduceMotionRef.current = reduceMotion;
  const [mode, setMode] = useState<LiveMode | null>(null);
  const [mic, setMic] = useState<MicStatus>('off');
  // The take's time: outside React state, so its second-by-second ticks re-render only what shows it (lib/reciteLive/takeClock).
  const [clock] = useState(createTakeClock);
  // The take's own numbers (JavaScript stalls, event-to-screen time, the checker's lag): lib/reciteLive/takeStats.
  const [stats] = useState(() =>
    createTakeStats({
      now: () => Date.now(),
      every: (fn, ms) => setInterval(fn, ms),
      clear: (h) => clearInterval(h as ReturnType<typeof setInterval>),
      heap: () =>
        (globalThis as { HermesInternal?: { getInstrumentedStats?: () => { js_heapSize?: number } } }).HermesInternal?.getInstrumentedStats?.()
          ?.js_heapSize ?? null,
    }),
  );
  /** After Stop: the summary shows what the take found once STOP_BUDGET_MS passes without a final answer. */
  const stopBudget = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearBudget = useCallback(() => {
    if (stopBudget.current) clearTimeout(stopBudget.current);
    stopBudget.current = null;
  }, []);
  /** This take's long-take numbers have gone (once a take, whatever its answer). */
  const reportedLong = useRef(false);
  // A sound and a tap as a mistake is marked (Settings → Mushaf and Recite → Sounds while you recite; lib/reciteLive/mistakeCue).
  /** Android's mistake sound, taken out of the microphone's audio before anything else has it. */
  const [cueFilter] = useState(createCueFilter);
  const [cue] = useState(() => {
    const sound = (which: CueSound) => {
      if (soundToKeepOut()) cueFilter.played(which);
      playCueSound(which);
    };
    return createMistakeCue({ now: () => Date.now(), sound, tap: playCueTap });
  });
  const soundRef = useRef(settings.mistakeSound);
  soundRef.current = settings.mistakeSound;
  const [words, setWords] = useState<QuranWords | null>(getQuranWords());
  const wordsRef = useRef(words);
  wordsRef.current = words;
  const conn = useRef<LiveConnection | null>(null);
  const source = useRef<AudioSource | null>(null);
  const samples = useRef(0);
  const turningTo = useRef<number | null>(null);
  const pageRef = useRef(currentPage);
  pageRef.current = currentPage;
  const onShowPageRef = useRef(onShowPage);
  onShowPageRef.current = onShowPage;
  const onRecitedPastRef = useRef(onRecitedPast);
  onRecitedPastRef.current = onRecitedPast;
  const onEndOfPagesRef = useRef(onEndOfPages);
  onEndOfPagesRef.current = onEndOfPages;
  const nextPageRef = useRef(nextPage);
  nextPageRef.current = nextPage;
  const [owner] = useState(() => `recite-live-${Math.random().toString(36).slice(2)}`);
  const recordingRef = useRef<TakeRecording | null>(null);
  const [recording, setRecording] = useState(false);
  // After Stop, a long recitation's recording as saved (its file joined the day's recordings): Your recitation on an
  // earlier take's mark reads it there, as a past take's does (RECITE-22). `savedTick` shows the screen it came.
  const savedAudio = useRef<TakeFile | null>(null);
  const [, setSavedTick] = useState(0);
  // The take went with Help improve mistake detection on: the checker stores it (its `done` no longer says so; a `kept` event
  // follows, after the phone has hung up).
  const [testData, setTestData] = useState(false);
  const onSavedRef = useRef(onRecordingSaved);
  onSavedRef.current = onRecordingSaved;
  // Paused (Majd, Nov 15 2026: listening mid-take ended it, with no way back): the microphone is off and the take goes
  // on, on the same connection, from where it was. `reopen` starts this take's microphone (or E2E's tone) again.
  const [paused, setPaused] = useState(false);
  // The connection too slow for the take's audio: the checker this far behind what was recorded (slowAfterBeat).
  const [slow, setSlow] = useState(false);
  const behindBefore = useRef<number | null>(null);
  const pausedRef = useRef(false);
  const reopen = useRef<(() => Promise<AudioSource>) | null>(null);
  // "Your recitation": the take's connection, kept until the take is closed (its audio stays on the phone for resuming),
  // and when the cursor first reached each word, in seconds of the take (for a mark that carries no time of its own).
  const lastConn = useRef<LiveConnection | null>(null);
  const wordTimes = useRef(new Map<number, number>());
  /** A spot test's last word (a span with an end): it stops by itself once the checker has decided it. */
  const endWord = useRef<number | null>(null);
  // For the Stop trace (lib/reciteLive/stopTrace), read when Stop is tapped.
  const traceRef = useRef({ state, mode });
  traceRef.current = { state, mode };
  // Events waiting to be applied together (LIVE_BATCH_MS), and when they last were.
  const queued = useRef<LiveEvent[]>([]);
  const batchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastApplied = useRef(0);
  // When the oldest event waiting arrived, and that of the last batch applied (for event-to-screen time).
  const queuedSince = useRef<number | null>(null);
  const appliedFrom = useRef<number | null>(null);
  /** Everything waiting, applied in one update, in the order it came. */
  const applyQueued = useCallback(() => {
    if (batchTimer.current) clearTimeout(batchTimer.current);
    batchTimer.current = null;
    const batch = queued.current;
    if (!batch.length) return;
    queued.current = [];
    appliedFrom.current = queuedSince.current;
    queuedSince.current = null;
    lastApplied.current = Date.now();
    update((s) => batch.reduce(applyEvent, s));
  }, [update]);
  /** `e` for the take's next update. */
  const queue = useCallback((e: LiveEvent) => {
    queued.current.push(e);
    if (queuedSince.current == null) queuedSince.current = Date.now();
    // The final answer and a failure show at once; so does an event after a quiet moment. Those that follow within
    // LIVE_BATCH_MS wait for one update together.
    const wait = e.type === 'done' || e.type === 'error' || LIVE_BATCH_MS <= 0 ? 0 : lastApplied.current + LIVE_BATCH_MS - Date.now();
    if (wait <= 0) applyQueued();
    else if (!batchTimer.current) batchTimer.current = setTimeout(applyQueued, wait);
  }, [applyQueued]);
  /** A new take, or the take let go: nothing waiting carries over. */
  const dropQueued = useCallback(() => {
    if (batchTimer.current) clearTimeout(batchTimer.current);
    batchTimer.current = null;
    queued.current = [];
    queuedSince.current = null;
  }, []);
  useEffect(() => () => dropQueued(), [dropQueued]);
  // Each batch on screen: how long its oldest event waited (the take's numbers).
  useEffect(() => {
    const from = appliedFrom.current;
    appliedFrom.current = null;
    if (from != null) stats.applied(from);
  }, [state, stats]);
  // The take's `ready`s (a second one is a resume), the furthest audio time the cursor has shown, and while a re-check
  // replays the take, the time it must pass before its cursor shows again.
  const readies = useRef(0);
  // The take's counts for the checker's take line (Recite due diligence, row 2): Not a mistake, Put back, peeks.
  const counts = useRef({ notMistake: 0, putBack: 0, peeks: 0 });
  const shownT = useRef(0);
  const replayUntil = useRef<number | null>(null);
  /** The current link's seconds of audio, and where it began in the chain (s). */
  const linkSecs = useCallback(() => (samples.current - linkStart.current) / SAMPLE_RATE, []);
  const linkOffset = useCallback(() => linkStart.current / SAMPLE_RATE, []);
  /** Rolls the take over to the next (set below, once the connections can be opened). */
  const rollOverRef = useRef<(capDone: LiveEvent | null) => boolean>(() => false);
  /** Each event the take receives: its type to the Stop trace, then the live state. */
  const onEvent = useCallback((e: LiveEvent) => {
    // The checker's own cap (15 minutes of a take's audio) while the reciter goes on: the next take starts at once
    // (RECITE-22). Normally the take has rolled over before it, at a pause.
    if (
      e.type === 'done' &&
      e.result.why === 'too_long' &&
      chainable.current &&
      source.current &&
      curRef.current.status === 'listening' &&
      curRef.current.start != null &&
      rollOverRef.current(e)
    ) {
      return;
    }
    if (e.type === 'ready') {
      readies.current++;
      // A resume onto a checker that holds less than the page shows: it checks the take again from there.
      if (readies.current > 1 && (e.from ?? 0) / SAMPLE_RATE < shownT.current - 1) replayUntil.current = shownT.current;
      // A resume measures the connection afresh: the held audio going out again is no slow connection (RECITE-5).
      if (readies.current > 1) {
        behindBefore.current = null;
        setSlow(false);
      }
    }
    let replayed = false;
    if (replayUntil.current != null) {
      if (replayedUpTo(replayUntil.current, e)) replayUntil.current = null;
      else replayed = true;
    }
    // A re-check's times start again from 0: not the checker's lag (the E2E long take read 306 s).
    stats.event(e, linkSecs(), replayed);
    // A re-check catching up: its cursor waits, and a mark its search took back stays gone (lib/reciteLive/state).
    if (replayed) {
      const again = asReplayed(curRef.current, e);
      if (again.type !== e.type) {
        queue(again);
        return;
      }
      e = again;
    }
    // The checker sends its place only as it moves; after a resume, that can be to where the page already shows it.
    if (e.type === 'at' && readies.current > 1) queue(SEARCH_OVER);
    if (e.type === 'at' && e.t != null) shownT.current = Math.max(shownT.current, e.t);
    // A new mistake while reciting: its sound and tap at once (never one called Not a mistake, or after Stop).
    if (e.type === 'mark' && traceRef.current.state.status === 'listening' && !traceRef.current.state.dismissed.includes(e.mark.id)) {
      // Revisely Dev's until the next release.
      cue.mark(e.mark, soundRef.current && traceRef.current.mode === 'check' && devAreaOn('reciteExtras'));
    }
    // The checker's heartbeat is for the connection and the numbers, and a slow connection's note (lib/reciteLive/socket).
    if (e.type === 'beat') {
      if (e.rx != null) {
        const behind = linkSecs() - e.rx;
        const before = behindBefore.current;
        // While a re-check catches up it is behind by design: measured again from the first beat after it.
        behindBefore.current = replayed ? null : behind;
        setSlow((was) => slowAfterBeat(was, behind, before, replayed));
      }
      return;
    }
    stopTrace.event(e.type);
    // Found elsewhere in the Qur'an (protocol 7): a breadcrumb for any report that follows (numbers only; the checker
    // keeps where every kept take locked).
    if (e.type === 'locked' && e.where === 'quran') {
      Sentry.addBreadcrumb({ category: 'recite', message: 'locked elsewhere in the Quran', data: { page: getQuranWords()?.pageOf(e.w) } });
    }
    // In the chain's seconds (the take's recording runs across a long recitation's takes).
    if (e.type === 'at' && !wordTimes.current.has(e.w)) wordTimes.current.set(e.w, e.t != null ? e.t + linkOffset() : samples.current / SAMPLE_RATE);
    // Where the slips went, after the summary is up (namesAfter): its rows ease in rather than push the rest down at once
    if (e.type === 'into' && e.names.length && !reduceMotionRef.current) {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    queue(e);
  }, [queue, stats, cue, linkSecs, linkOffset]);

  /** An event from a take rolled over: its final answer, where its slips went, what it decided before them. */
  const onLinkEvent = useCallback(
    (no: number, e: LiveEvent) => {
      if (e.type === 'beat') return;
      const link = priorRef.current.find((l) => l.no === no);
      if (!link) return;
      updatePrior(no, (s) => {
        const next = applyEvent(s, e);
        // Its connection failed before its answer: what it found stands, unfinished.
        return next.status === 'failed' ? settleLink(next, link.secs) : next;
      });
      if (e.type === 'done' || e.type === 'error') {
        const timer = linkTimers.current.get(no);
        if (timer) clearTimeout(timer);
        linkTimers.current.delete(no);
      }
    },
    [updatePrior],
  );
  /** A rolled-over take's connection closed: its audio goes with it, and without its answer what it found stands. */
  const onLinkClose = useCallback(
    (no: number) => {
      linkConns.current.delete(no);
      const timer = linkTimers.current.get(no);
      if (timer) clearTimeout(timer);
      linkTimers.current.delete(no);
      const link = priorRef.current.find((l) => l.no === no);
      if (link) updatePrior(no, (s) => (s.status === 'done' ? s : settleLink(s, link.secs)));
    },
    [updatePrior],
  );
  /** What the current link does when its connection closes (the microphone stops; E2E's tone). */
  const closeCurrent = useRef<() => void>(() => undefined);
  /** How takes connect: the checker's socket, or E2E's stand-ins (kept for the links that follow). */
  const connectRef = useRef<LiveConnect>(connect);
  /** Where the take ran and why (null until a connection has said `ready`, and where nothing routed it). */
  const ranWhere = useRef<WhereAnswer | null>(null);
  /** A link's connection, its events to the link it was opened for. */
  const openLink = useCallback(
    (frame: StartFrame): LiveConnection => {
      const no = linkNo.current;
      const holder: { c: LiveConnection | null } = { c: null };
      const c = connectRef.current(frame, {
        onEvent: (e) => {
          // By `ready` a take is where it will stay; a recitation of several takes ran on the phone only if all did.
          if (e.type === 'ready') ranWhere.current = joinWhere(ranWhere.current, holder.c?.ranWhere?.() ?? null);
          if (no === linkNo.current) onEvent(e);
          else onLinkEvent(no, e);
        },
        onClose: () => {
          if (no !== linkNo.current) {
            onLinkClose(no);
            return;
          }
          stopTrace.step('closed');
          if (conn.current === holder.c) conn.current = null;
          closeCurrent.current();
        },
      });
      holder.c = c;
      conn.current = c;
      lastConn.current = c;
      return c;
    },
    [onEvent, onLinkEvent, onLinkClose],
  );

  /** The take's recording, kept once the microphone has stopped (on the screen's way out too). */
  const finishRecording = useCallback(() => {
    const rec = recordingRef.current;
    recordingRef.current = null;
    setRecording(false);
    if (!rec) return;
    const forTake = takeNo.current;
    const chained = linkStart.current > 0;
    rec
      .finish()
      .then((saved) => {
        stopTrace.step(saved ? 'recording-saved' : 'recording-none');
        if (!saved) return;
        onSavedRef.current?.(saved);
        // The earlier takes' audio is in that file alone now (their connections let theirs go).
        if (!chained) return;
        void takeFile(saved.recordingId).then((file) => {
          if (!file || takeNo.current !== forTake || linkStart.current === 0) return;
          savedAudio.current = file;
          setSavedTick((n) => n + 1);
        });
      })
      .catch((err) => {
        stopTrace.step('recording-failed');
        logger.warn('The take’s recording was not saved', err);
      });
  }, []);

  /** Stop and Pause: the tenth of a second the filter may still hold goes on first. */
  const letGo = useRef<() => void>(() => undefined);

  const stopMic = useCallback(async () => {
    const src = source.current;
    source.current = null;
    const wasPaused = pausedRef.current;
    pausedRef.current = false;
    if (!src && !wasPaused) return;
    setPaused(false);
    if (src) await src.stop().catch(() => undefined);
    stopTrace.step('mic-off');
    finishRecording();
    await setAudioMode(false).catch(() => undefined);
    stopTrace.step('audio-mode');
    setMic('off');
  }, [finishRecording]);

  /** The current link's `end`: on Revisely Dev with its counts (what it showed, the taps, its resumes). */
  const endFrame = useCallback((): Exclude<ClientFrame, StartFrame> => {
    if (!devAreaOn('reciteExtras')) return { type: 'end' };
    const st = curRef.current;
    return {
      type: 'end',
      counts: {
        shown: Object.keys(st.marks).length + Object.keys(st.removed).length,
        ...counts.current,
        resumes: Math.max(0, readies.current - 1),
      },
    };
  }, []);

  /** Stop: the audio ends, the checker sends its final answer, the live marks stay meanwhile. */
  const stopFor = useCallback(
    (why: StopWhy) => {
      letGo.current();
      const t = traceRef.current;
      stopTrace.stop({
        mode: `${t.mode ?? '?'}${why === 'tap' ? '' : ` (${why})`}`,
        status: t.state.status,
        seconds: clock.get(),
        take: t.state.take,
        socket: conn.current?.status?.(),
      });
      stopHearing();
      // Stop, or a spot test's end: felt, and heard once the microphone is off (RECITE-53).
      const asked = why === 'tap' || why === 'reached';
      const heard = source.current != null;
      if (asked) takeCue.stopping();
      void stopMic().then(() => {
        if (asked) takeCue.stopped(soundRef.current, heard);
      });
      conn.current?.send(endFrame());
      applyQueued();
      update((s) => liveStopping(s));
      // The summary within a few seconds, whatever the checker does: what the take found, if its answer is late.
      clearBudget();
      stopBudget.current = setTimeout(() => {
        stopBudget.current = null;
        applyQueued();
        // A long recitation's takes rolled over still without their answers: what each found stands too.
        const chained = priorRef.current.length > 0;
        for (const l of priorRef.current) {
          if (l.state.status === 'done') continue;
          const timer = linkTimers.current.get(l.no);
          if (timer) clearTimeout(timer);
          linkTimers.current.delete(l.no);
          updatePrior(l.no, (s) => (s.status === 'done' ? s : settleLink(s, l.secs)));
        }
        update((s) => {
          if (s.status !== 'checking') return s;
          const settled = chained ? settleLink(s, linkSecs()) : settleUnfinished(s, clock.get());
          if (settled !== s) {
            stopTrace.step('unfinished', conn.current?.status?.());
            stats.stop(clock.get());
            reportUnfinishedTake({ why: 'late', mode: traceRef.current.mode ?? '?', socket: conn.current?.status?.(), stats: stats.snapshot() });
          }
          return settled;
        });
      }, stopBudgetMs);
    },
    [stopMic, clock, applyQueued, clearBudget, stats, endFrame, update, updatePrior, linkSecs],
  );
  const stop = useCallback(() => stopFor('tap'), [stopFor]);

  /** Throw the take away (the screen left): nothing more comes. */
  const cancel = useCallback(() => {
    dropQueued();
    clearBudget();
    stats.stop(clock.get());
    // Let go between Stop and the summary (the reader left while it checked): Sentry hears of it, with the numbers.
    // The take itself is kept by Recite's memory (components/reciteMemory/useRememberTake), unfinished.
    stopTrace.abandon(stats.snapshot() as unknown as Record<string, unknown>);
    stopHearing();
    lastConn.current = null;
    void stopMic();
    conn.current?.close();
    conn.current = null;
    resetChain();
    update(() => LIVE_IDLE);
    setMode(null);
  }, [stopMic, dropQueued, clearBudget, stats, clock, resetChain, update]);

  /**
   * Roll the take over to the next (RECITE-22): the current take ends (`end`, or the checker's cap already ended it) and
   * waits for its answer as a link of the chain; the next starts at once on the page on screen, as any take from the mic
   * does, and the microphone's samples go to it from the cut on. At the checker's cap, the cut is where the checker
   * stopped hearing (CAP_S): what was sent past it, held by the take's connection, goes to the next take first.
   */
  const rollOver = useCallback(
    (capDone: LiveEvent | null): boolean => {
      const a = conn.current;
      const take = traceRef.current.mode;
      const qw = wordsRef.current ?? getQuranWords();
      if (!a || !take || !qw) return false;
      applyQueued();
      const secs = linkSecs();
      const no = linkNo.current;
      let done = curRef.current;
      const cutState = done;
      // Cut mid-word (the cap, or at once near it): this take judged only up to what it had decided (lib/reciteLive/chain).
      const upTo = judgedUpTo(done);
      if (capDone) done = applyEvent(done, capDone);
      else {
        a.send(endFrame());
        done = liveStopping(done);
      }
      const ran = capDone ? Math.min(secs, CAP_S) : secs;
      priorRef.current = [...priorRef.current, { no, state: done, offset: linkOffset(), secs: ran, ...(upTo != null ? { upTo } : {}) }];
      linkConns.current.set(no, a);
      if (done.status !== 'done') {
        linkTimers.current.set(
          no,
          setTimeout(() => {
            linkTimers.current.delete(no);
            updatePrior(no, (s) => (s.status === 'done' ? s : settleLink(s, ran)));
          }, LINK_ANSWER_MS),
        );
      }
      setPriorTick((n) => n + 1);
      // The next take: the samples from the cut on.
      const next = nextLinkStart(capDone != null, linkStart.current, samples.current, SAMPLE_RATE);
      const tail = next.tail && a.audioClip ? a.audioClip(next.tail[0], next.tail[1]) : null;
      linkStart.current = next.start;
      linkNo.current = no + 1;
      readies.current = 0;
      shownT.current = 0;
      replayUntil.current = null;
      behindBefore.current = null;
      setSlow(false);
      counts.current = { notMistake: 0, putBack: 0, peeks: 0 };
      // From the ayah the reciter is continuing in, to the end of its page (and anywhere in the Qur'an).
      const from = nextTakeFrom(qw, cutState);
      const frame = startFrameFor(from?.page ?? pageRef.current, take, settingsRef.current, START_ANYWHERE, null, from?.from ?? null);
      update(() => connectingFor(frame, qw));
      const b = openLink(frame);
      // A second at a time, as the microphone's frames come (an encoded block holds at most 65,535 samples).
      if (tail) for (let i = 0; i < tail.length; i += SAMPLE_RATE) b.sendAudio(tail.subarray(i, i + SAMPLE_RATE));
      // Numbers only: where in the take it rolled over, and why.
      Sentry.addBreadcrumb({ category: 'recite', message: 'take rolled over', data: { secs: Math.round(secs), why: capDone ? 'cap' : 'pause', link: no } });
      if (process.env.EXPO_PUBLIC_E2E === '1') {
        // eslint-disable-next-line no-console
        console.log(`[e2e] recite-live rolled over at ${Math.round(secs)} s (${capDone ? 'cap' : 'pause'})`);
      }
      return true;
    },
    [applyQueued, linkSecs, linkOffset, endFrame, updatePrior, update, openLink],
  );
  rollOverRef.current = rollOver;

  /**
   * The microphone's samples: to the current link's connection, the take's recording and the clock; then, past
   * ROLL_FROM_S of the link's audio, whether it's time to roll over. `take`: the take the microphone was opened for.
   */
  const feedAudio = useCallback(
    (take: number, pcm: Int16Array) => {
      if (take !== takeNo.current) return;
      const c = conn.current;
      if (!c) return;
      c.sendAudio(pcm);
      recordingRef.current?.add(pcm);
      const before = Math.floor(samples.current / SAMPLE_RATE);
      samples.current += pcm.length;
      if (Math.floor(samples.current / SAMPLE_RATE) !== before) clock.set(Math.floor(samples.current / SAMPLE_RATE));
      if (!chainable.current || pausedRef.current || !source.current) return;
      // Wake an instance for the next take while this one holds its own (once a link).
      if (linkSecs() >= WARM_NEXT_S && warmedFor.current !== linkNo.current) {
        warmedFor.current = linkNo.current;
        warmUpReciteCheck();
      }
      if (linkSecs() < ROLL_FROM_S) return;
      const qw = wordsRef.current ?? getQuranWords();
      if (qw && rolloverDue(curRef.current, qw, linkSecs())) rollOver(null);
    },
    [clock, linkSecs, rollOver],
  );
  letGo.current = () => {
    for (const part of cueFilter.flush()) feedAudio(takeNo.current, part);
  };

  const start = useCallback(
    async (take: LiveMode, span: TakeSpan | null = null) => {
      if (source.current) return;
      if (conn.current) {
        // The take before has its final answer and only waits for where its slips went (namesAfter): it ends here.
        if (traceRef.current.state.status !== 'done') return;
        conn.current.close();
        conn.current = null;
      }
      resetChain();
      // A new take: its own links, its own microphone; it may chain unless it's a span (which has its own end).
      takeNo.current++;
      startedAt.current = performance.now();
      linkNo.current++;
      chainable.current = span == null;
      stopHearing();
      pausedRef.current = false;
      setPaused(false);
      lastConn.current = null;
      wordTimes.current = new Map();
      dropQueued();
      clearBudget();
      reportedLong.current = false;
      readies.current = 0;
      counts.current = { notMistake: 0, putBack: 0, peeks: 0 };
      shownT.current = 0;
      replayUntil.current = null;
      cue.reset();
      cueFilter.flush();
      setMic('starting');
      clock.set(0);
      samples.current = 0;
      behindBefore.current = null;
      setSlow(false);
      endWord.current = null;
      /** The page the take starts on: the span's first ayah's (turned to), or the one on screen. */
      const startPage = (qw: QuranWords) => {
        if (!span) return pageRef.current;
        const page = qw.pageOf(qw.verseFirstWord(span.from[0], span.from[1]));
        if (page !== pageRef.current) {
          turningTo.current = page;
          if (onShowPageRef.current(page) === false) turningTo.current = null;
        }
        endWord.current = spanEndWord(qw, span);
        return page;
      };
      // The inlined variable folds this branch away in every other build.
      if (process.env.EXPO_PUBLIC_E2E === '1' && e2e?.e2eReciteLiveOn()) {
        // eslint-disable-next-line no-console
        console.log('[e2e] recite-live take starting');
        let qw: QuranWords;
        try {
          qw = await loadQuranWords();
        } catch (err) {
          logger.warn('E2E live take: the word data did not load', err);
          setMic('error');
          return;
        }
        setWords(qw);
        const page = startPage(qw);
        const frame = startFrameFor(page, take, settings, START_ANYWHERE, span);
        setTestData(frame.keep);
        setMode(take);
        update(() => connectingFor(frame, qw));
        stats.start();
        // A long take (long takes, Nov 20 2026): the real socket to a stand-in checker, the microphone's frames 10 a
        // second as the native module sends them (lib/e2e/reciteLive), `speed` times as many for a long session.
        const long = e2e.e2eLongTakeMinutes() > 0;
        connectRef.current = long ? e2e.e2eLongConnect() : e2e.e2eLiveConnect();
        closeCurrent.current = () => {
          const tone = source.current;
          source.current = null;
          void tone?.stop();
          setMic('off');
        };
        openLink(frame);
        recordingRef.current = keepsAudio(take, settings.saveRecording, recordingDay)
          ? startTakeRecording({ day: recordingDay as string, page })
          : null;
        setRecording(recordingRef.current != null);
        let second = 0;
        const thisTake = takeNo.current;
        const openTone = async (): Promise<AudioSource> => {
          if (long) {
            const b64 = e2e.e2eToneFrameBase64();
            const speed = e2e.e2eLongSpeed();
            const frames = setInterval(() => {
              for (let i = 0; i < speed; i++) feedAudio(thisTake, decodePcm(b64));
            }, 100);
            return {
              stop: async () => {
                clearInterval(frames);
              },
            };
          }
          const tick = setInterval(() => {
            clock.set(clock.get() + 1);
            recordingRef.current?.add(e2e.e2eToneSecond(second++));
          }, 1000);
          return {
            stop: async () => {
              clearInterval(tick);
            },
          };
        };
        reopen.current = openTone;
        source.current = await openTone();
        setMic('on');
        // eslint-disable-next-line no-console
        console.log('[e2e] recite-live take started');
        return;
      }
      try {
        let perm = await getRecordingPermissionsAsync();
        if (!perm.granted && perm.canAskAgain) perm = await requestRecordingPermissionsAsync();
        if (!perm.granted) {
          setMic('denied');
          return;
        }
        const qw = await loadQuranWords();
        setWords(qw);
        const page = startPage(qw);
        const frame = startFrameFor(page, take, settings, START_ANYWHERE, span);
        setTestData(frame.keep);
        claimAudio('recorder', owner);
        getRecitation().stop();
        setMode(take);
        update(() => connectingFor(frame, qw));
        stats.start();
        connectRef.current = connect;
        closeCurrent.current = () => void stopMic();
        ranWhere.current = null;
        const c = openLink(frame);
        recordingRef.current = keepsAudio(take, settings.saveRecording, recordingDay)
          ? startTakeRecording({ day: recordingDay as string, page })
          : null;
        setRecording(recordingRef.current != null);
        const thisTake = takeNo.current;
        const handlers = {
          // The current link's connection, whichever it is: a long recitation's next take gets the samples from its start.
          onAudio: (pcm: Int16Array) => {
            takeCue.audio(pcm);
            for (const part of cueFilter.feed(pcm)) feedAudio(thisTake, part);
          },
          // iOS took the microphone (a call, headphones out): the take ends there.
          onStop: () => stopFor('mic-lost'),
        };
        const openMic = async (): Promise<AudioSource> => {
          await enterRecordingMode();
          try {
            return await startMicStream(handlers);
          } catch (err) {
            if (!isAudioSessionError(err)) throw err;
            await wait(400);
            await enterRecordingMode();
            return await startMicStream(handlers);
          }
        };
        reopen.current = openMic;
        source.current = await openMic();
        if (conn.current !== c) {
          await stopMic();
          return;
        }
        setMic('on');
        takeCue.listening(soundRef.current);
      } catch (err) {
        logger.warn('Could not start a live recitation check', err);
        // (openLink set it: the narrowing above can't see that.)
        (conn.current as LiveConnection | null)?.close();
        conn.current = null;
        await stopMic();
        // The microphone never started: nothing was heard to keep.
        finishRecording();
        setMic('error');
        update((s) => (s.status === 'connecting' ? { ...s, status: 'failed', failure: 'server' } : s));
      }
    },
    [connect, owner, settings, stopFor, stopMic, recordingDay, finishRecording, clock, dropQueued, clearBudget, cue, resetChain, update, openLink, feedAudio, stats],
  );

  /**
   * Pause: the microphone goes off and nothing is sent; the take stays open on the checker, its marks and place on the
   * page. Playback mode, so what plays meanwhile (Hear it) comes from the speaker.
   */
  const pause = useCallback(async () => {
    const src = source.current;
    if (!src || !conn.current || pausedRef.current) return;
    pausedRef.current = true;
    letGo.current();
    source.current = null;
    setPaused(true);
    setMic('paused');
    // However long the pause, the take stays open on the checker (it lets a take go after 30 s without a frame).
    conn.current.hold?.(true);
    takeCue.stopping();
    await src.stop().catch(() => undefined);
    await setAudioMode(false).catch(() => undefined);
    // Resumed or closed meanwhile: that says its own.
    if (pausedRef.current) takeCue.stopped(soundRef.current);
  }, []);

  /** Resume the same take: its microphone again, its audio on to the same connection, from where it was. */
  const resume = useCallback(async () => {
    const open = reopen.current;
    if (!pausedRef.current || !conn.current || !open) return;
    stopHearing();
    takeCue.tapped(soundRef.current);
    setMic('starting');
    try {
      claimAudio('recorder', owner);
      const src = await open();
      if (!pausedRef.current || !conn.current) {
        await src.stop().catch(() => undefined);
        return;
      }
      source.current = src;
      conn.current.hold?.(false);
      pausedRef.current = false;
      setPaused(false);
      setMic('on');
      takeCue.listening(soundRef.current);
    } catch (err) {
      logger.warn('Could not resume the live recitation', err);
      setMic('paused');
    }
  }, [owner]);

  /**
   * The reciter's own voice at a mark ("Your recitation", RECITE-10): the phrase the mistake is in, whole for a short
   * ayah (lib/reciteLive/phrase), from when the cursor reached each word. Before the word data has loaded, or for a
   * phrase the cursor never reached, the mark's own second (a little before and after), or around when the cursor
   * reached that word or the one before. Null when the take's audio isn't held (E2E's recorded take) or the moment
   * isn't known.
   */
  const phraseFor = useCallback((m: Mark): Clip | null => {
    const words = getQuranWords();
    const timeOf = (w: number) => wordTimes.current.get(w) ?? null;
    // The phrase ends where the reciter Hear it plays stops too, so both play the same words (RECITE-36).
    return words ? clipOf(words, m, timeOf, samples.current / SAMPLE_RATE, hearPhraseEnabled() ? endsWhereHeard(words) : undefined) : null;
  }, []);
  const clipSeconds = useCallback(
    (m: Mark): [number, number] | null => {
      if (getQuranWords()) {
        const clip = phraseFor(m);
        return clip ? [clip.from, clip.to] : null;
      }
      const timeOf = (w: number) => wordTimes.current.get(w) ?? null;
      if (m.t) return [m.t[0] - 0.6, m.t[1] + 0.4];
      const at = timeOf(m.w) ?? timeOf(m.w - 1);
      return at != null ? [at - 1.2, at + 1.2] : null;
    },
    [phraseFor],
  );
  /**
   * Where a moment of the take (in the chain's seconds) is held: the current link's connection (a take that never rolled
   * over holds all of it there), or, for an earlier link of a long recitation, the take's recording: read back from its
   * file while it is recorded, and after Stop from the file as saved (earlier links keep no audio in memory). Null:
   * nowhere (the recording wasn't kept: Save recordings off, or not yet saved).
   */
  const clipSource = useCallback((range: [number, number]): 'link' | 'recording' | 'saved' | null => {
    const linkHas = !!lastConn.current?.audioClip;
    const off = linkStart.current / SAMPLE_RATE;
    if (off === 0) return linkHas ? 'link' : null;
    if (range[0] >= off - 0.05 && linkHas) return 'link';
    if (recordingRef.current?.clip) return 'recording';
    if (savedAudio.current?.there()) return 'saved';
    return linkHas && range[1] > off ? 'link' : null;
  }, []);
  /** Whether Your recitation has something to play for `m` (cheap: nothing is cut). */
  const hasClip = useCallback(
    (m: Mark): boolean => {
      const range = clipSeconds(m);
      return range != null && clipSource(range) != null;
    },
    [clipSeconds, clipSource],
  );
  const clipFor = useCallback(
    (m: Mark): Int16Array | null => {
      const range = clipSeconds(m);
      const from = range ? clipSource(range) : null;
      if (!range || !from) return null;
      const off = linkStart.current / SAMPLE_RATE;
      const pcm =
        from === 'link'
          ? (lastConn.current?.audioClip?.(Math.max(0, range[0] - off), range[1] - off) ?? null)
          : from === 'recording'
            ? (recordingRef.current?.clip?.(Math.max(0, range[0]), range[1]) ?? null)
            : (savedAudio.current?.read(Math.max(0, range[0]), range[1]) ?? null);
      return pcm && pcm.length > 0 ? pcm : null;
    },
    [clipSeconds, clipSource],
  );

  /**
   * A label for the checker ("Not a mistake", or taking it back): on the take's connection while it's live; after its
   * final answer the connection has gone, so over HTTP, and only for a kept take (only those are stored). Before, a
   * "Not a mistake" tapped after Stop, on the card or the summary, never reached the checker.
   */
  const testDataRef = useRef(testData);
  testDataRef.current = testData;
  /**
   * The take of a long recitation's chain that holds mark `id`: the current link (null), or a link rolled over. A shared
   * id is the current link's, as the screens show it (lib/reciteLive/chain).
   */
  const linkOf = useCallback((id: string): PriorLink | null => {
    const c = curRef.current;
    if (c.marks[id] || c.removed[id]) return null;
    for (let i = priorRef.current.length - 1; i >= 0; i--) {
      const l = priorRef.current[i];
      if (l.state.marks[id] || l.state.removed[id]) return l;
    }
    return null;
  }, []);
  const label = useCallback(
    (what: 'dismiss' | 'undismiss', id: string) => {
      // Its own take's: on that take's connection while its answer is to come, else over HTTP by its take id.
      const link = linkOf(id);
      const s = link ? link.state : curRef.current;
      if (s.status === 'done') {
        // A take on the phone is kept under the name the server gave it (ONDEV-4, lib/onDevice/takeReport).
        if (s.take && testDataRef.current) {
          if (ranWhere.current?.on === 'phone') void labelPhoneTake(what, s.take, id, Date.now());
          else void sendLabel(what, s.take, id, Date.now());
        }
        return;
      }
      (link ? linkConns.current.get(link.no) : conn.current)?.send({ type: what, id });
    },
    [linkOf],
  );

  /** "Not a mistake": off the page at once, and told to the checker (a label for the lab). It can be put back. */
  const dismiss = useCallback(
    (id: string) => {
      const link = linkOf(id);
      label('dismiss', id);
      counts.current.notMistake++;
      applyQueued();
      if (link) updatePrior(link.no, (s) => dismissMark(s, id));
      else update((s) => dismissMark(s, id));
    },
    [label, applyQueued, linkOf, update, updatePrior],
  );

  /** Put back (Undo, or the summary's Removed list): the mark returns, and the checker takes the label back. */
  const restore = useCallback(
    (id: string) => {
      if (!traceRef.current.state.removed[id]) return;
      const link = linkOf(id);
      label('undismiss', id);
      counts.current.putBack++;
      applyQueued();
      if (link) updatePrior(link.no, (s) => restoreMark(s, id));
      else update((s) => restoreMark(s, id));
    },
    [label, applyQueued, linkOf, update, updatePrior],
  );

  /** When the cursor first reached `w`, in seconds of the take (Recite's memory keeps it for ▶ on a right try). */
  const wordTime = useCallback((w: number): number | null => wordTimes.current.get(w) ?? null, []);

  /** A word or an ayah shown by hand (hidden view), told to the checker as information. */
  const hint = useCallback((w: number, what: 'word' | 'ayah') => {
    counts.current.peeks++;
    if (SEND_HINTS) conn.current?.send({ type: 'hint', w, what });
  }, []);

  /** Done with the take: back to idle (the summary closed). */
  const clear = useCallback(() => {
    dropQueued();
    clearBudget();
    stopTrace.end();
    stopHearing();
    lastConn.current = null;
    void stopMic();
    conn.current?.close();
    conn.current = null;
    resetChain();
    update(() => LIVE_IDLE);
    setMode(null);
  }, [stopMic, dropQueued, clearBudget, resetChain, update]);

  // The reciter's place turns the page.
  const live = state.status === 'listening';
  /** The page of the reciter's place as last shown (null before the checker has found them, or after a page turned by hand). */
  const cursorPage = useRef<number | null>(null);
  const turnTo = useCallback((page: number, recitedPast: boolean) => {
    const from = pageRef.current;
    turningTo.current = page;
    // A page the screen doesn't hold (past a session's pages: the reciter read on where it doesn't go) isn't turned to.
    const shown = onShowPageRef.current(page);
    turnTrail('jump', { from, to: page, recitedPast, shown: shown !== false });
    if (shown === false) {
      turningTo.current = null;
      return;
    }
    if (recitedPast && page > from) onRecitedPastRef.current?.(from, page);
  }, []);
  /**
   * `page`'s last ayah said: the screen's next page shows and waits for the reciter (RECITE-30), and `page` counts as
   * recited past. One that follows on in the Qur'an is the take's own turn: the checker reads on into it. One that doesn't
   * shows as a page turned by hand would, and the checker looks for the reciter on it: a session's next page after a
   * jump (J6: Majd's session went 341 then 562, so the turn to 342, a page it doesn't hold, never came). No next page: the
   * end of what the screen holds (a session's end card).
   */
  /** The page the screen shows after `page`: a session's next page, else the Qur'an's (null: nothing after it). */
  const nextOf = useCallback((page: number): number | null => (nextPageRef.current ? nextPageRef.current(page) : page < 604 ? page + 1 : null), []);
  const turnPast = useCallback(
    (page: number) => {
      const next = nextOf(page);
      if (next == null) {
        turnTrail('end', { page });
        onEndOfPagesRef.current?.(page);
        return;
      }
      if (next === page + 1) {
        turnTo(next, true);
        return;
      }
      // Not the take's own turn (turningTo stays unset): the page-change effect below sends the checker to look there.
      const shown = onShowPageRef.current(next);
      turnTrail('jump', { from: page, to: next, recitedPast: true, shown: shown !== false });
      if (shown !== false) onRecitedPastRef.current?.(page, next);
    },
    [turnTo, nextOf],
  );
  // A later page shows at once; an earlier one once the place has held there BACK_HOLD_MS (RECITE-48: a step back over a
  // page's edge is mostly the checker's own, gone again within a second). The hold runs from the place's first step onto an
  // earlier page while it stays on earlier pages, and turns to where the place is then.
  const backHold = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dropBackHold = useCallback(() => {
    if (backHold.current) clearTimeout(backHold.current);
    backHold.current = null;
  }, []);
  useEffect(() => dropBackHold, [dropBackHold]);
  const cursorRef = useRef(state.cursor);
  cursorRef.current = state.cursor;
  useEffect(() => {
    if (!live || state.cursor == null || !words) {
      if (!live) {
        cursorPage.current = null;
        dropBackHold();
      }
      return;
    }
    const page = words.pageOf(state.cursor);
    const was = cursorPage.current;
    cursorPage.current = page;
    const shown = pageRef.current;
    const turn = cursorTurn(words, shown, state.cursor, was != null, nextOf);
    if (turn !== 'back') dropBackHold();
    if (turn === 'forward' || turn === 'now') turnTo(page, was === shown);
    else if (turn === 'back' && !backHold.current) {
      backHold.current = setTimeout(() => {
        backHold.current = null;
        const w = cursorRef.current;
        if (w == null || pageRef.current !== shown || cursorTurn(words, shown, w, true, nextOf) !== 'back') return;
        turnTrail('back', { from: shown, to: words.pageOf(w) });
        turnTo(words.pageOf(w), false);
      }, BACK_HOLD_MS);
    }
  }, [live, state.cursor, words, turnTo, nextOf, dropBackHold]);

  // The page's last ayah said: the screen's next page shows and waits for the reciter (turnPast, RECITE-30; Majd, Nov 25 2026:
  // "when i finish reciting the last verse it should automatically take me to the next page and wait for me to begin if
  // i didn't already"). Once, as `said` reaches that last word with the reciter's place on the page. A stretch with an
  // end of its own (a spot test) stops there instead.
  const saidUpTo = state.saidUpTo;
  const saidBefore = useRef<number | null>(null);
  useEffect(() => {
    const before = saidBefore.current;
    saidBefore.current = live ? saidUpTo : null;
    if (!live || saidUpTo == null || !words || endWord.current != null) return;
    const page = pageRef.current;
    const last = words.pageRange(page)[1] - 1;
    // Where the page turn at a page's end decides, for Revisely Dev's breadcrumbs (J6, Nov 26 2026: the frames came, the
    // page didn't turn on a phone).
    if (saidUpTo >= last - 1) {
      turnTrail('said', { page, said: saidUpTo, last, before, cursor: state.cursor, cursorPage: cursorPage.current });
    }
    if (cursorPage.current !== page) return;
    if (saidUpTo >= last && (before == null || before < last)) turnPast(page);
  }, [live, saidUpTo, words, turnPast]);

  // The same once the reciter's place has stayed on the page's last word for LAST_WORD_WAIT_MS: in a noisy room the
  // checker's `said` often never reaches that word until the next one is begun (its voice detector stays on), so the page
  // waited for the next ayah (Majd, Nov 26 2026, in a revision session: "homie it didn't work"). On the lab's golden
  // takes with background babble, `said` reached the page's last word before the place moved on at 40 of 218 page ends;
  // at 168 of the rest the place sat on that word, 3 s at the median.
  const cursorNow = state.cursor;
  useEffect(() => {
    if (!live || cursorNow == null || !words || endWord.current != null) return;
    const page = pageRef.current;
    if (cursorPage.current !== page || cursorNow !== words.pageRange(page)[1] - 1) return;
    const timer = setTimeout(() => {
      if (pageRef.current === page) turnPast(page);
    }, LAST_WORD_WAIT_MS);
    return () => clearTimeout(timer);
  }, [live, cursorNow, words, turnPast]);

  // A spot test stops by itself once the checker has decided its last word (reciting on would add "Added after the
  // end" marks).
  useEffect(() => {
    const end = endWord.current;
    if (end == null || !live || saidUpTo == null || saidUpTo < end) return;
    endWord.current = null;
    stopFor('reached');
  }, [live, saidUpTo, stopFor]);

  // The recording keeps the pages it turned through, as the reader's own recordings do.
  useEffect(() => {
    recordingRef.current?.pageAt(currentPage);
  }, [currentPage]);

  // A page turned by hand: tell the checker where to look.
  useEffect(() => {
    if (turningTo.current === currentPage) {
      turningTo.current = null;
      return;
    }
    cursorPage.current = null;
    dropBackHold();
    if (!conn.current || !words || state.status !== 'listening') return;
    const w = words.pageRange(currentPage)[0];
    // The current take's checker (a long recitation's next take may still be starting: it looks on this page instead).
    if (checkerLooks(curRef.current)) {
      // The reciter is somewhere on this page: the checker looks for where, as at the take's start (protocol 6).
      conn.current.send({ type: 'seek', w, startBy: lastAyahOf(currentPage) });
      applyQueued();
      update((s) => seekOnPage(s, w));
      return;
    }
    conn.current.send({ type: 'seek', w });
    // Only a page change sends it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage]);

  // Leaving the app ends the take (the final answer comes when it's back).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      stopTrace.step(`app:${s}`);
      if (s === 'background' && (source.current || pausedRef.current)) stopFor('background');
    });
    return () => sub.remove();
  }, [stopFor]);

  // The Stop trace: the final answer came, or the take failed (the bar says so, so the trace has ended).
  const status = state.status;
  const failure = state.failure;
  useEffect(() => {
    if (status === 'done') {
      clearBudget();
      stopTrace.step(isUnfinished(traceRef.current.state) ? 'summary-unfinished' : 'done', conn.current?.status?.());
      stats.stop(clock.get());
      if (process.env.EXPO_PUBLIC_E2E === '1') {
        // eslint-disable-next-line no-console
        const links = priorRef.current.length + 1;
        console.log(`[e2e] take stats ${JSON.stringify({ unfinished: isUnfinished(traceRef.current.state), links, ...stats.snapshot() })}`);
        e2e?.e2eTakeEnded(stats.snapshot(), links);
      }
      if (!reportedLong.current) {
        reportedLong.current = true;
        reportLongTake({ mode: traceRef.current.mode ?? '?', unfinished: isUnfinished(traceRef.current.state), stats: stats.snapshot() });
      }
    } else if (status === 'failed') {
      clearBudget();
      // A take that had found its start keeps what it found, unfinished, with its summary (long takes, Nov 20 2026):
      // before, a lost connection showed "Couldn't reach…" in the bar and the take was gone. The checker's gate isn't
      // one: the Premium page opens instead.
      if (traceRef.current.state.start != null && !GATE_FAILURES.has(failure ?? '')) {
        stats.stop(clock.get());
        reportUnfinishedTake({ why: 'failed', mode: traceRef.current.mode ?? '?', failure, socket: conn.current?.status?.(), stats: stats.snapshot() });
        update((s) => (s.status === 'failed' ? settleUnfinished(s, clock.get()) : s));
        return;
      }
      stopTrace.end();
    }
  }, [status, failure, clearBudget, stats, clock, update]);

  // A long recitation's next take failed (it couldn't start, the connection was lost): the recitation ends there, with
  // what every take found, its end unchecked (RECITE-22). The microphone has stopped with the connection.
  const curStatus = cur.status;
  const curFailure = cur.failure;
  useEffect(() => {
    if (curStatus !== 'failed' || priorRef.current.length === 0) return;
    reportUnfinishedTake({ why: 'failed', mode: traceRef.current.mode ?? '?', failure: curFailure, socket: conn.current?.status?.(), stats: stats.snapshot() });
    update((s) => (s.status === 'failed' ? settleLink(s, linkSecs()) : s));
  }, [curStatus, curFailure, update, stats, linkSecs]);

  // Leaving the screen throws the take away.
  useEffect(() => () => cancel(), [cancel]);

  // VoiceOver hears where the take started, once the checker has found it (while listening, from a search).
  const startBefore = useRef<number | null>(null);
  const searched = state.anywhere && checkerLooks(state);
  useEffect(() => {
    const before = startBefore.current;
    startBefore.current = state.start;
    if (before != null || state.start == null || !live || !searched || !words) return;
    const r = words.ref(state.start);
    AccessibilityInfo.announceForAccessibility(t('reciteLive.startedAt', { place: spokenText(placeOfAyah(ayahKey(r.sura, r.ayah))) }));
  }, [state.start, live, searched, words]);

  // A long recitation's takes, for Recite's memory (the lab's labels go by each take's id).
  const links = useMemo(
    () => (priorRef.current.length ? chainTakes([...priorRef.current.map((l) => l.state), cur]) : null),
    // priorTick: the prior links changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cur, priorTick],
  );
  // The take as Recite's memory keeps it: with what came after its unfinished summary, which the screen holds (RECITE-11).
  // The take itself while nothing is held.
  const kept = useMemo(() => {
    const prior = priorRef.current;
    if (!cur.late?.length && !prior.some((l) => l.state.late?.length)) return { state, links };
    const answered = prior.map((l) => ({ ...l, state: withLate(l.state) }));
    const now = withLate(cur);
    return {
      state: chainView(answered, { state: now, offset: linkStart.current / SAMPLE_RATE }),
      links: answered.length ? chainTakes([...answered.map((l) => l.state), now]) : null,
    };
    // priorTick: the prior links changed (their refs are read here).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, links, cur, priorTick]);
  /** The summary opened again: what came after its unfinished summary shows now (RECITE-11), on every link of the take. */
  const showLate = useCallback(() => {
    for (const l of priorRef.current) if (l.state.late?.length) updatePrior(l.no, withLate);
    update(withLate);
  }, [update, updatePrior]);

  return {
    state,
    /** A long recitation's takes (RECITE-22): each one's checker take and first word; null for a take that never rolled over. */
    links,
    /** The take and its links as kept: `state` and `links` themselves unless an answer is held (RECITE-11). */
    kept,
    showLate,
    /** The running (or last) take's mode; null when idle. */
    mode,
    mic,
    /** The take is being kept as a recording (Save recordings on). */
    recording,
    /** The take went to the checker with Help improve mistake detection on (it is stored there). */
    testData,
    /** The take's time in seconds, as of now (read it when needed; `clock` re-renders what shows it). */
    get seconds() {
      return clock.get();
    },
    /** The take's own number: one more at each start (0 before the first). What tells a new take, whatever its state (RMEM-1). */
    get takeNo() {
      return takeNo.current;
    },
    /** When the take started (the mic tapped; performance.now()), for what the reciter saw in its first seconds (RECITE-50). */
    get startedAt(): number | null {
      return startedAt.current;
    },
    /** The take's own numbers (JavaScript stalls, event-to-screen time, the checker's lag), as of now (RECITE-50). */
    takeStats: () => stats.snapshot(),
    /** Where the take ran and why, for its record (ONDEV-4). */
    get ranWhere(): WhereAnswer | null {
      return ranWhere.current;
    },
    clock,
    words,
    /** The first word recited (where the score's pages and the summary start); null while the checker looks for it. */
    startWord: state.start,
    active: state.status !== 'idle',
    /** The take is paused: the microphone off, the take open (Resume carries on). */
    paused,
    /** The checker has fallen behind a slow connection (the bar says so, quietly). */
    slow,
    start,
    stop,
    pause,
    resume,
    hasClip,
    clipFor,
    phraseFor,
    wordTime,
    cancel,
    clear,
    dismiss,
    restore,
    hint,
  };
}
