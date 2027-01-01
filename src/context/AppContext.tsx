import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef, ReactNode } from 'react';
import { getAuth } from 'firebase/auth';
import { User, UserPage, RevisionLog } from '../types';
import {
  FirestoreUser,
  FirestorePage,
  FirestoreSession,
  DEFAULT_WEAKNESS_RATING,
  TOTAL_QURAN_PAGES,
  WeaknessRating,
} from '../types/firestore';
import * as firestoreService from '../services/firestoreService';
import { updateAuthDisplayName } from '../lib/firebase';
import { generateId } from '../lib/utils';
import { activityBlocksEnabled } from '../lib/activityBlocks';
import { recomputePagesFromLogs, scheduleStartingByToday, type HandAddedRevision } from '../lib/algorithm';
import {
  customPlanFromFirestore,
  customPlanToFirestore,
  getScheduleAnchorDateFromFirestore,
  savedPlansFromFirestore,
  savedPlansToFirestore,
  timestampToISOString,
} from '../lib/schedulePersistence';
import { logger } from '../lib/logger';
import { carriedPagesFor, rollCarryOver } from '../lib/carryOver';
import { useRevisionDay } from '../hooks/useRevisionDay';
import { applyUpdateChannel } from '../lib/updateChannel';
import { setStoreTester } from '../lib/updates/storeUpdates';
import { reportMadeUnsure } from '../lib/askAuth';
import { CONFIRM_AGAIN_MS, ensureOnServer, retryDelayMs, unsureThreeTimes } from '../lib/userDoc';
import * as Sentry from '@sentry/react-native';
import { deleteRecordings, isRevisionRecordingOf } from '../lib/recordings';
import { useAuth } from './AuthContext';
import { forgetActivity } from '../lib/activityKept';
import { clearAccount, readAccount, writeAccountPart, AccountPart } from '../lib/offline/accountCache';
import { enqueue, loadOutbox, pendingEntries, removeEntries, subscribeOutbox } from '../lib/offline/outbox';
import { noteResetAdopted, resetMark, staleEntries, wasReset } from '../lib/offline/reset';
import { configureSync, onApplied, requestFlush } from '../lib/offline/sync';
import { applyEntry } from '../lib/offline/apply';
import { overlayAccount, overlaySessions, OutboxEntry, OutboxOp, PageFields, WeaknessChange } from '../lib/offline/ops';
import { restartFirestore, watchConnectivity } from '../lib/offline/connectivity';
import { setCurrentAccount } from '../lib/offline/queue';
import { removeAheadPages } from '../lib/aheadCredit';
import { CURRENT_RELEASE } from '../lib/help/whatsNew';
import { homeSwitch, isBeginnerHomeField } from '../lib/paths';
import { keepPlace } from '../lib/jump';
import { toMushafJuz } from '../lib/juzSwitch';
import { getRevisionDateForUser } from '../lib/fajrBoundary';
import { revisablePages } from '../lib/memorizedAyahs';
import { readMemorizing } from '../lib/memorizing/prefs';
import { readActive, readPicks, readSealsSeen } from '../lib/surahSets/picks';
import { counting, readsTimedPages } from '../lib/release/countTime';
import { phonesTogether } from '../lib/time/pageSecs';

// ============================================================================
// CONVERSION HELPERS - Convert between Firestore and local types
// ============================================================================

/** The user's `memorizing`, and no key at all where nothing is kept: such an account's user is as it was. */
const memorizingOf = (value: unknown): Pick<User, 'memorizing'> => {
  const memorizing = readMemorizing(value);
  return memorizing ? { memorizing } : {};
};

/** Where the plan is read from so today keeps its place when these pages are saved over the shown ones (lib/jump keepPlace). */
function placeKept(
  fsUser: FirestoreUser | null,
  shown: readonly UserPage[],
  saved: readonly UserPage[],
): { scheduleShiftPages: number; scheduleAnchorDate?: string; carryOver?: User['carryOver'] } | null {
  if (!fsUser) return null;
  const user = firestoreUserToLocal(fsUser);
  const byPage = new Map(shown.map((p) => [p.pageNumber, p] as const));
  for (const p of saved) byPage.set(p.pageNumber, p);
  const fields = keepPlace(
    user,
    getRevisionDateForUser(user, new Date()),
    revisablePages([...shown]),
    revisablePages([...byPage.values()]),
  );
  if (fields?.scheduleShiftPages == null) return null;
  return {
    scheduleShiftPages: fields.scheduleShiftPages,
    ...(fields.scheduleAnchorDate !== undefined ? { scheduleAnchorDate: fields.scheduleAnchorDate } : {}),
    ...(fields.carryOver !== undefined ? { carryOver: fields.carryOver } : {}),
  };
}

function firestoreUserToLocal(fsUser: FirestoreUser): User {
  return {
    id: fsUser.uid,
    createdAt: timestampToISOString(fsUser.createdAt),
    name: fsUser.displayName || undefined,
    smartTrackingEnabled: fsUser.smartTrackingEnabled ?? false,
    hasSeenSmartTrackingPreview: fsUser.hasSeenSmartTrackingPreview ?? false,
    dailyPageCapacity: fsUser.dailyPageCapacity || 20,
    scheduleMode: fsUser.scheduleMode ?? 'pages',
    dailyJuzCount: fsUser.dailyJuzCount ?? 1,
    reminderTime: fsUser.notifications?.reminderTime || '08:00',
    notificationsEnabled: fsUser.notifications?.enabled ?? true,
    currentMemorizationJuz: fsUser.currentMemorizationJuz,
    currentMemorizationPage: fsUser.currentMemorizationPage,
    currentKhatamPage: fsUser.currentKhatamPage || 1,
    customPlan: customPlanFromFirestore(fsUser.customPlan),
    savedPlans: savedPlansFromFirestore(fsUser.savedPlans),
    streak: fsUser.streak || 0,
    lastRevisionDate: fsUser.lastRevisionDate,
    memorizedSurahs: fsUser.memorizedSurahs ?? [],
    fajrBoundaryEnabled: fsUser.fajrBoundaryEnabled ?? false,
    locationCoords: fsUser.locationCoords ?? null,
    fajrCalculationMethod: fsUser.fajrCalculationMethod ?? 'NorthAmerica',
    // Legacy users predate scheduleAnchorDate — fall back to createdAt so
    // the scheduler still produces a sensible cycle for them.
    scheduleAnchorDate: getScheduleAnchorDateFromFirestore(fsUser),
    // Read here and never saved with the rest (userFields): only sign-up writes it.
    juzDays: fsUser.juzDays,
    carryOverMode: fsUser.carryOverMode,
    accent: fsUser.accent,
    carryOver: fsUser.carryOver,
    scheduleShiftPages: fsUser.scheduleShiftPages,
    translationId: fsUser.translationId,
    reciter: fsUser.reciter,
    recordingBackup: fsUser.recordingBackup,
    recordingBackupCellular: fsUser.recordingBackupCellular,
    previewTester: fsUser.previewTester === true,
    whatsNewSeen: typeof fsUser.whatsNewSeen === 'string' ? fsUser.whatsNewSeen : undefined,
    // Set only by setup's first answer (PATH-1); anything else, or none, is today's path.
    ...(fsUser.path === 'beginner' || fsUser.path === 'hafiz' ? { path: fsUser.path } : {}),
    // A beginner's Home switched by itself, or turned on or off (BEGIN-10, BEGIN-11); anything else is the path's own.
    ...(isBeginnerHomeField(fsUser.beginnerHome) ? { beginnerHome: fsUser.beginnerHome } : {}),
    ...(typeof fsUser.countTime === 'boolean' ? { countTime: fsUser.countTime } : {}),
    // Memorizing (MEM-17), where something is kept; written by a change of its own, never by saveUser.
    ...memorizingOf(fsUser.memorizing),
    // Your surahs (SEAL-1, SEAL-6), each written by a change of its own; absent where nothing is kept.
    ...(fsUser.memorizingPicks !== undefined ? { memorizingPicks: readPicks(fsUser.memorizingPicks) } : {}),
    ...(fsUser.activeSurah !== undefined ? { activeSurah: readActive(fsUser.activeSurah) } : {}),
    ...(fsUser.sealsSeen !== undefined ? { sealsSeen: readSealsSeen(fsUser.sealsSeen) } : {}),
  };
}

/** How many sessions (days) the app reads, the latest first (SYNC-6: the self-heal knows it holds no more). */
export const SESSIONS_READ = 100;

