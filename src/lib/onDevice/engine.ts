// The Recite engine on this phone (modules-dev/recite-engine, Revisely Dev's builds only): the bridge the local transport
// uses, and where takes go. A build with the stub, or with no data pack yet, has no open engine, so takes stay on the
// server (lib/reciteLive/where).
//
// What opens it: Recite's pack once it is whole on this phone (packRun), decrypted natively and read in place; else, for
// a build that carries the replay stand-in, a recorded take's frames at Documents/recite-replay/frames.jsonl.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { File, Paths } from 'expo-file-system';
import { getAuth } from 'firebase/auth';
import { AppState } from 'react-native';
import { loadQuranWords } from '../recite/quranWords';
import type { FinalResult } from '../reciteLive/contract';
import type { LiveConnect, StartFrame } from '../reciteLive/feed';
import { reachedWord, recitedEnough } from '../reciteLive/takeEnough';
import type { EngineBridge } from '../reciteLive/localFeed';
import { clipSender } from '../reciteLive/clipSender';
import { routedFeed } from '../reciteLive/route';
import { EngineInfo, isReplayEngine, NotOpen, parseEngineInfo, stopCheckOffered, wantedWhere } from '../reciteLive/where';
import { reciteWhere } from '../reciteLive/whereSettings';
import { benchRunning } from './benchBusy';
import { runSpeedCheck, speedKeeper, type SpeedRun } from './speedCheck';
import { postSecond, reportPhoneTake } from './takeReport';
import { logger } from '../logger';
import { knownOffline } from '../networkState';
import { isDevVariant } from '../variant';
import { coreLine } from './coreInfo';
import { runEngineTest, type EngineTestRun } from './engineTest';
import { selfCheckFromOpen, type SelfCheck } from './selfCheck';

type EngineModule = typeof import('../../../modules-dev/recite-engine');
type Native = NonNullable<EngineModule['default']>;

function native(): Native | null {
  if (!isDevVariant()) return null;
  try {
    return (require('../../../modules-dev/recite-engine') as EngineModule).default ?? null;
  } catch {
    return null;
  }
}

/** The native engine for the transport; null in the store app and in Dev builds from before it. */
export function engineBridge(): EngineBridge | null {
  const m = native();
  if (!m?.engineStart || !m.engineFeed || !m.engineControl || !m.engineFinish || !m.engineClose) return null;
  const { engineStart, engineFeed, engineControl, engineFinish, engineClose, engineClip } = m;
  return {
    start: (frame) => engineStart.call(m, frame, openEngineInfo()?.hop ?? 0.5),
    feed: (take, pcm) => engineFeed.call(m, take, pcm),
    control: (take, frame) => engineControl.call(m, take, frame),
    finish: (take) => engineFinish.call(m, take),
    close: (take) => engineClose.call(m, take),
    ...(engineClip ? { clip: (take: number, s0: number, s1: number) => engineClip.call(m, take, s0, s1) } : {}),
    onFrames: (listener) => {
      const sub = m.addListener('onEngineFrames', listener);
      return () => sub.remove();
    },
  };
}

/** The open engine's rc_info; null while none is open. */
export function openEngineInfo(): EngineInfo | null {
  const m = native();
  return m?.engineInfo ? parseEngineInfo(m.engineInfo()) : null;
}

let opening: Promise<void> | null = null;
/** Takes open now, wherever they run: releasing the engine closes every take, so the self-check never does it under one. */
let openTakes = 0;
/** What the last open of a pack came to: the bench records its self-check, a refused open included. */
let lastPackOpen: {
  packId: string;
  /** The parts it was handed (the small part only to an engine that has the small check). */
  parts: readonly string[];
  opened: { ok: boolean; code: number; error?: string; info?: string };
} | null = null;
/** A pack that didn't open this run for another reason than its data (memory, a model): not decrypted again until the next. */
let refusedPack: string | null = null;
const RC_ERR_DATA = -2;
/** enginePackOpen: the sealed files failed the reader's checks before rc_open (a damaged file, a lost key). */
const PACK_DAMAGED = -20;

