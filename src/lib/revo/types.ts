import type { RevoPattern } from './patterns';

// Revo, the in-app assistant: what the app and the server exchange (the server's side is
// functions/src/revo/; both follow the same contract) and what is stored per account.

export const REVO_DAILY_QUESTIONS = 20;

export const REVO_TOTALS = [
  'memorizedPages',
  'revisedWithin7Days',
  'revisedWithin30Days',
  'daysWithSession30',
  'streakDays',
  'sessions30',
  'weakPages',
  'moderatePages',
  'strongPages',
  'weakRevisedLast7Days',
  'pagesPerDay7',
  'pagesPerDay30',
  'plannedPerDay',
] as const;
export type RevoTotals = Record<(typeof REVO_TOTALS)[number], number>;

/**
 * Sent with every question: totals and today's blocks, as numbers and page numbers. Built from
 * lib/todaySnapshot, the function Home's Today post is built from, so its numbers are Home's:
 * week[today].pages = today.revisedPages - today.doneEarlier + today.otherPages, always.
 */
export interface RevoContext {
  totals: RevoTotals;
  today: {
    /** Today's pages, carried pages included: Home's "20 pages". */
    plannedPages: number;
    /** Of them, done: Home's "6 of 20" (pages done ahead on an earlier day included). */
    revisedPages: number;
    /** Of today's pages, the ones carried in from earlier days ("4 from yesterday first"). */
    carriedPages: number;
    /** Of the done ones, those revised ahead on an earlier day (not today). */
    doneEarlier: number;
    /** Pages revised today that aren't today's: ahead for a later day, or no longer in today's plan. */
    otherPages: number;
    /** Minutes of today's revision sessions. */
    minutes: number;
    /** Pages marked memorized on this revision day. */
    memorizedPages: number;
    /** Today's pages not revised yet, in order. */
    nextPages: number[];
    /** Of those, the ones rated weak (1–2). */
    weakNext: number[];
    /** Home says Done: today's own pages are all done (carried ones count for their own days). */
    done: boolean;
  };
  /** Pages rated weak (1–2), the longest unrevised first. */
  weakPages: number[];
  /**
   * The last 7 revision days, oldest first: the pages revised that day (in its sessions), the pages
   * its plan had, and whether the day was done, as the streak counts it. Then, from apps after Nov 9
   * 2026 (lib/revo/patterns): the pages it caught up for earlier days and revised ahead for later
   * ones, and when its revision started ("HH:MM", null when unknown).
   */
  week: { day: string; pages: number; planned: number; done: boolean; caughtUp?: number; ahead?: number; started?: string | null }[];
  /** Patterns in the last days (lib/revo/patterns, REVO-40); Revo mentions at most one, when it fits. Always sent by this app. */
  patterns?: RevoPattern[];
  /**
   * The streak as Home shows it. `atRisk`: yesterday was missed but the run before it can still be
   * kept today by finishing yesterday's pages (SESS-6); Home shows `previous` dimmed.
   */
  streak: { days: number; atRisk: { previous: number; yesterdayPlanned: number; yesterdayDone: number } | null };
  /**
   * The parts of the Qur'an named above, in words, surah and juz first (lib/revo/words over
   * lib/passages): today's pages and where they start, what's next and where it starts, the weak ones.
   */
  passages: { today?: string; startsAt?: string; next?: string; nextAt?: string; weakNext?: string; weak?: string; memorizedToday?: string };
  /** Each page named above, in words ("Al-Hashr, ayahs 17–24 · Juz 28"), by page number. */
  pageNames: Record<string, string>;
  /**
   * Their recitation (Revisely Dev, RINS-1): what lib/reciteInsights finds in the takes kept on the account, only for
   * an account that recites with Mark mistakes (lib/revo/recitation). The server adds its recitation rules with it.
   */
  recitation?: RevoRecitation;
  /** 'dev' from Revisely Dev (lib/variant): the server then adds the Dev guide to the question. Never from the store app. */
  app?: 'dev';
  /** 1.0.5's features (Revo's Qur'an answers, schedule drafts, the reference): the server adds the 1.0.5 block. */
  full?: true;
  /**
   * 'schedule' when Revo was opened from Edit schedule (REVO-43, Revisely Dev, with `app`): the server then asks with the
   * reply format that has the drafted schedule. A server from before Nov 26 2026 refuses it; the dev backend deploys first.
   */
  place?: 'schedule';
  /**
   * 'ar' when the app is in Arabic (Revisely Dev's language picker, src/i18n/choice): the server asks for the answer in
   * Arabic. Never sent in English, so those requests are as before.
   */
  language?: 'ar';
  /**
   * Insights' Gaps and Last revised (ACT-28 and ACT-30): the figures the section and the screen show, from lib/revo/gaps,
   * for an account that has them. A server from before the mistake detection release refuses them without `app: 'dev'`,
   * so it is deployed with the release (before its Promote).
   */
  gaps?: RevoGaps;
  /** Ramadan so far (THEME-8; lib/revo/ramadan): from Revisely Dev only, during the month, with the theme showing. */
  ramadan?: RevoRamadan;
  localTime: string | null;
}

