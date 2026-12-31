/**
 * Firestore Database Schema Types
 *
 * Collection Structure:
 *
 * users/{userId}                           - User profile and settings
 * users/{userId}/pages/{pageNumber}        - Individual page progress (604 documents)
 * users/{userId}/sessions/{sessionId}      - Daily revision sessions
 *
 * Design Decisions:
 * - Pages are stored as individual documents for granular updates and queries
 * - Sessions are separate documents to support historical queries
 * - Denormalized stats in user document for quick dashboard reads
 */

import { Timestamp } from 'firebase/firestore';
import type { JuzDays } from './index';

// ============================================================================
// ENUMS AND CONSTANTS
// ============================================================================

/** Status of a page in user's memorization journey */
export type PageStatus = 'not_memorized' | 'learning' | 'memorized';

/** User-edited schedule shape persisted on the user doc.
 *
 * `days` wraps each day's page list in an object because Firestore disallows
 * arrays-of-arrays at any depth. The local `CustomPlan` type stays as the
 * cleaner `number[][]`; conversion happens at the persistence boundary in
 * AppContext.
 */
export interface FirestoreCustomPlan {
  days: Array<{ pages: number[] }>;
  cycleStartDate: string;
  direction: 'forward' | 'reverse';
  /** The plan's name (SCHED-7). Absent when it has none, and on plans saved before Nov 8 2026. */
  name?: string;
}

/** A named, reusable schedule persisted on the user doc. Same array-of-objects
 *  workaround for `days` as FirestoreCustomPlan (Firestore disallows nested
 *  arrays). */
export interface FirestoreSavedPlan {
  id: string;
  name: string;
  days: Array<{ pages: number[] }>;
  direction: 'forward' | 'reverse';
  createdAt: string;
}

/** Theme preference for the app */
export type ThemePreference = 'light' | 'dark' | 'system';

/** Session state - one session per day maximum */
export type SessionState = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';

/** Weakness rating scale: 1 = very weak, 5 = very strong */
export type WeaknessRating = 1 | 2 | 3 | 4 | 5;

/** Total number of pages in the Quran */
export const TOTAL_QURAN_PAGES = 604;

/** Default values for new users */
export const DEFAULT_USER_SETTINGS = {
  dailyPageCapacity: 20,
  smartTrackingEnabled: false,
  hasSeenSmartTrackingPreview: false,
  theme: 'system' as ThemePreference,
  notificationsEnabled: true,
  reminderTime: '08:00',
} as const;

/** Default weakness rating for new pages */
export const DEFAULT_WEAKNESS_RATING: WeaknessRating = 4;

// ============================================================================
// USER DOCUMENT TYPES
// ============================================================================

/**
 * Notification settings for the user
 */
export interface NotificationSettings {
  /** Whether notifications are enabled */
  enabled: boolean;
  /**
   * The morning reminder's time, HH:mm. No longer set in the app (08:00 for new
   * accounts); a time picked before is kept (lib/reminders morningTime).
   */
  reminderTime: string;
}

/**
 * User profile and settings
 *
 * Collection: users/{userId}
 *
 * This document contains all user preferences and aggregated stats.
 * Aggregated stats are denormalized here for quick dashboard reads.
 */
export interface FirestoreUser {
  /** Set by an admin only (functions/scripts/set-preview-tester.js; the rules
   *  refuse it from clients): TestFlight installs follow the preview channel. */
  previewTester?: boolean;
  /** Set by an admin only (functions/scripts/reset-account.js): when the
   *  account's data was reset. Phones drop what they held from before
   *  (lib/offline/reset). */
  dataResetAt?: Timestamp;
  // Identity
  /** User ID from Firebase Auth */
  uid: string;
  /** Display name */
  displayName: string | null;
  /** Email address */
  email: string | null;
  /** Profile photo URL */
  photoURL: string | null;

  // Timestamps
  /** When the user account was created */
  createdAt: Timestamp;
  /** Last time any user data was updated */
  updatedAt: Timestamp;
  /** Last time the user was active in the app */
  lastActiveAt: Timestamp;

