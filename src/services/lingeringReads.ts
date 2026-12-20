// A read asked for again soon costs no round trip (BEHAVIOUR.md SYNC-11).
//
// Firestore keeps only a memory cache here, and lets go of a read's documents once the read has answered. So every
// read was a round trip, and its answer was put into the cache again document by document: the same 90 days of items
// each time Activity came back into view (ACT-15, ACT-27), the same day each time it was opened. On an Android phone
// that is 100 to 300 ms of the JS thread per screen (CI's emulator, Dec 19 2026), which a tap waits behind.
//
// Now a read's query stays listened to for two minutes after it was last asked. While it is, the same read answers at
// once from what the listener holds, which the server keeps current: another device's change is in it as soon as the
// listener has heard (well under a second online), with no read needed to fetch it.
//
// One thing a listener is behind on: a write this phone made straight on the server (a transaction, a Cloud Function).
// The server tells the listener a moment later, and a screen that reads right after its own write must have it. So the
// service lets every kept query go after each transaction and function call (firestoreService), and that read asks the
// server as it always did. Writes that aren't transactions are in the listeners at once.

import {
  getDocs,
  getDocsFromServer,
  onSnapshot,
  queryEqual,
  type DocumentData,
  type Query,
  type QuerySnapshot,
} from 'firebase/firestore';

/** How long a query stays listened to after it was last read. */
export const LINGER_MS = 120_000;
/** The most queries listened to this way at once: the one read longest ago is let go first. */
export const LINGER_MAX = 24;

interface Lingering {
  query: Query<DocumentData>;
  stop: () => void;
  timer: ReturnType<typeof setTimeout> | null;
}

let lingering: Lingering[] = [];
let lingerMs = LINGER_MS;

/** For tests: queries listened to for a read, and reads that found theirs listened to already. */
export const lingerCounts = { listened: 0, again: 0 };

function letGo(entry: Lingering): void {
  if (entry.timer) clearTimeout(entry.timer);
  entry.timer = null;
  lingering = lingering.filter((l) => l !== entry);
  try {
    entry.stop();
  } catch {
    // Already stopped (its Firestore was ended).
  }
}

function keepFor(entry: Lingering): void {
  if (entry.timer) clearTimeout(entry.timer);
  const timer = setTimeout(() => letGo(entry), lingerMs);
  // Node (tests): a waiting timer never keeps the process up.
  (timer as unknown as { unref?: () => void }).unref?.();
  entry.timer = timer;
}

function linger(query: Query<DocumentData>): void {
  const had = lingering.find((l) => queryEqual(l.query, query));
  if (had) {
    lingerCounts.again++;
    // Read most recently: the last to be let go.
    lingering = [...lingering.filter((l) => l !== had), had];
    keepFor(had);
    return;
  }
  const entry: Lingering = { query, stop: () => undefined, timer: null };
  // An error (signed out, the rules, a query the server refuses) lets it go: the read itself reports it, as before.
  entry.stop = onSnapshot(
    query,
    () => undefined,
    () => letGo(entry),
  );
  lingering.push(entry);
  lingerCounts.listened++;
  keepFor(entry);
  while (lingering.length > LINGER_MAX) letGo(lingering[0]);
}

/**
 * `getDocs` (or `getDocsFromServer`) whose query stays listened to for a while: the same read again within that time
 * answers from the listener, current with the server, without a round trip. For what a screen reads each time it
 * shows; a read that must ask the server itself (before a write that depends on it) stays `getDocsFromServer`.
 */
export function readLingering<T = DocumentData>(query: Query<T>, fromServer = false): Promise<QuerySnapshot<T>> {
  try {
    // Listened to first, so the read shares its listener: one round trip, not two.
    linger(query as unknown as Query<DocumentData>);
  } catch {
    // The read below still answers (or says why not).
  }
  const read = (fromServer ? getDocsFromServer : getDocs)(query);
  // Its time counts from the answer, not from the asking: a slow read never finds its query already let go.
  read.then(
    () => {
      const had = lingering.find((l) => queryEqual(l.query, query as unknown as Query<DocumentData>));
      if (had) keepFor(had);
    },
    () => undefined,
  );
  return read;
}

/** Lets every lingering query go: signing out, another account, the end of a test. */
export function dropLingeringReads(): void {
  for (const entry of [...lingering]) letGo(entry);
}

/** How many queries are listened to for reads now (tests). */
export function lingeringReads(): number {
  return lingering.length;
}

/** Tests only: how long a query lingers, and the counts from zero. */
export function setLingerForTests(ms: number = LINGER_MS): void {
  lingerMs = ms;
  lingerCounts.listened = 0;
  lingerCounts.again = 0;
}