/** Ramadan so far, for the model to plan from (a khatmah by Eid): lib/ramadanStats' figures. */
export interface RevoRamadan {
  /** Today's day of the month, 1 to `length` (29 or 30). */
  day: number;
  length: number;
  /** Days of the month so far with a revision. */
  revisedDays: number;
  /** Different pages revised or read since 1 Ramadan, of the Qur'an's 604. */
  covered: number;
  /** The first page not revised or read since 1 Ramadan, and its words ("Al-An'am, 3rd page"); absent once all 604 are. */
  nextPage?: number;
  nextWords?: string;
}

/** A passage of one surah by its ayahs, with its words ("Al-Kahf, ayahs 22–23"); a take across two surahs is named whole. */
export interface RevoRecitedPassage {
  sura: number;
  from: number;
  to: number;
  name: string;
}

/** One ayah with its short words ("Al-Baqarah 48"). */
export interface RevoRecitedAyah {
  sura: number;
  ayah: number;
  name: string;
}

/** The server's shape (functions/src/revo/types.ts RevoGaps), checked there (validate.ts validateGaps). */
export interface RevoGaps {
  /** Whole days since the last revision day (0 = today). */
  lastRevisedDaysAgo: number;
  /**
   * The longest gap in the last 30 days, in days without revising (2 or more; still open: the days since the last
   * revision, today included); `endedDaysAgo` null while it is still open.
   */
  longestGap: { days: number; endedDaysAgo: number | null } | null;
  /** The usual step between revision days (1 = every day), from at least two steps. */
  usualStepDays: number | null;
  /** Gaps (2 days or more without revising) in the last 30 days, the open one included. */
  longGaps: number;
  /** The full revision against the plan (lib/gapsCycle). */
  fullRevision: { latePages: number; pushedBackDays: number; cycleDays: number } | null;
  /** Memorized surahs, longest waiting first: days since revised (null: never; `notYet`: memorized under 30 days ago). */
  surahs: { name: string; daysAgo: number | null; notYet?: true }[];
}

/** The server's shape (functions/src/revo/types.ts RevoRecitation), checked there to add up. */
export interface RevoRecitation {
  days: number;
  takes: number;
  daysRecited: number;
  minutes: number;
  words: number;
  mistakes: number;
  kinds: { wrong: number; skipped: number; added: number; harakat: number; letter: number };
  unclear: number;
  tajweed: number | null;
  score: number | null;
  earlierScore: number | null;
  weeks: (number | null)[];
  stillMarked: number;
  cleared: number;
  slipping: { passage: RevoRecitedPassage; words: number; wordMistakes: number; wrong: number; tries: number; daysAgo: number }[];
  similar: { from: RevoRecitedAyah; into: RevoRecitedAyah; ending: boolean; times: number; also: number; daysAgo: number }[];
  last: { daysAgo: number; passage: RevoRecitedPassage; score: number; mistakes: number; unclear: number; hidden: boolean; strict: boolean } | null;
  /** The window's long takes (those that touch 2 pages or more), their pages and mistakes (RECITE-24); left out with none. */
  perPage?: { takes: number; pages: number; mistakes: number };
}

