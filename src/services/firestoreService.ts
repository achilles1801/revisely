/**
 * Firestore Service
 *
 * CRUD operations actually called from the app. Pruned in Phase 8 — all the
 * weighted-mode / danger-zone / stats helpers that had no consumers were
 * removed along with their supporting types.
 *
 * Key Design Decisions:
 * 1. Pages stored as individual documents for granular queries and updates
 * 2. Batch writes used at end of session to minimize write operations
 * 3. Sessions stored by date string as document ID for uniqueness
 */

import {
  collectionGroup,
  doc,
  setDoc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  updateDoc,
  deleteDoc,
  addDoc,
  collection,
  query,
  orderBy,
  limit,
  where,
  writeBatch,
  Timestamp,
  serverTimestamp,
  runTransaction as serverTransaction,
  deleteField,
  increment,
  DocumentReference,
  onSnapshot,
  Query,
  Unsubscribe,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
} from 'firebase/firestore';
import { dropLingeringReads, readLingering } from './lingeringReads';

/**
 * A transaction writes on the server, past the phone's listeners: what they hold is behind it until the server tells
 * them, a moment later. A screen that reads right after its own write (pages marked memorized, a note changed) must
 * have it, so the queries kept listened to for reads (SYNC-11) are let go and that read asks the server, as it always
 * did. (Writes that aren't transactions are in the listeners at once.) Found by memorizingStreak.scenario on CI, Dec 20
 * 2026: the streak stayed at 430 days after a page was marked.
 */
const runTransaction: typeof serverTransaction = async (...args) => {
  try {
    return await serverTransaction(...args);
  } finally {
    dropLingeringReads();
  }
};
import type { BackupListing, CloudRecording } from '../lib/recordings';
import type { RevisionItem } from '../lib/revisionItems';
import {
  FirestoreUser,
  FirestorePage,
  FirestoreSession,
  FirestoreJournalEntry,
  FirestoreJournalNote,
  FirestoreReadingSession,
  FirestoreUsageStats,
  CreateUserInput,
  UpdateUserInput,
  UpdatePageInput,
  BatchPageUpdate,
  CreateSessionInput,
  UpdateSessionInput,
  TOTAL_QURAN_PAGES,
  DEFAULT_USER_SETTINGS,
  DEFAULT_WEAKNESS_RATING,
} from '../types/firestore';
import { JournalEntry, JournalNote, ReadingSession } from '../types';
import { journalDayFromEntries, legacyJournalNotes, LEGACY_NOTE_ID } from '../lib/journal';
import { db, auth } from '../lib/firebase';
import { logger } from '../lib/logger';
import { askAuth, type AuthAnswer } from '../lib/askAuth';
import { isDeadlineError, withTimeLimit } from '../lib/timeLimit';
import { memorizedMinutesAfter } from '../lib/activityAdd';
import { readsTimedPages } from '../lib/release/countTime';
import { anyPageSecs, pageSecsOf, type PageSecs } from '../lib/time/pageSecs';
import { memorizingEnabled } from '../lib/release/memorizing';
import { ayahsOfPages, pageOfAyah, sortedAyahs } from '../lib/ayahKeys';
import { entryAfterEdit } from '../lib/memorizedEntry';
import { readSession, type MemorizingSession } from '../lib/memorizing/session';

// ============================================================================
// REFERENCE HELPERS
// ============================================================================

function getCurrentUserId(): string {
  const user = auth.currentUser;
  if (!user) throw new Error('User not authenticated');
  return user.uid;
}

function getUserRef(userId?: string): DocumentReference {
  return doc(db, 'users', userId || getCurrentUserId());
}

function getPageRef(pageNumber: number, userId?: string): DocumentReference {
  const uid = userId || getCurrentUserId();
  return doc(db, 'users', uid, 'pages', pageNumber.toString());
}

function getPagesCollectionRef(userId?: string) {
  const uid = userId || getCurrentUserId();
  return collection(db, 'users', uid, 'pages');
}

function getSessionsCollectionRef(userId?: string) {
  const uid = userId || getCurrentUserId();
  return collection(db, 'users', uid, 'sessions');
}

function getSessionRef(sessionId: string, userId?: string): DocumentReference {
  const uid = userId || getCurrentUserId();
  return doc(db, 'users', uid, 'sessions', sessionId);
}

// ============================================================================
// USER OPERATIONS
// ============================================================================

/**
 * Create a new user document with default settings and initialize all 604
 * page documents.
 */
export async function createUser(input: CreateUserInput): Promise<FirestoreUser> {
  const now = Timestamp.now();

  const userData: FirestoreUser = {
    uid: input.uid,
    displayName: input.displayName ?? null,
    email: input.email ?? null,
    photoURL: input.photoURL ?? null,
    createdAt: now,
    updatedAt: now,
    lastActiveAt: now,
    dailyPageCapacity: input.dailyPageCapacity ?? DEFAULT_USER_SETTINGS.dailyPageCapacity,
    smartTrackingEnabled: input.smartTrackingEnabled ?? DEFAULT_USER_SETTINGS.smartTrackingEnabled,
    hasSeenSmartTrackingPreview: input.hasSeenSmartTrackingPreview ?? DEFAULT_USER_SETTINGS.hasSeenSmartTrackingPreview,
    theme: input.theme ?? DEFAULT_USER_SETTINGS.theme,
    notifications: {
      enabled: input.notifications?.enabled ?? DEFAULT_USER_SETTINGS.notificationsEnabled,
      reminderTime: input.notifications?.reminderTime ?? DEFAULT_USER_SETTINGS.reminderTime,
    },
    currentMemorizationJuz: null,
    currentMemorizationPage: null,
    currentKhatamPage: 1,
    customPlan: null,
    streak: 0,
    lastRevisionDate: null,
    totalMemorizedPages: 0,
    totalLearningPages: 0,
    totalSessionsCompleted: 0,
    totalPagesRevisedAllTime: 0,
    onboardingComplete: false,
    memorizedSurahs: [],
    fajrBoundaryEnabled: false,
    locationCoords: null,
    fajrCalculationMethod: 'NorthAmerica',
    scheduleAnchorDate: new Date().toISOString(),
  };

  await setDoc(getUserRef(input.uid), userData);
  // Pages only where the server has none: a user document can go missing while
  // its pages (a subcollection) remain, and those hold real progress.
  if (!(await pagesExistOnServer(input.uid))) await initializeAllPages(input.uid);

  return userData;
}

/** A page as a new account starts it. */
function newPageData(pageNumber: number, now: Timestamp): FirestorePage {
  return {
    pageNumber,
    status: 'not_memorized',
    dateMemorized: null,
    lastRevisedAt: null,
    weaknessRating: DEFAULT_WEAKNESS_RATING,
    totalRevisionCount: 0,
    skipCount: 0,
    updatedAt: now,
  };
}

// Accounts whose pages this app is writing now (initializeAllPages), with the
// pages written: their page list on the server is short on purpose until the
// last batch lands.
const initializingPages = new Map<string, FirestorePage[]>();

/** Whether this app is creating `uid`'s pages right now. */
export function isInitializingPages(uid: string | undefined | null): boolean {
  return !!uid && initializingPages.has(uid);
}

/** The pages this app is writing for `uid` right now (initializeAllPages), or null. */
export function pagesBeingWritten(uid: string | undefined | null): FirestorePage[] | null {
  return (uid && initializingPages.get(uid)) || null;
}

type PagesWrittenListener = (uid: string, pages: FirestorePage[]) => void;
const pagesWrittenListeners = new Set<PagesWrittenListener>();

/**
 * Hears the pages this app writes for an account that had none (initializeAllPages),
 * as soon as they are written on the phone, before the server acknowledges them.
 */
export function onPagesWritten(listener: PagesWrittenListener): () => void {
  pagesWrittenListeners.add(listener);
  return () => {
    pagesWrittenListeners.delete(listener);
  };
}

// ============================================================================
// WHO CREATES A NEW ACCOUNT'S DOCUMENTS
// ============================================================================

// Signing up or in (AuthContext) creates the user document and pages of an
// account that has none, with what only it knows: the name typed at sign-up,
// the name Apple sends on the first sign-in only. The account's listeners
// (AppContext) create them too when the server says there are none, and on a
// phone they heard that while sign-up was still setting the name: both wrote
// the user document, the rules refused one ("appeared while creating them"),
// and when the listener's write won, the account had no name (SYNC-4, Nov 2026).
// So while a sign-in runs, the listeners leave the creating to it and look again
// once it is done.
let accountCreator: Promise<void> | null = null;
/** How long the listeners wait for a sign-in that never ends (no connection) before looking again. */
export const ACCOUNT_CREATOR_WAIT_MS = 30_000;

/** Runs a sign-in that may create the account's documents, as their one creator. */
export function asAccountCreator<T>(signIn: () => Promise<T>): Promise<T> {
  const run = signIn();
  const done: Promise<void> = run.then(
    () => undefined,
    () => undefined,
  );
  accountCreator = done;
  done.then(() => {
    if (accountCreator === done) accountCreator = null;
  });
  return run;
}

/** Resolves once no sign-in is creating an account's documents (at once if none is). */
export function accountCreatorDone(): Promise<void> {
  const running = accountCreator;
  if (!running) return Promise.resolve();
  return Promise.race([running, new Promise<void>((resolve) => setTimeout(resolve, ACCOUNT_CREATOR_WAIT_MS))]);
}

/**
 * Initialize all 604 page documents with default values, in batches under
 * Firestore's 500-op limit. The batches are committed together, not one after
 * the other's acknowledgement (a slow server ack, about 100 s on a CI simulator,
 * kept pages 451–604 back that long; ONBOARD-1). Firestore applies the batches in
 * the order they were made.
 *
 * The account's pages listener waits meanwhile and reads the pages once they are
 * all on the server: listening, each page went through it three times (written,
 * confirmed, sent back), and sign-up froze the phone for about 5 s (Nov 10 2026).
 * The app shows the pages written at once (`onPagesWritten`, AppContext): waiting
 * for the server's acknowledgement and that read kept a new account on "loading"
 * for as long as they took, over a minute on a CI simulator (SYNC-4, Nov 2026).
 * Onboarding counts a marked juz before its pages arrive (ONBOARD-1).
 */