  // Revision Settings
  /** How many pages to revise per day (only used when scheduleMode === 'pages') */
  dailyPageCapacity: number;
  /** Scheduling mode — see User.scheduleMode in types/index.ts */
  scheduleMode?: 'pages' | 'juz';
  /** How many juz to revise per day (only used when scheduleMode === 'juz') */
  dailyJuzCount?: number;
  /** Whether Smart Tracking (page ratings, and Insights: the tab, or Activity's Weak spots) is enabled */
  smartTrackingEnabled: boolean;
  /** Whether the user has finished (or dismissed) the Smart Tracking preview tour */
  hasSeenSmartTrackingPreview: boolean;

  // UI Preferences
  /** Theme preference */
  theme: ThemePreference;
  /** Notification settings */
  notifications: NotificationSettings;

  // Current Progress Tracking
  /** For users actively memorizing: current juz number */
  currentMemorizationJuz: number | null;
  /** For users actively memorizing: current page number within juz */
  currentMemorizationPage: number | null;
  /** Position in the user's khatam cycle */
  currentKhatamPage: number;
  /** Optional user-edited schedule (Phase 7 plan editor). Null means use the
   *  default sequential resolver. */
  customPlan: FirestoreCustomPlan | null;
  /** Named schedules the user saved to reuse. Absent on legacy docs → []. */
  savedPlans?: FirestoreSavedPlan[];

  // Aggregated Stats (denormalized for quick reads)
  /** Current revision streak in days */
  streak: number;
  /** Last date a revision was completed (YYYY-MM-DD) */
  lastRevisionDate: string | null;
  /** Total number of pages with status 'memorized' */
  totalMemorizedPages: number;
  /** Total number of pages with status 'learning' */
  totalLearningPages: number;
  /** Total revision sessions completed */
  totalSessionsCompleted: number;
  /** Total pages revised all time */
  totalPagesRevisedAllTime: number;

  // Onboarding
  /** Whether the user has completed onboarding */
  onboardingComplete: boolean;

  /** Surah numbers the user explicitly marked memorized at the surah level.
   *  Tracked separately from page-level status so checking one short surah
   *  doesn't visually flip its neighbors that share the same physical page. */
  memorizedSurahs?: number[];

  /** When true, the "current day" for revision rolls over at fajr instead of
   *  midnight. Requires `locationCoords` to be set. */
  fajrBoundaryEnabled?: boolean;
  /** User location for prayer-time calculation. */
  locationCoords?: { latitude: number; longitude: number } | null;
  /** adhan calculation method (e.g. "MuslimWorldLeague", "NorthAmerica", "Egyptian"). */
  fajrCalculationMethod?: string;
  /** ISO timestamp the user's current schedule cycle started. Reset when the
   *  user finishes onboarding so Day 1 aligns to their latest setup. */
  scheduleAnchorDate?: string;
  /** The automatic juz a day goes by the mushaf's own ajzaʼ (SCHED-2), from sign-up; absent or null: as before them. */
  juzDays?: JuzDays | null;
  /** How carrying over yesterday's unrevised pages makes room (lib/carryOver). */
  carryOverMode?: 'shift' | 'add';
  /** The new design's accent; unset = Indigo. */
  accent?: 'indigo' | 'crimson' | 'jade';
  /** The last "What's new" release this account finished, or set up on (lib/help/whatsNew). */
  whatsNewSeen?: string;
  /** The path setup put the account on (PATH-1): 'beginner' (Revisely Dev); absent: today's path. */
  path?: 'beginner' | 'hafiz' | null;
  /** A beginner's Home switched by itself, or turned on or off in Settings (BEGIN-10, BEGIN-11); absent or null: the path's. */
  beginnerHome?: 'on' | 'off' | 'switched' | null;
  /** Time is counted by itself, revising and memorizing (SET-9); absent or false: only by the timer. */
  countTime?: boolean;
  /** Memorizing (MEM-17): the goal and what goes with it, as firestore.rules holds it; absent, null, or a null goal: no goal. */
  memorizing?: unknown;
  /** The surahs he chooses to memorize (SEAL-1); as firestore.rules holds it. */
  memorizingPicks?: unknown;
  /** The one surah he is memorizing (SEAL-3). */
  activeSurah?: unknown;
  /** The juz whose sealing has been shown (SEAL-6). */
  sealsSeen?: unknown;
  /** Pages carried into one revision day (see User.carryOver). */
  /** Who put the pages there: 'insights' for "Revise these first tomorrow" (absent: the schedule's own). */
  carryOver?: {
    day: string;
    pages: number[];
    skip?: number;
    source?: 'insights' | null;
    from?: Record<string, string>;
    next?: { day: string; pages: number[]; source?: 'insights' | null } | null;
  } | null;
  /** Pages the schedule has been moved back by carry-overs. */
  scheduleShiftPages?: number;
  /** Translation shown when holding a verse. */
  translationId?: string;
  /** Reciter and style for Play: '<reciter>:<style>'. */
  reciter?: string;
  /** Back recordings up to the account (absent = on). */
  recordingBackup?: boolean;
  /** Let the backup use mobile data (absent = off). */
  recordingBackupCellular?: boolean;
}

