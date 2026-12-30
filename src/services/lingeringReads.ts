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
//
// And one thing about Firestore that decides the shape of this file (found by another session, Dec 30 2026, after the
// first version had shipped to Dev; checked in the SDK we ship, @firebase/firestore 4.12.0, `eventManagerListen`):
// while ANY listener is open on a query, EVERY read of an equal query is answered from that listener's view, with no
// request to the server. `getDocs` and `getDocsFromServer` alike, wherever they are called from. So a query kept open
// here for a screen would also answer the reads a write is built from (replacing a day's revision items, deleting a
// day's log), which must have the server's answer at that moment. Routing those reads elsewhere changes nothing: they
// are equal queries.
//
// So a kept query is never one that anything else reads. It is listened to and read in its own form, the same query
// with a limit far past what any account holds (KEPT_LIMIT): the same documents, and a different query to Firestore
// (the limit is part of what makes two queries equal). No other code builds that form, so every other read in the app,
// today's and tomorrow's, has its own request to the server whatever is kept open.

import { AppState } from 'react-native';
import {
  getDocs,
  getDocsFromServer,
  limit,
  onSnapshot,
  query as withConstraints,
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

// The app left the screen or came back to it: every kept query is let go. In the background the two minutes' timer may
// not run and the connection may be dead while the listener's copy still counts as current; a screen shown again would
// then be answered from it for longer than a moment. Let go, its next read asks the server.
let watchingApp = false;
function watchApp(): void {
  if (watchingApp) return;
  watchingApp = true;
  AppState.addEventListener('change', () => dropLingeringReads());
}

function linger(query: Query<DocumentData>): void {
  watchApp();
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

/** The limit that marks a kept query: far past the documents any account holds in one of these reads. */
export const KEPT_LIMIT = 50_000;

/**
 * The form a kept query is listened to and read in: `asked` with KEPT_LIMIT. The same documents, and to Firestore
 * another query, equal to no read made anywhere else. null when `asked` can't take that form safely: it has a limit of
 * its own (which this one would replace), or the SDK no longer says whether it has.
 */
export function keptForm<T>(asked: Query<T>): Query<T> | null {
  const own = (asked as unknown as { _query?: { limit?: number | null } })._query;
  if (!own || own.limit !== null) return null;
  return withConstraints(asked, limit(KEPT_LIMIT));
}

/**
 * A read whose query stays listened to for a while, in its kept form: the same read again within that time answers
 * from the listener, current with the server, without a round trip. Only for what a screen shows, and only for a query
 * with no limit of its own; anything else is read as `getDocs` (or `getDocsFromServer`) reads it, and nothing is kept.
 */
export function readLingering<T = DocumentData>(asked: Query<T>, fromServer = false): Promise<QuerySnapshot<T>> {
  const read = fromServer ? getDocsFromServer : getDocs;
  let kept: Query<T> | null = null;
  try {
    kept = keptForm(asked);
    // Listened to first, so the read shares its listener: one round trip, not two.
    if (kept) linger(kept as unknown as Query<DocumentData>);
  } catch {
    kept = null;
  }
  if (!kept) return read(asked);
  const mine = kept;
  const answer = read(mine);
  // Its time counts from the answer, not from the asking: a slow read never finds its query already let go.
  answer.then(
    () => {
      const had = lingering.find((l) => queryEqual(l.query, mine as unknown as Query<DocumentData>));
      if (had) keepFor(had);
    },
    () => undefined,
  );
  return answer;
}

/** The queries listened to for reads now, in their kept form (tests: no other read may equal one). */
export function lingeringQueries(): Query<DocumentData>[] {
  return lingering.map((l) => l.query);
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