export async function initializeAllPages(userId: string): Promise<void> {
  const BATCH_SIZE = 450;
  const now = Timestamp.now();
  const written: FirestorePage[] = [];
  for (let pageNumber = 1; pageNumber <= TOTAL_QURAN_PAGES; pageNumber++) written.push(newPageData(pageNumber, now));
  initializingPages.set(userId, written);
  const resumePages = pauseAccountListeners(userId, ['pages']);
  try {
    const commits: Promise<void>[] = [];
    for (let batchStart = 1; batchStart <= TOTAL_QURAN_PAGES; batchStart += BATCH_SIZE) {
      const batch = writeBatch(db);
      const batchEnd = Math.min(batchStart + BATCH_SIZE - 1, TOTAL_QURAN_PAGES);
      for (let pageNumber = batchStart; pageNumber <= batchEnd; pageNumber++) {
        batch.set(getPageRef(pageNumber, userId), written[pageNumber - 1]);
      }
      commits.push(batch.commit());
    }
    for (const listener of pagesWrittenListeners) {
      try {
        listener(userId, written);
      } catch (err) {
        logger.warn('A pages-written listener failed', err);
      }
    }
    await Promise.all(commits);
  } finally {
    initializingPages.delete(userId);
    resumePages();
  }
}

/**
 * Creates the page documents an account lacks, and returns how many: a sign-up
 * that stopped between initializeAllPages' two batches (the app closed, the
 * second commit failed) leaves pages 1–450 alone, and nothing else creates the
 * rest (AppContext creates pages only when there are none). Each missing page
 * is created in a transaction that checks it still doesn't exist, so a page
 * written meanwhile (by the other batch, or another phone) is never replaced.
 */
export async function createMissingPages(userId: string): Promise<number> {
  const existing = await getDocsFromServer(getPagesCollectionRef(userId));
  const have = new Set(existing.docs.map((d) => (d.data() as FirestorePage).pageNumber));
  const missing: number[] = [];
  for (let p = 1; p <= TOTAL_QURAN_PAGES; p++) if (!have.has(p)) missing.push(p);
  if (missing.length === 0) return 0;
  const now = Timestamp.now();
  let created = 0;
  const CHUNK = 200;
  for (let i = 0; i < missing.length; i += CHUNK) {
    const chunk = missing.slice(i, i + CHUNK);
    created += await runTransaction(db, async (tx) => {
      // Pages going one by one may be the account being deleted on another phone: none without its document (ACCOUNT-9).
      if (!(await tx.get(getUserRef(userId))).exists()) return 0;
      const refs = chunk.map((p) => getPageRef(p, userId));
      const snaps = await Promise.all(refs.map((ref) => tx.get(ref)));
      let n = 0;
      snaps.forEach((snap, k) => {
        if (snap.exists()) return;
        tx.set(refs[k], newPageData(chunk[k], now));
        n++;
      });
      return n;
    });
  }
  return created;
}

export async function getUser(userId?: string): Promise<FirestoreUser | null> {
  const snapshot = await getDoc(getUserRef(userId));
  return snapshot.exists() ? (snapshot.data() as FirestoreUser) : null;
}

/**
 * The user document fields for `updates`: plain values ("notifications.enabled"
 * style keys for nested ones), as kept in the outbox (lib/offline).
 */
export function userUpdateFields(updates: UpdateUserInput): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  const keys = [
    'displayName',
    'dailyPageCapacity',
    'scheduleMode',
    'dailyJuzCount',
    'smartTrackingEnabled',
    'hasSeenSmartTrackingPreview',
    'theme',
    'currentMemorizationJuz',
    'currentMemorizationPage',
    'currentKhatamPage',
    'customPlan',
    'savedPlans',
    'onboardingComplete',
    'totalMemorizedPages',
    'streak',
    'lastRevisionDate',
    'memorizedSurahs',
    'fajrBoundaryEnabled',
    'locationCoords',
    'fajrCalculationMethod',
    'scheduleAnchorDate',
    'carryOverMode',
    'accent',
    'carryOver',
    'scheduleShiftPages',
    'translationId',
    'recordingBackup',
    'recordingBackupCellular',
    'reciter',
    // The path setup put the account on (PATH-1); null clears it.
    'path',
    // A beginner's Home switched by itself, or turned on or off in Settings (BEGIN-10, BEGIN-11); null: the path's own.
    'beginnerHome',
    'countTime',
  ] as const;
  for (const k of keys) {
    if (updates[k] !== undefined) fields[k] = updates[k];
  }
  if (updates.notifications) {
    if (updates.notifications.enabled !== undefined) {
      fields['notifications.enabled'] = updates.notifications.enabled;
    }
    if (updates.notifications.reminderTime !== undefined) {
      fields['notifications.reminderTime'] = updates.notifications.reminderTime;
    }
  }
  return fields;
}

/** Writes user document fields (from userUpdateFields), with the times and the legacy cleanup. */
export async function applyUserFields(fields: Record<string, unknown>, userId?: string): Promise<void> {
  await updateDoc(getUserRef(userId), {
    ...fields,
    updatedAt: serverTimestamp(),
    lastActiveAt: serverTimestamp(),
    // Cleanup: evict fields removed in Phase 1 / 6 / 8 from any legacy user
    // doc. No-ops on fresh docs; cleans up old ones the first time anything
    // updates the user (e.g. settings change, onboarding replay).
    dangerThresholdDays: deleteField(),
    revisionMode: deleteField(),
    activeDays: deleteField(),
    'notifications.dangerAlertEnabled': deleteField(),
    'notifications.dayStartHour': deleteField(),
  });
}

export async function updateUser(updates: UpdateUserInput, userId?: string): Promise<void> {
  await applyUserFields(userUpdateFields(updates), userId);
}

// ============================================================================
// LISTENERS ON AN ACCOUNT
// ============================================================================

// The app's listeners on an account (its user document, pages and sessions) go
// through here, so they can stand still while a lot of the account changes at
// once. Every change a listener hears costs the phone's JavaScript, and Firestore
// is slow at it on Hermes: deleting an account streamed its hundreds of removals
// into the listeners and froze the app for about 20 s on a fast Mac before
// "Account deleted" (two or three times that on an older phone, past the 30 s the
// app waits for the server), and sign-up's 604 pages froze it for about 5 s
// (Nov 10 2026). A paused listener is unsubscribed from Firestore, and subscribed
// again on resume, which reads the documents afresh.

export type AccountListenerKind = 'user' | 'pages' | 'sessions';
const LISTENER_KINDS: AccountListenerKind[] = ['user', 'pages', 'sessions'];

interface AccountListener {
  uid: string;
  kind: AccountListenerKind;
  start: () => Unsubscribe;
  /** Firestore's unsubscribe while listening; null while paused. */
  stop: Unsubscribe | null;
}

const accountListeners = new Set<AccountListener>();
// How many pauses hold each `uid/kind`: a listener runs only when none do.
const listenerPauses = new Map<string, number>();
const pauseKey = (uid: string, kind: AccountListenerKind) => `${uid}/${kind}`;
const isListenerPaused = (uid: string, kind: AccountListenerKind) => (listenerPauses.get(pauseKey(uid, kind)) ?? 0) > 0;

function listenToAccount(uid: string, kind: AccountListenerKind, start: () => Unsubscribe): Unsubscribe {
  const entry: AccountListener = { uid, kind, start, stop: null };
  if (!isListenerPaused(uid, kind)) entry.stop = start();
  accountListeners.add(entry);
  return () => {
    accountListeners.delete(entry);
    const stop = entry.stop;
    entry.stop = null;
    stop?.();
  };
}

/**
 * A read for a screen that only shows what it reads (SYNC-11): its query stays listened to for a while, so the same
 * read again answers at once, current with the server. It is listened to and read in a form of its own (lingeringReads'
 * keptForm), because Firestore answers every read of a query from any listener open on that query: no other read in the
 * app is equal to a kept one, so a read a write is built from always asks the server. Only for a query with no limit of
 * its own. Not while the account's listeners are paused or it is being reset (nothing of it is listened to then), and
 * never across accounts: another one signed in lets every kept query go first.
 */
let lingeringFor: string | null = null;
function readKept<T>(q: Query<T>, fromServer = false): Promise<QuerySnapshot<T>> {
  const uid = auth.currentUser?.uid ?? null;
  if (uid !== lingeringFor) {
    dropLingeringReads();
    lingeringFor = uid;
  }
  if (uid == null || listenerPauses.size > 0 || resettingUid != null)
    return (fromServer ? getDocsFromServer : getDocs)(q);
  return readLingering(q, fromServer);
}

/** A read that asks the server each time, as every read did: for anything a write is built from. */
function readNow<T>(q: Query<T>, fromServer = false): Promise<QuerySnapshot<T>> {
  return (fromServer ? getDocsFromServer : getDocs)(q);
}

/**
 * Stops `uid`'s listeners (all, or those of `kinds`) until the returned resume is
 * called. Listeners subscribed meanwhile wait too. Pauses nest: a listener starts
 * again once every pause that holds it has resumed. Resuming twice does nothing.
 */
export function pauseAccountListeners(uid: string, kinds: AccountListenerKind[] = LISTENER_KINDS): () => void {
  // The queries kept listened to for the account's reads go too (SYNC-11); while paused, a read listens to nothing.
  dropLingeringReads();
  for (const kind of kinds) listenerPauses.set(pauseKey(uid, kind), (listenerPauses.get(pauseKey(uid, kind)) ?? 0) + 1);
  for (const entry of accountListeners) {
    if (entry.uid !== uid || !kinds.includes(entry.kind) || !entry.stop) continue;
    const stop = entry.stop;
    entry.stop = null;
    stop();
  }
  let resumed = false;
  return () => {
    if (resumed) return;
    resumed = true;
    for (const kind of kinds) {
      const n = (listenerPauses.get(pauseKey(uid, kind)) ?? 1) - 1;
      if (n > 0) listenerPauses.set(pauseKey(uid, kind), n);
      else listenerPauses.delete(pauseKey(uid, kind));
    }
    for (const entry of accountListeners) {
      if (entry.uid !== uid || entry.stop || isListenerPaused(uid, entry.kind)) continue;
      entry.stop = entry.start();
    }
  };
}

/**
 * The user document as it changes. `fromCache` snapshots (the SDK's memory:
 * offline, or not yet heard from the server) come too, with metadata changes,
 * which is how the app tells it can't reach the server.
 */