/**
 * Input type for creating a new user (without server-generated fields)
 */
export interface CreateUserInput {
  uid: string;
  displayName?: string | null;
  email?: string | null;
  photoURL?: string | null;
  dailyPageCapacity?: number;
  smartTrackingEnabled?: boolean;
  hasSeenSmartTrackingPreview?: boolean;
  theme?: ThemePreference;
  notifications?: Partial<NotificationSettings>;
}

/**
 * Input type for updating user settings
 */
export interface UpdateUserInput {
  displayName?: string | null;
  dailyPageCapacity?: number;
  scheduleMode?: 'pages' | 'juz';
  dailyJuzCount?: number;
  smartTrackingEnabled?: boolean;
  hasSeenSmartTrackingPreview?: boolean;
  theme?: ThemePreference;
  notifications?: Partial<NotificationSettings>;
  currentMemorizationJuz?: number | null;
  currentMemorizationPage?: number | null;
  currentKhatamPage?: number;
  customPlan?: FirestoreCustomPlan | null;
  savedPlans?: FirestoreSavedPlan[];
  onboardingComplete?: boolean;
  totalMemorizedPages?: number;
  streak?: number;
  lastRevisionDate?: string | null;
  memorizedSurahs?: number[];
  fajrBoundaryEnabled?: boolean;
  locationCoords?: { latitude: number; longitude: number } | null;
  fajrCalculationMethod?: string;
  scheduleAnchorDate?: string;
  carryOverMode?: 'shift' | 'add';
  /** The new design's accent; unset = Indigo. */
  accent?: 'indigo' | 'crimson' | 'jade';
  /** The last "What's new" release this account finished, or set up on (lib/help/whatsNew). */
  whatsNewSeen?: string;
  /** The path setup put the account on (PATH-1): 'beginner' (Revisely Dev); absent: today's path. */
  path?: 'beginner' | 'hafiz' | null;
  /** A beginner's Home switched by itself, or turned on or off in Settings (BEGIN-10, BEGIN-11); absent or null: the path's. */
  beginnerHome?: 'on' | 'off' | 'switched' | null;
  /** Time is counted by itself, revising and memorizing (SET-9); absent or false: only by the timer. */
  countTime?: boolean;
  /** Who put the pages there: 'insights' for "Revise these first tomorrow" (absent: the schedule's own). */
  carryOver?: {
    day: string;
    pages: number[];
    skip?: number;
    source?: 'insights' | null;
    from?: Record<string, string>;
    next?: { day: string; pages: number[]; source?: 'insights' | null } | null;
  } | null;
  scheduleShiftPages?: number;
  translationId?: string;
  reciter?: string;
  recordingBackup?: boolean;
  recordingBackupCellular?: boolean;
}

// ============================================================================
// JOURNAL DOCUMENT TYPES
// ============================================================================