function firestorePageToLocal(fsPage: FirestorePage): UserPage {
  return {
    pageNumber: fsPage.pageNumber,
    status: fsPage.status === 'learning' ? 'in_progress' : fsPage.status,
    dateMemorized: fsPage.dateMemorized ? timestampToISOString(fsPage.dateMemorized) : null,
    weaknessRating: fsPage.weaknessRating || 4,
    lastRevisedDate: fsPage.lastRevisedAt ? timestampToISOString(fsPage.lastRevisedAt) : null,
    totalRevisionCount: fsPage.totalRevisionCount || 0,
    skipCount: fsPage.skipCount || 0,
    // A partly memorized page keeps its memorized ayahs (MEM-1); any other page's are left behind.
    ...(fsPage.status === 'learning' && Array.isArray(fsPage.verses)
      ? { verses: fsPage.verses.filter((k) => typeof k === 'number') }
      : {}),
  };
}

function firestoreSessionToLog(fsSession: FirestoreSession): RevisionLog {
  return {
    id: fsSession.id,
    date: fsSession.date,
    assignedPages: fsSession.assignedPages,
    pagesRevised: fsSession.pagesRevised,
    pagesSkipped: fsSession.pagesSkipped,
    weaknessUpdates: fsSession.weaknessUpdates.map((wu) => ({
      page: wu.pageNumber,
      rating: wu.newRating,
    })),
    durationMinutes: fsSession.durationMinutes,
    ahead: fsSession.ahead ?? {},
    ...(Array.isArray(fsSession.carriedPages) && fsSession.carriedPages.length > 0
      ? { carriedPages: fsSession.carriedPages }
      : {}),
    ...(readsTimedPages() && fsSession.timedPages && fsSession.timedPages.length > 0
      ? { timedPages: fsSession.timedPages }
      : {}),
    ...(readsTimedPages() && fsSession.pageSecs ? { pageSecs: phonesTogether(fsSession.pageSecs) } : {}),
    ...(readsTimedPages() && Array.isArray(fsSession.timed) && fsSession.timed.length > 0
      ? { timed: fsSession.timed }
      : {}),
  };
}

// ============================================================================
// CONTEXT TYPES
// ============================================================================

interface AppState {
  user: User | null;
  pages: UserPage[];
  logs: RevisionLog[];
  loading: boolean;
  onboardingComplete: boolean;
  isAuthenticated: boolean;
  error: string | null;
  /**
   * Signed in, no copy of the account on this phone yet, and the server can't
   * be reached: the first launch needs a connection (RootNavigator says so).
   */
  connectionNeeded: boolean;
  /** The server can't be reached: what's shown is the copy on this phone. */
  offline: boolean;
  /** Changes on this phone the server doesn't have yet. */
  pendingChanges: number;
}