/** The first engine with the small check (recite-core #107 and #108: RECITE_SMALL_CHECK's ears, the pack's `small` part). */
const SMALL_FROM = [0, 2, 4] as const;

/** Whether an engine of this version ("recite-core 0.2.4") opens the pack's small part. */
export function takesSmallPart(version: string): boolean {
  const m = /(\d+)\.(\d+)\.(\d+)/.exec(version);
  if (!m) return false;
  const v = [Number(m[1]), Number(m[2]), Number(m[3])];
  for (let i = 0; i < 3; i++) if (v[i] !== SMALL_FROM[i]) return v[i] > SMALL_FROM[i];
  return true;
}

/** Opens the engine from the pack when it is here. True once it is open. */
async function openFromPack(m: Native): Promise<boolean> {
  if (!m.enginePackOpen) return false;
  const core = coreLine(m);
  // Neither the stub nor the replay stand-in can read a pack: it isn't decrypted for them, and they never get to call it bad.
  if (!core || core.stub || core.replay || core.failed) return false;
  const run = require('./packRun') as typeof import('./packRun');
  await run.preparePack();
  const pack = run.packForEngine();
  if (!pack || pack.packId === refusedPack) return false;
  // the small check's ears only for an engine that has it: an older one would decrypt and widen 164 MB it never reads
  const parts = pack.parts.filter((p) => p !== 'small' || takesSmallPart(core.version));
  const r = await m.enginePackOpen(pack.dir, pack.packId, parts, engineOptions());
  lastPackOpen = { packId: pack.packId, parts, opened: r };
  if (r.ok) followPack(run);
  if (r.ok) return true;
  logger.warn(`Recite engine: the pack didn't open (${r.code}): ${r.error ?? ''}`);
  if (r.code === RC_ERR_DATA) await run.dropBadPack(pack.packId);
  else if (r.code === PACK_DAMAGED) await run.refetchDamagedPack(pack.packId);
  else refusedPack = pack.packId;
  return false;
}

/**
 * Whether the pack on the phone is newer than the one the open engine was opened from (ONDEV-3; Majd, Dec 10 2026: he
 * downloaded the new pack, and his next take still ran on the old one, which stayed open until the app restarted). A new
 * pack counts once it has every part the open one was handed, so the small check's ears never go missing on the way; the
 * same pack counts once a part has come that the engine takes and wasn't handed.
 */
function packMovedOn(run: typeof import('./packRun'), version: string): boolean {
  const open = lastPackOpen;
  if (!open?.opened.ok) return false;
  const now = run.packForEngine();
  if (!now || now.packId === refusedPack) return false;
  const parts: string[] = now.parts.filter((p) => p !== 'small' || takesSmallPart(version));
  if (now.packId !== open.packId) return open.parts.every((p) => parts.includes(p));
  return parts.some((p) => !open.parts.includes(p));
}

/** Closes an engine still open on an older pack, while no take runs on it, so the next open takes the new one. */
async function closeIfPackMovedOn(m: Native): Promise<void> {
  if (!lastPackOpen?.opened.ok || openTakes > 0 || !m.engineRelease || !openEngineInfo()) return;
  const core = coreLine(m);
  if (!core) return;
  const run = require('./packRun') as typeof import('./packRun');
  await run.preparePack();
  if (!packMovedOn(run, core.version) || openTakes > 0) return;
  logger.log(`Recite engine: a newer pack is here (${run.packForEngine()?.packId ?? '?'}), reopening from it`);
  await m.engineRelease();
  lastPackOpen = null;
}

let packWatch: (() => void) | null = null;

/**
 * Once the engine is open from a pack, a newer one finishing its download reopens it at once (no take running), not at the
 * app's next start; a take that starts first checks again (openNow).
 */
function followPack(run: typeof import('./packRun')): void {
  if (packWatch) return;
  packWatch = run.onPackStatus((s) => {
    if (s.phase === 'ready' && lastPackOpen?.opened.ok) void openNow();
  });
}

/**
 * What the phone's engine runs takes on now, for a screen to say in plain words (Majd, Dec 10 2026: "if i go rn to dev and
 * start a take idk if my fixes r in or not"): the engine's version, the pack it has open, and what that pack turns on.
 * Null while no engine is open from a pack (the server checks takes then).
 */
