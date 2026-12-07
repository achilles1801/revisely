// Where a take runs: on the phone (the engine, lib/reciteLive/localFeed) or on the checker's server (lib/reciteLive/socket).
// One pipeline in two places, chosen per take (on-device-plan.md §12; Revisely Dev only until the release):
// - the phone, with nothing set (Majd, Dec 6 2026: "shouldn't the default now just be the on the phone model since
//   that's what we're gonna release");
// - config/app's `recite.where` (phone, server or auto) moves everyone with no app release;
// - `entitlements/{uid}.reciteWhere`, which no client can write, pins one account to either.
// The account wins over config/app. Whatever asks for the phone, a take the engine can't do goes to the server: no engine
// in this build, no pack, a failed self-check, a level it doesn't run. The take's summary then says so and why (ONDEV-5).
// This phone's own choice (Settings → Testing → Recite runs on) is gone: it said "server" with no way to tell why.

import type { StartFrame } from './feed';

export type RunsOn = 'phone' | 'server';
export type WhereSetting = RunsOn | 'auto';

/** rc_info's JSON (recite_core.h): a missing key means no. */
export interface EngineInfo {
  version?: string;
  pack?: string;
  hop?: number;
  levels?: string[];
  can?: {
    letters?: boolean;
    tajweed?: boolean;
    names?: boolean;
    startBy?: boolean;
    startIn?: boolean;
    controls?: boolean;
    clips?: boolean;
    /** The fast final marks' small check is on, with its three ears (engine 0.2.4): stopCheck can change a summary. */
    small?: boolean;
  };
  self_check?: { ran?: boolean; ok?: boolean; max_diff?: number; models?: { v7?: ModelCheck; v5?: ModelCheck } };
}

/** One model's load-time check in rc_info. */
export interface ModelCheck {
  ran?: boolean;
  ok?: boolean;
}

const passed = (m: ModelCheck | undefined): boolean => m?.ran === true && m.ok === true;

/**
 * The models this take needs ran their load-time check and passed. The overall `ok` says only that every model that ran
 * passed, so it holds when none did; and one failed model mustn't keep takes that don't use it off the phone.
 */
export function selfCheckPasses(start: StartFrame, info: EngineInfo): boolean {
  const models = info.self_check?.models;
  return passed(models?.v7) && (levelOf(start) !== 'strict' || passed(models?.v5));
}

export function parseEngineInfo(json: string | null | undefined): EngineInfo | null {
  if (!json) return null;
  try {
    const x = JSON.parse(json) as unknown;
    return x && typeof x === 'object' && !Array.isArray(x) ? (x as EngineInfo) : null;
  } catch {
    return null;
  }
}

/** A setting from config/app or a stored choice; anything else is no setting at all. */
export function whereSetting(raw: unknown): WhereSetting | null {
  return raw === 'phone' || raw === 'server' || raw === 'auto' ? raw : null;
}

/** An account's pin: `auto` isn't one. */
export function wherePin(raw: unknown): RunsOn | null {
  return raw === 'phone' || raw === 'server' ? raw : null;
}

/** The stand-in that plays a recorded take's frames (the private repo's replay engine). It judges nothing: no take goes to it. */
export const isReplayEngine = (info: EngineInfo): boolean => /replay/.test(info.version ?? '');

/** The take's level, as the engine's `levels` name it. */
export function levelOf(start: StartFrame): 'recite' | 'harakat' | 'strict' {
  if (start.follow) return 'recite';
  return start.tajweed ? 'strict' : 'harakat';
}

/** What the engine lacks for this take, or null when it can run it. */
export function engineLacks(start: StartFrame, info: EngineInfo): string | null {
  const level = levelOf(start);
  if (!info.levels?.includes(level)) return `level:${level}`;
  const can = info.can ?? {};
  if (!can.controls) return 'controls';
  if (start.startBy && !can.startBy) return 'startBy';
  if (start.startIn && !can.startIn) return 'startIn';
  if (level !== 'recite') {
    if (start.letters && !can.letters) return 'letters';
    if (start.tajweed && !can.tajweed) return 'tajweed';
    if (start.namesAfter && !can.names) return 'names';
  }
  return null;
}

