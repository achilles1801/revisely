// The athan voices: the catalog (catalog.json beside the audio, in the dev project's public Storage
// folder) read into what the app shows. Pure: no network or files here (lib/athan/store does those).
//
// Revisely Dev on iPhone only, for now (lib/athan/store `athanEnabled`). Nothing is bundled in the app:
// a voice plays once its clip has downloaded, and a prayer plays the standard tone until then. (October
// 2026's version bundled a default voice and read the catalog from revisely.app; Majd had it removed
// for the voices it offered, and asked for the well-known ones on Nov 22 2026.)
//
// The catalog is ours, but it is still read defensively: ids must look like ids, links must be ours,
// text is capped, and anything odd is dropped rather than shown. A voice that is withdrawn
// (enabled: false, or gone) is not listed, and phones delete their copy of it (store.ts).

import { isDevVariant } from '../variant';
import { formatNumeral, t } from '../../i18n';

// Each app reads its own project's copy: Revisely Dev the dev project's, the store app production's (the same voices,
// copied there for 1.0.5 with catalog.json's links rewritten to that bucket).
const DEV_ATHAN_BASE = 'https://storage.googleapis.com/revisely-dev.firebasestorage.app/athan/';
const STORE_ATHAN_BASE = 'https://storage.googleapis.com/revision-buddy-3a398.firebasestorage.app/athan/';
/** Read when used, not when the module loads (the variant is known by then, and tests can set it). */
export const athanBaseUrl = (): string => (isDevVariant() ? DEV_ATHAN_BASE : STORE_ATHAN_BASE);
export const athanCatalogUrl = (): string => `${athanBaseUrl()}catalog.json`;

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export interface AthanVoice {
  id: string;
  /** "Makkah – Masjid al-Haram (Fajr)". */
  name: string;
  /** "makkah", "turkish": voices of one style pair as a regular and a Fajr athan. */
  style: string;
  /** A Fajr athan (with "prayer is better than sleep"). */
  fajr: boolean;
  /** "clear": the rights are known (an open licence from the recordist or the
   *  mosque); "unclear": a re-upload or broadcast capture, offered with credit
   *  and withdrawn on any claim (LICENSES.md in the athan project). */
  provenance: 'clear' | 'unclear';
  /** The credit to show (who recorded it, where it was published). */
  credit: string;
  /** "CC0 1.0", "Public Domain Mark 1.0". */
  licence: string;
  licenceUrl: string | null;
  /** Where it was published (Internet Archive). */
  sourceUrl: string | null;
  /** The notification clip (≤ 30 s, iOS's limit): what a prayer's athan plays.
   *  Null: the voice can be listened to, not used for notifications (yet). */
  clip: { url: string; seconds: number; bytes: number | null } | null;
  /** The whole athan, streamed to listen to. */
  full: { url: string; seconds: number; bytes: number | null } | null;
  /** What to play for a preview: the clip (as m4a) if there is one, else the whole athan. */
  previewUrl: string | null;
}

export function isAthanVoiceId(id: unknown): id is string {
  return typeof id === 'string' && id.length <= 64 && ID.test(id);
}

const text = (v: unknown, max: number): string | null =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null;

/** Only our own files, under /athan/. */
const ours = (v: unknown): string | null => {
  if (typeof v !== 'string' || !v.startsWith(athanBaseUrl())) return null;
  const rest = v.slice(athanBaseUrl().length);
  return /^(?:notif|full|previews)\/[a-z0-9]+(?:-[a-z0-9]+)*\.(?:caf|m4a)$/.test(rest) ? v : null;
};

/** Any http(s) link, for credits (licence, source page). */
const link = (v: unknown): string | null =>
  typeof v === 'string' && /^https?:\/\/[^\s]+$/.test(v) && v.length <= 300 ? v : null;

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);

function parseVoice(raw: unknown): AthanVoice | null {
  const v = (raw ?? {}) as Record<string, unknown>;
  if (!isAthanVoiceId(v.id) || v.enabled !== true) return null;
  const name = text(v.name, 120);
  if (!name) return null;
  const notif = (v.notif ?? null) as Record<string, unknown> | null;
  const full = (v.full ?? null) as Record<string, unknown> | null;
  // The clip iOS plays must be this voice's own .caf, at the path we expect.
  const clipUrl = notif ? ours(notif.ios_caf) : null;
  const clipM4a = notif ? ours(notif.m4a) : null;
  const clip =
    clipUrl === `${athanBaseUrl()}notif/${v.id}.caf`
      ? { url: clipUrl, seconds: num(notif?.duration_s) ?? 30, bytes: num(notif?.ios_caf_bytes) }
      : null;
  const fullUrl = full ? ours(full.url) : null;
  const fullInfo = fullUrl ? { url: fullUrl, seconds: num(full?.duration_s) ?? 0, bytes: num(full?.bytes) } : null;
  if (!clip && !fullInfo) return null;
  const provenance = v.provenance === 'high' || v.provenance === 'medium' ? 'clear' : 'unclear';
  return {
    id: v.id,
    name,
    style: text(v.style, 40) ?? 'other',
    fajr: v.fajr === true,
    provenance,
    credit: text(v.attribution, 400) ?? name,
    licence: text(v.license, 120) ?? 'See source',
    licenceUrl: link(v.license_url),
    sourceUrl: link(v.source_page),
    clip,
    full: fullInfo,
    previewUrl: clip && clipM4a ? clipM4a : (fullInfo?.url ?? null),
  };
}

/**
 * The voices to offer, from the catalog's JSON (null: none read yet), in the catalog's order. Where
 * clips can't be downloaded (`downloads`: false) every voice is listen-only.
 */
export function parseAthanCatalog(json: unknown, { downloads = true }: { downloads?: boolean } = {}): AthanVoice[] {
  const voices = Array.isArray((json as { voices?: unknown } | null)?.voices)
    ? ((json as { voices: unknown[] }).voices.map(parseVoice).filter(Boolean) as AthanVoice[])
    : [];
  const seen = new Set<string>();
  const unique = voices.filter((v) => (seen.has(v.id) ? false : (seen.add(v.id), true)));
  return downloads ? unique : unique.map((v) => ({ ...v, clip: null }));
}

/** The catalog's ids whose clip may stay on the phone (the rest are deleted). */
export function clipIds(voices: AthanVoice[]): Set<string> {
  return new Set(voices.filter((v) => v.clip).map((v) => v.id));
}

/** The Fajr athan of the same style, if the catalog has one ("makkah" → makkah-fajr). */
export function fajrVariant(voice: AthanVoice, voices: AthanVoice[]): AthanVoice | null {
  if (voice.fajr) return voice;
  return voices.find((v) => v.fajr && v.style === voice.style && v.clip) ?? null;
}

/** "350 KB", "4.7 MB". */
export function formatAthanSize(bytes: number | null): string | null {
  if (bytes == null) return null;
  return bytes < 1024 * 1024
    ? t('prayer.athan.kilobytes', { n: formatNumeral(String(Math.max(1, Math.round(bytes / 1024)))) })
    : t('common.megabytes', { n: formatNumeral((bytes / (1024 * 1024)).toFixed(1)) });
}