export interface RunningInfo {
  engine: string | null;
  packId: string;
  /** The pack's name ("pack-dev026-la"): what the engine read from the pack itself. */
  packName: string | null;
  about: import('./pack').PackAbout | null;
}

export function runningInfo(): RunningInfo | null {
  const info = openEngineInfo();
  if (!info || !lastPackOpen?.opened.ok) return null;
  const run = require('./packRun') as typeof import('./packRun');
  return { engine: info.version ?? null, packId: lastPackOpen.packId, packName: info.pack ?? null, about: run.packAbout(lastPackOpen.packId) };
}

/** The replay stand-in's recorded frames, for a build that carries it. */
async function openFromReplay(m: Native): Promise<void> {
  if (!m.engineOpenFiles) return;
  let replay: File;
  try {
    replay = new File(Paths.document, 'recite-replay', 'frames.jsonl');
    if (!replay.exists) return;
  } catch {
    return;
  }
  const r = await m.engineOpenFiles([{ name: 'frames.jsonl', path: replay.uri }], engineOptions());
  if (!r.ok) logger.warn(`Recite engine: didn't open (${r.code}): ${r.error ?? ''}`);
}

/** Opens the engine if there is something to open it with; resolves once that is done. Never rejects. */
function openNow(): Promise<void> {
  if (opening) return opening;
  const m = native();
  if (!m) return Promise.resolve();
  // Open from a pack: a newer one on the phone closes it first (ONDEV-3). Open otherwise (the replay stand-in): nothing to do.
  if (openEngineInfo() && !lastPackOpen?.opened.ok) return Promise.resolve();
  opening = (async () => {
    try {
      await closeIfPackMovedOn(m);
      if (openEngineInfo()) return;
      if (!(await openFromPack(m))) await openFromReplay(m);
    } catch (err) {
      logger.warn('Recite engine: open failed', err);
    } finally {
      opening = null;
    }
  })();
  return opening;
}

/** Opens the engine in the background if there is something to open it with. Never throws. */
export function warmEngine(): void {
  void openNow();
}

/**
 * The reader has opened (packTrigger): the engine opens now, while the reciter finds the place, when takes may run on
 * the phone. Before, only a take opened it, so the first take after every cold start went to the server (Majd, Dec 6
 * 2026: "i'll set it as my phone model and next thing i know it says server").
 */
export function warmForReader(): void {
  if (wantedWhere(reciteWhere()) !== 'server') warmEngine();
}

/** How long a take that wants the phone waits for the engine to open before the server takes it, whole. */
export const OPEN_WAIT_MS = 8000;

/** The engine's rc_info once it has opened, or null: nothing to open, or not open within OPEN_WAIT_MS. */
export function engineOpened(): Promise<EngineInfo | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(openEngineInfo()), OPEN_WAIT_MS);
    void openNow().then(() => {
      clearTimeout(timer);
      resolve(openEngineInfo());
    });
  });
}

/**
 * Whether the phone's engine has the small check, for Settings › Testing's "Check again at Stop" (ONDEV-6). It opens the
 * engine as the reader does (warmForReader), unless takes are pinned to the server.
 */
export async function engineHasSmallCheck(): Promise<boolean> {
  if (!native()) return false;
  const info = openEngineInfo() ?? (wantedWhere(reciteWhere()) !== 'server' ? await engineOpened() : null);
  return stopCheckOffered(info);
}

/** Why no engine is open now, for a take's summary line (ONDEV-5). */
export function whyNotOpen(): NotOpen {
  const m = native();
  const core = m ? coreLine(m) : null;
  if (!m || !core || core.stub || core.replay || core.failed) return 'no-engine';
  if (opening) return 'opening';
  const phase = (require('./packRun') as typeof import('./packRun')).getPackStatus().phase;
  switch (phase) {
    case 'downloading':
    case 'waiting-for-wifi':
    case 'offline':
    case 'no-space':
    case 'removed':
      return phase;
    case 'unavailable':
    case 'error':
      return 'unavailable';
    case 'ready':
      return 'not-opened';
    default:
      return 'not-downloaded';
  }
}

