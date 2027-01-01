// Status of a page in user's memorization journey
export type PageStatus = 'not_memorized' | 'in_progress' | 'memorized';

// User profile and preferences
/** The paths an account can be set to (lib/paths); today's path is the field's absence. */
/**
 * A beginner's Home once it isn't just the path's (lib/paths): 'switched', it went by itself and stays gone (BEGIN-10);
 * 'off', turned off in Settings before that; 'on', turned back on after it switched or with the path finished, theirs to
 * keep (BEGIN-11).
 */
export type BeginnerHomeField = 'on' | 'off' | 'switched';
export type RevisionPathField = 'beginner' | 'hafiz';

/** The mark for the mushaf's own ajzaʼ. An account given it later also has the day, and what its schedule started from before. */
export interface JuzDays {
  by: 'mushaf';
  since?: string;
  before?: { anchor: string; shift: number };
}

export interface User {
  id: string;
  createdAt: string;
  name?: string; // User's display name
  /** Set by an admin only (clients can't write it): this account's TestFlight
   *  installs follow the preview update channel (lib/updateChannel). */
  previewTester?: boolean;

  // Smart Tracking opt-in feature
  smartTrackingEnabled: boolean;
  hasSeenSmartTrackingPreview: boolean;

  // Preferences
  dailyPageCapacity: number; // e.g., 20 pages
  // How the daily quota is interpreted. 'pages' uses dailyPageCapacity as a
  // raw page count; 'juz' uses dailyJuzCount and ignores dailyPageCapacity.
  // 'pages' is the historical default; 'juz' was added so users who think
  // in juz ("one juz a day") don't have to math their way through uneven
  // juz lengths.
  scheduleMode: 'pages' | 'juz';
  // Only meaningful when scheduleMode === 'juz'. Defaults to 1 for new users.
  dailyJuzCount: number;
  reminderTime: string; // "08:00"
  notificationsEnabled: boolean;

  // Current progress
  currentMemorizationJuz: number | null;
  currentMemorizationPage: number | null;

  // Position in the user's khatam cycle
  currentKhatamPage: number;

  // Optional custom schedule (Phase 7 plan editor). When null, the default
  // sequential resolver is used. When set, this plan overrides what's due
  // on each calendar day, looping after one full cycle.
  customPlan: CustomPlan | null;

  // Named schedules the user has saved to reuse later. Applying one copies its
  // days/direction into `customPlan` (with a fresh cycleStartDate); the saved
  // entry itself is a reusable snapshot, independent of the active plan.
  savedPlans: SavedPlan[];

  // Stats
  streak: number;
  lastRevisionDate: string | null;

  // Surah numbers the user has explicitly marked memorized at the surah level.
  // Distinct from page-level state because short surahs that share a page
  // (e.g., Shams/Layl/Duha on page 595) shouldn't all flip checked just
  // because the shared page was marked via one of them.
  memorizedSurahs: number[];

  // Fajr-based day boundary. When enabled, "today's session" rolls over at
  // fajr (computed locally from coords + method) instead of midnight, so
  // night-revisers who finish at 1 AM still count as the previous day.
  fajrBoundaryEnabled: boolean;
  locationCoords: { latitude: number; longitude: number } | null;
  /** adhan calculation method id — see `FajrCalculationMethod` in lib/fajrBoundary. */
  fajrCalculationMethod: string;

  // Anchor for the default sliding-window schedule. Reset when the user
  // finishes onboarding (including replays) so "Day 1 of the cycle" lines
  // up with whatever they just configured. Falls back to `createdAt` for
  // legacy users who don't have the field yet.
  scheduleAnchorDate: string;

  /**
   * Which juz boundaries the automatic juz a day goes by (SCHED-2, lib/algorithm juzOfPageFor). A mark is the mushaf's own
   * ajzaʼ, written when the account is made. Absent or null: a surah crossing one juz line stays whole.
   */
  juzDays?: JuzDays | null;

