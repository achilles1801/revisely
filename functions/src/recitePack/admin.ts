/**
 * recitePack's reads, writes and signing (BEHAVIOUR.md ONDEV-2). The rules are handler.ts's. Everything here is
 * closed to clients in firestore.rules and storage.rules:
 *   recitePacks/current        the pack to give (handler.ts PackConfig)
 *   recitePacks/r2             the R2 bucket and a read-only key for it, when the pack says `host: 'r2'` (r2.ts)
 *   recitePackKeys/{packId}    { key: base64 of 32 bytes }
 *   recitePackLimits/{uid}     today's calls and device keys
 *   Storage packs/recite/…     the sealed parts, read only through the signed URLs this signs (R2 holds the same
 *                              names, signed the same way; Storage keeps its copy, the fallback)
 *
 * Signing a URL needs the functions' service account to hold Service Account Token Creator on itself
 * (iam.serviceAccounts.signBlob). Both projects have it; production's pack is the store app's from 1.0.5 (current from Dec 15
 * 2026, Majd's yes).
 */
import type { Firestore } from 'firebase-admin/firestore';
import type { Storage } from 'firebase-admin/storage';
import { logger } from 'firebase-functions/v2';
import type { PackDeps, PackLimits } from './handler';
import { parseR2Settings, r2Url, R2Settings } from './r2';

/** How long an instance keeps recitePacks/r2 before reading it again. */
const R2_SETTINGS_MS = 5 * 60_000;

function parseLimits(raw: unknown): PackLimits | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { day, calls, keys } = raw as Record<string, unknown>;
  if (typeof day !== 'string' || typeof calls !== 'number' || !Array.isArray(keys)) return null;
  return { day, calls, keys: keys.filter((k): k is string => typeof k === 'string') };
}

export function adminPackDeps(db: Firestore, storage: Storage, now: () => number = Date.now): PackDeps {
  let r2: { at: number; settings: R2Settings | null } | null = null;
  const r2Settings = async () => {
    if (!r2 || now() - r2.at > R2_SETTINGS_MS) r2 = { at: now(), settings: parseR2Settings((await db.doc('recitePacks/r2').get()).data()) };
    return r2.settings;
  };
  const storageUrl = async (path: string, expiresAt: number) => {
    const [url] = await storage.bucket().file(path).getSignedUrl({ version: 'v4', action: 'read', expires: expiresAt });
    return url;
  };
  return {
    now,
    async config() {
      const snap = await db.doc('recitePacks/current').get();
      return snap.exists ? snap.data() : null;
    },
    async key(packId) {
      const snap = await db.doc(`recitePackKeys/${packId}`).get();
      const key = snap.get('key');
      return typeof key === 'string' ? Buffer.from(key, 'base64') : null;
    },
    async limits(uid, update) {
      const ref = db.doc(`recitePackLimits/${uid}`);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const { next, refused } = update(parseLimits(snap.data()));
        tx.set(ref, next);
        return refused;
      });
    },
    async signedUrl(path, expiresAt, host) {
      if (host === 'r2') {
        // A phone must never be left without its pack: anything wrong on the R2 side falls back to Storage's copy.
        try {
          const settings = await r2Settings();
          if (settings) return r2Url(settings, path, expiresAt, now());
          logger.warn('recitePack: the pack is on R2 but recitePacks/r2 is missing or malformed; signing with Storage');
        } catch (err) {
          logger.warn('recitePack: R2 signing failed; signing with Storage', { err: String(err) });
        }
      }
      return storageUrl(path, expiresAt);
    },
  };
}