export function subscribeToUser(
  callback: (user: FirestoreUser | null, meta: { fromCache: boolean }) => void,
  userId?: string,
  onError?: (error: unknown) => void,
): Unsubscribe {
  const ref = getUserRef(userId);
  return listenToAccount(ref.id, 'user', () =>
    onSnapshot(
      ref,
      { includeMetadataChanges: true },
      (snapshot) => {
        callback(snapshot.exists() ? (snapshot.data() as FirestoreUser) : null, {
          fromCache: snapshot.metadata.fromCache,
        });
      },
      (error) => {
        logger.error('subscribeToUser failed', error);
        onError?.(error);
      },
    ),
  );
}

/** Whether the user's document exists, asked of the server (not the local cache). */
export async function userDocExistsOnServer(userId?: string): Promise<boolean> {
  return (await getDocFromServer(getUserRef(userId))).exists();
}

/** The user's document from the server (not the local cache); null if there is none. */
export async function getUserFromServer(userId?: string): Promise<FirestoreUser | null> {
  const snapshot = await getDocFromServer(getUserRef(userId));
  return snapshot.exists() ? (snapshot.data() as FirestoreUser) : null;
}

/**
 * A query's documents as they change, and once more when the server confirms
 * what came from the cache (`fromCache` turning false). The app waits for the
 * server's answer (AppContext ignores cached snapshots), and without
 * `includeMetadataChanges` Firestore sends nothing when only that changes: the
 * 604 pages a sign-up writes just before listening came once, from the cache,
 * and a new account stayed on "loading" until the app was relaunched (SYNC-4,
 * fixed Nov 2026). Snapshots that change nothing but pending-write flags are
 * not passed on, so a write isn't answered twice.
 */
function onQuerySnapshot<T>(
  q: Query,
  callback: (docs: T[], meta: { fromCache: boolean }) => void,
  onError: (error: unknown) => void,
): Unsubscribe {
  let lastFromCache: boolean | null = null;
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const fromCache = snapshot.metadata.fromCache;
      if (fromCache === lastFromCache && snapshot.docChanges().length === 0) return;
      lastFromCache = fromCache;
      callback(
        snapshot.docs.map((d) => d.data() as T),
        { fromCache },
      );
    },
    onError,
  );
}

/** The uid of `users/<uid>/…`, from a collection under the user document. */
function accountOf(collectionRef: { parent: DocumentReference | null }): string {
  const parent = collectionRef.parent;
  if (!parent) throw new Error('Not a collection of an account');
  return parent.id;
}

// ============================================================================
// PAGE OPERATIONS
// ============================================================================

/** All 604 pages sorted by page number. */
export async function getAllPages(userId?: string): Promise<FirestorePage[]> {
  const q = query(getPagesCollectionRef(userId), orderBy('pageNumber', 'asc'));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => d.data() as FirestorePage);
}

export async function updatePage(pageNumber: number, updates: UpdatePageInput, userId?: string): Promise<void> {
  const updateData: Record<string, unknown> = { updatedAt: serverTimestamp() };

  if (updates.status !== undefined) updateData.status = updates.status;
  if (updates.dateMemorized !== undefined) updateData.dateMemorized = updates.dateMemorized;
  if (updates.lastRevisedAt !== undefined) updateData.lastRevisedAt = updates.lastRevisedAt;
  if (updates.weaknessRating !== undefined) updateData.weaknessRating = updates.weaknessRating;
  if (updates.totalRevisionCount !== undefined) updateData.totalRevisionCount = updates.totalRevisionCount;
  if (updates.skipCount !== undefined) updateData.skipCount = updates.skipCount;

  await updateDoc(getPageRef(pageNumber, userId), updateData);
}

/**
 * Batch update multiple pages — the primary write operation used at the end
 * of a revision session. Chunks at 450 ops to stay under Firestore's limit.
 */
export async function batchUpdatePages(updates: BatchPageUpdate[], userId?: string): Promise<void> {
  if (updates.length === 0) return;

  const uid = userId || getCurrentUserId();
  const BATCH_SIZE = 450;

  for (let i = 0; i < updates.length; i += BATCH_SIZE) {
    const batch = writeBatch(db);
    const slice = updates.slice(i, i + BATCH_SIZE);

    for (const { pageNumber, updates: pageUpdates } of slice) {
      const updateData: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (pageUpdates.status !== undefined) updateData.status = pageUpdates.status;
      if (pageUpdates.dateMemorized !== undefined) updateData.dateMemorized = pageUpdates.dateMemorized;
      if (pageUpdates.lastRevisedAt !== undefined) updateData.lastRevisedAt = pageUpdates.lastRevisedAt;
      if (pageUpdates.weaknessRating !== undefined) updateData.weaknessRating = pageUpdates.weaknessRating;
      if (pageUpdates.totalRevisionCount !== undefined) updateData.totalRevisionCount = pageUpdates.totalRevisionCount;
      if (pageUpdates.skipCount !== undefined) updateData.skipCount = pageUpdates.skipCount;
      batch.update(getPageRef(pageNumber, uid), updateData);
    }

    try {
      await batch.commit();
    } catch (error) {
      logger.error('[batchUpdatePages] Batch commit failed', error, {
        batchIndex: i,
        count: slice.length,
      });
      throw error;
    }
  }
}

/** Page changes from the outbox (absolute fields; times as Timestamps already). */
export async function applyPageUpdates(
  pages: { pageNumber: number; data: Record<string, unknown> }[],
  userId: string,
): Promise<void> {
  const BATCH_SIZE = 450;
  for (let i = 0; i < pages.length; i += BATCH_SIZE) {
    const batch = writeBatch(db);
    for (const { pageNumber, data } of pages.slice(i, i + BATCH_SIZE)) {
      batch.update(getPageRef(pageNumber, userId), { ...data, updatedAt: serverTimestamp() });
    }
    await batch.commit();
  }
}

export function subscribeToPages(
  callback: (pages: FirestorePage[], meta: { fromCache: boolean }) => void,
  userId?: string,
  onError?: (error: unknown) => void,
): Unsubscribe {
  const pages = getPagesCollectionRef(userId);
  const q = query(pages, orderBy('pageNumber', 'asc'));
  return listenToAccount(accountOf(pages), 'pages', () =>
    onQuerySnapshot<FirestorePage>(q, callback, (error) => {
      logger.error('subscribeToPages failed', error);
      onError?.(error);
    }),
  );
}

/** Whether the user has any page documents, asked of the server (not the local cache). */
export async function pagesExistOnServer(userId?: string): Promise<boolean> {
  return !(await getDocsFromServer(query(getPagesCollectionRef(userId), limit(1)))).empty;
}

// ============================================================================
// SESSION OPERATIONS
// ============================================================================

/** Create a new session keyed by date for uniqueness. */
export async function createSession(input: CreateSessionInput, userId?: string): Promise<FirestoreSession> {
  const now = Timestamp.now();
  const sessionId = input.date;

  const sessionData: FirestoreSession = {
    id: sessionId,
    date: input.date,
    state: 'NOT_STARTED',
    createdAt: now,
    updatedAt: now,
    completedAt: null,
    durationMinutes: null,
    assignedPages: input.assignedPages,
    totalAssignedPages: input.assignedPages.length,
    pagesRevised: [],
    pagesSkipped: [],
    weaknessUpdates: [],
    completionPercentage: 0,
  };

  await setDoc(getSessionRef(sessionId, userId), sessionData);
  return sessionData;
}

export async function getSession(sessionId: string, userId?: string): Promise<FirestoreSession | null> {
  const snapshot = await getDoc(getSessionRef(sessionId, userId));
  return snapshot.exists() ? (snapshot.data() as FirestoreSession) : null;
}

export async function updateSession(sessionId: string, updates: UpdateSessionInput, userId?: string): Promise<void> {
  const updateData: Record<string, unknown> = { updatedAt: serverTimestamp() };

  if (updates.state !== undefined) updateData.state = updates.state;
  if (updates.pagesRevised !== undefined) updateData.pagesRevised = updates.pagesRevised;
  if (updates.pagesSkipped !== undefined) updateData.pagesSkipped = updates.pagesSkipped;
  if (updates.weaknessUpdates !== undefined) updateData.weaknessUpdates = updates.weaknessUpdates;
  if (updates.completedAt !== undefined) updateData.completedAt = updates.completedAt;
  if (updates.durationMinutes !== undefined) updateData.durationMinutes = updates.durationMinutes;
  if (updates.completionPercentage !== undefined) updateData.completionPercentage = updates.completionPercentage;
  if (updates.assignedPages !== undefined) updateData.assignedPages = updates.assignedPages;
  if (updates.totalAssignedPages !== undefined) updateData.totalAssignedPages = updates.totalAssignedPages;

  await updateDoc(getSessionRef(sessionId, userId), updateData);
}

/**
 * Keeps the pages added to a day from earlier days with its session (ACT-32), on their own: a session save never carries them, so
 * rules that don't know the field yet refuse this write alone.
 */
export async function setSessionCarriedPages(day: string, carriedPages: number[], userId: string): Promise<void> {
  await updateDoc(getSessionRef(day, userId), { carriedPages, updatedAt: serverTimestamp() });
}

export async function getRecentSessions(limitCount: number = 30, userId?: string): Promise<FirestoreSession[]> {
  const q = query(getSessionsCollectionRef(userId), orderBy('date', 'desc'), limit(limitCount));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => d.data() as FirestoreSession);
}

/** The most recent sessions (newest first) as they change. */
export function subscribeToSessions(
  callback: (sessions: FirestoreSession[], meta: { fromCache: boolean }) => void,
  userId: string,
  limitCount = 100,
  onError?: (error: unknown) => void,
): Unsubscribe {
  const sessions = getSessionsCollectionRef(userId);
  const q = query(sessions, orderBy('date', 'desc'), limit(limitCount));
  return listenToAccount(accountOf(sessions), 'sessions', () =>
    onQuerySnapshot<FirestoreSession>(q, callback, (error) => {
      logger.error('subscribeToSessions failed', error);
      onError?.(error);
    }),
  );
}

/**
 * Merges a change into a day's session on the server: reads what is there
 * (another phone may have added to it), merges, and creates or updates it.
 * `merge` returns null to leave it alone (an edit of a session that's gone).
 * Resolves with the session as the server now has it, or null when left alone.
 */