  // How "Add to today" makes room for yesterday's unrevised pages (Settings →
  // "Keep daily amount"): 'shift' (default) slides the plan back by that many
  // pages, 'add' puts them on top of today's. See lib/carryOver.
  carryOverMode?: 'shift' | 'add';
  // The new design's accent (Settings → Appearance → Accent); unset = Indigo.
  accent?: 'indigo' | 'crimson' | 'jade';
  /** The last "What's new" release this account finished, or set up on (lib/help/whatsNew, NEW-1). */
  whatsNewSeen?: string;
  /**
   * Which path setup put the account on (PATH-1, lib/paths): 'beginner' from setup's first answer "None yet, or a few
   * surahs" (Revisely Dev). Absent: today's path, as every account set up before it. Null clears it. 'hafiz' is kept for
   * a path not built yet.
   */
  path?: RevisionPathField | null;
  /**
   * What became of a beginner's Home (BeginnerHomeField; BEGIN-10, BEGIN-11, lib/paths); absent or null: left to the path,
   * on until it's finished. Read only for an account on the beginner path.
   */
  beginnerHome?: BeginnerHomeField | null;
  /** Time is counted by itself, revising and memorizing (SET-9, lib/release/countTime; Revisely Dev); absent: only by the timer. */
  countTime?: boolean;
  /** Memorizing (MEM-17, lib/memorizing; Revisely Dev): the goal and what goes with it; absent, or with a null goal: no goal. */
  memorizing?: import('../lib/memorizing/prefs').MemorizingKept;
  /** The surahs he chooses to memorize (SEAL-1, lib/surahSets; Revisely Dev); absent: none. */
  memorizingPicks?: number[];
  /** The one surah he is memorizing (SEAL-3); null or absent: none chosen. */
  activeSurah?: number | null;
  /** The juz whose sealing has been shown (SEAL-6); each is shown once, ever. */
  sealsSeen?: number[];
  // Pages carried into one revision day. They go first that day and replace its
  // first `skip` scheduled pages (the ones the shift moved back). Only applies
  // while `day` is the revision day.
  /**
   * Who put the pages there: 'insights' for "Revise these first tomorrow" (absent: the schedule's own).
   * `next`: the next day's pages put there that way while this day's carry still applies (read with
   * carryOverOn, lib/algorithm), so saving tomorrow's never drops today's.
   */
  carryOver?: {
    day: string;
    pages: number[];
    skip?: number;
    source?: 'insights' | null;
    from?: Record<string, string>;
    next?: { day: string; pages: number[]; source?: 'insights' | null } | null;
  } | null;
  // Pages the whole schedule has been moved back by carry-overs; every day reads
  // its pages this many earlier in the cycle. Reset when a plan is saved.
  scheduleShiftPages?: number;
  // Translation shown when holding a verse (an id from lib/translation TRANSLATIONS).
  translationId?: string;
  // Reciter and style for Play on a held verse: '<reciter>:<style>' (lib/recitation).
  reciter?: string;
  // Back recordings up to the account (default on; lib/recordingBackup).
  recordingBackup?: boolean;
  // Let the backup use mobile data (default off: Wi-Fi only).
  recordingBackupCellular?: boolean;
}

/** A user-edited schedule that overrides the default sequential plan. */
export interface CustomPlan {
  /** One entry per day in the cycle. Each entry is the list of page numbers
   *  scheduled for that day; an empty array means an off day. */
  days: number[][];
  /** The date (YYYY-MM-DD) that maps to `days[0]`. The plan loops from here. */
  cycleStartDate: string;
  /** Which direction the user generated the plan from — useful for re-rendering
   *  the editor in the same orientation. */
  direction: 'forward' | 'reverse';
  /** Its name (SCHED-7): the saved plan it was loaded from, or the name given with "Save current
   *  plan…". Absent when it has none: the Schedule screen calls it "Custom plan". */
  name?: string;
}

/** A reusable, named schedule the user saved to switch between later. Stores
 *  the cycle shape only — `cycleStartDate` is assigned fresh (to "today") when
 *  the preset is applied, so applying always starts day 0 on the current day. */
export interface SavedPlan {
  /** Stable client-generated id. */
  id: string;
  /** User-facing name, e.g. "Ramadan rotation". */
  name: string;
  /** Cycle days, same shape as CustomPlan.days. */
  days: number[][];
  /** Direction the cycle was generated in. */
  direction: 'forward' | 'reverse';
  /** ISO timestamp the preset was saved (for stable sorting / display). */
  createdAt: string;
}