/**
 * The self-check of the pack on this phone, for the bench's record (ONDEV-1); null with no pack. An engine this opened
 * is closed again, so the bench's memory figures don't carry it, unless a take has started on it meanwhile.
 */
export async function engineSelfCheck(): Promise<SelfCheck | null> {
  const m = native();
  if (!m) return null;
  const wasOpen = !!openEngineInfo();
  await openNow();
  const last = lastPackOpen;
  if (!wasOpen && openTakes === 0 && openEngineInfo()) await m.engineRelease?.();
  // Damaged files say nothing about how the models run on this phone.
  return last && last.opened.code !== PACK_DAMAGED ? selfCheckFromOpen(last.opened, last.packId) : null;
}

/** A clip for the engine's test: its name, its start frame (absent: the Husary clip's) and its samples. */
export interface EngineTestClip {
  key: string;
  start?: StartFrame;
  read: () => Promise<Int16Array>;
}

/**
 * The engine's test on this phone (engineTest.ts): one take per clip, Strict, or words and harakat when the engine has no
 * Strict level (a model that failed its check drops its levels), then the speed check that decides the hop. Null with no
 * real engine, or with a take already running. It counts as a take, so the background speed check stays out of it, and
 * an engine this opened closes again afterwards.
 */
export async function engineTests(
  clips: readonly EngineTestClip[],
  keepGoing: () => boolean,
  onProgress?: (doneSec: number, totalSec: number) => void,
): Promise<{ runs: EngineTestRun[]; speed: SpeedRun | null } | null> {
  const m = native();
  const bridge = engineBridge();
  if (!m || !bridge || openTakes > 0) return null;
  const wasOpen = !!openEngineInfo();
  // A build from engine 0.2.1 on can read the app's memory now; before it, these stay null.
  const memoryNow = (): number | null => {
    const read = (m as Native & { memoryNowMb?: () => number }).memoryNowMb;
    const mb = read?.call(m);
    return typeof mb === 'number' && mb > 0 ? Math.round(mb * 10) / 10 : null;
  };
  const beforeOpenMb = wasOpen ? null : memoryNow();
  await openNow();
  const afterOpenMb = wasOpen ? null : memoryNow();
  const info = openEngineInfo();
  if (!info || isReplayEngine(info) || openTakes > 0) {
    if (!wasOpen && openTakes === 0 && info) await m.engineRelease?.();
    return null;
  }
  openTakes += 1;
  speed.takeOpened();
  const going = () => AppState.currentState === 'active' && keepGoing();
  const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  try {
    const runs: EngineTestRun[] = [];
    for (const [i, clip] of clips.entries()) {
      const run = await runEngineTest({
        bridge,
        level: info.levels?.includes('strict') ? 'strict' : 'harakat',
        start: clip.start,
        clip: clip.key,
        pcm: await clip.read(),
        hop: info.hop ?? null,
        peakMb: () => m.memoryPeakMb?.() ?? 0,
        memoryNow,
        // The engine opened once, before the first take.
        beforeOpenMb: i === 0 ? beforeOpenMb : null,
        afterOpenMb: i === 0 ? afterOpenMb : null,
        now: () => Date.now(),
        sleep,
        keepGoing: going,
        onProgress,
      });
      runs.push(run);
      if (run.interrupted) return { runs, speed: null };
    }
    const probe = (m as Native & { engineProbe?: () => Promise<number | null> }).engineProbe;
    const checked = probe ? await runSpeedCheck({ probe: () => probe.call(m), calm: going, now: () => Date.now(), sleep }) : null;
    return { runs, speed: checked };
  } finally {
    openTakes = Math.max(0, openTakes - 1);
    speed.takeClosed();
    if (!wasOpen && openTakes === 0 && openEngineInfo()) await m.engineRelease?.();
  }
}

/** One take of the Husary clip (engineTests with that clip alone). */
export async function engineStrictTest(
  pcm: Int16Array,
  keepGoing: () => boolean,
  onProgress?: (doneSec: number, totalSec: number) => void,
): Promise<EngineTestRun | null> {
  const r = await engineTests([{ key: 'clip', read: async () => pcm }], keepGoing, onProgress);
  return r?.runs[0] ?? null;
}