export interface RevoTakeMark {
  sura: number;
  ayah: number;
  name: string;
  kind: 'word' | 'skipped' | 'added' | 'harakat' | 'letter' | 'tajweed';
  unclear: boolean;
  detail?: 'lookalike' | 'sound' | 'replaced' | 'order' | 'trail' | 'shadda';
  expected?: string;
  heard?: string;
  rule?: string;
  got?: number;
  set?: number;
  into?: { sura: number; ayah: number; name: string; ending: boolean; also: number };
}

/** One take, as attached (functions/src/revo/types.ts RevoTakeFacts). */
export interface RevoTakeFacts {
  daysAgo: number;
  passage: RevoRecitedPassage;
  level: 'words' | 'strict';
  hidden: boolean;
  secs: number;
  words: number;
  score: number;
  mistakes: number;
  unclear: number;
  tajweed: number;
  marks: RevoTakeMark[];
  cleared: number;
  before: number | null;
}

/** `recitation`: Insights' Recitation section (Revisely Dev). */
export type RevoInsight = 'coverage' | 'consistency' | 'weakSpots' | 'pace' | 'recitation';

/** How often a part of the Qur'an was revised in a window: on how many days, and each memorized page's least and most. */
export interface RevoTimes {
  /** Revision days with at least one of its pages revised. */
  days: number;
  /** The fewest times any of its memorized pages was revised: how many times it was revised in full. */
  minEach: number;
  /** The most times any of its memorized pages was revised. */
  maxEach: number;
}

/**
 * Its pages on the plan over past days (today not counted), as the streak reads the plan and the
 * credits (lib/streak): every page a day had is revised on the day, revised later (carried over),
 * revised ahead on an earlier day, or never revised. onDay + late + ahead + skipped = pages.
 */
export interface RevoPlanTally {
  /** Days that had at least one of its pages. */
  days: number;
  /** Its pages on those days, counted once a day. */
  pages: number;
  onDay: number;
  late: number;
  ahead: number;
  skipped: number;
  /** Days on which one of its pages was never revised. */
  skippedDays: number;
}

/** What the app shows for a surah, a juz or some pages (lib/revo/facts). */
export interface RevoPassageFacts {
  /** In words, surah and juz first (lib/passages): "Yusuf · Juz 12–13". */
  name: string;
  /** Pages it spans, and of them, memorized. */
  pages: number;
  memorized: number;
  /** Times revised: the last 7 and 30 revision days (today included) and every day on record. */
  revised: { last7: RevoTimes; last30: RevoTimes; all: RevoTimes };
  /** Days since any of its memorized pages was last revised; null when none has been. */
  lastRevisedDaysAgo: number | null;
  /** Its memorized page revised longest ago (daysAgo null: never revised). */
  oldest: { name: string; page: number; daysAgo: number | null } | null;
  /** Memorized pages never revised on record. */
  neverRevised: number;
  plan: { last7: RevoPlanTally; last30: RevoPlanTally };
  /** Its memorized pages' ratings, as Insights counts them (pages revised at least once); unrated: never revised. */
  strength: { weak: number; moderate: number; strong: number; unrated: number; average: number | null };
  /** Runs of its weak pages (rated 1–2), weakest first: in words, the pages, the lowest rating. */
  weakSpots: { name: string; pages: number[]; rating: number }[];
  /** Its pages in today's revision, and of them, done. Null when today has none. */
  today: { pages: number; done: number } | null;
  /** The next day after today the plan has any of its pages: in how many days, and how many. */
  next: { inDays: number; pages: number } | null;
}

/** What the app shows for one revision day (lib/revo/facts): Activity's day and, for today, Home's. */
export interface RevoDayFacts {
  /** 0 today, 1 yesterday. */
  daysAgo: number;
  /**
   * The day's pages: carried in first (today only: past carry-overs aren't kept), then its own. Each
   * was revised on the day, ahead on an earlier day, later (caught up), or not (yet). `done`: the day
   * counts as done for the streak (Home's Done, today).
   */
  plan: { pages: number; name?: string; carried: number; onDay: number; ahead: number; late: number; notDone: number; done: boolean } | null;
  /** Every page revised in the day's sessions; of them, for a later day (ahead) and for an earlier one (catch-up). */
  revised: { pages: number; name?: string; forLater: number; forEarlier: number };
  /** Minutes of the day's revision sessions; null when none recorded a length. */
  minutes: number | null;
  /** Minutes of timed reading; null when they couldn't be read. */
  readMinutes: number | null;
  memorized: { pages: number; name?: string };
  /** Ratings given that day (each page's last), and the weak ones. */
  ratings: { weak: number; moderate: number; strong: number; weakName?: string; weakPages: number[] };
  /** This phone's recordings of the day; null when they couldn't be read. */
  recordings: { count: number; minutes: number } | null;
  /** The day's notes from the daily log, as written; null when the log couldn't be read. */
  notes: string[] | null;
}