interface AppContextType extends AppState {
  loadData: () => Promise<void>;
  /** Re-derives each page's revision state from the sessions and pages logged by hand (ACT-16), and saves what changed. */
  refreshPageStates: () => Promise<void>;
  /** Try the server again now (the "Connect to the internet" screen). */
  retryConnection: () => void;
  saveUser: (user: User) => Promise<void>;
  savePages: (pages: UserPage[], changedPageNumbers?: number[]) => Promise<void>;
  /**
   * An account from before moves to the mushaf's own ajzaʼ (SCHED-2, lib/juzSwitch), from what the server has: 'moved' (here or
   * on another phone), 'waits' (today can't be held as it is: another day), or 'notYet' (something of today is still on its way).
   */
  moveToMushafJuz: () => Promise<'moved' | 'waits' | 'notYet'>;
  updatePage: (page: UserPage) => Promise<void>;
  updatePages: (pages: UserPage[], changedPageNumbers?: number[]) => Promise<void>;
  /** `checked`: every page the session holds as revised, catch-up pages included (SESS-7). */
  addLog: (
    log: Omit<RevisionLog, 'id'> & { checked?: number[]; assignedExact?: boolean; uncredit?: Record<string, number[]> },
  ) => Promise<void>;
  /** The minutes the day's session has, changes still waiting included; null when nothing of the day is revised (SET-9). */
  sessionMinutes: (day: string) => number | null;
  /**
   * The day's session as this phone holds it, changes still waiting included (SYNC-9: Activity lays it over what it read);
   * null when it has none, undefined when it can't tell (the account not loaded, or a day past the sessions it holds).
   */
  sessionFor: (day: string) => FirestoreSession | null | undefined;
  updateLog: (log: RevisionLog & { checked?: number[] }) => Promise<void>;
  deleteLog: (logId: string) => Promise<void>;
  deleteLogs: (logIds: string[]) => Promise<void>;
  completeOnboarding: () => Promise<void>;
  /** "What's new" finished (NEW-1): the account has seen this release. */
  markWhatsNewSeen: (release: string) => Promise<void>;
  resetOnboarding: () => Promise<void>;
  createDefaultUser: (overrides?: Partial<User>) => User;
  initializeUserInFirestore: (uid: string, email?: string | null, displayName?: string | null) => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

// ============================================================================
// OFFLINE-FIRST DATA
// ============================================================================
//
// What the app shows is `base` (the server's last word: from the listeners, or
// the copy kept on the phone, lib/offline/accountCache) with the outbox's
// pending changes laid over it (lib/offline/ops). Every change goes into the
// outbox first (saved on the phone) and reaches the server through
// lib/offline/sync, in order; nothing waits for the server.
//
// Only server snapshots update `base`: an offline listener fires Firestore's
// memory, which is empty on a cold start, and an empty answer from it once
// overwrote real progress (REACT-NATIVE-6). Missing data is created only when
// the server confirms it is missing (lib/userDoc).

/** Without a copy on the phone, how long to wait for the server before saying a connection is needed. */
export const SERVER_WAIT_MS = 6_000;
/** Server snapshots are saved to the phone at most this often per part. */
const CACHE_WRITE_DELAY_MS = 400;

interface Base {
  uid: string;
  /** undefined: not known yet; null: the server has none (and creating it failed). */
  user: FirestoreUser | null | undefined;
  pages: FirestorePage[] | undefined;
  sessions: FirestoreSession[] | undefined;
  /** Pages and sessions heard from the server in this run (the self-heal waits for both). */
  pagesFresh: boolean;
  sessionsFresh: boolean;
  /** The pages' creation was decided without pages arriving (offline, or it failed). */
  pagesSettled: boolean;
}

const emptyBase = (uid: string): Base => ({
  uid,
  user: undefined,
  pages: undefined,
  sessions: undefined,
  pagesFresh: false,
  sessionsFresh: false,
  pagesSettled: false,
});

/** The reset check for the account shown (lib/offline/reset). */
interface ResetCheck {
  uid: string;
  /** The copy and the outbox have been read from the phone. */
  copyRead: boolean;
  whenCopyRead: Promise<void>;
  /** The reset mark of what the phone's data is built on (undefined: no copy). */
  basis: number | null | undefined;
  /** The server's mark, once heard. */
  server: number | null | undefined;
  /** Both were known and compared at least once. */
  checked: boolean;
}

/** A change the server took, folded into `base` until its snapshot arrives. */
function commitToBase(b: Base, entry: OutboxEntry): Base {
  const view = overlayAccount({ user: b.user ?? null, pages: b.pages ?? [], sessions: b.sessions ?? [] }, [entry]);
  return {
    ...b,
    user: b.user === undefined ? undefined : view.user,
    pages: b.pages === undefined ? undefined : view.pages,
    sessions: b.sessions === undefined ? undefined : view.sessions,
  };
}

/** "2026-10-27" from a day or an ISO time (its UTC date, as the day is stored). */
const revisedDay = (s: string | null | undefined): string | null => (s ? s.slice(0, 10) : null);

const isoToMillis = (iso: string | null | undefined): number | null => {
  if (!iso) return null;
  const ms = new Date(iso).getTime();
  return Number.isFinite(ms) ? ms : null;
};

function pageFields(p: UserPage): PageFields {
  return {
    pageNumber: p.pageNumber,
    status: p.status === 'in_progress' ? 'learning' : p.status,
    dateMemorized: isoToMillis(p.dateMemorized),
    lastRevisedAt: isoToMillis(p.lastRevisedDate),
    weaknessRating: p.weaknessRating as WeaknessRating,
    totalRevisionCount: p.totalRevisionCount,
    skipCount: p.skipCount,
    // A partly memorized page's ayahs (MEM-1). Every other page has none, so a page that never had
    // any is never written with them, and one that completes has them cleared.
    verses: p.status === 'in_progress' && p.verses && p.verses.length > 0 ? p.verses : null,
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * Only the fields that differ from what the app shows. A change is built on
 * the copy on the phone, which can be older than the server (another phone):
 * sending every field would put its old values back.
 */
function changedOnly<T extends Record<string, unknown>>(next: T, before: T | null | undefined): Partial<T> {
  if (!before) return next;
  const out: Partial<T> = {};
  for (const key of Object.keys(next) as (keyof T)[]) {
    if (!same(next[key], before[key])) out[key] = next[key];
  }
  return out;
}

/** A page's change: the fields that differ from what's shown (null when nothing does). */
export function pageChange(next: UserPage, before: UserPage | undefined): PageFields | null {
  const { pageNumber, ...fields } = pageFields(next);
  const prev = before ? pageFields(before) : null;
  const changed = changedOnly(fields as Record<string, unknown>, prev as Record<string, unknown> | null);
  return Object.keys(changed).length > 0 ? ({ pageNumber, ...changed } as PageFields) : null;
}

function weaknessChanges(updates: { page: number; rating: number }[], at: number): WeaknessChange[] {
  return updates.map((w) => ({ pageNumber: w.page, newRating: w.rating, changedAt: at }));
}

/** The user document fields saveUser writes. */
function userFields(updatedUser: User): Record<string, unknown> {
  return firestoreService.userUpdateFields({
    displayName: updatedUser.name || null,
    smartTrackingEnabled: updatedUser.smartTrackingEnabled,
    hasSeenSmartTrackingPreview: updatedUser.hasSeenSmartTrackingPreview,
    dailyPageCapacity: updatedUser.dailyPageCapacity,
    scheduleMode: updatedUser.scheduleMode,
    dailyJuzCount: updatedUser.dailyJuzCount,
    notifications: {
      enabled: updatedUser.notificationsEnabled,
      reminderTime: updatedUser.reminderTime,
    },
    currentMemorizationJuz: updatedUser.currentMemorizationJuz,
    currentMemorizationPage: updatedUser.currentMemorizationPage,
    currentKhatamPage: updatedUser.currentKhatamPage,
    customPlan: customPlanToFirestore(updatedUser.customPlan),
    savedPlans: savedPlansToFirestore(updatedUser.savedPlans),
    memorizedSurahs: updatedUser.memorizedSurahs,
    fajrBoundaryEnabled: updatedUser.fajrBoundaryEnabled,
    locationCoords: updatedUser.locationCoords,
    fajrCalculationMethod: updatedUser.fajrCalculationMethod,
    scheduleAnchorDate: updatedUser.scheduleAnchorDate,
    // Sent only once set (null clears carryOver), so saving a user who never
    // used carry-over writes nothing new.
    ...(updatedUser.carryOverMode !== undefined && { carryOverMode: updatedUser.carryOverMode }),
    ...(updatedUser.accent !== undefined && { accent: updatedUser.accent }),
    ...(updatedUser.carryOver !== undefined && { carryOver: updatedUser.carryOver }),
    ...(updatedUser.scheduleShiftPages !== undefined && {
      scheduleShiftPages: updatedUser.scheduleShiftPages,
    }),
    ...(updatedUser.translationId !== undefined && { translationId: updatedUser.translationId }),
    ...(updatedUser.reciter !== undefined && { reciter: updatedUser.reciter }),
    ...(updatedUser.recordingBackup !== undefined && { recordingBackup: updatedUser.recordingBackup }),
    ...(updatedUser.recordingBackupCellular !== undefined && {
      recordingBackupCellular: updatedUser.recordingBackupCellular,
    }),
    // Sent only once set (PATH-1): an account never on another path writes nothing new. Null clears it.
    ...(updatedUser.path !== undefined && { path: updatedUser.path }),
    // Sent only once switched, or turned on or off (BEGIN-10, BEGIN-11); null gives it back to the path.
    ...(updatedUser.beginnerHome !== undefined && { beginnerHome: updatedUser.beginnerHome }),
    // Sent only once turned on or off (SET-9).
    ...(updatedUser.countTime !== undefined && { countTime: updatedUser.countTime }),
  });
}

// ============================================================================
// PROVIDER COMPONENT
// ============================================================================

export function AppProvider({ children }: { children: ReactNode }) {
  const { firebaseUser, provisionalUid } = useAuth();
  // The account shown: the signed-in one, or (while Firebase Auth is still
  // checking its saved sign-in on a slow network) the one it saved.
  const uid = firebaseUser?.uid ?? provisionalUid ?? null;
  const signedInUid = firebaseUser?.uid ?? null;

  const [base, setBase] = useState<Base | null>(null);
  // The same, updated at once (state lags a render): the copy written when a
  // change is crossed off must already hold the changes before it.
  const baseRef = useRef<Base | null>(null);
  const mutateBase = useCallback((fn: (b: Base | null) => Base | null) => {
    const next = fn(baseRef.current);
    if (next === baseRef.current) return;
    baseRef.current = next;
    setBase(next);
  }, []);
  const [pending, setPending] = useState<OutboxEntry[]>([]);
  // The uid whose copy (and outbox) has been read from the phone.
  const [cacheChecked, setCacheChecked] = useState<string | null>(null);
  const [waitedOut, setWaitedOut] = useState(false);
  const [netIsOffline, setNetIsOffline] = useState(false);
  // From the user document's listener: false while Firestore answers from its own memory, not the server.
  const [serverReachable, setServerReachable] = useState<boolean | null>(null);
  // That memory answering is not being offline (SYNC-7): every sign-in reads the user document once (AuthContext), so
  // the listener's first answer is from Firestore's memory while it is still connecting, and the app showed "Connect to
  // the internet to set up" (with no copy on the phone yet) or "Offline" until the server's answer came. The server
  // counts as unreachable once it has stayed silent this long after such an answer; NetInfo's "offline" counts at once.
  const [serverLate, setServerLate] = useState(false);
  useEffect(() => {
    if (serverReachable !== false) {
      setServerLate(false);
      return;
    }
    const timer = setTimeout(() => setServerLate(true), SERVER_WAIT_MS);
    return () => clearTimeout(timer);
  }, [serverReachable]);
  const [error, setError] = useState<string | null>(null);
  // Bumped to subscribe the listeners again (one ended in an error, or "Try again").
  const [listenEpoch, setListenEpoch] = useState(0);

  // The pages this app has written that no answer of the pages listener has held since (SYNC-8, see the listener).
  const justWritten = useRef(new Set<number>());

  const uidRef = useRef<string | null>(uid);
  uidRef.current = uid;
  const serverReachableRef = useRef<boolean | null>(null);
  serverReachableRef.current = serverReachable;

  // Guard so the initial-load self-heal runs at most once per account and run.
  const hasSelfHealedOnLoad = useRef(false);
  // saveUser, for the effects above where it's declared (the carry-over's roll).
  const saveUserRef = useRef<((user: User) => Promise<void>) | null>(null);
  /** The sessions in the phone's copy at launch (what this phone last saw the server hold), for the launch's heal (SYNC-8). */
  const copySessions = useRef<{ uid: string; days: string[] } | null>(null);
  // Tracks which user.id we've already (re)scheduled the daily reminder for
  // this session. The OS notification scheduler is per-device, so a fresh
  // install or a new device won't have any schedule even if the Firestore
  // profile says notifications are on — this rehydrates it.

  // ============================================================================
  // RESET ON THE SERVER (lib/offline/reset): what the phone holds from before
  // an admin reset the account is dropped, and nothing is sent until checked
  // ============================================================================

  const resetCheck = useRef<ResetCheck | null>(null);

  // Once both the copy and the server's user document are known.
  const settleResetCheck = useCallback(
    async (forUid: string) => {
      const r = resetCheck.current;
      if (!r || r.uid !== forUid || !r.copyRead || r.server === undefined) return;
      const server = r.server;
      const reset = wasReset(r.basis, server);
      const stale = staleEntries(pendingEntries(forUid), r.basis, server);
      r.basis = server;
      r.checked = true;
      if (!reset) {
        noteResetAdopted(forUid, server);
        return;
      }
      logger.log('The account was reset on the server; dropping what this phone held from before', {
        changes: stale.length,
      });
      // Pages and sessions only as the server sent them in this run; the copy's go.
      const parts: AccountPart[] = [];
      mutateBase((b) => {
        if (!b || b.uid !== forUid) return b;
        if (!b.pagesFresh) parts.push('pages');
        if (!b.sessionsFresh) parts.push('sessions');
        return {
          ...b,
          pages: b.pagesFresh ? b.pages : undefined,
          sessions: b.sessionsFresh ? b.sessions : undefined,
        };
      });
      await Promise.all([
        clearAccount(forUid, parts),
        forgetActivity(forUid),
        removeEntries(
          forUid,
          stale.map((e) => e.id),
        ),
      ]);
      // What is queued from now on is built on the reset data (lib/testScenarios waits for this).
      noteResetAdopted(forUid, server);
    },
    [mutateBase],
  );

  const noteServerUser = useCallback(
    (forUid: string, fsUser: FirestoreUser | null | undefined): Promise<void> => {
      const r = resetCheck.current;
      if (!r || r.uid !== forUid) return Promise.resolve();
      r.server = resetMark(fsUser);
      return settleResetCheck(forUid);
    },
    [settleResetCheck],
  );

  // ============================================================================
  // SYNC: the outbox reaches the server while its account is signed in
  // ============================================================================

  useEffect(() => {
    configureSync({
      currentUid: () => getAuth().currentUser?.uid ?? null,
      // Deleted, or reset by a tester (lib/testerReset): nothing is sent meanwhile.
      isDeleting: (u) => firestoreService.isDeletingAccount(u) || firestoreService.isResettingAccount(u),
      apply: applyEntry,
      // A server read works: Auth and App Check are fine, so a permission
      // error on a change is the rules refusing it. Not while the account's
      // document is missing: the rules then refuse every new document, and the
      // changes wait until it is there again (ACCOUNT-9).
      probe: (u) => firestoreService.userDocExistsOnServer(u).catch(() => false),
      // The reset check, if the user document's listener hasn't done it yet.
      beforeSend: async (u) => {
        const r = resetCheck.current;
        if (!r || r.uid !== u) throw new Error('The account is not loaded yet');
        await r.whenCopyRead;
        if (resetCheck.current !== r || r.checked) return;
        await noteServerUser(u, await firestoreService.getUserFromServer(u));
      },
    });
    const offApplied = onApplied(async (u, entry) => {
      // Folded into what's shown, and into the copy on the phone, before it
      // leaves the outbox: the app closing in between loses nothing.
      let next: Base | null = null;
      mutateBase((b) => {
        if (!b || b.uid !== u) return b;
        next = commitToBase(b, entry);
        return next;
      });
      if (next && entry.op.kind === 'pages') entry.op.pages.forEach((p) => justWritten.current.add(p.pageNumber));
      const committed = next as Base | null;
      if (!committed) return;
      const parts: AccountPart[] =
        entry.op.kind === 'user'
          ? ['user']
          : entry.op.kind === 'pages'
            ? ['pages']
            : entry.op.kind.startsWith('session.')
              ? ['sessions']
              : [];
      await Promise.all(
        parts.filter((part) => committed[part] !== undefined).map((part) => writeAccountPart(u, part, committed[part])),
      );
    });
    const offOutbox = subscribeOutbox((u) => {
      if (u === uidRef.current) setPending(pendingEntries(u));
    });
    const offNet = watchConnectivity(
      (offline) => setNetIsOffline(offline),
      () => {
        // Back online, or back in front: restart Firestore's connection if it
        // was down (it would otherwise wait out its backoff), and send.
        if (serverReachableRef.current === false) restartFirestore();
        requestFlush(getAuth().currentUser?.uid);
      },
    );
    return () => {
      offApplied();
      offOutbox();
      offNet();
      configureSync(null);
    };
  }, [mutateBase, noteServerUser]);

  useEffect(() => {
    if (signedInUid) requestFlush(signedInUid);
  }, [signedInUid]);

  // ============================================================================
  // THE ACCOUNT: the copy on the phone at once, then the server's snapshots
  // ============================================================================

  const cacheTimers = useRef(new Map<AccountPart, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const timers = cacheTimers.current;
    return () => timers.forEach(clearTimeout);
  }, []);
  const saveCopy = useCallback((forUid: string, part: AccountPart, value: unknown) => {
    const timers = cacheTimers.current;
    const t = timers.get(part);
    if (t) clearTimeout(t);
    timers.set(
      part,
      setTimeout(() => {
        timers.delete(part);
        // Only for the account still shown.
        if (uidRef.current === forUid) writeAccountPart(forUid, part, value);
      }, CACHE_WRITE_DELAY_MS),
    );
  }, []);

  useEffect(() => {
    setCurrentAccount(uid);
    if (!uid) {
      resetCheck.current = null;
      mutateBase(() => null);
      setPending([]);
      setCacheChecked(null);
      setServerReachable(null);
      hasSelfHealedOnLoad.current = false;
      return;
    }

    let active = true;
    justWritten.current.clear();
    mutateBase(() => emptyBase(uid));
    setPending(pendingEntries(uid));
    setCacheChecked(null);
    setWaitedOut(false);
    setServerReachable(null);
    setError(null);
    hasSelfHealedOnLoad.current = false;

    let copyRead = () => {};
    const check: ResetCheck = {
      uid,
      copyRead: false,
      basis: undefined,
      server: undefined,
      checked: false,
      whenCopyRead: new Promise<void>((resolve) => {
        copyRead = resolve;
      }),
    };
    resetCheck.current = check;

    // The copy on the phone and the outbox. A server answer that came first wins.
    Promise.all([
      readAccount(uid),
      loadOutbox(uid).catch((err) => {
        logger.error('Could not read the outbox', err);
        return [];
      }),
    ])
      .then(([cached]) => {
        if (!active) return;
        // What the phone's changes are built on (none without a copy).
        check.basis = cached ? resetMark(cached.user) : undefined;
        check.copyRead = true;
        copySessions.current = { uid, days: (cached?.sessions ?? []).map((x) => x.date) };
        if (cached) {
          mutateBase((b) =>
            b && b.uid === uid
              ? {
                  ...b,
                  user: b.user === undefined ? cached.user : b.user,
                  pages: b.pages === undefined ? cached.pages : b.pages,
                  sessions: b.sessions === undefined ? cached.sessions : b.sessions,
                }
              : b,
          );
        }
        setPending(pendingEntries(uid));
        setCacheChecked(uid);
        // The server may have answered first.
        return settleResetCheck(uid);
      })
      .finally(() => copyRead());
    const waitTimer = setTimeout(() => active && setWaitedOut(true), SERVER_WAIT_MS);
    return () => {
      active = false;
      clearTimeout(waitTimer);
    };
  }, [uid, mutateBase, settleResetCheck]);

  // The listeners: subscribed again (after a backoff) if one ends in an error,
  // e.g. refused at launch before App Check had its token.
  const listenRetry = useRef(0);
  useEffect(() => {
    if (!uid) return;
    let active = true;
    const update = (fn: (b: Base) => Base) => mutateBase((b) => (b && b.uid === uid ? fn(b) : b));
    const timers: ReturnType<typeof setTimeout>[] = [];
    let resubscribing = false;
    const onListenError = () => {
      if (!active || resubscribing) return;
      resubscribing = true;
      const delay = retryDelayMs(listenRetry.current++);
      timers.push(setTimeout(() => active && setListenEpoch((n) => n + 1), delay));
    };
    const heard = () => {
      listenRetry.current = 0;
    };

    // Missing data is created only when the server confirms it (lib/userDoc);
    // while offline, it is asked again on a backoff until it answers.
    const ensuring = { user: false, pages: false };
    const askAuth = unsureThreeTimes(async () => {
      const fbUser = getAuth().currentUser;
      return fbUser?.uid === uid ? firestoreService.askAuthForAccount(fbUser) : 'unknown';
    }, reportMadeUnsure);
    const ensure = (what: 'user' | 'pages', fromCache: boolean, attempt = 0) => {
      const fbUser = getAuth().currentUser;
      if (!active || !fbUser || fbUser.uid !== uid) return;
      if (ensuring[what]) return;
      ensuring[what] = true;
      // A sign-in creating the account (AuthContext) is its one creator: look once it is done.
      firestoreService
        .accountCreatorDone()
        .then(() =>
          ensureOnServer({
            fromCache,
            skip: () =>
              !active ||
              firestoreService.isDeletingAccount(fbUser.uid) ||
              firestoreService.isResettingAccount(fbUser.uid),
            existsOnServer: () =>
              what === 'user'
                ? firestoreService.userDocExistsOnServer(fbUser.uid)
                : firestoreService.pagesExistOnServer(fbUser.uid),
            create: () =>
              what === 'user'
                ? firestoreService.createUser({
                    uid: fbUser.uid,
                    email: fbUser.email,
                    displayName: fbUser.displayName,
                    photoURL: fbUser.photoURL,
                  })
                : firestoreService.initializeAllPages(fbUser.uid),
            // Never an account deleted on another phone (ACCOUNT-9): its document waits for Auth, its pages for the document.
            confirm: () =>
              what === 'user'
                ? askAuth()
                : firestoreService.userDocExistsOnServer(fbUser.uid).then((there) => (there ? 'there' : 'unknown')),
            confirmAgainMs: what === 'user' ? CONFIRM_AGAIN_MS : undefined,
            onLostRace: (err) => logger.warn(`User ${what} appeared while creating them`, err),
            onError: (err) =>
              logger.error(
                what === 'user' ? 'Failed to recreate missing user doc:' : 'Failed to initialize pages:',
                err,
              ),
          }),
        )
        .then((outcome) => {
          ensuring[what] = false;
          if (!active) return;
          // Created, or there after all: the listener refires with it.
          if (outcome === 'wait') {
            timers.push(setTimeout(() => ensure(what, false, attempt + 1), retryDelayMs(attempt)));
          } else if (outcome === 'failed' && what === 'user') {
            update((b) => ({ ...b, user: b.user ?? null }));
          } else if (outcome === 'gone') {
            // Auth has no such account. Firebase signs this phone out when it asks for it itself; if that fails for another
            // reason (no connection by then), the phone would stay signed in to nothing, so it is signed out here.
            fbUser.reload().catch(() => {
              const auth = getAuth();
              if (active && auth.currentUser?.uid === uid) return auth.signOut();
            });
          }
          if (what === 'pages' && outcome !== 'created' && outcome !== 'exists') {
            update((b) => ({ ...b, pagesSettled: true }));
          }
        })
        .catch(() => undefined);
    };

    const unsubscribeUser = firestoreService.subscribeToUser(
      (fsUser, { fromCache }) => {
        if (!active) return;
        if (serverReachableRef.current !== !fromCache)
          logger.log(`[net] the user document is ${fromCache ? 'from the cache' : 'from the server'}`);
        setServerReachable(!fromCache);
        // Firestore's memory, not the server: the copy on the phone stands.
        if (fromCache) return;
        heard();
        if (fsUser) update((b) => ({ ...b, user: fsUser }));
        // Reset by an admin since what the phone holds? Then that goes.
        noteServerUser(uid, fsUser).catch((err) => logger.warn('Reset check failed', err));
        if (fsUser) {
          saveCopy(uid, 'user', fsUser);
          return;
        }
        if (getAuth().currentUser?.uid !== uid) return;
        ensure('user', false);
      },
      uid,
      onListenError,
    );

    // Some pages but not all 604, as the server has them: a sign-up stopped
    // between its two batches leaves 1–450 alone for good (ONBOARD-1). Create
    // the rest, unless this app is still writing them (then look again soon).
    const completing = { running: false, attempt: 0 };
    const completePages = () => {
      if (!active) return;
      const fbUser = getAuth().currentUser;
      if (!fbUser || fbUser.uid !== uid || completing.running) return;
      if (firestoreService.isDeletingAccount(uid) || firestoreService.isResettingAccount(uid)) return;
      const have = baseRef.current?.uid === uid ? (baseRef.current.pages?.length ?? 0) : 0;
      if (have === 0 || have >= TOTAL_QURAN_PAGES) return;
      if (firestoreService.isInitializingPages(uid)) {
        timers.push(setTimeout(completePages, 2000));
        return;
      }
      completing.running = true;
      firestoreService
        .createMissingPages(uid)
        .then((n) => {
          completing.attempt = 0;
          if (n > 0) logger.warn(`Created ${n} missing pages (a sign-up had stopped part way)`);
        })
        .catch((err) => {
          // Gone meanwhile (signed out, closed): the timers are already cleared, so a retry
          // scheduled now would outlive it.
          if (!active) return;
          logger.warn('Could not create the missing pages', err);
          timers.push(setTimeout(completePages, retryDelayMs(completing.attempt++)));
        })
        .finally(() => {
          completing.running = false;
        });
    };

    const unsubscribePages = firestoreService.subscribeToPages(
      (fsPages, { fromCache }) => {
        if (!active || fromCache) return;
        // No pages: create the 604 defaults, but only once the server confirms
        // there are none.
        if (fsPages.length === 0) {
          ensure('pages', false);
          return;
        }
        // A write acknowledged before the listener's first answer leaves Firestore nothing to show for that page, and the
        // answer comes without it: 603 pages, then 604 (measured Nov 29 2026). A change made from that list left the page
        // out and was lost. So a page just written stays, as it was written, until an answer has it (SYNC-8).
        const answered = new Set(fsPages.map((p) => p.pageNumber));
        justWritten.current.forEach((n) => answered.has(n) && justWritten.current.delete(n));
        const kept = (baseRef.current?.uid === uid ? (baseRef.current.pages ?? []) : []).filter((p) =>
          justWritten.current.has(p.pageNumber),
        );
        const all = kept.length > 0 ? [...fsPages, ...kept].sort((a, b) => a.pageNumber - b.pageNumber) : fsPages;
        update((b) => ({ ...b, pages: all, pagesFresh: true }));
        saveCopy(uid, 'pages', all);
        if (all.length < TOTAL_QURAN_PAGES) completePages();
      },
      uid,
      onListenError,
    );

    // The pages this app writes for the account (it had none: sign-up, or the
    // listener above) are shown as written, at once. The pages listener waits
    // while they are written and then reads the server's, which replace them; the
    // app used to wait for that, and a new account stayed on "loading" for as long
    // as the server took to acknowledge 604 pages, over a minute on a CI simulator
    // (SYNC-4, Nov 2026). Never over pages already shown.
    const takeWritten = (written: FirestorePage[]) =>
      update((b) => (b.pages === undefined || b.pages.length === 0 ? { ...b, pages: written } : b));
    const offPagesWritten = firestoreService.onPagesWritten((u, written) => {
      if (active && u === uid) takeWritten(written);
    });
    const writing = firestoreService.pagesBeingWritten(uid);
    if (writing) takeWritten(writing);

    const unsubscribeSessions = firestoreService.subscribeToSessions(
      (sessions, { fromCache }) => {
        if (!active || fromCache) return;
        update((b) => ({ ...b, sessions, sessionsFresh: true }));
        saveCopy(uid, 'sessions', sessions);
      },
      uid,
      SESSIONS_READ,
      onListenError,
    );

    return () => {
      active = false;
      timers.forEach(clearTimeout);
      unsubscribeUser();
      unsubscribePages();
      offPagesWritten();
      unsubscribeSessions();
    };
  }, [uid, listenEpoch, saveCopy, mutateBase, noteServerUser]);

  // ============================================================================
  // WHAT THE APP SHOWS
  // ============================================================================

  const forThisUid = base && base.uid === uid ? base : null;
  const view = useMemo(
    () =>
      forThisUid
        ? overlayAccount(
            { user: forThisUid.user ?? null, pages: forThisUid.pages ?? [], sessions: forThisUid.sessions ?? [] },
            pending,
          )
        : null,
    [forThisUid, pending],
  );
  const viewUser = view?.user ?? null;
  const user = useMemo(() => (viewUser ? firestoreUserToLocal(viewUser) : null), [viewUser]);
  // Accounts with the Activity blocks can log pages revised elsewhere (Activity's +); the self-heal
  // counts them (ACT-16).
  const handLogRef = useRef(false);
  handLogRef.current = activityBlocksEnabled(user);
  const viewPages = view?.pages;
  const pages = useMemo(() => (viewPages ?? []).map(firestorePageToLocal), [viewPages]);
  const viewSessions = view?.sessions;
  const logs = useMemo(() => (viewSessions ?? []).map(firestoreSessionToLog), [viewSessions]);

  // The pages added to a day from earlier days (CARRY-2, CARRY-3) kept with its session, so the day still reads as its session held
  // it once the carry-over has moved on: "2 of 10" tomorrow too, not "0 of 1" (ACT-32; Majd's Dev, Dec 15 2026). A write of its own,
  // never part of a session save: rules that don't know the field refuse it alone, and then it isn't tried again.
  const carriedKept = useRef<string | null>(null);
  useEffect(() => {
    const day = user?.carryOver?.day;
    if (!user || !day) return;
    const log = logs.find((l) => l.date === day);
    if (!log) return;
    const want = [...carriedPagesFor(user, day)].sort((a, b) => a - b);
    const have = [...(log.carriedPages ?? [])].sort((a, b) => a - b);
    if (want.length === 0 || (want.length === have.length && want.every((p, i) => p === have[i]))) return;
    const key = `${user.id}:${day}:${want.join(',')}`;
    if (carriedKept.current === key) return;
    carriedKept.current = key;
    firestoreService.setSessionCarriedPages(day, want, user.id).then(
      () => {
        // Written: a later save that drops it writes it again.
        if (carriedKept.current === key) carriedKept.current = null;
      },
      (err: unknown) => {
        const refused = (err as { code?: string } | null)?.code === 'permission-denied';
        logger.warn('Could not keep the pages added to the day with its session', err);
        // Not there yet (the session is still on its way): tried again with the next change. Refused: not again.
        if (!refused && carriedKept.current === key) carriedKept.current = null;
      },
    );
  }, [user, logs]);
  const onboardingComplete = viewUser?.onboardingComplete === true;

  // Latest values for the mutations, which don't re-create on every change.
  const viewRef = useRef(view);
  viewRef.current = view;
  const pagesRef = useRef<UserPage[]>(pages);
  pagesRef.current = pages;

  const userKnown = !!forThisUid && forThisUid.user !== undefined;
  const ready = userKnown && (forThisUid!.user === null || forThisUid!.pages !== undefined || forThisUid!.pagesSettled);
  const offline = netIsOffline || serverLate;
  const connectionNeeded = !!uid && cacheChecked === uid && !userKnown && (waitedOut || offline);
  const loading = !!uid && !connectionNeeded && (cacheChecked !== uid || !ready);

  // A tester's TestFlight install follows the preview update channel; anything
  // else production (lib/updateChannel). Decided once the account is known.
  const userId = user?.id;
  const previewTester = user?.previewTester === true;
  const signedOut = !uid;
  useEffect(() => {
    // While the account loads, nothing changes; signed out is production.
    if (!userId && !signedOut) return;
    const channel = applyUpdateChannel(!!userId && previewTester);
    if (channel) Sentry.setTag('update_channel', channel);
    // Android testers are offered Play's internal testing builds too (storeUpdates).
    setStoreTester(!!userId && previewTester);
  }, [userId, previewTester, signedOut]);

  // ============================================================================
  // CHANGES: into the outbox (on the phone), then to the server
  // ============================================================================

  const enqueueOp = useCallback(async (op: OutboxOp, at = Date.now()) => {
    const forUid = uidRef.current;
    if (!forUid) throw new Error('User not authenticated');
    await enqueue(forUid, op, at);
    requestFlush(forUid);
  }, []);

  const retryConnection = useCallback(() => {
    setWaitedOut(false);
    listenRetry.current = 0;
    setListenEpoch((n) => n + 1);
    restartFirestore();
    requestFlush(getAuth().currentUser?.uid);
    const forUid = uidRef.current;
    setTimeout(() => {
      if (uidRef.current === forUid) setWaitedOut(true);
    }, SERVER_WAIT_MS);
  }, []);

  // ============================================================================
  // INITIALIZE USER IN FIRESTORE
  // ============================================================================

  const initializeUserInFirestore = useCallback(
    async (uid: string, email?: string | null, displayName?: string | null) => {
      try {
        // Check if user already exists
        const existingUser = await firestoreService.getUser(uid);
        if (existingUser) return;

        await firestoreService.createUser({ uid, email, displayName });
      } catch (err) {
        logger.error('Failed to initialize user in Firestore:', err);
        setError(err instanceof Error ? err.message : 'Failed to initialize user');
      }
    },
    [],
  );

  // ============================================================================
  // PAGE OPERATIONS
  // ============================================================================

  const savePages = useCallback(
    async (updatedPages: UserPage[], changedPageNumbers?: number[]) => {
      if (!changedPageNumbers || changedPageNumbers.length === 0) return;
      const changed = new Set(changedPageNumbers);
      const pagesToSync = updatedPages.filter((p) => changed.has(p.pageNumber));
      if (pagesToSync.length === 0) return;
      // Never on top of pages the phone doesn't have (nothing loaded yet).
      if (!viewRef.current || viewRef.current.pages.length === 0) {
        logger.warn('[savePages] No pages loaded; change not saved');
        return;
      }
      setError(null);
      const shown = new Map(pagesRef.current.map((p) => [p.pageNumber, p] as const));
      const changes = pagesToSync
        .map((p) => pageChange(p, shown.get(p.pageNumber)))
        .filter((c): c is PageFields => c != null);
      if (changes.length === 0) return;
      // A beginner's Home that this finishes the path of, or that was already past it, has switched for good (BEGIN-10):
      // kept on the account with the change, queued together so nothing shows between them. Null for everyone else.
      const memorizing = changes.some((c) => 'status' in c || 'verses' in c);
      const switched = memorizing ? homeSwitch(viewRef.current.user, pagesRef.current, pagesToSync) : null;
      // A page newly memorized (or partly) joins the plan without moving today: today starts where it did and the days after
      // go on from there (SCHED-5). Queued with the pages, so no phone sees one without the other.
      const place = memorizing ? placeKept(viewRef.current.user, pagesRef.current, pagesToSync) : null;
      const userFields = switched || place ? { ...(switched ?? {}), ...(place ?? {}) } : null;
      await Promise.all([
        ...(userFields ? [enqueueOp({ kind: 'user', fields: userFields })] : []),
        enqueueOp({ kind: 'pages', pages: changes }),
      ]);
    },
    [enqueueOp],
  );

  const updatePage = useCallback(
    async (page: UserPage) => {
      await savePages([page], [page.pageNumber]);
    },
    [savePages],
  );

  const updatePages = useCallback(
    async (updatedPages: UserPage[], changedPageNumbers?: number[]) => {
      await savePages(updatedPages, changedPageNumbers);
    },
    [savePages],
  );

  // Re-derive per-page state (lastRevisedDate, totalRevisionCount, skipCount,
  // weaknessRating) from the canonical session logs and persist any diffs.
  // Called after every log mutation AND at the end of loadData so stale page
  // state from older app versions (or pre-recompute deletes) self-heals.
  const syncPagesFromLogs = useCallback(
    // `freshLogs`: the sessions to re-derive from. Given as a function, they are read when the pages are worked out,
    // after the read below: a session that arrives meanwhile is in them (SYNC-8).
    async (currentPages: UserPage[], freshLogs: RevisionLog[] | (() => RevisionLog[])) => {
      if (currentPages.length === 0) return;
      // Pages logged by hand (Activity's + → Revised elsewhere) are revisions too (ACT-16):
      // read from the server, with those still waiting here (and without those deleted here). Left out,
      // every launch set their last revised day back. If they can't be read (offline), nothing is
      // re-derived this time.
      let hand: HandAddedRevision[] = [];
      let base = currentPages;
      const forUid = uidRef.current;
      if (handLogRef.current && forUid) {
        try {
          const server = await firestoreService.getManualRevisionItems(forUid);
          const waiting = pendingEntries(forUid);
          const deleted = new Set(waiting.flatMap((e) => (e.op.kind === 'revision.delete' ? [e.op.id] : [])));
          const seen = new Set(server.map((h) => h.id));
          const added = waiting.flatMap((e) =>
            e.op.kind === 'revision.add' && !seen.has(e.op.item.id)
              ? [{ id: e.op.item.id, day: e.op.item.day, pages: e.op.item.pages }]
              : [],
          );
          hand = [...server, ...added].filter((h) => !deleted.has(h.id));
        } catch (err) {
          logger.warn('Self-heal skipped: pages logged by hand could not be read', err);
          return;
        }
        if (uidRef.current !== forUid) return;
        if (pagesRef.current.length > 0) base = pagesRef.current;
      }
      // The app reads the latest SESSIONS_READ days of sessions: past that, older sessions aren't in the logs, and
      // a page last revised before them keeps what it had (SYNC-6).
      const read = baseRef.current?.uid === forUid ? baseRef.current?.sessions : undefined;
      const completeSince =
        read && read.length >= SESSIONS_READ ? read.reduce((d, s) => (s.date < d ? s.date : d), read[0].date) : null;
      // The sessions as they are now, not as they were before the read above: a launch's first answer can come without
      // the latest session and the next with it, and the pages it revised were set back to the days before (Dec 18 2026,
      // the catch-up scenario, 5 runs in 80).
      const logsNow = typeof freshLogs === 'function' ? freshLogs() : freshLogs;
      const next = recomputePagesFromLogs(base, logsNow, hand, completeSince);
      const changed = next
        .filter((p) => {
          const old = base.find((c) => c.pageNumber === p.pageNumber);
          if (!old) return false;
          return (
            // The logs give a day ("2026-10-27"); the page holds a time (that
            // day's midnight UTC once healed). Comparing the strings rewrote
            // every revised page, unchanged, on every launch.
            revisedDay(old.lastRevisedDate) !== revisedDay(p.lastRevisedDate) ||
            old.totalRevisionCount !== p.totalRevisionCount ||
            old.skipCount !== p.skipCount ||
            old.weaknessRating !== p.weaknessRating
          );
        })
        .map((p) => p.pageNumber);
      if (changed.length === 0) return;
      await savePages(next, changed);
    },
    [savePages],
  );

  /** The logs once these changes are in (for the self-heal right after a change). */
  const logsWith = useCallback((ops: OutboxOp[], at: number): RevisionLog[] => {
    const v = viewRef.current;
    if (!v) return [];
    const extra: OutboxEntry[] = ops.map((op, i) => ({ id: `next-${i}`, op, at }));
    return overlaySessions(v.sessions, extra).map(firestoreSessionToLog);
  }, []);

  // Whether the server's answer has every session this phone last saw it hold (within the sessions the app reads).
  const answerHasCopySessions = useCallback(
    (b: Base): boolean => {
      if (copySessions.current?.uid !== uid) return false;
      const answered = b.sessions ?? [];
      const have = new Set(answered.map((x) => x.date));
      // Past the sessions the app reads (SESSIONS_READ), an older one drops out of the answer by itself.
      const oldest =
        answered.length >= SESSIONS_READ ? answered.reduce((d, x) => (x.date < d ? x.date : d), answered[0].date) : '';
      return !copySessions.current.days.some((day) => day >= oldest && !have.has(day));
    },
    [uid],
  );

  // Self-heal on initial load, from what the server has (never from the copy
  // on the phone, which can be older than a change made on another phone):
  // once both pages and sessions have arrived, reconcile once. Later drift is
  // handled by per-mutation recompute and pull-to-refresh (loadData).
  useEffect(() => {
    if (hasSelfHealedOnLoad.current || !forThisUid) return;
    if (!forThisUid.pagesFresh || !forThisUid.sessionsFresh) return;
    if (pages.length === 0 || logs.length === 0) return;
    // Not on an answer that lacks a session this phone last saw the server hold: a launch's first answer can come without
    // the session just saved and the next with it (seen in the scenarios, Dec 18 2026), and a heal from it wrote the days
    // before to the server, which other phones, the widget and Revo read. It waits for an answer that has it. A session
    // deleted on another phone keeps it waiting this launch; the copy drops it, and the next launch heals.
    if (!answerHasCopySessions(forThisUid)) return;
    hasSelfHealedOnLoad.current = true;
    syncPagesFromLogs(pages, () => viewRef.current?.sessions.map(firestoreSessionToLog) ?? logs).catch((err) =>
      logger.warn('Self-heal failed', err),
    );
  }, [forThisUid, pages, logs, syncPagesFromLogs, answerHasCopySessions, cacheChecked]);

  // Leftovers Keep daily amount had no room for go on the next revision day, as many as it holds (CARRY-2). From what the
  // server has, as the self-heal is, and not from an answer without a session this phone last saw: either could put back
  // pages already revised (the day before's, in the scenarios).
  const { day: revisionDay, date: revisionDate } = useRevisionDay(user);
  const rolledFor = useRef<string | null>(null);
  useEffect(() => {
    if (!user || !forThisUid?.pagesFresh || !forThisUid.sessionsFresh || !answerHasCopySessions(forThisUid)) return;
    const rolled = rollCarryOver(user, logs, revisionDate, revisablePages(pages));
    if (rolled === user) return;
    const key = `${user.id}:${revisionDay}`;
    if (rolledFor.current === key) return;
    rolledFor.current = key;
    saveUserRef.current?.(rolled).catch((err: unknown) => {
      logger.warn('Could not move the leftovers on to today', err);
      if (rolledFor.current === key) rolledFor.current = null;
    });
  }, [user, logs, pages, forThisUid, answerHasCopySessions, revisionDay, revisionDate]);

  const moveToMushafJuz = useCallback(async (): Promise<'moved' | 'waits' | 'notYet'> => {
    const b = baseRef.current;
    if (!b || b.uid !== uidRef.current || b.uid !== signedInUid) return 'notYet';
    if (!b.pagesFresh || !b.sessionsFresh || !answerHasCopySessions(b)) return 'notYet';
    if (serverReachableRef.current === false || pendingEntries(b.uid).length > 0) return 'notYet';
    const memorized = revisablePages(pagesRef.current);
    const revised = viewRef.current?.sessions.map(firestoreSessionToLog) ?? [];
    let answer: 'moved' | 'waits' | 'notYet' = 'moved';
    await firestoreService.changeUserOnServer(b.uid, (fsUser) => {
      answer = 'moved';
      if (fsUser.juzDays !== undefined) return null;
      const now = firestoreUserToLocal(fsUser);
      const date = getRevisionDateForUser(now, new Date());
      // Its start mended, or leftovers going on to today: those are saved first, each reckoned from the days as they were.
      if (scheduleStartingByToday(now, date) || rollCarryOver(now, revised, date, memorized) !== now) {
        answer = 'notYet';
        return null;
      }
      const move = toMushafJuz(now, date, memorized);
      if (!move) answer = 'waits';
      return move;
    });
    return answer;
  }, [signedInUid, answerHasCopySessions]);

  // ============================================================================
  // LOAD DATA (pull to refresh)
  // ============================================================================

  // After a log made by hand (Activity's +, ACT-16): only the re-derive, on the server's data with the
  // changes waiting on top. Unlike loadData it restarts nothing and sends nothing.
  const refreshPageStates = useCallback(async () => {
    const forUid = uidRef.current;
    const b = baseRef.current;
    if (!forUid || !b || b.uid !== forUid || !b.pagesFresh || !b.sessionsFresh) return;
    await syncPagesFromLogs(pagesRef.current, () => viewRef.current?.sessions.map(firestoreSessionToLog) ?? []);
  }, [syncPagesFromLogs]);

  const loadData = useCallback(async () => {
    const forUid = uidRef.current;
    if (!forUid) return;
    setError(null);
    // The listeners keep what's shown current; a refresh reconnects (if the
    // server was out of reach), sends what's waiting, and heals the pages.
    // Reading the server again here raced the listeners: an older read could
    // land after a newer snapshot and roll it back.
    if (serverReachableRef.current === false) restartFirestore();
    requestFlush(getAuth().currentUser?.uid);
    const b = baseRef.current;
    // Self-heal stale per-page state from prior app versions (or any data
    // that drifted from the canonical log history), only on the server's
    // data (never the copy on the phone), with the changes waiting on top.
    if (!b || b.uid !== forUid || !b.pagesFresh || !b.sessionsFresh) return;
    await syncPagesFromLogs(pagesRef.current, () => viewRef.current?.sessions.map(firestoreSessionToLog) ?? []);
  }, [syncPagesFromLogs]);

  // ============================================================================
  // USER OPERATIONS
  // ============================================================================

  const saveUser = useCallback(
    async (updatedUser: User) => {
      setError(null);
      // Only what this save changes (see changedOnly).
      const shown = viewRef.current?.user ? firestoreUserToLocal(viewRef.current.user) : null;
      const fields = changedOnly(userFields(updatedUser), shown ? userFields(shown) : null);
      if (Object.keys(fields).length > 0) await enqueueOp({ kind: 'user', fields });
      // Also sync the Firebase Auth profile so screens that fall back to
      // `firebaseUser.displayName` reflect the new name. Best-effort (it needs
      // the network): the user document is the source of truth.
      const authName = getAuth().currentUser?.displayName ?? null;
      if ((updatedUser.name ?? null) !== authName) {
        updateAuthDisplayName(updatedUser.name ?? null).catch((authErr) =>
          logger.warn('Failed to sync Firebase Auth displayName', authErr),
        );
      }
    },
    [enqueueOp],
  );
  saveUserRef.current = saveUser;

  const createDefaultUser = useCallback((overrides?: Partial<User>): User => {
    return {
      id: generateId(),
      createdAt: new Date().toISOString(),
      smartTrackingEnabled: false,
      hasSeenSmartTrackingPreview: false,
      dailyPageCapacity: 20,
      scheduleMode: 'pages',
      dailyJuzCount: 1,
      reminderTime: '08:00',
      notificationsEnabled: true,
      currentMemorizationJuz: null,
      currentMemorizationPage: null,
      currentKhatamPage: 1,
      customPlan: null,
      savedPlans: [],
      streak: 0,
      lastRevisionDate: null,
      memorizedSurahs: [],
      fajrBoundaryEnabled: false,
      locationCoords: null,
      fajrCalculationMethod: 'NorthAmerica',
      scheduleAnchorDate: new Date().toISOString(),
      // A fresh setup starts without carry-over shifts.
      scheduleShiftPages: 0,
      carryOver: null,
      ...overrides,
    };
  }, []);

  const completeOnboarding = useCallback(async () => {
    setError(null);
    // Set up on this release: its "What's new" describes nothing new to this account (NEW-1).
    await enqueueOp({ kind: 'user', fields: { onboardingComplete: true, whatsNewSeen: CURRENT_RELEASE.id } });
  }, [enqueueOp]);

  const markWhatsNewSeen = useCallback(
    async (release: string) => {
      await enqueueOp({ kind: 'user', fields: { whatsNewSeen: release } });
    },
    [enqueueOp],
  );

  const resetOnboarding = useCallback(async () => {
    setError(null);
    const v = viewRef.current;
    if (!v) return;
    const at = Date.now();
    for (const s of v.sessions) await enqueueOp({ kind: 'session.delete', id: s.id }, at);
    if (v.pages.length > 0) {
      await enqueueOp(
        {
          kind: 'pages',
          pages: v.pages.map((p) => ({
            pageNumber: p.pageNumber,
            status: 'not_memorized',
            dateMemorized: null,
            lastRevisedAt: null,
            weaknessRating: DEFAULT_WEAKNESS_RATING,
            totalRevisionCount: 0,
            skipCount: 0,
          })),
        },
        at,
      );
    }
    await enqueueOp(
      {
        kind: 'user',
        fields: { onboardingComplete: false, totalMemorizedPages: 0, streak: 0, lastRevisionDate: null },
      },
      at,
    );
  }, [enqueueOp]);

  // ============================================================================
  // LOG/SESSION OPERATIONS
  // ============================================================================

  /**
   * The pages a session holds as revised, catch-up pages included (SESS-7): the caller's own list, else
   * its pagesRevised and the pages it credits ahead (a catch-up page is credited, not revised).
   */
  const checkedOf = (log: { pagesRevised: number[]; ahead?: Record<string, number[]>; checked?: number[] }): number[] =>
    log.checked ?? [...new Set([...log.pagesRevised, ...Object.values(log.ahead ?? {}).flat()])];

  const addLog = useCallback(
    async (
      log: Omit<RevisionLog, 'id'> & {
        checked?: number[];
        assignedExact?: boolean;
        uncredit?: Record<string, number[]>;
      },
    ) => {
      setError(null);
      const at = Date.now();
      const existing = viewRef.current?.sessions.find((s) => s.id === log.date);
      await enqueueOp(
        {
          kind: 'session.add',
          date: log.date,
          assignedPages: log.assignedPages ?? [],
          pagesRevised: log.pagesRevised,
          pagesSkipped: log.pagesSkipped,
          weaknessUpdates: weaknessChanges(log.weaknessUpdates, at),
          // Minutes add up: what this phone knows plus this stretch.
          durationAtLeast: (existing?.durationMinutes ?? 0) + (log.durationMinutes ?? 0),
          durationAdd: log.durationMinutes ?? 0,
          // In Revisely Dev its minutes come in a change of their own, when there are any (SET-9).
          ...(counting(viewRef.current?.user) !== 'before' ? { untimed: true } : {}),
          ...(log.ahead ? { ahead: log.ahead } : {}),
          ...(log.uncredit ? { uncredit: log.uncredit } : {}),
          ...(log.ahead || log.checked ? { checked: checkedOf(log) } : {}),
        },
        at,
      );
      // The day's own pages now (assignedExact): pages its session holds that left the day (Keep
      // daily amount moved them to tomorrow) leave its assignment, in a change of their own.
      const before = existing?.assignedPages ?? [];
      if (log.assignedExact && log.assignedPages && before.some((p) => !log.assignedPages!.includes(p))) {
        await enqueueOp({ kind: 'session.assigned', id: log.date, assignedPages: log.assignedPages }, at);
      }
    },
    [enqueueOp],
  );

  const updateLog = useCallback(
    async (log: RevisionLog & { checked?: number[] }) => {
      setError(null);
      const at = Date.now();
      const before = viewRef.current?.sessions.find((s) => s.id === log.id);
      const old = new Set(before?.pagesRevised ?? []);
      const next = new Set(log.pagesRevised);
      const op: OutboxOp = {
        kind: 'session.edit',
        id: log.id,
        addRevised: log.pagesRevised.filter((p) => !old.has(p)),
        removeRevised: [...old].filter((p) => !next.has(p)),
        pagesSkipped: log.pagesSkipped,
        durationMinutes: log.durationMinutes,
        weaknessUpdates: weaknessChanges(log.weaknessUpdates, at),
        // Pages no longer revised here are no longer credited ahead either.
        ...(log.ahead
          ? {
              ahead: removeAheadPages(
                log.ahead,
                [...old].filter((p) => !next.has(p)),
              ),
            }
          : {}),
        checked: checkedOf(log),
      };
      const forUid = uidRef.current;
      const freshLogs = logsWith([op], at);
      await enqueueOp(op, at);
      // Signed out (or another account) meanwhile: nothing more for this one.
      if (uidRef.current !== forUid) return;
      await syncPagesFromLogs(pagesRef.current, freshLogs);
    },
    [enqueueOp, logsWith, syncPagesFromLogs],
  );

  // From what is here this moment, not from the last render: the page just marked is in the outbox and may not have been drawn.
  const sessionMinutes = useCallback((day: string): number | null => {
    const b = baseRef.current;
    if (!b || b.uid !== uidRef.current) return null;
    const session = overlaySessions(b.sessions ?? [], pendingEntries(b.uid)).find((s) => s.id === day);
    if (!session || (session.pagesRevised.length === 0 && Object.keys(session.ahead ?? {}).length === 0)) return null;
    return session.durationMinutes ?? 0;
  }, []);

  const sessionFor = useCallback((day: string): FirestoreSession | null | undefined => {
    const b = baseRef.current;
    if (!b || b.uid !== uidRef.current || !b.sessions) return undefined;
    const waiting = pendingEntries(b.uid);
    // Only the newest sessions are held: an older day's can't be told, unless a change here makes it.
    if (!b.sessions.some((s) => s.id === day) && !waiting.some((e) => e.op.kind === 'session.add' && e.op.date === day))
      return undefined;
    return overlaySessions(b.sessions, waiting).find((s) => s.id === day) ?? null;
  }, []);

  const deleteLogs = useCallback(
    async (logIds: string[]) => {
      if (logIds.length === 0) return;
      setError(null);
      const at = Date.now();
      const ops: OutboxOp[] = logIds.map((id) => ({ kind: 'session.delete', id }));
      const forUid = uidRef.current;
      const freshLogs = logsWith(ops, at);
      for (const op of ops) await enqueueOp(op, at);
      // A session's id is its revision day; its recordings go with it. Awaited
      // so a recordings list refreshed afterwards no longer shows them.
      await deleteRecordings((r) => logIds.some((day) => isRevisionRecordingOf(day)(r))).catch((err) =>
        logger.warn('Could not delete session recordings', err),
      );
      if (uidRef.current !== forUid) return;
      await syncPagesFromLogs(pagesRef.current, freshLogs);
    },
    [enqueueOp, logsWith, syncPagesFromLogs],
  );

  const deleteLog = useCallback(
    async (logId: string) => {
      await deleteLogs([logId]);
    },
    [deleteLogs],
  );

  // ============================================================================
  // RENDER
  // ============================================================================

  return (
    <AppContext.Provider
      value={{
        user: ready ? user : null,
        pages,
        logs,
        loading,
        onboardingComplete,
        isAuthenticated: !!uid,
        error,
        connectionNeeded,
        offline,
        pendingChanges: pending.length,
        loadData,
        refreshPageStates,
        retryConnection,
        saveUser,
        savePages,
        moveToMushafJuz,
        updatePage,
        updatePages,
        addLog,
        sessionMinutes,
        sessionFor,
        updateLog,
        deleteLog,
        deleteLogs,
        completeOnboarding,
        markWhatsNewSeen,
        resetOnboarding,
        createDefaultUser,
        initializeUserInFirestore,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

// ============================================================================
// HOOK
// ============================================================================

export function useApp() {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