export async function mergeSessionOnServer(
  sessionId: string,
  merge: (existing: FirestoreSession | null) => FirestoreSession | null,
  updateData: (merged: FirestoreSession) => Record<string, unknown>,
  userId: string,
): Promise<FirestoreSession | null> {
  const ref = getSessionRef(sessionId, userId);
  let result: FirestoreSession | null = null;
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const existing = snap.exists() ? (snap.data() as FirestoreSession) : null;
    const merged = merge(existing);
    result = merged;
    if (!merged) return;
    if (existing) tx.update(ref, { ...updateData(merged), updatedAt: serverTimestamp() });
    else tx.set(ref, { ...merged, updatedAt: serverTimestamp() });
  });
  return result;
}

export async function deleteSession(sessionId: string, userId?: string): Promise<void> {
  await deleteDoc(getSessionRef(sessionId, userId));
}

/** Writes one Revised item added by hand (its id is new, so this never overwrites a session's). */
export async function addRevisionItem(item: RevisionItem, userId?: string): Promise<void> {
  const uid = userId || getCurrentUserId();
  await setDoc(doc(collection(db, 'users', uid, 'revisions'), item.id), item);
}

/** Deletes a Revised item added by hand (the day's Revised block, ACT-7). */
export async function deleteRevisionItem(id: string, userId?: string): Promise<void> {
  const uid = userId || getCurrentUserId();
  await deleteDoc(doc(collection(db, 'users', uid, 'revisions'), id));
}

/**
 * Pages logged by hand (Activity's + → Revised elsewhere), from the server: the self-heal counts them
 * with the sessions for each page's last revised day and number of revisions (ACT-16). From the server
 * only: a partial copy from the phone's memory would leave some out.
 */
export async function getManualRevisionItems(userId: string): Promise<{ id: string; day: string; pages: number[] }[]> {
  const snap = await getDocsFromServer(
    query(collection(db, 'users', userId, 'revisions'), where('source', '==', 'manual')),
  );
  return snap.docs.map((d) => ({ id: d.id, day: d.data().day, pages: d.data().pages ?? [] }));
}

/** New items in one commit (replaceRevisionItems). */
export const REVISION_ITEMS_A_COMMIT = 8;

/**
 * Makes a day's session items (users/{uid}/revisions) exactly `items`: each is
 * written, and any other session item of that day is deleted (an edit that
 * dropped an ahead credit, or a deleted session). Items added by hand
 * (source 'manual') are the user's own and stay (ACT-14: a session save deleted
 * them, Nov 2026). Items of other days are not touched.
 *
 * A few at a time: a day can hold one item for each day credited ahead (a juz on
 * a plan of one page a day is twenty), the rules look at the account's document
 * for each new one (ACCOUNT-9), and a request may look 10 times. What is dropped
 * goes in the last commit, so one that stopped part way has only added; asked
 * again, it ends the same.
 */
export async function replaceRevisionItems(day: string, items: RevisionItem[], userId?: string): Promise<void> {
  const uid = userId || getCurrentUserId();
  const itemsRef = collection(db, 'users', uid, 'revisions');
  const existing = await getDocs(query(itemsRef, where('day', '==', day)));
  const keep = new Set(items.map((i) => i.id));
  for (let i = 0; ; i += REVISION_ITEMS_A_COMMIT) {
    const batch = writeBatch(db);
    for (const item of items.slice(i, i + REVISION_ITEMS_A_COMMIT)) batch.set(doc(itemsRef, item.id), item);
    const last = i + REVISION_ITEMS_A_COMMIT >= items.length;
    if (last) for (const d of existing.docs) if (!keep.has(d.id) && d.data().source !== 'manual') batch.delete(d.ref);
    await batch.commit();
    if (last) return;
  }
}

// ============================================================================
// JOURNAL OPERATIONS
// ============================================================================

function getJournalRef(date: string, userId?: string): DocumentReference {
  const uid = userId || getCurrentUserId();
  return doc(db, 'users', uid, 'journal', date);
}

function getJournalNoteRef(date: string, noteId: string, userId?: string) {
  const uid = userId || getCurrentUserId();
  return doc(db, 'users', uid, 'journal', date, 'entries', noteId);
}

/** Start of a revision day in local time: the fallback when a block has no createdAt. */
function localMidnight(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
}

/** When a day's single block was first written (its one entry's time). */
function legacyBlockAt(data: FirestoreJournalEntry, date: string): number {
  return data.createdAt?.toMillis?.() ?? data.updatedAt?.toMillis?.() ?? localMidnight(date);
}

/** A day's block as the entry it reads as (none when it is empty or already moved). */
function legacyNotesOf(data: FirestoreJournalEntry, date: string): JournalNote[] {
  return legacyJournalNotes(
    {
      memorization: data.memorization ?? '',
      memorizationMinutes: data.memorizationMinutes ?? null,
      revision: data.revision ?? '',
      revisionMinutes: data.revisionMinutes ?? null,
      notes: data.notes ?? '',
    },
    legacyBlockAt(data, date),
  );
}

/** Notes read from Firestore, with a day's block as its legacy note (a note with the same id wins). */
function mergeNotes(legacy: JournalNote[], notes: JournalNote[]): JournalNote[] {
  const byId = new Map(legacy.map((n) => [n.id, n] as const));
  for (const n of notes) byId.set(n.id, n);
  return [...byId.values()];
}

function noteFromFirestore(id: string, data: FirestoreJournalNote): JournalNote {
  return {
    id,
    at: data.at,
    kind: data.kind,
    text: data.text ?? '',
    minutes: data.minutes ?? null,
    tag: data.tag ?? null,
  };
}

function noteToFirestore(note: JournalNote, uid: string, date: string): FirestoreJournalNote {
  return {
    id: note.id,
    uid,
    day: date,
    at: note.at,
    kind: note.kind,
    text: note.text,
    minutes: note.minutes,
    ...(note.tag ? { tag: note.tag } : {}),
  };
}

/** The day summaries of one account: its day blocks and its notes, newest day first. */
function journalDaysFrom(
  dayDocs: { id: string; data: () => unknown }[],
  noteDocs: { id: string; data: () => unknown }[],
): JournalEntry[] {
  const notesByDay = new Map<string, JournalNote[]>();
  for (const d of dayDocs) {
    const legacy = legacyNotesOf(d.data() as FirestoreJournalEntry, d.id);
    if (legacy.length > 0) notesByDay.set(d.id, legacy);
  }
  for (const n of noteDocs) {
    const data = n.data() as FirestoreJournalNote;
    const list = (notesByDay.get(data.day) ?? []).filter((x) => x.id !== n.id);
    list.push(noteFromFirestore(n.id, data));
    notesByDay.set(data.day, list);
  }
  return [...notesByDay]
    .map(([date, notes]) => journalDayFromEntries(date, notes))
    .filter((day) => day.entries.length > 0)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** Daily logs, newest day first: the days' summaries built from their timestamped notes. */
export async function getJournalEntries(
  limitCount: number = 400,
  userId?: string,
  fromServer = false,
): Promise<JournalEntry[]> {
  const uid = userId || getCurrentUserId();
  // fromServer (Activity, ACT-36): never Firestore's memory, which is empty on a cold start and answered offline reads
  // with nothing; offline or before Auth the read fails instead, and what the phone kept stays on screen.
  const read = <T>(q: Query<T>) => readNow(q, fromServer);
  const [dayDocs, noteDocs] = await Promise.all([
    read(query(collection(db, 'users', uid, 'journal'), orderBy('date', 'desc'), limit(limitCount))),
    read(query(collectionGroup(db, 'entries'), where('uid', '==', uid))),
  ]);
  return journalDaysFrom(dayDocs.docs, noteDocs.docs);
}

/** One day's log: its notes oldest first, null when it has none. */
export async function getJournalEntry(date: string, userId?: string): Promise<JournalEntry | null> {
  const dayRef = getJournalRef(date, userId);
  const [dayDoc, noteDocs] = await Promise.all([getDoc(dayRef), readKept(collection(dayRef, 'entries'))]);
  const legacy = dayDoc.exists() ? legacyNotesOf(dayDoc.data() as FirestoreJournalEntry, date) : [];
  const notes = mergeNotes(
    legacy,
    noteDocs.docs.map((n) => noteFromFirestore(n.id, n.data() as FirestoreJournalNote)),
  );
  return notes.length > 0 ? journalDayFromEntries(date, notes) : null;
}

/** A change to one note in a day's log. */
export type JournalNoteChange = { kind: 'put'; note: JournalNote } | { kind: 'delete'; id: string };

const EMPTY_JOURNAL_BLOCK = {
  memorization: '',
  memorizationMinutes: null,
  revision: '',
  revisionMinutes: null,
  notes: '',
};

/**
 * Write one note of a day's log. A day still in its single block moves that
 * block into its first entry in the same transaction (the block's fields are
 * cleared, so it isn't read twice). Repeating a change gives the same result.
 */
export async function applyJournalNote(date: string, change: JournalNoteChange, userId?: string): Promise<void> {
  const uid = userId || getCurrentUserId();
  const dayRef = getJournalRef(date, uid);
  await runTransaction(db, async (tx) => {
    const daySnap = await tx.get(dayRef);
    const legacy = daySnap.exists() ? legacyNotesOf(daySnap.data() as FirestoreJournalEntry, date) : [];
    if (legacy.length > 0) {
      const deletingIt = change.kind === 'delete' && change.id === LEGACY_NOTE_ID;
      if (!deletingIt) {
        tx.set(getJournalNoteRef(date, LEGACY_NOTE_ID, uid), noteToFirestore(legacy[0], uid, date));
      }
      tx.set(dayRef, EMPTY_JOURNAL_BLOCK, { merge: true });
    }
    if (change.kind === 'delete') {
      tx.delete(getJournalNoteRef(date, change.id, uid));
    } else {
      tx.set(getJournalNoteRef(date, change.note.id, uid), noteToFirestore(change.note, uid, date));
    }
  });
}

/** Changes queued before timestamped entries: the whole day as one block. */
export async function saveJournalEntry(
  entry: Pick<JournalEntry, 'date' | 'memorization' | 'memorizationMinutes' | 'revision' | 'revisionMinutes' | 'notes'>,
  isNew: boolean,
  userId?: string,
): Promise<void> {
  const data: Record<string, unknown> = {
    date: entry.date,
    memorization: entry.memorization,
    memorizationMinutes: entry.memorizationMinutes,
    revision: entry.revision,
    revisionMinutes: entry.revisionMinutes,
    notes: entry.notes,
    updatedAt: serverTimestamp(),
  };
  if (isNew) data.createdAt = serverTimestamp();
  await setDoc(getJournalRef(entry.date, userId), data, { merge: true });
}

/** Deletes a day's log: its block and every note in it. */
export async function deleteJournalEntry(date: string, userId?: string): Promise<void> {
  const dayRef = getJournalRef(date, userId);
  const notes = await getDocs(collection(dayRef, 'entries'));
  const batch = writeBatch(db);
  for (const n of notes.docs) batch.delete(n.ref);
  batch.delete(dayRef);
  await batch.commit();
}

// ============================================================================
// READING SESSIONS (reading timer)
// ============================================================================

function getReadingSessionsRef(userId?: string) {
  return collection(db, 'users', userId || getCurrentUserId(), 'readingSessions');
}

function readingSessionFromFirestore(id: string, data: FirestoreReadingSession): ReadingSession {
  return {
    id,
    date: data.date,
    startedAt: data.startedAt?.toMillis?.() ?? 0,
    endedAt: data.endedAt?.toMillis?.() ?? 0,
    durationSeconds: data.durationSeconds ?? 0,
    mode: data.mode ?? 'stopwatch',
    targetSeconds: data.targetSeconds ?? null,
    pages: data.pages ?? [],
    pagesVisited: data.pagesVisited ?? [],
  };
}

/** Most recent reading sessions, newest first. */
export async function getReadingSessions(
  limitCount: number = 500,
  userId?: string,
  fromServer = false,
): Promise<ReadingSession[]> {
  const q = query(getReadingSessionsRef(userId), orderBy('startedAt', 'desc'), limit(limitCount));
  // fromServer (Activity, ACT-36): never Firestore's memory, which is empty on a cold start and answered offline reads
  // with nothing; offline or before Auth the read fails instead, and what the phone kept stays on screen.
  const snapshot = await readNow(q, fromServer);
  return snapshot.docs.map((d) => readingSessionFromFirestore(d.id, d.data() as FirestoreReadingSession));
}

/** Sessions on one revision day (no ordering: sorted by the caller). */
export async function getReadingSessionsForDay(date: string, userId?: string): Promise<ReadingSession[]> {
  const q = query(getReadingSessionsRef(userId), where('date', '==', date));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => readingSessionFromFirestore(d.id, d.data() as FirestoreReadingSession));
}