/** What the user adds with +: sent only with the question it was added to. */
export type RevoAttachment =
  | { kind: 'surah'; label: string; surah: number; facts: RevoPassageFacts }
  | { kind: 'juz'; label: string; juz: number; facts: RevoPassageFacts }
  | { kind: 'pages'; label: string; pages: number[]; facts: RevoPassageFacts }
  | { kind: 'revisionDay'; label: string; day: string; facts: RevoDayFacts }
  | { kind: 'recording'; label: string; day: string; of: 'revision' | 'reading'; seconds: number; pages: number[] }
  | { kind: 'insight'; label: string; insight: RevoInsight }
  /** A take with Mark mistakes (Revisely Dev, RINS-1). */
  | { kind: 'reciteTake'; label: string; day: string; facts: RevoTakeFacts };

/** At most this many things go with one question. */
export const REVO_MAX_ATTACHMENTS = 6;

export type RevoChart =
  | { kind: 'pageRatings'; title: string; pages: number[] }
  | { kind: 'dailyPages'; title: string; days: 7 | 30 };

/**
 * The charts after the first two, in a message's `visual` (the server's types.ts RevoNewChart):
 * apps before them don't read that field, so they show the words, never an empty chart.
 */
export type RevoNewChart =
  | { kind: 'juzMap'; title: string }
  /** Each revision of one surah or one juz (exactly one of them) over the last `days`. */
  | { kind: 'timeline'; title: string; surah?: number; juz?: number; days: 30 | 90 | 365 }
  /** The last `weeks` weeks (4–12), a day a cell: done, in part or missed. */
  | { kind: 'weeks'; title: string; weeks: number }
  /** Juz or surahs (exactly one list, 2–8 of them) side by side, in 1–3 of the columns. */
  | { kind: 'table'; title: string; juz?: number[]; surahs?: number[]; columns: RevoTableColumn[] }
  /** Pages memorized each month, over the last 6 or 12. */
  | { kind: 'memorized'; title: string; months: 6 | 12 };
export const REVO_TABLE_COLUMNS = ['lastRevised', 'times30', 'weak', 'strength', 'memorized'] as const;
export type RevoTableColumn = (typeof REVO_TABLE_COLUMNS)[number];
export type RevoVisual = RevoChart | RevoNewChart;

/** The screens an `openScreen` action may open (REVO-31); the server has the same list. */
export const REVO_SCREENS = ['jumpTo', 'planEditor', 'memorized', 'activity', 'insights', 'dailyLog', 'settings', 'prayerTimes', 'qibla', 'reader'] as const;
export type RevoScreen = (typeof REVO_SCREENS)[number];
/** (Revisely Dev, REVO-50) Activity's own pages and the memorizing goal's sheet: only in Revisely Dev's answers. */
export const REVO_DEV_SCREENS = ['memorization', 'memorizingGoal', 'coverage', 'pace', 'consistency', 'weakSpots', 'recitation', 'lastRevised'] as const;
export type RevoDevScreen = (typeof REVO_DEV_SCREENS)[number];

/** The Settings sections `openScreen` may show (with `screen: 'settings'`). */
export const REVO_SETTINGS_SECTIONS = ['activity', 'homeScreen', 'prayer', 'revision', 'revo', 'mushaf', 'notifications', 'appearance', 'testing'] as const;
export type RevoSettingsSection = (typeof REVO_SETTINGS_SECTIONS)[number];

