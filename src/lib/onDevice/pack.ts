// Recite's pack on the phone (Revisely Dev; on-device-plan.md §6 and §13): the plain logic. It reads what the callable
// recitePack answers, says which parts still have to come, and whether the connection allows it now: the offline
// mushaf's rule, Wi-Fi unless "Download over mobile data" is on (or one "Download now" over it). The downloads and the
// native calls are the run's; the pack's key never passes through here, only its wrapped form.

import { onUnmeteredNetwork, type NetworkState } from '../networkState';

export const PACK_FORMAT = 1;
export const PACK_WRAP = 'RSA-OAEP-SHA1';

/**
 * core: the words ear and the tables; strict: Strict's ear; small: the small check's two ears (fast, final marks; only an
 * engine that has the small check opens it, engine.ts).
 */
export type PackPartName = 'core' | 'strict' | 'small';
const PART_NAMES: readonly PackPartName[] = ['core', 'strict', 'small'];

export interface PackPartAnswer {
  part: PackPartName;
  /** A short-lived signed URL for the sealed part. */
  url: string;
  bytes: number;
  sha256: string;
}

export interface PackAnswer {
  packId: string;
  format: number;
  /** The pack's key, encrypted to this phone's own key: only the native module can open it. */
  wrappedKey: string;
  parts: PackPartAnswer[];
  /** When the URLs stop working, ms since the epoch. */
  expiresAt: number;
  /** What the pack turns on (functions/src/recitePack/about.ts), when its record has it. */
  about?: PackAbout;
}

/**
 * What a pack turns on, for a phone to name in plain words (Majd, Dec 10 2026: "i don't know what model im using in dev
 * like if the fixes are in or not"): the pack's name, the day it was made, and each switch with the first engine that runs
 * it (an older engine ignores it). The pack maker works it out from the pack's own config.
 */
export interface PackAbout {
  name: string;
  made: string;
  /** text: plain words for the reciter; since: the first engine that runs it; added: the day it reached a Dev pack. */
  features: { key: string; on: boolean; since: string; added: string; text: string; value?: number }[];
}

const ABOUT_NAME = /^[A-Za-z0-9._-]{1,64}$/;
const ABOUT_DAY = /^\d{4}-\d{2}-\d{2}$/;
const ABOUT_KEY = /^[a-zA-Z]{1,32}$/;
const ABOUT_VERSION = /^\d+\.\d+\.\d+$/;
const ABOUT_TEXT = /^[^\u0000-\u001f]{1,59}$/;

/** An answer's or a saved pack's `about`, checked as the callable checks it; null when absent or malformed. */
export function parseAbout(raw: unknown): PackAbout | null {
  if (!isObject(raw)) return null;
  const { name, made, features } = raw;
  if (typeof name !== 'string' || !ABOUT_NAME.test(name) || typeof made !== 'string' || !ABOUT_DAY.test(made)) return null;
  if (!Array.isArray(features) || features.length > 12) return null;
  const out: PackAbout['features'] = [];
  for (const f of features) {
    if (!isObject(f) || typeof f.key !== 'string' || !ABOUT_KEY.test(f.key) || typeof f.on !== 'boolean') return null;
    if (typeof f.since !== 'string' || !ABOUT_VERSION.test(f.since)) return null;
    if (typeof f.added !== 'string' || !ABOUT_DAY.test(f.added)) return null;
    if (typeof f.text !== 'string' || !ABOUT_TEXT.test(f.text) || f.text.endsWith('.')) return null;
    if (f.value !== undefined && (typeof f.value !== 'number' || !Number.isFinite(f.value))) return null;
    out.push({ key: f.key, on: f.on, since: f.since, added: f.added, text: f.text, ...(typeof f.value === 'number' ? { value: f.value } : {}) });
  }
  return { name, made, features: out };
}

/**
 * Signed URLs come from Cloud Storage, or from Cloudflare R2's S3 endpoint for the dev account's bucket (functions/src/
 * recitePack/r2.ts, `host: 'r2'`): anything else in an answer is refused rather than fetched.
 */
const SIGNED_URL = /^https:\/\/(storage\.googleapis\.com|[0-9a-f]{32}\.r2\.cloudflarestorage\.com)\/[^\s]+$/;
const PACK_ID = /^[a-z0-9][a-z0-9.-]{0,39}$/;
const SHA256 = /^[0-9a-f]{64}$/;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function parsePart(raw: unknown): PackPartAnswer | null {
  if (!isObject(raw)) return null;
  const { part, url, bytes, sha256 } = raw;
  if (!PART_NAMES.includes(part as PackPartName)) return null;
  if (typeof url !== 'string' || !SIGNED_URL.test(url)) return null;
  if (typeof bytes !== 'number' || !Number.isSafeInteger(bytes) || bytes <= 0) return null;
  if (typeof sha256 !== 'string' || !SHA256.test(sha256)) return null;
  return { part: part as PackPartName, url, bytes, sha256 };
}

/** The callable's answer, or null when it isn't one this app can use (another format or wrap, a bad field). */
export function parsePackAnswer(raw: unknown): PackAnswer | null {
  if (!isObject(raw)) return null;
  const { packId, format, wrap, wrappedKey, parts, expiresAt, about } = raw;
  if (typeof packId !== 'string' || !PACK_ID.test(packId)) return null;
  if (format !== PACK_FORMAT || wrap !== PACK_WRAP) return null;
  if (typeof wrappedKey !== 'string' || !BASE64.test(wrappedKey)) return null;
  if (typeof expiresAt !== 'number' || !Number.isFinite(expiresAt)) return null;
  if (!Array.isArray(parts) || parts.length === 0) return null;
  const out: PackPartAnswer[] = [];
  for (const p of parts) {
    const part = parsePart(p);
    if (!part || out.some((o) => o.part === part.part)) return null;
    out.push(part);
  }
  if (!out.some((p) => p.part === 'core')) return null;
  const named = parseAbout(about);
  return { packId, format, wrappedKey, parts: out, expiresAt, ...(named ? { about: named } : {}) };
}

/** What this phone holds: a sealed part counts only once its size and sha256 were checked. */
export interface PackOnPhone {
  packId: string;
  parts: Partial<Record<PackPartName, { bytes: number; sha256: string }>>;
  /** What it turns on, from the answer it came with (absent: a pack from before the callable said). */
  about?: PackAbout;
}

/**
 * The parts still to fetch: all of them for another pack (a new pack has a new key, so nothing of the old one is
 * reusable), else those missing or different from the answer's.
 */
export function partsToFetch(answer: PackAnswer, have: PackOnPhone | null): PackPartAnswer[] {
  if (!have || have.packId !== answer.packId) return answer.parts;
  return answer.parts.filter((p) => {
    const held = have.parts[p.part];
    return !held || held.bytes !== p.bytes || held.sha256 !== p.sha256;
  });
}

/** The connection allows the download now: unmetered, or mobile data allowed (the setting, or one "Download now"). */
export function mayDownloadPack(net: NetworkState | null, allow: { cellular: boolean; once: boolean }): boolean {
  if (!net?.connected) return false;
  return onUnmeteredNetwork(net) || allow.cellular || allow.once;
}

/** A signed URL close to its end is asked for again rather than started: a large part would die half way. */
export const URL_MARGIN_MS = 60_000;

export function urlsStillGood(answer: Pick<PackAnswer, 'expiresAt'>, now: number): boolean {
  return answer.expiresAt - now > URL_MARGIN_MS;
}