/**
 * The Activity items of one revision day (C2): its Revised items (the day's own
 * item and the credit to later days, which names its own day) and its Memorized
 * items. Read items and notes come from their own stores for now.
 */
export async function getActivityItemsForDay(
  day: string,
  userId?: string,
  /** A screen that only shows them (SYNC-11): the queries stay listened to. Never for a read a write is built from. */
  kept = false,
): Promise<{
  revisions: {
    id: string;
    day: string;
    countsFor: string;
    pages: number[];
    skipped: number[];
    assigned: number[];
    minutes: number | null;
  }[];
  /** `updatedAt`: when the item last took minutes from an add (ms), so the same add is never counted twice. */
  memorized: {
    id: string;
    day: string;
    pages: number[];
    minutes?: number | null;
    updatedAt?: number | null;
    verses?: number[];
  }[];
  reads: { id: string; day: string; pages: number[]; minutes: number | null; occurredAt: number | null }[];
  /** Pages revised in an earlier session, credited to this day ("done ahead"). */
  doneAhead: { fromDay: string; pages: number[] }[];
  /** The day's memorizing sessions (MEM-19); with the switch off they aren't read. */
  sessions?: MemorizingSession[];
}> {
  const uid = userId || getCurrentUserId();
  const ask = <T>(q: Query<T>) => (kept ? readKept(q) : getDocs(q));
  const [rev, mem, read, ahead, sessions] = await Promise.all([
    ask(query(collection(db, 'users', uid, 'revisions'), where('day', '==', day))),
    ask(query(collection(db, 'users', uid, 'memorizations'), where('day', '==', day))),
    ask(query(collection(db, 'users', uid, 'reads'), where('day', '==', day))),
    ask(query(collection(db, 'users', uid, 'revisions'), where('countsFor', '==', day))),
    memorizingEnabled()
      ? getMemorizingSessionsBetween(day, day, uid).catch((err) => {
          // The day's other items never wait on them.
          logger.warn('Could not read the day’s memorizing sessions', err);
          return [];
        })
      : undefined,
  ]);
  return {
    revisions: rev.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        day: x.day,
        countsFor: x.countsFor,
        pages: x.pages ?? [],
        skipped: x.skipped ?? [],
        assigned: x.assigned ?? [],
        minutes: x.minutes ?? null,
      };
    }),
    memorized: mem.docs.map((d) => ({
      id: d.id,
      day: d.data().day,
      pages: d.data().pages ?? [],
      minutes: d.data().minutes ?? null,
      updatedAt: typeof d.data().updatedAt === 'number' ? d.data().updatedAt : null,
      // Added by the ayah: its ayahs (MEM-2).
      ...(Array.isArray(d.data().verses) ? { verses: d.data().verses as number[] } : {}),
    })),
    reads: read.docs.map((d) => ({
      id: d.id,
      day: d.data().day,
      pages: d.data().pages ?? [],
      minutes: d.data().minutes ?? null,
      occurredAt: d.data().occurredAt ?? null,
    })),
    doneAhead: ahead.docs
      .filter((d) => d.data().day !== day)
      .map((d) => ({ fromDay: d.data().day, pages: d.data().pages ?? [] })),
    ...(sessions ? { sessions } : {}),
  };
}

/** A memorizing session (MEM-19), whole: the same one sent twice is one document. */
export async function putMemorizingSession(session: MemorizingSession, userId: string): Promise<void> {
  const { id, ...record } = session;
  await setDoc(doc(collection(db, 'users', userId, 'memorizing'), id), { ...record, updatedAt: serverTimestamp() });
}

export async function deleteMemorizingSession(id: string, userId: string): Promise<void> {
  await deleteDoc(doc(collection(db, 'users', userId, 'memorizing'), id));
}

/** The memorizing sessions between two revision days, inclusive (MEM-19), oldest first. `fromServer`: never Firestore's memory. */
export async function getMemorizingSessionsBetween(
  from: string,
  to: string,
  userId?: string,
  fromServer = false,
): Promise<MemorizingSession[]> {
  const uid = userId || getCurrentUserId();
  const snap = await readNow(
    query(collection(db, 'users', uid, 'memorizing'), where('day', '>=', from), where('day', '<=', to)),
    fromServer,
  );
  return snap.docs
    .map((d) => readSession(d.id, d.data()))
    .filter((s): s is MemorizingSession => s != null)
    .sort((a, b) => a.startedAt - b.startedAt);
}

/** A day's memorized items alone, from the server (Home's ring, HOME-11): never Firestore's memory, empty on a cold start. */
export async function getMemorizationItemsForDay(
  day: string,
  userId?: string,
): Promise<
  { id: string; day: string; pages: number[]; minutes: number | null; updatedAt: number | null; verses?: number[] }[]
> {
  const uid = userId || getCurrentUserId();
  const snap = await getDocsFromServer(query(collection(db, 'users', uid, 'memorizations'), where('day', '==', day)));
  return snap.docs.map((d) => {
    const x = d.data();
    return {
      id: d.id,
      day: x.day,
      pages: x.pages ?? [],
      minutes: x.minutes ?? null,
      updatedAt: typeof x.updatedAt === 'number' ? x.updatedAt : null,
      ...(Array.isArray(x.verses) ? { verses: x.verses as number[] } : {}),
    };
  });
}

/**
 * Pages memorized on `day` (the memorization manager, Today): merged into that day's item, so
 * saving the same pages again changes nothing (ids come from the day).
 */
export async function addMemorizationPages(
  day: string,
  pages: number[],
  at: number,
  userId: string,
  minutes: number | null = null,
  /** Added by the ayah (MEM-1): the ayahs, merged into the item's. */
  verses?: number[],
): Promise<void> {
  const ref = doc(collection(db, 'users', userId, 'memorizations'), day);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const prev = snap.exists()
      ? (snap.data() as {
          pages?: number[];
          occurredAt?: number;
          minutes?: number | null;
          updatedAt?: unknown;
          verses?: number[];
        })
      : null;
    const merged = [...new Set([...(prev?.pages ?? []), ...pages])].sort((a, b) => a - b);
    // The add sheet's minutes join the day's once (ACT-5): a change sent again adds nothing.
    const timed = memorizedMinutesAfter(prev, { minutes, at });
    // An item keeps every ayah it was given by the ayah; whole pages added beside them bring their
    // own, so the item counts by its ayahs alone (lib/memorizedAyahs memorizedItemShare).
    const byAyah = (verses && verses.length > 0) || (prev?.verses && prev.verses.length > 0);
    const ayahs = byAyah
      ? sortedAyahs([
          ...(prev?.verses ?? []),
          ...(verses ?? []),
          ...(verses && verses.length > 0 ? [] : ayahsOfPages(pages)),
        ])
      : null;
    tx.set(ref, {
      id: day,
      uid: userId,
      day,
      occurredAt: prev?.occurredAt && prev.occurredAt > 0 ? Math.min(prev.occurredAt, at) : at,
      source: 'manual',
      pages: merged,
      minutes: timed.minutes,
      updatedAt: timed.updatedAt,
      recordings: [],
      ...(ayahs ? { verses: ayahs } : {}),
    });
  });
}

/**
 * Pages un-memorized: removed from every item that holds them; an item left empty is removed. With
 * `day`, from that day's item alone (Undo of an add on the Day, ACT-7: another day's item keeps them).
 */