// User's relationship with each Quran page
export interface UserPage {
  pageNumber: number; // 1-604
  status: PageStatus;
  dateMemorized: string | null;
  weaknessRating: number; // 1-5, default 4
  lastRevisedDate: string | null;
  totalRevisionCount: number;
  skipCount: number; // times scheduled but not revised
  /**
   * A partly memorized page (status 'in_progress', Firestore's 'learning'): its memorized ayahs,
   * as sura × 1000 + ayah (lib/memorizedAyahs). Meaningless on any other status.
   */
  verses?: number[] | null;
}

// A revision session log
export interface RevisionLog {
  id: string;
  date: string;
  // Every page the user was scheduled to revise this day. Source of truth for
  // "the whole session" — UI surfaces (recent sessions row, edit modal) should
  // reference this rather than reconstructing from revised + skipped, since
  // skipped is only populated on Submit, not on intermediate Save.
  assignedPages?: number[];
  pagesRevised: number[];
  pagesSkipped: number[];
  weaknessUpdates: { page: number; rating: number }[];
  durationMinutes: number | null;
  // Pages revised in this session but credited to a later day (lib/aheadCredit).
  ahead?: Record<string, number[]>;
  // The pages durationMinutes went into (SET-9), where that is known; absent: all of the day's.
  timedPages?: number[];
  // How long each page was in front, every phone's together (SESS-12), where that is kept.
  pageSecs?: Record<string, number>;
  // The timers run in it, each its own row in the day (ACT-64, Revisely Dev).
  timed?: import('./firestore').TimedSitting[];
  // The pages added to the day from earlier days (CARRY-2, CARRY-3), kept once its carry-over has moved on (ACT-32).
  carriedPages?: number[];
}

// One day in the user's personal memorization/revision journal. Free-form text
// on purpose — huffaz already have their own shorthand ("1/2 p3", "4L p4",
// "5p Maryam + Taha") and the journal should record it as written.
export type JournalKind = 'memorization' | 'revision' | 'note';

/**
 * One timestamped line in a day's log: written at `at` (ms since epoch), made
 * on the phone, kept as it was written (an edit changes its text, not its time).
 */
export interface JournalNote {
  id: string;
  at: number;
  kind: JournalKind;
  text: string;
  minutes: number | null;
  /** The item this note hangs off (Activity spec section 2): `revision:<day>`, `memorization:<day>`, `read:<id>`. */
  tag?: string | null;
}

/**
 * A revision day's log. `entries` are the day's notes, oldest first; the
 * memorization / revision / notes fields and minutes are summaries of them
 * (see journalDayFromEntries), so the day-level views read them as before.
 */
export interface JournalEntry {
  date: string; // YYYY-MM-DD
  entries: JournalNote[];
  memorization: string;
  memorizationMinutes: number | null;
  revision: string;
  revisionMinutes: number | null;
  notes: string;
  /** Last entry time (ms since epoch); undefined when the day has none. */
  updatedAt?: number;
}

/**
 * How the reading timer runs:
 *  - stopwatch: counts up with no limit, ends when the user stops it
 *  - countUp:   counts up and ends automatically at targetSeconds
 *  - countDown: counts down from targetSeconds and ends at zero
 */
export type ReadingTimerMode = 'stopwatch' | 'countUp' | 'countDown';

/** One timed reading session, logged from the reading timer. */
export interface ReadingSession {
  id: string;
  /** Revision day (YYYY-MM-DD, fajr-aware) the session started on. */
  date: string;
  startedAt: number; // ms since epoch
  endedAt: number; // ms since epoch
  durationSeconds: number; // active time (pauses excluded)
  mode: ReadingTimerMode;
  targetSeconds: number | null;
  /** Pages the user says they read — assigned/edited after the fact. */
  pages: number[];
  /** Mushaf pages opened in the reader while the timer ran (a suggestion). */
  pagesVisited: number[];
  /** How long each page was in front, in seconds, by its number (SESS-12, Revisely Dev). */
  pageSecs?: Record<string, number>;
}

// Static Quran reference data
export interface QuranPage {
  pageNumber: number; // 1-604
  juzNumber: number; // 1-30
  surahNumber: number; // 1-114
  surahName: string;
  surahNameArabic: string;
  startingAyah: number;
}

// Daily revision assignment
export interface DailyAssignment {
  date: string;
  pages: number[];
  juzBreakdown: { juz: number; pages: number[] }[];
  totalPages: number;
}