export type RevoAction =
  | { kind: 'reviseFirst'; title: string; detail: string; pages: number[] }
  | { kind: 'openPage'; title: string; detail: string; page: number }
  | { kind: 'startRevision'; title: string; detail: string }
  | { kind: 'openScreen'; title: string; detail: string; screen: RevoScreen | RevoDevScreen; section?: RevoSettingsSection; surah?: number; juz?: number }
  /** (Revisely Dev, REVO-43) A schedule to check in Edit schedule: nothing changes until Save there. */
  | { kind: 'draftSchedule'; title: string; detail: string; mode: 'pages' | 'juz'; perDay: number; restDays?: number[]; reverse?: boolean };

export interface RevoMessage {
  id: string;
  role: 'user' | 'revo';
  text: string;
  at: number;
  textAfter?: string;
  chart?: RevoChart;
  /** A newer chart (never with `chart`): drawn instead of it. */
  visual?: RevoNewChart;
  action?: RevoAction;
  /** (Revisely Dev, REVO-50) A second place the answer names (both goals): a second card, which just opens it. */
  also?: RevoAction;
  chips?: string[];
  /** What was attached, as chips: the first (every app version shows it), and all of them when there were several. */
  attach?: { kind: string; label: string };
  attachments?: { kind: string; label: string }[];
  feedback?: 'up' | 'down' | null;
  actionState?: 'added' | 'dismissed';
  /** An answer from the tafsir (Revisely Dev): the books' words it rests on, at most three (REVO-44). */
  sources?: TafsirSource[];
  /** (REVO-47) The chosen books said nothing on it, and this book does: Revo offers its view, one tap away. */
  offer?: TafsirBook;
  /** The ayat a question about the Qur'an was about. */
  quran?: QuranScope;
}

/** Ayat from `from` to `to`, each [surah, ayah] (a page can cross into the next surah). */
export interface QuranScope {
  from: [number, number];
  to: [number, number];
}

/** The four tafsirs, and Ibn Kathir's abridged English (cited in English). */
export type TafsirBookId = 'tabari' | 'ibnKathir' | 'qurtubi' | 'saadi' | 'ibnKathirEn';
/** A book Revo can be asked to answer from (Settings → Revo AI → Tafsir, REVO-47). */
export type TafsirBook = Exclude<TafsirBookId, 'ibnKathirEn'>;

/** A book's words under an answer from the tafsir (functions/src/revo/tafsir/reply.ts). */
export interface TafsirSource {
  book: TafsirBookId;
  /** The ayat the cited passage is about. */
  from: [number, number];
  to: [number, number];
  /** The book's words, as the book has them (harakat kept). */
  quote: string;
  /** The passage around them, for the passage view. */
  before: string;
  after: string;
  /** Revo's English for the Arabic (or, for the English Ibn Kathir, the sentence that cites it). */
  said: string;
  /** The book's words go on before or after the quote: "…" stands there. */
  cutStart?: true;
  cutEnd?: true;
}

export interface RevoChat {
  id: string;
  kind: 'chat' | 'review';
  title: string;
  day: string;
  createdAt: number;
  updatedAt: number;
  turns: number;
  meta?: string;
}

export interface RevoMemoryItem {
  id: string;
  text: string;
  source: 'chat' | 'review';
  day: string;
  chatId?: string;
  at: number;
}

export interface RevoSettings {
  optIn: boolean;
  memoryOn: boolean;
  /** Revo at the foot of the mushaf's pages (Revisely Dev, REVO-25); on unless turned off. Older servers leave it out. */
  mushafOn?: boolean;
  /** The books Revo answers about the Qur'an from (Revisely Dev, REVO-47); Ibn Kathir alone until chosen. */
  tafsirBooks?: TafsirBook[];
}

export interface RevoAskResult {
  chatId: string;
  title: string;
  question: RevoMessage;
  reply: RevoMessage;
  remainingToday: number;
  cached: boolean;
}

/** Why a question was refused, as the app tells the user. */
/**
 * Why a question was refused: the day's questions, the month's cap, the day's share of it (resting),
 * Revo off on the account (the opt-in), off for everyone or not open to the account (paused, REVO-37),
 * a failure, the phone's clock, offline, or a deleted chat.
 */
export type RevoRefusal = 'daily' | 'monthly' | 'resting' | 'off' | 'paused' | 'unavailable' | 'clock' | 'offline' | 'gone';