export async function removeMemorizationPages(
  pages: number[],
  userId: string,
  verses?: number[],
  day?: string,
): Promise<void> {
  const drop = new Set(pages);
  const dropAyahs = new Set(verses ?? []);
  const items = collection(db, 'users', userId, 'memorizations');
  const docs = day ? [await getDoc(doc(items, day))].filter((d) => d.exists()) : (await getDocs(items)).docs;
  await Promise.all(
    docs.map(async (d) => {
      const data = d.data() ?? {};
      const current: number[] = data.pages ?? [];
      const ayahs: number[] | undefined = Array.isArray(data.verses) ? data.verses : undefined;
      // Ayahs taken off go from an item's ayahs (MEM-3), and with them those of pages un-memorized;
      // a page whose ayahs here all went leaves the item too (memorizedAyahs.ayahsOfItem).
      const restAyahs = ayahs?.filter((k) => !dropAyahs.has(k) && !drop.has(pageOfAyah(k)));
      const ayahsChanged = ayahs != null && restAyahs != null && restAyahs.length !== ayahs.length;
      const hadAyahs = new Set((ayahs ?? []).map((k) => pageOfAyah(k)));
      const keepsAyahs = new Set((restAyahs ?? []).map((k) => pageOfAyah(k)));
      const rest = current.filter((p) => !drop.has(p) && (!hadAyahs.has(p) || keepsAyahs.has(p)));
      if (rest.length === current.length && !ayahsChanged) return;
      // An item left with no pages goes. One left with whole pages but no ayahs keeps the pages
      // (added whole before any ayah that day), as a whole-pages item.
      if (rest.length === 0) await deleteDoc(d.ref);
      else
        await updateDoc(d.ref, {
          pages: rest,
          ...(ayahsChanged ? { verses: restAyahs!.length > 0 ? restAyahs : deleteField() } : {}),
        });
    }),
  );
}

/**
 * A day's Memorized entry edited (MEM-15): the ayahs that join it and those that leave it, in a transaction, so what
 * another phone added meanwhile stays. Nothing left: the item goes. Its minutes are written when they changed.
 */
export async function editMemorizationItem(
  edit: { id: string; day: string; add: number[]; remove: number[]; minutes?: number | null; at: number },
  userId: string,
): Promise<void> {
  const ref = doc(collection(db, 'users', userId, 'memorizations'), edit.id);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const prev = snap.exists() ? (snap.data() as { pages?: number[]; verses?: number[] }) : null;
    const after = entryAfterEdit(prev ? { pages: prev.pages ?? [], verses: prev.verses } : null, edit);
    if (!after) {
      if (prev) tx.delete(ref);
      return;
    }
    if (prev) {
      tx.update(ref, {
        pages: after.pages,
        verses: after.verses ?? deleteField(),
        ...(edit.minutes !== undefined ? { minutes: edit.minutes } : {}),
      });
      return;
    }
    tx.set(ref, {
      id: edit.id,
      uid: userId,
      day: edit.day,
      occurredAt: edit.at,
      source: 'manual',
      pages: after.pages,
      minutes: edit.minutes ?? null,
      updatedAt: edit.at,
      recordings: [],
      ...(after.verses ? { verses: after.verses } : {}),
    });
  });
}

/** Removes a memorization item (C4): its pages are un-marked by their own change. */
export async function deleteMemorizationItem(id: string, userId: string): Promise<void> {
  await deleteDoc(doc(collection(db, 'users', userId, 'memorizations'), id));
}

/** Writes (or replaces) a session's Read item (C2 dual write). */
export async function setReadItem(item: { id: string }, userId: string): Promise<void> {
  await setDoc(doc(collection(db, 'users', userId, 'reads'), item.id), item);
}

/** A session's pages changed: its Read item follows (best effort: none if it was never written). */
export async function patchReadItemPages(id: string, pages: number[], userId: string): Promise<void> {
  await updateDoc(doc(collection(db, 'users', userId, 'reads'), id), { pages });
}

/** A timed reading's minutes edited (ACT-64): its Read item's with it. */
export async function patchReadItemMinutes(id: string, minutes: number, userId: string): Promise<void> {
  await updateDoc(doc(collection(db, 'users', userId, 'reads'), id), {
    minutes: Math.max(0, Math.min(1440, Math.round(minutes))),
  });
}

/** A session was deleted: its Read item goes with it. */
export async function deleteReadItem(id: string, userId: string): Promise<void> {
  await deleteDoc(doc(collection(db, 'users', userId, 'reads'), id));
}

/** The kinds of Activity item getActivityItemsBetween reads. */
export type ActivityItemKind = 'revisions' | 'memorizations' | 'reads';
const ALL_KINDS: readonly ActivityItemKind[] = ['revisions', 'memorizations', 'reads'];

/**
 * The Activity items between two revision days, inclusive (C3: the calendar's month
 * and Insights' window). Revised and memorization items by their day; reads too.
 * `kinds`: only these are read (the others come back empty). Home's history needs only the Revised items, and read all
 * three, 400 days of each, every time Home was shown (TAB-5).
 */
export async function getActivityItemsBetween(
  from: string,
  to: string,
  userId?: string,
  fromServer = false,
  kinds: readonly ActivityItemKind[] = ALL_KINDS,
  /** A screen that only shows them (SYNC-11): the queries stay listened to. Never for a read a write is built from. */
  kept = false,
): Promise<{
  revisions: {
    id: string;
    day: string;
    countsFor: string;
    pages: number[];
    skipped: number[];
    assigned: number[];
    minutes: number | null;
    /** The pages the minutes went into (SESS-10), where that is known. */
    timedPages?: number[];
    /** How long each page was in front (SESS-12), where that is kept. */
    pageSecs?: PageSecs;
    occurredAt: number | null;
  }[];
  memorized: { id: string; day: string; pages: number[]; minutes?: number | null; verses?: number[] }[];
  reads: {
    id: string;
    day: string;
    pages: number[];
    minutes: number | null;
    pageSecs?: PageSecs;
    occurredAt: number | null;
  }[];
}> {
  const uid = userId || getCurrentUserId();
  // fromServer (Activity, ACT-36): never Firestore's memory, which is empty on a cold start and answered offline reads
  // with nothing; offline or before Auth the read fails instead, and what the phone kept stays on screen.
  const range = (c: ActivityItemKind) =>
    kinds.includes(c)
      ? (kept ? readKept : readNow)(
          query(collection(db, 'users', uid, c), where('day', '>=', from), where('day', '<=', to)),
          fromServer,
        )
      : Promise.resolve({ docs: [] as QueryDocumentSnapshot[] });
  const [rev, mem, read] = await Promise.all([range('revisions'), range('memorizations'), range('reads')]);
  return {
    revisions: rev.docs.map((d) => {
      const x = d.data();
      const occurred =
        x.occurredAt && typeof x.occurredAt.toMillis === 'function'
          ? x.occurredAt.toMillis()
          : typeof x.occurredAt === 'number'
            ? x.occurredAt
            : null;
      return {
        id: d.id,
        day: x.day,
        countsFor: x.countsFor,
        pages: x.pages ?? [],
        skipped: x.skipped ?? [],
        assigned: x.assigned ?? [],
        minutes: x.minutes ?? null,
        ...(readsTimedPages() && Array.isArray(x.timedPages) && x.timedPages.length > 0
          ? { timedPages: x.timedPages as number[] }
          : {}),
        ...secsIn(x.pageSecs),
        occurredAt: occurred,
      };
    }),
    memorized: mem.docs.map((d) => ({
      id: d.id,
      day: d.data().day,
      pages: d.data().pages ?? [],
      minutes: d.data().minutes ?? null,
      // Added by the ayah: its ayahs (MEM-2), so a day of one ayah is never "1 page" (ACT-45).
      ...(Array.isArray(d.data().verses) ? { verses: d.data().verses as number[] } : {}),
    })),
    reads: read.docs.map((d) => {
      const x = d.data();
      const occurred =
        x.occurredAt && typeof x.occurredAt.toMillis === 'function'
          ? x.occurredAt.toMillis()
          : typeof x.occurredAt === 'number'
            ? x.occurredAt
            : null;
      return {
        id: d.id,
        day: x.day,
        pages: x.pages ?? [],
        minutes: x.minutes ?? null,
        ...secsIn(x.pageSecs),
        occurredAt: occurred,
      };
    }),
  };
}

/** A document's times by page (SESS-12), where this app reads them and there are any. */
const secsIn = (value: unknown): { pageSecs?: PageSecs } => {
  const pageSecs = readsTimedPages() ? pageSecsOf(value) : {};
  return anyPageSecs(pageSecs) ? { pageSecs } : {};
};

/**
 * The account's revision items from before `day` (pages revised all along, lib/accountJourney): the ones older than the
 * history Home reads (lib/activityHistory's HISTORY_DAYS). Usually none.
 */
export async function getRevisionItemsBefore(
  day: string,
  userId?: string,
): Promise<
  { id: string; day: string; countsFor: string; pages: number[]; assigned: number[]; occurredAt: number | null }[]
> {
  const uid = userId || getCurrentUserId();
  const snap = await readKept(query(collection(db, 'users', uid, 'revisions'), where('day', '<', day)));
  return snap.docs.map((d) => {
    const x = d.data();
    const occurred =
      x.occurredAt && typeof x.occurredAt.toMillis === 'function'
        ? x.occurredAt.toMillis()
        : typeof x.occurredAt === 'number'
          ? x.occurredAt
          : null;
    return {
      id: d.id,
      day: x.day,
      countsFor: x.countsFor,
      pages: x.pages ?? [],
      assigned: x.assigned ?? [],
      occurredAt: occurred,
    };
  });
}

/** Every memorization item of the account, with its ayahs when added by the ayah (deleting one, ACT-7). */
export async function getMemorizationItems(
  userId: string,
): Promise<{ id: string; day: string; pages: number[]; verses?: number[]; minutes?: number }[]> {
  const snap = await getDocs(collection(db, 'users', userId, 'memorizations'));
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      day: data.day,
      pages: data.pages ?? [],
      ...(Array.isArray(data.verses) ? { verses: data.verses as number[] } : {}),
    };
  });
}

/** The memorization items between two revision days, inclusive (Insights' twelve months). */
export async function getMemorizationsBetween(
  from: string,
  to: string,
  userId?: string,
  fromServer = false,
): Promise<{ id: string; day: string; pages: number[]; verses?: number[] }[]> {
  const uid = userId || getCurrentUserId();
  // fromServer (Activity, ACT-36): never Firestore's memory, which is empty on a cold start and answered offline reads
  // with nothing; offline or before Auth the read fails instead, and what the phone kept stays on screen.
  const snap = await readNow(
    query(collection(db, 'users', uid, 'memorizations'), where('day', '>=', from), where('day', '<=', to)),
    fromServer,
  );
  // An item added by the ayah carries its ayahs (MEM-2: it counts by their share of the page).
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      day: data.day,
      pages: data.pages ?? [],
      ...(Array.isArray(data.verses) ? { verses: data.verses as number[] } : {}),
      // How long it took, when that was kept (ACT-49).
      ...(typeof data.minutes === 'number' && data.minutes > 0 ? { minutes: data.minutes as number } : {}),
    };
  });
}

