// Lab reciters: voices EveryAyah doesn't have, for Majd's experiments in Revisely Dev (Ahmed Khedr, Dec 2026).
//
// - Only in Revisely Dev, and only for accounts with the `labReciters` custom claim, which only the admin SDK
//   sets (functions/scripts/set-lab-reciters.js). Everyone else never sees them, and a saved lab choice plays the
//   default reciter.
// - The audio is one file per verse, SSSAAA.mp3 as EveryAyah names them, in the dev bucket under
//   lab-reciters/<id>/ (storage.rules: read only with the claim, written only by the admin SDK). It is fetched
//   with the account's ID token as a header, so no file has a public link.
// - A lab reciter may not have every surah. The player skips verses of a surah it doesn't have (to the next
//   verse it has in the range); with none left in the range it shows the failed state.

import { getAuth, onIdTokenChanged } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { t } from '../i18n';
import { logger } from './logger';
import { authHeaders, bucketName, objectUrl } from './recordingCloud';
import type { ReciterInfo } from './recitation';
import { isDevVariant } from './variant';
import type { VerseKey } from './verses';

export interface LabReciter extends ReciterInfo {
  /** Surahs with no recording (nothing found to use). */
  missing: readonly number[];
}

export const LAB_RECITERS: readonly LabReciter[] = [
  {
    id: 'khedr',
    get name() {
      return t('reciters.khedr');
    },
    get short() {
      return t('reciters.khedrShort');
    },
    // From his YouTube channel and a few others (~/Documents/revisely-khedr/picks.tsv): no Al-Ma'idah.
    styles: [{ style: 'murattal', folder: 'lab-reciters/khedr' }],
    missing: [5],
  },
];

const LAB_IDS = new Set(LAB_RECITERS.map((r) => r.id));

/** The lab reciter a saved choice ('<reciter>:<style>') names, if it names one. */
export function labReciterOf(choice: string | null | undefined): LabReciter | null {
  const id = (choice ?? '').split(':')[0];
  return LAB_IDS.has(id) ? (LAB_RECITERS.find((r) => r.id === id) ?? null) : null;
}

/** Whether this lab reciter recorded the verse's surah. */
export function labHas(reciter: LabReciter, v: VerseKey): boolean {
  return !reciter.missing.includes(v.sura);
}

let allowed = false;
let watching = false;
let refreshedOnce = false;
const listeners = new Set<(on: boolean) => void>();

function setAllowed(on: boolean) {
  if (on === allowed) return;
  allowed = on;
  listeners.forEach((l) => l(on));
}

async function readClaim(force: boolean): Promise<boolean> {
  const user = getAuth().currentUser;
  if (!user) return false;
  const result = await user.getIdTokenResult(force);
  return result.claims.labReciters === true;
}

/** Follows the signed-in account's claim (Revisely Dev only), from the first time anything asks. */
function watch() {
  if (watching || !isDevVariant()) return;
  watching = true;
  try {
    onIdTokenChanged(getAuth(), (user) => {
      if (!user) return setAllowed(false);
      readClaim(false).then(setAllowed, (err) => logger.warn('Lab reciters: claim read failed', err));
    });
  } catch (err) {
    logger.warn('Lab reciters: watch failed', err);
  }
}

/** The account may hear the lab reciters now (as last read; false until read). */
export function labRecitersAllowed(): boolean {
  watch();
  return allowed;
}

/** Reads the claim again; `force` fetches a fresh token, so a claim given minutes ago counts. */
export async function refreshLabAccess(force = false): Promise<boolean> {
  watch();
  if (!isDevVariant()) return false;
  try {
    setAllowed(await readClaim(force));
  } catch (err) {
    logger.warn('Lab reciters: claim read failed', err);
  }
  return allowed;
}

/**
 * The lab reciters this account may choose (none for most). `refresh` (the reciter list, when opened): reads the claim
 * once per app run with a fresh token, so a claim given minutes ago shows. Elsewhere only listens: a forced token
 * refresh restarts Firestore's streams under the new credentials, which a sheet opening must not wait on.
 */
export function useLabReciters(refresh = false): readonly LabReciter[] {
  const [on, setOn] = useState(labRecitersAllowed);
  useEffect(() => {
    listeners.add(setOn);
    setOn(allowed);
    if (refresh && isDevVariant() && !refreshedOnce) {
      refreshedOnce = true;
      refreshLabAccess(true);
    }
    return () => {
      listeners.delete(setOn);
    };
  }, [refresh]);
  return on ? LAB_RECITERS : [];
}

/** The verse's file: its Storage media URL and the account's token, which storage.rules checks. */
export async function labSource(folder: string, v: VerseKey): Promise<{ uri: string; headers: Record<string, string> }> {
  const pad = (n: number) => String(n).padStart(3, '0');
  const path = `${folder}/${pad(v.sura)}${pad(v.ayah)}.mp3`;
  return { uri: `${objectUrl(bucketName(), path)}?alt=media`, headers: await authHeaders() };
}