/**
 * One day of the user's personal memorization/revision journal.
 *
 * Collection: users/{userId}/journal/{date}
 * Document ID: The date (YYYY-MM-DD). Since timestamped entries (#167) the
 * day's text lives in its entries subcollection; these fields hold a day's
 * legacy single block until the day's first new entry moves it there.
 */
export interface FirestoreJournalEntry {
  /** YYYY-MM-DD — also the document ID */
  date: string;
  /** What was memorized, in the user's own shorthand (e.g. "1/2 p3") */
  memorization: string;
  memorizationMinutes: number | null;
  /** What was revised (e.g. "5p Maryam + Taha") */
  revision: string;
  revisionMinutes: number | null;
  /** Optional personal notes for the day */
  notes: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/**
 * One timestamped entry in a day's log.
 *
 * Collection: users/{userId}/journal/{date}/entries/{entryId}
 * `uid` and `day` repeat the path so the entries of an account can be read
 * with one collection-group query.
 */
export interface FirestoreJournalNote {
  id: string;
  uid: string;
  /** YYYY-MM-DD: the revision day the entry belongs to. */
  day: string;
  /** Clock time it was written (ms since epoch). */
  at: number;
  kind: 'memorization' | 'revision' | 'note';
  text: string;
  /** The item this note is tagged to (see JournalNote.tag). */
  tag?: string | null;
  minutes: number | null;
}

// ============================================================================
// READING SESSION + USAGE DOCUMENT TYPES
// ============================================================================

/**
 * One timed reading session from the reading timer.
 *
 * Collection: users/{userId}/readingSessions/{sessionId}
 */
export interface FirestoreReadingSession {
  date: string;
  startedAt: Timestamp;
  endedAt: Timestamp;
  durationSeconds: number;
  mode: 'stopwatch' | 'countUp' | 'countDown';
  targetSeconds: number | null;
  pages: number[];
  pagesVisited: number[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/**
 * Running total of time spent in the app (foreground only).
 *
 * Document: users/{userId}/stats/usage
 */
export interface FirestoreUsageStats {
  appSeconds: number;
  updatedAt: Timestamp;
}

// ============================================================================
// PAGE DOCUMENT TYPES
// ============================================================================

/**
 * Individual page progress
 *
 * Collection: users/{userId}/pages/{pageNumber}
 * Document ID: Page number as string (e.g., "1", "604")
 *
 * Design: Each page is a separate document to allow:
 * - Granular updates without rewriting all 604 pages
 * - Efficient queries by status, weakness, or lastRevisedAt
 * - Indexed sorting for algorithm needs
 */
export interface FirestorePage {
  /** Page number (1-604) - also the document ID */
  pageNumber: number;
  /** Current memorization status */
  status: PageStatus;
  /** When this page was marked as memorized */
  dateMemorized: Timestamp | null;
  /** Last time this page was revised */
  lastRevisedAt: Timestamp | null;
  /** User's self-assessment of how well they know this page (1-5) */
  weaknessRating: WeaknessRating;
  /** Total number of times this page has been revised */
  totalRevisionCount: number;
  /** Number of times this page was assigned but skipped */
  skipCount: number;
  /**
   * A 'learning' page's memorized ayahs, sura × 1000 + ayah (lib/memorizedAyahs). Read only while
   * the status is 'learning': a build before ayahs (1.0.3) re-marking the page leaves them behind.
   */
  verses?: number[];
  /** Last time any field was updated */
  updatedAt: Timestamp;
}

/**
 * Input type for updating page data
 * All fields optional for partial updates
 */
export interface UpdatePageInput {
  status?: PageStatus;
  dateMemorized?: Timestamp | null;
  lastRevisedAt?: Timestamp | null;
  weaknessRating?: WeaknessRating;
  totalRevisionCount?: number;
  skipCount?: number;
}

/**
 * Batch update for multiple pages at once
 * Used at end of revision session
 */
export interface BatchPageUpdate {
  pageNumber: number;
  updates: UpdatePageInput;
}

// ============================================================================
// SESSION DOCUMENT TYPES
// ============================================================================

/**
 * Weakness update made during a session
 */
export interface WeaknessUpdate {
  /** Page number that was rated */
  pageNumber: number;
  /** Previous rating before this session */
  previousRating: WeaknessRating;
  /** New rating set by user */
  newRating: WeaknessRating;
  /** Timestamp when the rating was changed */
  changedAt: Timestamp;
}

/**
 * Daily revision session
 *
 * Collection: users/{userId}/sessions/{sessionId}
 * Document ID: Auto-generated or date-based (e.g., "2024-01-15")
 *
 * Constraint: Maximum one session per day per user
 * The date field should be used for uniqueness checking
 */
/** A timer run in a revision, as its day lists it (ACT-64): its minutes as timed (edited by hand, as edited), and what it added. */
export interface TimedSitting {
  id: string;
  from: number;
  to: number;
  minutes: number;
  added: number;
}

export interface FirestoreSession {
  /** Unique session ID */
  id: string;
  /** Date of the session (YYYY-MM-DD format) - unique per user */
  date: string;
  /** Current state of the session */
  state: SessionState;

  // Session Timing
  /** When the session was created/started */
  createdAt: Timestamp;
  /** When the session was last updated */
  updatedAt: Timestamp;
  /** When the session was completed (null if not completed) */
  completedAt: Timestamp | null;
  /** Total duration in minutes (calculated on completion) */
  durationMinutes: number | null;

  // Assigned Pages (snapshot at session creation)
  /** Pages assigned for this session (frozen at creation) */
  assignedPages: number[];
  /** Total number of assigned pages */
  totalAssignedPages: number;

  // Progress Tracking
  /** Pages that have been revised in this session */
  pagesRevised: number[];
  /** Pages that were skipped (assigned but not revised) */
  pagesSkipped: number[];
  /** The pages `durationMinutes` went into (SET-9), where that is known; absent: all of the day's. */
  timedPages?: number[];
  /** How long each page was in front, by the phone that counted it (SESS-12): phone → page → seconds. */
  pageSecs?: Record<string, Record<string, number>>;
  /** The timers run in it, each its own row in the day (ACT-64, Revisely Dev): when, its minutes, and the minutes it added (SESS-11). */
  timed?: TimedSitting[];
  /** Weakness ratings updated during this session */
  weaknessUpdates: WeaknessUpdate[];
  /**
   * Pages revised ahead (lib/aheadCredit), credited to a later revision day:
   * day ('YYYY-MM-DD') → page numbers. Those pages are also in pagesRevised.
   */
  ahead?: Record<string, number[]>;
  /**
   * The pages added to the day from earlier days (its carry-over, CARRY-2, CARRY-3), kept with it once the carry has moved on, so
   * the day reads as its session held it, "2 of 10" (ACT-32). Written apart from the session's own saves (lib/carryOver).
   */
  carriedPages?: number[];

  // Computed on completion
  /** Percentage of assigned pages completed (0-100) */
  completionPercentage: number;
}

/**
 * Input for creating a new session
 */
export interface CreateSessionInput {
  date: string;
  assignedPages: number[];
}

/**
 * Input for updating session progress
 */
export interface UpdateSessionInput {
  state?: SessionState;
  pagesRevised?: number[];
  pagesSkipped?: number[];
  weaknessUpdates?: WeaknessUpdate[];
  completedAt?: Timestamp | null;
  durationMinutes?: number | null;
  completionPercentage?: number;
  /** May only grow: pages carried into the day after the session started. */
  assignedPages?: number[];
  totalAssignedPages?: number;
}

// ============================================================================
// ALGORITHM SUPPORT TYPES
// ============================================================================

/**
 * Daily assignment generated by the algorithm
 */
export interface DailyAssignment {
  /** Date for this assignment (YYYY-MM-DD) */
  date: string;
  /** Ordered list of page numbers to revise */
  pages: number[];
  /** Breakdown by juz for display */
  juzBreakdown: { juz: number; pages: number[] }[];
  /** Total pages in this assignment */
  totalPages: number;
}