/** The memorization items before a day, newest first, at most `most` of them (MEM-14, MEM-18). */
export async function getMemorizationsBefore(
  day: string,
  most: number,
  userId?: string,
): Promise<{ id: string; day: string; pages: number[]; verses?: number[] }[]> {
  const uid = userId || getCurrentUserId();
  const snap = await getDocsFromServer(
    query(collection(db, 'users', uid, 'memorizations'), where('day', '<', day), orderBy('day', 'desc'), limit(most)),
  );
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      day: data.day,
      pages: data.pages ?? [],
      ...(Array.isArray(data.verses) ? { verses: data.verses as number[] } : {}),
    };
  });
}

/** Save a finished session. Returns the new document id. */
export async function addReadingSession(session: Omit<ReadingSession, 'id'>, userId?: string): Promise<string> {
  const ref = await addDoc(getReadingSessionsRef(userId), {
    date: session.date,
    startedAt: Timestamp.fromMillis(session.startedAt),
    endedAt: Timestamp.fromMillis(session.endedAt),
    durationSeconds: session.durationSeconds,
    mode: session.mode,
    targetSeconds: session.targetSeconds,
    pages: session.pages,
    pagesVisited: session.pagesVisited,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

/**
 * Save a finished session under an id made on the phone, so sending it again
 * (from the outbox) writes the same document: every field but updatedAt is
 * the same, which the rules allow as an update.
 */
export async function putReadingSession(
  id: string,
  session: Omit<ReadingSession, 'id'>,
  createdAtMs: number,
  userId: string,
): Promise<void> {
  await setDoc(doc(getReadingSessionsRef(userId), id), {
    date: session.date,
    startedAt: Timestamp.fromMillis(session.startedAt),
    endedAt: Timestamp.fromMillis(session.endedAt),
    durationSeconds: Math.round(session.durationSeconds),
    mode: session.mode,
    targetSeconds: session.targetSeconds,
    pages: session.pages,
    pagesVisited: session.pagesVisited,
    ...(session.pageSecs ? { pageSecs: session.pageSecs } : {}),
    createdAt: Timestamp.fromMillis(createdAtMs),
    updatedAt: serverTimestamp(),
  });
}

/** Only the page assignment is editable after the fact. */
export async function updateReadingSessionPages(sessionId: string, pages: number[], userId?: string): Promise<void> {
  await updateDoc(doc(getReadingSessionsRef(userId), sessionId), {
    pages,
    updatedAt: serverTimestamp(),
  });
}

/** A timed reading's minutes edited by hand (ACT-64): its seconds, its end its start plus them. Gone already: nothing. */
export async function updateReadingSessionTime(sessionId: string, seconds: number, userId?: string): Promise<void> {
  const ref = doc(getReadingSessionsRef(userId), sessionId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const started = snap.data().startedAt as Timestamp | undefined;
  const durationSeconds = Math.max(0, Math.min(86_400, Math.round(seconds)));
  await updateDoc(ref, {
    durationSeconds,
    ...(started ? { endedAt: Timestamp.fromMillis(started.toMillis() + durationSeconds * 1000) } : {}),
    updatedAt: serverTimestamp(),
  });
}

export async function deleteReadingSession(sessionId: string, userId?: string): Promise<void> {
  await deleteDoc(doc(getReadingSessionsRef(userId), sessionId));
}

// ============================================================================
// APP USAGE (time spent in the app)
// ============================================================================

function getUsageRef(userId?: string): DocumentReference {
  return doc(db, 'users', userId || getCurrentUserId(), 'stats', 'usage');
}

export async function getAppUsageSeconds(userId?: string): Promise<number> {
  const snapshot = await getDoc(getUsageRef(userId));
  return snapshot.exists() ? ((snapshot.data() as FirestoreUsageStats).appSeconds ?? 0) : 0;
}

/** Atomically add foreground seconds to the running total. */
export async function addAppUsageSeconds(seconds: number, userId?: string): Promise<void> {
  if (seconds <= 0) return;
  await setDoc(
    getUsageRef(userId),
    { appSeconds: increment(Math.round(seconds)), updatedAt: serverTimestamp() },
    { merge: true },
  );
}

// ============================================================================
// ACCOUNT
// ============================================================================

/**
 * Permanently delete the current user's account and all associated data.
 * Calls the deleteUserAccount Cloud Function (admin SDK bypasses rules and
 * cleans up the Firebase Auth user too). Required by App Store guideline
 * 5.1.1(v).
 */
// The account being deleted: its listeners see its data vanish and must not
// recreate it (lib/userDoc).
let deletingUid: string | null = null;
export function isDeletingAccount(uid: string | undefined | null): boolean {
  return uid != null && uid === deletingUid;
}

/**
 * How long the app waits for deleteUserAccount. It takes a second or two (its
 * own limit is 60 s); without a limit, an answer lost on the way back kept the
 * phone on the spinner for good (ACCOUNT-3).
 */
export const DELETE_ACCOUNT_TIMEOUT_MS = 30_000;
/** How long the app waits for Auth to say whether the account still exists. */
export const ACCOUNT_CHECK_TIMEOUT_MS = 10_000;

export async function deleteAccount(): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('No signed-in user.');
  deletingUid = user.uid;
  // Nothing listens to the account while the server deletes it: its removals
  // streamed into the listeners froze the phone for longer than the server took
  // (ACCOUNT-3). Deleted, the listeners go with the sign-out; not, they start again.
  const resumeListeners = pauseAccountListeners(user.uid);
  try {
    await callFunction(user, 'deleteUserAccount', {}, { timeoutMs: DELETE_ACCOUNT_TIMEOUT_MS });
  } catch (err) {
    // The server may have deleted it all the same: its answer lost, or a retry
    // after it had. The account is gone when Auth no longer knows it.
    if (await accountGone(user)) return;
    deletingUid = null;
    resumeListeners();
    if (isDeadlineError(err)) {
      throw Object.assign(
        new Error(
          "The server didn't answer in time, so your account may not be deleted. Check your connection and try again.",
        ),
        { code: 'deadline-exceeded' },
      );
    }
    throw err;
  }
}

/**
 * Whether Auth no longer knows this account. The server deletes the sign-in last,
 * after everything else, so a sign-in gone means the delete finished. Still
 * there, or no answer (offline, or not within ACCOUNT_CHECK_TIMEOUT_MS): false.
 */
async function accountGone(user: NonNullable<typeof auth.currentUser>): Promise<boolean> {
  try {
    await withTimeLimit(user.reload(), ACCOUNT_CHECK_TIMEOUT_MS);
    return false;
  } catch (err) {
    // The JS SDK reports a deleted account (USER_NOT_FOUND from the token and
    // lookup endpoints) as auth/user-token-expired, and signs the phone out.
    const code = (err as { code?: unknown } | null)?.code;
    return code === 'auth/user-token-expired' || code === 'auth/user-not-found';
  }
}

/** Whether Auth still knows this account, asked without touching the sign-in (lib/askAuth, ACCOUNT-9). */
export function askAuthForAccount(user: NonNullable<typeof auth.currentUser>): Promise<AuthAnswer> {
  return askAuth(user, auth, async () => {
    // Loaded when first needed, as callableTarget does.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getAppCheckToken } = require('../lib/appCheck') as typeof import('../lib/appCheck');
    return getAppCheckToken();
  });
}

// The account whose data is being reset (Settings → Reset my data, testers):
// nothing is sent from the outbox meanwhile, and nothing missing is recreated.
let resettingUid: string | null = null;
export function isResettingAccount(uid: string | undefined | null): boolean {
  return uid != null && uid === resettingUid;
}
export function setResettingAccount(uid: string | null): void {
  resettingUid = uid;
  // Nothing of the account is listened to while it is reset: not the queries kept for its reads either (SYNC-11).
  if (uid != null) dropLingeringReads();
}

/** What the server's tester reset did (functions resetMyData). */
export interface TesterResetResult {
  ok: true;
  backup: { location: string; docs: number; files: number };
  pages: number;
  deleted: Record<string, number>;
  recordings: number;
  files: number;
}

/**
 * Reset the signed-in account's data on the server (testers only; the function
 * checks previewTester itself). lib/testerReset does the phone's part.
 */
export async function resetMyDataOnServer(): Promise<TesterResetResult> {
  const user = auth.currentUser;
  if (!user) throw new Error('No signed-in user.');
  const out = (await whileServerRewrites(user.uid, () => callFunction(user, 'resetMyData', { confirm: 'RESET' }))) as {
    result?: TesterResetResult;
  } | null;
  if (!out?.result?.ok) throw new Error('The reset did not answer as expected.');
  return out.result;
}

/**
 * `call`, a server function that rewrites the whole account (Reset my data, Load
 * test scenario), with the account's listeners paused: its changes don't stream
 * into the phone one by one, as account deletion's did (ACCOUNT-3). Once the
 * server answers, refused or not, they start again and read the account afresh,
 * which is how the phone sees the reset (lib/offline/reset).
 */
async function whileServerRewrites<T>(uid: string, call: () => Promise<T>): Promise<T> {
  const resumeListeners = pauseAccountListeners(uid);
  try {
    return await call();
  } finally {
    resumeListeners();
  }
}

/** What loadTestScenario answers (functions/src/testScenarios.ts). */
export interface TestScenarioResult extends TesterResetResult {
  scenario: string;
  /** The revision day the scenario was built around. */
  today: string;
  seeded: Record<string, number>;
  /** The reset's mark (ms). */
  resetAt: number;
  /** Changes for this phone to queue and hold (the offline-queue scenario): outbox ops. */
  outbox: Record<string, unknown>[];
}

/**
 * Reset the signed-in account and load a test scenario into it (testers only;
 * the function checks previewTester itself). lib/testScenarios does the phone's part.
 */
export async function loadTestScenarioOnServer(data: {
  scenario: string;
  context: Record<string, unknown>;
}): Promise<TestScenarioResult> {
  const user = auth.currentUser;
  if (!user) throw new Error('No signed-in user.');
  const out = (await whileServerRewrites(user.uid, () =>
    callFunction(user, 'loadTestScenario', { confirm: 'RESET', ...data }),
  )) as {
    result?: TestScenarioResult;
  } | null;
  if (!out?.result?.ok) throw new Error('The scenario did not answer as expected.');
  return out.result;
}

/**
 * Call one of our callable Cloud Functions with the account's ID token and App Check.
 * `timeoutMs` limits the whole call (the fresh token, App Check, the request and its
 * answer); past it the request is aborted and the call rejects with code
 * `deadline-exceeded`. Without it, the call waits as long as the network does.
 */
export async function callFunction(
  user: NonNullable<typeof auth.currentUser>,
  name: string,
  data: Record<string, unknown>,
  opts: { timeoutMs?: number } = {},
): Promise<unknown> {
  try {
    if (!opts.timeoutMs) return await callFunctionNow(user, name, data);
    const controller = new AbortController();
    return await withTimeLimit(
      callFunctionNow(user, name, data, controller.signal),
      opts.timeoutMs,
      `${name} didn't answer in time.`, // i18n-ignore (an error for logs)
      () => controller.abort(),
    );
  } finally {
    // A function may have written on the server, past the phone's listeners: the next read asks the server (SYNC-11).
    dropLingeringReads();
  }
}

/** Where a callable is and the headers it needs: the account's ID token and App Check. */
async function callableTarget(
  user: NonNullable<typeof auth.currentUser>,
  name: string,
): Promise<{ url: string; headers: Record<string, string> }> {
  const idToken = await user.getIdToken(/* forceRefresh */ true);

  let appCheckToken: string | null = null;
  try {
    // Loaded when first needed (a lazy require: Jest, which runs the scenario tests, can't run a
    // dynamic import(), so no test ever sent App Check).
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getAppCheckToken } = require('../lib/appCheck') as typeof import('../lib/appCheck');
    appCheckToken = await getAppCheckToken();
  } catch {
    // App Check is best-effort — function enforces it server-side.
  }

  // The project the app is configured with (lib/firebase, from expo config).
  const projectId = db.app.options.projectId;
  if (!projectId) throw new Error('Firebase projectId is not configured.');

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${idToken}`,
  };
  if (appCheckToken) headers['X-Firebase-AppCheck'] = appCheckToken;

  let url = `https://us-central1-${projectId}.cloudfunctions.net/${name}`;
  // E2E builds: the functions emulator (lib/e2e/functions). Every other build drops this branch.
  if (process.env.EXPO_PUBLIC_E2E === '1') {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const e2e = (require('../lib/e2e/functions') as typeof import('../lib/e2e/functions')).e2eFunction(name);
    url = e2e.url;
    Object.assign(headers, e2e.headers);
  }
  return { url, headers };
}

/** A callable's error as callers read it: its message, status (e.g. RESOURCE_EXHAUSTED) and details. */
function callableError(httpStatus: number, text: string): Error {
  let message = `HTTP ${httpStatus}: ${text.slice(0, 200)}`; // i18n-ignore (an error for logs)
  let code: string | undefined;
  let details: unknown;
  try {
    const parsed = JSON.parse(text);
    if (parsed?.error?.message) message = parsed.error.message;
    if (typeof parsed?.error?.status === 'string') code = parsed.error.status;
    details = parsed?.error?.details;
  } catch {
    // keep raw
  }
  return Object.assign(new Error(message), { code, details, httpStatus });
}

async function callFunctionNow(
  user: NonNullable<typeof auth.currentUser>,
  name: string,
  data: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<unknown> {
  const { url, headers } = await callableTarget(user, name);
  const resp = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ data }),
    ...(signal ? { signal } : {}),
  });

  // The callable's error status (e.g. RESOURCE_EXHAUSTED) and details, for callers that tell cases apart.
  if (!resp.ok) throw callableError(resp.status, await resp.text());
  try {
    return await resp.json();
  } catch {
    return null;
  }
}