export function __resetEngineForTests(): void {
  opening = null;
  lastPackOpen = null;
  openTakes = 0;
  refusedPack = null;
  packWatch?.();
  packWatch = null;
}

/** The engine's threads (the bench: 1 misses the live pace on a Galaxy A15). Part of the speed result's key. */
const ENGINE_THREADS = 2;
const SPEED_KEY = '@revisely_recite_speed';

/** The phone's speed check (lib/onDevice/speedCheck). A build without `engineProbe` never measures, so `auto` stays on the server. */
const speed = speedKeeper({
  info: openEngineInfo,
  device: () => {
    try {
      return native()?.deviceInfo() ?? null;
    } catch {
      return null;
    }
  },
  threads: ENGINE_THREADS,
  probe: async () => {
    const m = native();
    return m?.engineProbe ? m.engineProbe() : null;
  },
  active: () => AppState.currentState === 'active' && !benchRunning(),
  read: () => AsyncStorage.getItem(SPEED_KEY),
  write: (json) => AsyncStorage.setItem(SPEED_KEY, json),
  reopen: () => {
    const m = native();
    if (!m?.engineRelease) return;
    m.engineRelease()
      .then(() => warmEngine())
      .catch((err: unknown) => logger.warn('Recite engine: reopening failed', err));
  },
  now: () => Date.now(),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  later: (fn, ms) => setTimeout(fn, ms),
  cancel: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  log: (message) => logger.log(message),
});

/** The stored result, read once, the first time a Dev screen or take asks (never as this file is imported). */
let speedLoaded = false;
function loadSpeed(): void {
  if (speedLoaded) return;
  speedLoaded = true;
  void speed.load();
}

/** What the engine opens with: the threads, and this phone's hop once it has been measured. */
export function engineOptions(): string {
  const hop = speed.hop();
  return JSON.stringify({ threads: ENGINE_THREADS, ...(hop ? { hop } : {}) });
}

/** Revisely Dev's takes: each to the phone or the server. */
export function deviceConnect(server: LiveConnect): LiveConnect {
  loadSpeed();
  return routedFeed({
    server,
    engine: engineBridge,
    info: openEngineInfo,
    fastEnough: speed.fastEnough,
    demoted: speed.demoted,
    settings: reciteWhere,
    warm: () => {
      warmEngine();
      speed.schedule();
    },
    opened: engineOpened,
    notOpen: whyNotOpen,
    canClip: () => !knownOffline() && !!getAuth().currentUser,
    clips: (hooks) =>
      clipSender({
        ...hooks,
        post: postSecond,
        online: () => !knownOffline(),
        later: (fn, ms) => setTimeout(fn, ms),
        cancel: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
      }),
    onTakeOpen: () => {
      openTakes += 1;
      speed.takeOpened();
    },
    onTakeClose: () => {
      openTakes = Math.max(0, openTakes - 1);
      speed.takeClosed();
      // a pack that finished downloading during the take: the engine moves to it now, not at the next take's start
      if (openTakes === 0 && lastPackOpen?.opened.ok) void openNow();
    },
    onPhoneEnd: (end) => {
      const info = openEngineInfo();
      const steps = speed.steps();
      void loadQuranWords()
        .then((words) => {
          // Less than an ayah isn't a take (RECITE-27): no line, nothing kept.
          const result = end.result as Partial<FinalResult> | null;
          const first = result?.start ?? result?.from ?? null;
          const last = reachedWord(end.reached, result?.marks ?? []);
          if (end.how === 'done' && (first == null || last == null || !recitedEnough(words, first, last))) return undefined;
          return reportPhoneTake(end, info, { ...(info?.hop ? { hop: info.hop } : {}), ...(steps ? { demoted: steps } : {}) });
        })
        .catch((err: unknown) => logger.warn('Recite: the take’s report failed', err));
      speed.noteTake(end.meter);
    },
    onRouted: (answer) => logger.log(`Recite: on the ${answer.on} (${answer.why}${answer.detail ? `: ${answer.detail}` : ''})`),
  });
}