/** Whether "Check again at Stop" is offered (ONDEV-6): the phone's engine has the small check, so B can change a summary. */
export const stopCheckOffered = (info: EngineInfo | null | undefined): boolean => info?.can?.small === true;

/** What a take runs on when nothing is set (BEHAVIOUR.md ONDEV-4). */
export const WHERE_DEFAULT: RunsOn = 'phone';

/** Who asks for where takes run: the account's pin, else config/app. */
export interface WhereSettings {
  pin: RunsOn | null;
  /** config/app's `recite.where`; null while unset. */
  config: WhereSetting | null;
}

/** What the settings ask for: the account, then config/app, else the phone. */
export const wantedWhere = (s: WhereSettings): WhereSetting => s.pin ?? s.config ?? WHERE_DEFAULT;

export interface WhereInput {
  pin: RunsOn | null;
  /** config/app's `recite.where`; null while unset. */
  config: WhereSetting | null;
  /** The open engine's rc_info; null: no engine (a stub build, no pack, not opened). */
  engine: EngineInfo | null;
  /** The phone passed its own speed check; null: not known yet. Only `auto` asks. */
  fastEnough: boolean | null;
  /** It measured fast enough, and takes that fell behind have moved it to the server until its next clean check. */
  demoted?: boolean;
  start: StartFrame;
}

/**
 * Why a take ran where it did, so the share of takes on the server can be counted with its reasons (plan §12). Who
 * chose (`pin`: the account; `config`: config/app, or nothing set; `forced`: this phone's Testing row, gone since Dec 6
 * 2026 and kept for older records), or what kept it off the phone. A closed list: firestore.rules holds the same one.
 */
export type WhereWhy =
  | 'forced'
  | 'pin'
  | 'config'
  | 'no-pack'
  | 'self-check'
  | 'lacks'
  | 'slow'
  | 'no-speed'
  | 'demoted'
  | 'refused'
  | 'replay';
export const WHERE_WHYS: ReadonlySet<WhereWhy> = new Set<WhereWhy>([
  'forced', 'pin', 'config', 'no-pack', 'self-check', 'lacks', 'slow', 'no-speed', 'demoted', 'refused', 'replay',
]);

export interface WhereAnswer {
  on: RunsOn;
  why: WhereWhy;
  /**
   * What the engine lacks, how it refused, or (`no-pack`) why no engine is open: the pack's state (NotOpen). For the
   * take's summary line and the log; never kept in its record.
   */
  detail?: string;
}

/** Why no engine is open for a take that wanted the phone (`no-pack`'s detail; lib/onDevice/engine). */
export type NotOpen =
  | 'no-engine'
  | 'downloading'
  | 'waiting-for-wifi'
  | 'offline'
  | 'no-space'
  | 'not-downloaded'
  | 'removed'
  | 'unavailable'
  | 'opening'
  | 'not-opened';

/** Where this take runs. With nothing set, on the phone, when it can. */
export function chooseWhere(i: WhereInput): WhereAnswer {
  const wanted = wantedWhere(i);
  const chose: WhereWhy = i.pin ? 'pin' : 'config';
  if (wanted === 'server') return { on: 'server', why: chose };
  if (!i.engine) return { on: 'server', why: 'no-pack' };
  if (isReplayEngine(i.engine)) return { on: 'server', why: 'replay' };
  if (!selfCheckPasses(i.start, i.engine)) return { on: 'server', why: 'self-check' };
  const lacks = engineLacks(i.start, i.engine);
  if (lacks) return { on: 'server', why: 'lacks', detail: lacks };
  if (wanted === 'auto' && i.fastEnough !== true) {
    return { on: 'server', why: i.demoted ? 'demoted' : i.fastEnough === false ? 'slow' : 'no-speed' };
  }
  return { on: 'phone', why: chose };
}

/** A recitation of several takes ran on the phone only if all did: the first that didn't says why. */
export function joinWhere(sofar: WhereAnswer | null, next: WhereAnswer | null): WhereAnswer | null {
  if (!sofar || !next) return next;
  return sofar.on === 'server' ? sofar : next;
}