/**
 * A callable whose answer streams (the callable protocol's server-sent events: `{ message }` for each piece, then
 * `{ result }` or `{ error }`). Read with expo/fetch, whose reply body arrives as it comes (React Native's own fetch
 * reads the whole body first). Each piece goes to `onChunk`; the answer is `{ result }`, as callFunction returns it.
 * A server that doesn't stream answers as before.
 */
export async function callFunctionStreaming(
  user: NonNullable<typeof auth.currentUser>,
  name: string,
  data: Record<string, unknown>,
  onChunk: (chunk: unknown) => void,
): Promise<unknown> {
  try {
    return await callFunctionStreamingNow(user, name, data, onChunk);
  } finally {
    // As callFunction: what it wrote on the server is in the next read (SYNC-11).
    dropLingeringReads();
  }
}

async function callFunctionStreamingNow(
  user: NonNullable<typeof auth.currentUser>,
  name: string,
  data: Record<string, unknown>,
  onChunk: (chunk: unknown) => void,
): Promise<unknown> {
  const { url, headers } = await callableTarget(user, name);
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { fetch: streamingFetch } = require('expo/fetch') as typeof import('expo/fetch');
  const resp = await streamingFetch(url, {
    method: 'POST',
    headers: { ...headers, Accept: 'text/event-stream' },
    body: JSON.stringify({ data }),
  });
  if (!resp.ok) throw callableError(resp.status, await resp.text());
  // The events carry no content type of their own (firebase-functions writes them as they come), so the body says
  // which it is: `data:` lines, or a server that didn't stream and sent its JSON.
  const read = resp.body?.getReader();
  if (!read) return answerOfText(await resp.text(), onChunk);
  const decoder = new TextDecoder();
  let whole = '';
  let buffer = '';
  let answer: unknown = null;
  for (;;) {
    const { done, value } = await read.read();
    const text = done ? decoder.decode() : decoder.decode(value, { stream: true });
    whole += text;
    if (!whole.trimStart().startsWith('{')) {
      buffer += text;
      const parts = (done ? `${buffer}\n\n` : buffer).split('\n\n');
      buffer = parts.pop() ?? '';
      for (const part of parts) answer = eventOf(part, onChunk) ?? answer;
    }
    if (done) break;
  }
  if (whole.trimStart().startsWith('{')) return JSON.parse(whole);
  return answerOf(answer);
}

/** A streamed callable's body read whole: its JSON, or its events. */
function answerOfText(text: string, onChunk: (chunk: unknown) => void): unknown {
  if (text.trimStart().startsWith('{')) return JSON.parse(text);
  return answerOf(text.split('\n\n').reduce<unknown>((answer, part) => eventOf(part, onChunk) ?? answer, null));
}

/** A streamed callable's last event: `{ result }`, or its `{ error }` thrown as callFunction throws it. */
function answerOf(answer: unknown): unknown {
  if (answer && typeof answer === 'object' && 'error' in answer) throw callableError(500, JSON.stringify(answer));
  return answer;
}

/** One server-sent event of a streamed callable: a piece goes to `onChunk`; the answer (`{ result }` or `{ error }`) is returned. */
function eventOf(part: string, onChunk: (chunk: unknown) => void): unknown {
  const data = part
    .split('\n')
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trim())
    .join('');
  if (!data) return undefined; // a heartbeat (": ping")
  let event: unknown;
  try {
    event = JSON.parse(data);
  } catch {
    return undefined;
  }
  if (event && typeof event === 'object' && 'message' in event) {
    onChunk((event as { message: unknown }).message);
    return undefined;
  }
  return event;
}

// ============================================================================
// FEEDBACK
// ============================================================================

/**
 * Submit user feedback to the top-level `feedback` collection. Write-only
 * from the client; the developer reads via the Firebase console.
 */
export async function submitFeedback(input: {
  message: string;
  appVersion?: string;
  platform?: string;
}): Promise<void> {
  const uid = getCurrentUserId();
  const user = auth.currentUser;
  await addDoc(collection(db, 'feedback'), {
    uid,
    email: user?.email ?? null,
    displayName: user?.displayName ?? null,
    message: input.message,
    appVersion: input.appVersion ?? null,
    platform: input.platform ?? null,
    createdAt: serverTimestamp(),
  });
}

// ============================================================================
// RECORDING BACKUP (lib/recordingBackup): what the backup holds about each
// recording, users/<uid>/recordings/<id>. The audio is in Storage.
// ============================================================================

export async function listRecordingDocs(userId: string): Promise<BackupListing> {
  const snap = await getDocsFromServer(collection(db, 'users', userId, 'recordings'));
  const live: CloudRecording[] = [];
  const deleted: BackupListing['deleted'] = [];
  const ms = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : undefined);
  for (const d of snap.docs) {
    const data = d.data() as Omit<CloudRecording, 'id' | 'updatedAt'> & { updatedAt?: unknown; deletedAt?: unknown };
    if (data.deletedAt !== undefined) {
      deleted.push({ id: d.id, at: ms(data.deletedAt) ?? 0 });
      continue;
    }
    const { updatedAt, ...rest } = data;
    live.push({ ...rest, id: d.id, updatedAt: ms(updatedAt) });
  }
  return { live, deleted };
}

/**
 * Write a recording's record, unless the recording was deleted (its record is a
 * tombstone; the rules refuse writing over one too): then 'deleted'.
 */
export async function putRecordingDoc(userId: string, rec: CloudRecording): Promise<'ok' | 'deleted'> {
  const ref = doc(db, 'users', userId, 'recordings', rec.id);
  const { id: _id, updatedAt: _u, ...data } = rec;
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists() && snap.data().deletedAt !== undefined) return 'deleted' as const;
    tx.set(ref, { ...data, updatedAt: serverTimestamp() });
    return 'ok' as const;
  });
}

/**
 * A deleted recording's record becomes a tombstone, so no phone with a copy
 * uploads it again (the rules refuse writing over one). Written even when there
 * is no record now: one may come later from a phone that still has a copy.
 */
export async function tombstoneRecordingDoc(userId: string, id: string): Promise<void> {
  // A transaction rather than a plain write: offline it fails at once instead of
  // waiting (and holding up the backup) until the connection is back.
  const ref = doc(db, 'users', userId, 'recordings', id);
  await runTransaction(db, async (tx) => {
    tx.set(ref, { deletedAt: serverTimestamp() });
  });
}

/** Delete a recording's record (the whole backup going). Tombstones stay. */
export async function deleteLiveRecordingDoc(userId: string, id: string): Promise<void> {
  const ref = doc(db, 'users', userId, 'recordings', id);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists() || snap.data().deletedAt !== undefined) return;
    tx.delete(ref);
  });
}
