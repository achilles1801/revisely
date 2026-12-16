import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { accountDesignEnabled } from '../../lib/release/accountDesign';
import { useAccountJourney } from '../../lib/accountJourney';
import { latestMilestone } from '../../lib/badges';
import { useBadgeMoment } from '../../lib/badgeSeen';
import {
  AccessibilityInfo,
  AppState,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Text } from '../../components/v2/Text';
import { SafeAreaView } from '../../components/SafeAreaView';
import { RouteProp, useIsFocused, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import type { HomeStackParamList } from '../../navigation/MainNavigator';
import { PillButton } from '../../components/v2/PillButton';
import { MushafPager, MushafPagerHandle } from '../../components/MushafPager';
import { useHaptics } from '../../design/haptics';
import { typeV2 } from '../../theme/v2';
import { getReadPalette } from '../../theme/readPalette';
import { WeaknessModal } from '../../components/WeaknessRating';
import { PagesSheet } from '../../components/revision/PagesSheet';
import { PAGE_STRIP_HEIGHT, PageStrip } from '../../components/revision/PageStrip';
import { RecordingSavedToast, SavedRecording } from '../../components/recordings/RecordingSavedToast';
import { UndoToast } from '../../components/revision/UndoToast';
import { useHelpSheet } from '../../components/help/HelpButton';
import { HelpToast } from '../../components/help/HelpToast';
import { SessionEndCard } from '../../components/revision/SessionEndCard';
import { ElsewherePlace, useReciteLayer } from '../../components/reciteLive/useReciteLayer';
import { AyahRef, ayahRects } from '../../lib/ayahBounds';
import { useVerseActions } from '../../components/verse/useVerseActions';
import { navigationRef } from '../../navigation/navigationRef';
import { RecordButton, recorderTakesCapsule } from '../../components/recordings/RecordButton';
import { useVoiceRecorder } from '../../hooks/useVoiceRecorder';
import { listRecordings, onRecordingsChanged } from '../../lib/recordings';
import { latestRevisionRecording } from '../../lib/listenBack';
import { useKeepScreenOn } from '../../hooks/useKeepScreenOn';
import { useRevisingTime } from '../../hooks/useRevisingTime';
import { counting } from '../../lib/release/countTime';
import { useClockOnPage } from '../../lib/release/clockOnPage';
import { ClockChip } from '../../components/timer/ClockChip';
import { TimerChip } from '../../components/timer/TimerChip';
import { ReaderFrame } from '../../components/reader/ReaderFrame';
import { ReaderActivity } from '../../components/reader/ReaderActivity';
import { CAPSULE_HEIGHT, PlayerCapsule, capsuleCompact } from '../../components/reader/PlayerCapsule';
import { useReaderChrome } from '../../components/reader/useReaderChrome';
import { useTapHint } from '../../components/reader/useTapHint';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RoundButton } from '../../components/reader/RoundButton';
import { useReadingTimer } from '../../context/ReadingTimerContext';
import { typography, fonts } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { useApp } from '../../context/AppContext';
import type { RevisionLog } from '../../types';
import { useTheme } from '../../context/ThemeContext';
import { ThemeColors } from '../../theme/v2';
import { generateDailyAssignment, getCurrentRevisionDay } from '../../lib/algorithm';
import { catchUpDayOf, duePagesOf, insightsExtrasOf, insightsPagesOn } from '../../lib/carryOver';
import { revisablePages } from '../../lib/memorizedAyahs';
import { creditWindow, creditedOnDay, doneOnDay, sessionCredit, takeBackCredit } from '../../lib/aheadCredit';
import { handLogsOf, useSharedActivityHistory, withPendingHandLogs } from '../../lib/activityHistory';
import { canUncheck, handLoggedOn, takeBackHandLogged } from '../../lib/handLogged';
import { pendingEntries } from '../../lib/offline/outbox';
import { queueChange } from '../../lib/offline/queue';
import { aheadDayLabel, firstNotDone, nextRevisionDayPlan, revisionDayPlan, startsCycle, type RevisionDayPlan } from '../../lib/aheadPlan';
import { primeSessionPlace, saveSessionPlace, sessionPlaceFor } from '../../lib/sessionPlace';
import { describePageRange, describePassage, surahName, surahsOfPages } from '../../lib/passages';
import {
  getHizbForPage,
  getQuranData,
  getSurahsForPage,
} from '../../lib/quranData';
import { logger } from '../../lib/logger';
import { maybeAskForRating, openRatingPage, rateAskEnabled, stopRatingAsks } from '../../lib/rateAsk';
import { streakDetailFromLogs } from '../../lib/streak';
import { pagesToUnrevise, removeRevisedPages, removeRoundPages } from '../../lib/revisionSession';
import { dismissPresentedRevisionReminders } from '../../lib/reminders/sync';
import { between, t, formatNumber } from '../../i18n';
import { backIcon } from '../../i18n/direction';
import { RamadanQuiet } from '../../components/ramadan/quiet';

const NO_PAGES: number[] = [];

/** The pages of a planned day that are already credited to it (revised ahead earlier). */
function creditedPagesOf(logs: RevisionLog[], plan: RevisionDayPlan, window = 0): number[] {
  const credited = creditedOnDay(logs, plan.day, window);
  return plan.pages.filter((p) => credited.has(p));
}

const AUTO_SAVE_INTERVAL_MS = 5000;
// Under the page, with the controls: the capsule.
const FOOTER_HEIGHT = CAPSULE_HEIGHT + spacing.sm;

type NavigationProp = NativeStackNavigationProp<HomeStackParamList, 'ActiveRevision'>;

/** Wrapped so the Ramadan theme never dresses its page or the sheets over it (THEME-1, THEME-4). */
export default function ActiveRevisionScreen() {
  return (
    <RamadanQuiet>
      <ActiveRevisionScreenBody />
    </RamadanQuiet>
  );
}

function ActiveRevisionScreenBody() {
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<RouteProp<HomeStackParamList, 'ActiveRevision'>>();
  const { user, pages, logs, updatePages, addLog, updateLog, loadData, error } = useApp();
  // Pages revised in this pass count for a later day the plan moved them to (lib/aheadCredit creditWindow, SCHED-5).
  const window = useMemo(() => creditWindow(user, revisablePages(pages).length), [user, pages]);
  const { theme, isDark, palette: colors } = useTheme();
  const haptics = useHaptics();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const smartTrackingEnabled = user?.smartTrackingEnabled ?? false;

  // The revision day is fixed when the session opens. A session still open when
  // fajr (or midnight) passes keeps its assignment and logs to the day it began
  // on, instead of switching pages underneath the reader.
  const sessionDayRef = useRef<string | null>(null);
  if (sessionDayRef.current == null && user) {
    sessionDayRef.current = getCurrentRevisionDay(user);
  }
  const sessionDay = sessionDayRef.current;

  // Opening a session lifts the revision reminders off the lock screen.
  useEffect(() => {
    dismissPresentedRevisionReminders();
  }, []);

  const assignment = useMemo(() => {
    if (!user || !sessionDay) return null;
    const quranData = getQuranData();
    const [y, m, d] = sessionDay.split('-').map(Number);
    return generateDailyAssignment(pages, quranData, user, new Date(y, m - 1, d));
  }, [user, pages, sessionDay]);

  // Home's "Tomorrow starts at …" (#168) opens on that day's pages alone.
  // Planned here, at mount, when the user is already loaded: the pager then
  // starts on the day's first page with no jump (and no flash of today's).
  // Otherwise the effect below adds the day as soon as the user is there.
  const openAheadDay = route.params?.aheadDay;
  // A new round (AHEAD-3, Majd, Nov 9 2026: revising ahead past the cycle's end restarts the cycle): the
  // session holds only the later days it goes on to, not today's pages, which those days repeat. Home
  // opens one (round: true) when the next day repeats today's pages; Keep going starts one when the next
  // day repeats pages this session holds. Today was done to get here.
  const [round, setRound] = useState(() => route.params?.round === true);
  const [openedAhead] = useState<RevisionDayPlan | null>(() => {
    if (!user || !sessionDay || !openAheadDay || openAheadDay <= sessionDay) return null;
    // The whole day, its pages done before shown checked (AHEAD-1).
    const plan = revisionDayPlan(user, pages, openAheadDay);
    return plan.pages.length > 0 ? plan : null;
  });
  const openedCredited = openedAhead ? creditedPagesOf(logs, openedAhead, window) : NO_PAGES;
  // Where a day of this session opens (SESS-9): the page it was on when left, while that page is the day's and still to
  // revise; else its first page not done (AHEAD-1). A page already done it was on (gone back to look at one, or passed
  // over on the way) would only have to be swiped past again.
  const placeOn = (day: string, dayPages: readonly number[], done: ReadonlySet<number>): number | undefined => {
    const kept = sessionDay ? sessionPlaceFor(user?.id, sessionDay, day) : null;
    return kept != null && dayPages.includes(kept) && !done.has(kept) ? kept : firstNotDone(dayPages, done);
  };

  // Keep going (#168): the revision days after today, each with its pages, in
  // order. The session's pages are today's, then these.
  const [aheadDays, setAheadDays] = useState<RevisionDayPlan[]>(() => (openedAhead ? [openedAhead] : []));
  const sections = useMemo(
    () => (round && aheadDays.length > 0 ? aheadDays : [{ day: sessionDay ?? '', pages: assignment?.pages ?? [] }, ...aheadDays]),
    [sessionDay, assignment, aheadDays, round],
  );
  const sessionPages = useMemo(() => sections.flatMap((s) => s.pages), [sections]);
  const pageDays = useMemo(() => {
    const days = new Map<number, string>();
    for (const s of sections) for (const p of s.pages) days.set(p, s.day);
    // A catch-up page of today's is credited to the day it was missed, not to today (SESS-7). A later
    // day's page is revised for that day, even one today carried in: a new round past the cycle's end
    // revises it again for its day a cycle on (AHEAD-3), and holds none of today's.
    if (user && sessionDay && !round) {
      for (const p of sections[0]?.pages ?? []) {
        const d = catchUpDayOf(user, sessionDay, p);
        if (d) days.set(p, d);
      }
    }
    return days;
  }, [sections, user, sessionDay, round]);
  const lastSectionDay = sections[sections.length - 1].day;
  const lastSectionPages = sections[sections.length - 1].pages;
  // The pager holds one revision day: today's, or once the session has gone
  // ahead (Home's "Tomorrow starts at", Keep going), only that later day's, as
  // if it were that day's own session. Today's pages, done, don't sit behind it
  // (Majd, Nov 5 2026). The session still spans every day it covered: marks,
  // credit and saves go by page, each page's day in pageDays.
  const shownPages = lastSectionPages.length > 0 ? lastSectionPages : NO_PAGES;

  // Today's pages already done: credited to today (revised today, or ahead from an earlier
  // session), or revised in today's sessions for another day: a catch-up page is credited to the
  // day it was missed (SESS-7), and is still done here. (Counting today's credit alone reopened
  // the session on the catch-up pages, unchecked, while Home said to continue after them.)
  // Pages logged by hand for today count too, as on Home (ACT-15, USER-2): the Activity items Home read, with those still
  // waiting on the phone. Without them, Continue opened on the first page with nothing checked while Home said to
  // continue after them (the user-matrix sweep, Nov 27 2026).
  const sharedHistory = useSharedActivityHistory(user?.id, sessionDay ?? '');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const counted = useMemo(() => withPendingHandLogs(sharedHistory, user ? pendingEntries(user.id) : []), [sharedHistory, user]);
  const countedRef = useRef(counted);
  countedRef.current = counted;
  const alreadyRevisedToday = useMemo(() => {
    // A new round doesn't hold today's pages (its own may be the same pages, still to revise again).
    if (!assignment || !sessionDay || round) return new Set<number>();
    const done = doneOnDay(counted ? [...logs, ...handLogsOf(counted)] : logs, sessionDay, window);
    return new Set(assignment.pages.filter((p) => done.has(p)));
  }, [logs, counted, assignment, sessionDay, round, window]);
  // Of them, the ones logged by hand: whether they can be unchecked here is lib/handLogged's HAND_LOGGED_UNCHECK.
  const handLogged = useMemo(
    () => new Set(assignment && sessionDay && !round ? handLoggedOn(counted, sessionDay, assignment.pages) : []),
    [counted, assignment, sessionDay, round],
  );
  const handLoggedRef = useRef(handLogged);
  handLoggedRef.current = handLogged;

  const ratingsFromTodaysLogs = useMemo(() => {
    const map = new Map<number, number>();
    if (!smartTrackingEnabled) return map;
    for (const log of logs) {
      if (log.date !== sessionDay) continue;
      for (const wu of log.weaknessUpdates) map.set(wu.page, wu.rating);
    }
    return map;
  }, [logs, smartTrackingEnabled, sessionDay]);

  const [completedPages, setCompletedPages] = useState<Set<number>>(
    () => new Set([...alreadyRevisedToday, ...openedCredited]),
  );
  const [localRatings, setLocalRatings] = useState<Map<number, number>>(
    () => new Map(ratingsFromTodaysLogs),
  );
  const [currentPageNumber, setCurrentPageNumber] = useState<number | null>(
    () => (openedAhead ? (placeOn(openedAhead.day, openedAhead.pages, new Set(openedCredited)) ?? null) : null),
  );
  const [sessionStartTime] = useState(Date.now());
  // The page on screen is kept as this day's place (SESS-9), once the kept places have loaded (saving before would
  // write over the place it is about to open on). Swipes, Recite's page turns and Jump all go through onPageChange.
  const [placeReady, setPlaceReady] = useState(false);
  useEffect(() => {
    let live = true;
    void primeSessionPlace(user?.id).then(() => {
      if (live) setPlaceReady(true);
    });
    return () => {
      live = false;
    };
  }, [user?.id]);
  useEffect(() => {
    if (!placeReady || !user || !sessionDay || currentPageNumber == null || !lastSectionPages.includes(currentPageNumber)) return;
    saveSessionPlace(user.id, { sessionDay, day: lastSectionDay, page: currentPageNumber });
  }, [placeReady, user, sessionDay, currentPageNumber, lastSectionDay, lastSectionPages]);
  // Pages from Insights this session has revised as extras of a day it holds (ACT-24): page → that day. They aren't
  // the schedule coming round: Keep going counts each for the later day that has it as its own (AHEAD-3).
  const revisedExtras = useMemo(() => {
    const out = new Map<number, string>();
    if (!user) return out;
    const memorized = revisablePages(pages);
    for (const s of sections) for (const p of insightsExtrasOf(s.pages, user, s.day, memorized)) out.set(p, s.day);
    return out;
  }, [sections, user, pages]);
  const keepGoingPlan = useMemo(() => {
    if (!user || !lastSectionDay) return null;
    const covers = new Set([...revisedExtras.keys()].filter((p) => completedPages.has(p)));
    return nextRevisionDayPlan(user, pages, lastSectionDay, new Set(sessionPages), logs, covers);
  }, [user, pages, lastSectionDay, sessionPages, logs, revisedExtras, completedPages]);
  const [saving, setSaving] = useState(false);

  const [pagesOpen, setPagesOpen] = useState(false);
  const [showRating, setShowRating] = useState(false);

  // Hold a verse: highlight, Play (Husary), Translation. Playback stays within
  // this session's pages, and the pages it turns are not marked revised
  // (scrollToPage never reports an advance).
  const pagerRef = useRef<MushafPagerHandle>(null);
  // Record yourself reciting; page marks follow the page on screen.
  // After ending a recording: "Recording saved · Undo · View" (View opens it in Activity).
  const [savedRecording, setSavedRecording] = useState<SavedRecording | null>(null);
  const recorder = useVoiceRecorder({
    kind: 'revision',
    day: sessionDay,
    currentPage:
      currentPageNumber ??
      assignment?.pages.find((p) => !alreadyRevisedToday.has(p)) ??
      assignment?.pages[0] ??
      null,
    onFinished: setSavedRecording,
  });

  // Listen back: the end card offers the day's recording over its pages
  // (ListenBackScreen), unless it is being recorded right now.
  const [dayRecordingId, setDayRecordingId] = useState<string | null>(null);
  useEffect(() => {
    if (!sessionDay) return;
    let live = true;
    const refresh = () => {
      listRecordings()
        .then((all) => {
          if (live) setDayRecordingId(latestRevisionRecording(all, sessionDay)?.id ?? null);
        })
        .catch((err) => logger.warn('Could not list recordings', err));
    };
    refresh();
    const off = onRecordingsChanged(refresh);
    return () => {
      live = false;
      off();
    };
  }, [sessionDay]);
  const listenBackId = recorder.phase === 'idle' || recorder.phase === 'paused' ? dayRecordingId : null;

  // Reading or revising without touching the screen: don't let it lock.
  const isScreenFocused = useIsFocused();
  useKeepScreenOn(isScreenFocused);

  const verseActions = useVerseActions({
    pages: shownPages,
    onShowPage: (page) => pagerRef.current?.scrollToPage(page),
    currentPage: currentPageNumber ?? undefined,
    focused: isScreenFocused,
  });
  // Reading: nothing but the page (its number, the juz and surah). A tap on
  // the page brings the controls (beside the page, never over it); another
  // tap, or turning the page, puts them away.
  // Every page revised: the session is complete, and the controls stay up
  // (Back is the way out; there is no Submit or End session).
  const allDone =
    round || (!!assignment && assignment.pages.length > 0 && assignment.pages.every((p) => completedPages.has(p)));
  const chrome = useReaderChrome({ locked: allDone });
  const tapHint = useTapHint();
  const dismissHint = tapHint.dismiss;
  const toggleChrome = chrome.toggle;
  const onTapPage = useCallback(() => {
    dismissHint();
    toggleChrome();
  }, [dismissHint, toggleChrome]);

  // ===== Recite: the reader's mic, on the day's pages (Revisely Dev; components/reciteLive/useReciteLayer) =====
  // The same mic, menu, take bar, marks, hidden view, cards and summary as the reader (Majd, Nov 17 2026). A take turns
  // pages with the pager's scrollToPage, which never reports an advance; when the reciter goes on past a page to the
  // session's next one, the take marks the page left revised, as a swipe off it does (RECITE-9; Majd, Nov 25 2026: "when
  // i get to the next page (as it takes me there automatically) it should auto mark the page as revised"). A jump (a
  // mark's page, the summary) marks nothing. Its page turns stay on the day's pages; a place the session doesn't hold (a
  // similar ayah, a past take) opens in the reader over it, and Back comes back here.
  const pageOnScreen =
    currentPageNumber ??
    assignment?.pages.find((p) => !alreadyRevisedToday.has(p)) ??
    assignment?.pages[0] ??
    null;
  const recitePage = pageOnScreen ?? shownPages[0] ?? 1;
  // An ayah a take slipped into (the summary's "You continued with …"), on one of the day's pages: highlighted once
  // its page is shown, until the page is turned, as in the reader.
  const [intoTarget, setIntoTarget] = useState<AyahRef | null>(null);
  const [intoShown, setIntoShown] = useState<AyahRef | null>(null);
  useEffect(() => {
    if (!intoTarget || intoTarget.page !== recitePage) return;
    setIntoShown(intoTarget);
    setIntoTarget(null);
  }, [intoTarget, recitePage]);
  useEffect(() => {
    if (intoShown && intoShown.page !== recitePage && ayahRects(recitePage, intoShown.sura, intoShown.ayah).length === 0) setIntoShown(null);
  }, [intoShown, recitePage]);
  const openElsewhere = useCallback(
    ({ page, highlight, showTake }: ElsewherePlace) => navigation.push('QuranReader', { pageNumber: page, highlight, showTake }),
    [navigation],
  );
  // Set once markRevised exists (below): the take moved on from `from` to the session's next page.
  const recitedPastRef = useRef<(from: number, to: number) => void>(() => undefined);
  // Set once handleReachEnd exists (below): the last ayah said on the session's last page.
  const endOfPagesRef = useRef<(page: number) => void>(() => undefined);
  const recite = useReciteLayer({
    currentPage: recitePage,
    showPage: (page: number) => pagerRef.current?.scrollToPage(page) ?? false,
    onRecitedPast: (from: number, to: number) => recitedPastRef.current(from, to),
    onEndOfPages: (page: number) => endOfPagesRef.current(page),
    // The session's next page, not the Qur'an's: a memorizer's pages jump from one surah to another (J6: Majd's session
    // went from 341, Al-Hajj's end, to 562, and the take turned to 342, which it doesn't hold, so nothing turned).
    nextPage: (page: number) => {
      const at = shownPages.indexOf(page);
      return at >= 0 && at + 1 < shownPages.length ? shownPages[at + 1] : null;
    },
    openElsewhere,
    day: sessionDay,
    focused: isScreenFocused,
    recorder,
    chromeVisible: chrome.visible,
    onTapPage,
    dismissHint,
    onInto: setIntoTarget,
    // Test me jumps to places anywhere in what's memorized: the reader's, not a day's session.
    testMe: false,
  });
  // The session's help (HELP-1): a row of the Pages sheet. While a take is open: how Recite works, as in the reader.
  const help = useHelpSheet(recite.active ? 'recite' : 'session', { liveRecite: recite.liveOn, hideAs: 'session' });
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // Arriving on a page marks nothing; swiping off it does (the last page: onto
  // the end card after it).
  const handlePageChange = useCallback((page: number) => {
    setCurrentPageNumber(page);
    setAtEnd(false);
  }, []);
  // On the end card, after the last page: nothing is being revised, and nothing is counted (SESS-10).
  const [atEnd, setAtEnd] = useState(false);
  // A later day (Home's "Tomorrow starts at …", Keep going): the first of its pages not yet done, the done ones
  // shown checked (AHEAD-1). Today: the first of today's not yet revised.
  const resumeOn = !assignment
    ? null
    : lastSectionDay !== sessionDay
      ? (placeOn(lastSectionDay, lastSectionPages, completedPages) ?? lastSectionPages[0])
      : (placeOn(sessionDay ?? '', assignment.pages, alreadyRevisedToday) ?? assignment.pages[0]);
  // The page it opened on: the pager says only what it turns to, and opens where it was first told to (SESS-12).
  const opened = useRef<{ day: string; page: number } | null>(null);
  if (user && resumeOn != null && opened.current?.day !== lastSectionDay) opened.current = { day: lastSectionDay, page: resumeOn };
  const clockPick = useClockOnPage();
  const time = useRevisingTime({
    day: sessionDay,
    page: currentPageNumber ?? opened.current?.page ?? null,
    reading: isScreenFocused && !atEnd,
    sound: recorder.phase === 'recording' || recite.active || verseActions.player.state.status === 'playing',
  });
  const [undoState, setUndoState] = useState<{
    page: number;
    message: string;
  } | null>(null);

  const silentlySavedRef = useRef<Set<number>>(new Set([...alreadyRevisedToday, ...openedCredited]));
  const lastSaveTimeRef = useRef<number>(sessionStartTime);
  // The save currently running, so an exit can wait for it and then save
  // again instead of silently skipping (which used to drop late changes).
  const commitPromiseRef = useRef<Promise<void> | null>(null);
  const logsRef = useRef(logs);
  logsRef.current = logs;

  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (undoTimer.current) clearTimeout(undoTimer.current);
    };
  }, []);

  /**
   * Every page the day's session holds as revised: the checks on screen, and what today's sessions
   * have saved (pages credited to other days included), less any page unchecked here. A save's
   * merge keeps credit only for these pages (SESS-7). Naming the pages just checked dropped the
   * catch-up and ahead credit saved before them, by the autosave a few seconds earlier or by an
   * earlier session of the day (Nov 2026).
   */
  const heldAsRevised = useCallback(
    (day: string, unchecked: readonly number[] = []): number[] => {
      const saved = logsRef.current
        .filter((l) => l.date === day)
        .flatMap((l) => [...l.pagesRevised, ...Object.values(l.ahead ?? {}).flat()]);
      return [...new Set([...completedPages, ...saved.filter((p) => !unchecked.includes(p))])];
    },
    [completedPages],
  );

  const commitPendingPages = useCallback(async (): Promise<void> => {
    if (!user || !assignment || !sessionDay) return;
    const revisionDay = sessionDay;
    // The pages that finish the day (SESS-7): its own; or, when Keep daily amount filled it with
    // catch-up pages, those (still credited to the days they were missed).
    const assignedPages = duePagesOf(assignment.pages, user, revisionDay, revisablePages(pages));
    while (commitPromiseRef.current) await commitPromiseRef.current;
    const pending = Array.from(completedPages).filter(
      (p) => !silentlySavedRef.current.has(p),
    );
    // Saved pages that have since been unchecked.
    const unrevised = pagesToUnrevise(completedPages, silentlySavedRef.current);
    if (pending.length === 0 && unrevised.length === 0) return;
    const run = (async () => {
      if (pending.length > 0) await savePending();
      if (unrevised.length > 0) await removeUnrevised();
    })();
    commitPromiseRef.current = run;
    try {
      await run;
    } catch (err) {
      logger.error('Auto-save failed', err);
    } finally {
      commitPromiseRef.current = null;
    }

    async function savePending() {
      const durationMinutes = Math.max(
        1,
        Math.round((Date.now() - lastSaveTimeRef.current) / 60_000),
      );
      const updatedPages = pages.map((p) =>
        pending.includes(p.pageNumber)
          ? {
              ...p,
              lastRevisedDate: new Date().toISOString(),
              totalRevisionCount: p.totalRevisionCount + 1,
              skipCount: 0,
            }
          : p,
      );
      await updatePages(updatedPages, pending);
      const weaknessUpdates = Array.from(localRatings.entries())
        .filter(([page]) => pending.includes(page))
        .map(([page, rating]) => ({ page, rating }));
      const credit = sessionCredit(pending, pageDays, revisionDay);
      await addLog({
        date: revisionDay,
        assignedPages,
        pagesRevised: credit.pagesRevised,
        pagesSkipped: [],
        weaknessUpdates,
        // In Revisely Dev a save counts nothing: the clock and the timer do, below (SET-9).
        durationMinutes: counting(user) === 'before' ? durationMinutes : null,
        ahead: credit.ahead,
        // Every page held as revised, catch-up pages too: their credit stays while they are checked (SESS-7).
        checked: heldAsRevised(revisionDay, unrevised),
        // The day's due pages now: pages a carry moved to tomorrow leave the session's assignment.
        assignedExact: true,
      });
      pending.forEach((p) => silentlySavedRef.current.add(p));
      lastSaveTimeRef.current = Date.now();
      await time.flush();
    }

    // Take unchecked pages back out of today's session. updateLog also
    // re-derives each page's last-revised date and count from the logs.
    async function removeUnrevised() {
      // A catch-up page is saved under the day's ahead credit, not its pagesRevised (SESS-7).
      const todaysLog = logsRef.current.find(
        (l) =>
          l.date === revisionDay &&
          (l.pagesRevised.some((p) => unrevised.includes(p)) ||
            Object.values(l.ahead ?? {}).some((pages) => pages.some((p) => unrevised.includes(p)))),
      );
      // A new round takes back only its own credit: the day keeps its own revision of the page (AHEAD-3).
      if (todaysLog) await updateLog(round ? removeRoundPages(todaysLog, pageDays, unrevised) : removeRevisedPages(todaysLog, unrevised));
      // A page another session holds for the day it is shown on (revised ahead for it the night before, AHEAD-2): its
      // credit to that day is taken back there, and that session keeps its revision (AHEAD-6), as in the day's review
      // (SESS-4). Before, unchecking it changed nothing: the credit stayed, and the page came back checked.
      const byDay = new Map<string, number[]>();
      for (const p of unrevised) {
        const day = pageDays.get(p) ?? revisionDay;
        byDay.set(day, [...(byDay.get(day) ?? []), p]);
      }
      for (const [day, list] of byDay) {
        for (const changed of takeBackCredit(logsRef.current, day, list, todaysLog?.id ?? revisionDay)) await updateLog(changed);
      }
      // A page logged by hand, unchecked (only when HAND_LOGGED_UNCHECK is 'remove'): it comes off its entry.
      const handOut = unrevised.filter((p) => handLoggedRef.current.has(p));
      if (handOut.length > 0 && user) {
        for (const op of takeBackHandLogged(countedRef.current, revisionDay, handOut, user.id)) await queueChange(op);
      }
      unrevised.forEach((p) => silentlySavedRef.current.delete(p));
    }
  }, [user, assignment, sessionDay, completedPages, pages, localRatings, pageDays, updatePages, addLog, updateLog, heldAsRevised, round, time]);

  useEffect(() => {
    const id = setInterval(() => {
      commitPendingPages();
    }, AUTO_SAVE_INTERVAL_MS);
    return () => clearInterval(id);
  }, [commitPendingPages]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        commitPendingPages().then(time.flush);
      }
    });
    return () => sub.remove();
  }, [commitPendingPages, time]);

  // Every way out saves. The Back arrow does, but the iOS edge swipe and
  // Android's back button close the screen without it, and the timer above
  // stops with the screen: a page marked in its last seconds was lost.
  const commitRef = useRef(commitPendingPages);
  commitRef.current = commitPendingPages;
  const leaveRef = useRef(time.leave);
  leaveRef.current = time.leave;
  useEffect(() => () => void commitRef.current().then(() => leaveRef.current()), []);

  // ===== Timer =====
  // The app has one timer (in the controls under the page, and Home's top bar
  // while it runs): pages marked revised while it runs are credited to it.
  // Leaving this screen doesn't pause it and finishing today's pages doesn't
  // stop it; the user ends it from the timer itself.
  const { noteRevisedPages, timer } = useReadingTimer();
  const prevCompletedRef = useRef(completedPages);
  useEffect(() => {
    const prev = prevCompletedRef.current;
    prevCompletedRef.current = completedPages;
    const added = Array.from(completedPages).filter((p) => !prev.has(p));
    if (added.length > 0) {
      noteRevisedPages(added);
      time.marked(added.filter((p) => !silentlySavedRef.current.has(p)));
    }
  }, [completedPages, noteRevisedPages, time]);

  // Every hook runs before the loading / error return below: "Try again"
  // after a failed load would otherwise render more hooks than before.
  const quranData = getQuranData();
  // Every page of the session: today's, then any revised ahead.
  const assignedPages = sessionPages.length > 0 ? sessionPages : NO_PAGES;

  const scopeLabel = useMemo(() => {
    // Juz first, as the title is short (surahs and juz first, CLAUDE.md): one juz, or two in a row;
    // else the day's one surah, by name alone (no ayah numbers); else how many pages.
    const juzes = [
      ...new Set(
        shownPages
          .map((p) => quranData.find((q) => q.pageNumber === p)?.juzNumber)
          .filter((j): j is number => typeof j === 'number'),
      ),
    ].sort((a, b) => a - b);
    if (juzes.length === 1) return t('common.juzN', { n: juzes[0] });
    if (juzes.length === 2 && juzes[1] === juzes[0] + 1) return t('common.juzRange', { from: juzes[0], to: juzes[1] });
    const surahs = surahsOfPages(shownPages);
    if (surahs.length === 1) return surahName(surahs[0]);
    return t('common.pages', { count: shownPages.length });
  }, [shownPages, quranData]);

  // ===== Mark / unmark =====

  const markRevised = useCallback(
    (pageNumber: number) => {
      // A page done is one of the moments that buzz (and the Haptics setting
      // can turn it off).
      haptics.selection();
      setCompletedPages((prev) => {
        if (prev.has(pageNumber)) return prev;
        const next = new Set(prev);
        next.add(pageNumber);
        return next;
      });
    },
    [haptics],
  );

  const unmarkRevised = useCallback((pageNumber: number) => {
    // A page logged by hand stays checked unless HAND_LOGGED_UNCHECK says unchecking takes it off its entry.
    if (!canUncheck(pageNumber, handLoggedRef.current)) return;
    setCompletedPages((prev) => {
      if (!prev.has(pageNumber)) return prev;
      const next = new Set(prev);
      next.delete(pageNumber);
      return next;
    });
  }, []);

  // ===== A take that goes on to the next page credits the page left (RECITE-9) =====
  // Quietly: the strip's bar fills and "Revised" shows, with no note over the take (✓ or the Pages sheet takes it back).
  recitedPastRef.current = (from: number, to: number) => {
    const at = shownPages.indexOf(from);
    if (at < 0 || shownPages[at + 1] !== to || !assignedPages.includes(from)) return;
    markRevised(from);
  };

  // ===== The last ayah said on the session's last page: its end card, as a swipe onto it (RECITE-30) =====
  // Majd, Nov 26 2026, on the session's last page: "when i finish reciting the last verse it should automatically take me
  // to the next page"; the next thing a session holds is its end card. The page is marked as the swipe would mark it.
  endOfPagesRef.current = (page: number) => {
    if (page !== shownPages[shownPages.length - 1]) return;
    if (!pagerRef.current?.scrollToEnd()) return;
    handleReachEnd(page, true);
  };

  // ===== Swipe-to-credit =====

  const handleAdvance = useCallback(
    (leftPage: number, _currentPage: number) => {
      if (!assignedPages.includes(leftPage)) return;
      if (completedPages.has(leftPage)) return;
      markRevised(leftPage);
      if (undoTimer.current) clearTimeout(undoTimer.current);
      setUndoState({
        page: leftPage,
        message: t('revision.session.markedRevised', { what: describePageRange(leftPage, leftPage, { form: 'compact' }) }),
      });
    },
    [assignedPages, completedPages, markRevised],
  );
  // The pager's swipe: credited only for a page between the one the screen
  // shows and the one the pager has landed on (a page the screen never reached
  // is never marked). Usually that is the page shown; when the JavaScript gets
  // several swipes at once (a held-up thread), the pager credits each page they
  // left in one go, before the screen hears of any page between (SESS-1).
  // Those marks reach `completedPages` on the next render, so the end card,
  // reached by the same swipes, reads them here (emptied once they have).
  const swipedNowRef = useRef<Set<number>>(new Set());
  useEffect(() => {
    swipedNowRef.current.clear();
  }, [completedPages]);
  const handleSwipeAdvance = useCallback(
    (leftPage: number, newPage: number) => {
      if (currentPageNumber != null) {
        const from = shownPages.indexOf(currentPageNumber);
        const left = shownPages.indexOf(leftPage);
        if (from < 0 || left < from || left >= shownPages.indexOf(newPage)) return;
      }
      if (assignedPages.includes(leftPage)) swipedNowRef.current.add(leftPage);
      handleAdvance(leftPage, newPage);
    },
    [currentPageNumber, shownPages, assignedPages, handleAdvance],
  );

  // ===== The end card, after the last page =====
  // Swiping off the last page onto it marks that page done, as for any page.
  // When that finishes the session: a success buzz, confetti on the card, and
  // the session saved at once. A jump there, or a page already done, marks
  // nothing (so coming back to it later doesn't celebrate again).
  const [celebrate, setCelebrate] = useState(0);
  // A badge this session wins (ACCOUNT-6; the Account page's new look): kept from the moment it is won, shown on the end
  // card, and marked seen once the end card has come into view (it is drawn before the session reaches it).
  const accountV2 = accountDesignEnabled();
  const journey = useAccountJourney({ enabled: accountV2 });
  const latestBadge = accountV2 && journey ? latestMilestone(journey.pagesRevised) : undefined;
  const badgeMoment = useBadgeMoment(accountV2 ? user?.id : null, latestBadge, celebrate > 0);
  const handleReachEnd = useCallback(
    (lastPage: number, bySwipe: boolean) => {
      // The header names the page just left, not where the session would resume.
      setCurrentPageNumber(lastPage);
      setAtEnd(true);
      if (!bySwipe || !assignedPages.includes(lastPage) || completedPages.has(lastPage)) return;
      // The day the page belongs to: finishing it is what the card celebrates.
      const dayPages = sections.find((s) => s.pages.includes(lastPage))?.pages ?? [];
      const finishes = dayPages.every(
        (p) => p === lastPage || completedPages.has(p) || swipedNowRef.current.has(p),
      );
      if (!finishes) {
        handleAdvance(lastPage, lastPage);
        return;
      }
      setCompletedPages((prev) => new Set(prev).add(lastPage));
      setUndoState(null);
      haptics.success();
      setCelebrate((c) => c + 1);
      AccessibilityInfo.announceForAccessibility(
        t('revision.session.complete', { count: dayPages.length }),
      );
    },
    [assignedPages, completedPages, handleAdvance, haptics, sections],
  );
  // ===== The session completes =====
  // When the last page is marked (a swipe onto the end card, the check, Jump or
  // mark in bulk, or recited through), the session is complete: saved at once,
  // and its recording finished ("Recording saved · View"), as Submit did. A
  // Record after that carries on the day's recording; Back before the end
  // leaves it paused for when the session is reopened. Only a mark completes
  // it: a day already done when the screen opens finishes nothing.
  const recorderRef = useRef(recorder);
  recorderRef.current = recorder;
  const prevMarksRef = useRef(completedPages);
  useEffect(() => {
    const prev = prevMarksRef.current;
    prevMarksRef.current = completedPages;
    // Today's pages: a session revised on past them (Keep going) completes once. A new round doesn't
    // hold them (today was done before it).
    const todays = round ? [] : assignment?.pages ?? [];
    if (prev === completedPages || todays.length === 0) return;
    const doneWith = (marks: Set<number>) => todays.every((p) => marks.has(p));
    if (doneWith(prev) || !doneWith(completedPages)) return;
    void commitRef.current();
    // Only a recording in progress (idle, finish would wait for the next one).
    if (recorderRef.current.phase !== 'idle') void recorderRef.current.finish();
  }, [completedPages, assignment, round]);


  // ===== Keep going (#168) =====
  // Adds the next revision day after the last section. The pager then holds
  // that day alone (it is keyed by day), opening on its first page.
  const addSection = useCallback(
    (plan: RevisionDayPlan) => {
      if (plan.pages.length === 0) return;
      const credited = creditedOnDay(logs, plan.day, window);
      const already = plan.pages.filter((p) => credited.has(p));
      // The header names the page the pager opens on: the day's first not done (AHEAD-1), counting the pages this
      // session has already marked (pages from Insights revised in front of an earlier day, AHEAD-3).
      setCurrentPageNumber(placeOn(plan.day, plan.pages, new Set([...already, ...completedPages])) ?? plan.pages[0]);
      // Pages already credited to that day are done, as on the day itself.
      setCompletedPages((prev) => new Set([...prev, ...already]));
      already.forEach((p) => silentlySavedRef.current.add(p));
      setAheadDays((prev) => [...prev, plan]);
    },
    [logs, completedPages],
  );
  const keepGoing = useCallback(async () => {
    if (!keepGoingPlan) return;
    haptics.selection();
    // Pages from Insights this session revised as extras count for the later days that have them as their own (AHEAD-3):
    // what is marked is saved first, then their credit moves there, off the day they were put in front of. The
    // session's own day keeps them in its record, which is where the revision is kept.
    const covered = keepGoingPlan.covered;
    if (covered && user && sessionDay) {
      await commitPendingPages();
      const uncredit: Record<string, number[]> = {};
      for (const list of Object.values(covered)) {
        for (const p of list) {
          const from = revisedExtras.get(p);
          if (from && from !== sessionDay) (uncredit[from] ??= []).push(p);
        }
      }
      await addLog({
        date: sessionDay,
        assignedPages: duePagesOf(assignment?.pages ?? [], user, sessionDay, revisablePages(pages)),
        pagesRevised: [],
        pagesSkipped: [],
        weaknessUpdates: [],
        durationMinutes: 0,
        ahead: covered,
        uncredit,
        checked: heldAsRevised(sessionDay),
      });
    }
    // The whole day, its pages done before shown checked (AHEAD-1); the plan names the day and whether it is a round.
    const day: RevisionDayPlan = user ? { ...keepGoingPlan, pages: revisionDayPlan(user, pages, keepGoingPlan.day).pages } : keepGoingPlan;
    if (!keepGoingPlan.round) {
      addSection(day);
      return;
    }
    // The cycle has come round (AHEAD-3): the next day repeats pages this session holds. Everything so far
    // is saved, then the session starts a new round holding that day alone, its pages unchecked.
    await commitPendingPages();
    const already = creditedPagesOf(logsRef.current, day, window);
    silentlySavedRef.current = new Set(already);
    setCompletedPages(new Set(already));
    setCurrentPageNumber(placeOn(day.day, day.pages, new Set(already)) ?? day.pages[0]);
    setRound(true);
    setAheadDays([day]);
  }, [keepGoingPlan, addSection, haptics, commitPendingPages, user, sessionDay, revisedExtras, addLog, assignment, pages, heldAsRevised]);

  // Home's "Tomorrow starts at …" (#168) when the user wasn't loaded at mount:
  // the day is added once they are (planned at mount otherwise, above).
  const openedAheadRef = useRef(openedAhead != null);
  useEffect(() => {
    if (openedAheadRef.current || !user || !sessionDay || !openAheadDay) return;
    if (openAheadDay <= sessionDay) return;
    openedAheadRef.current = true;
    addSection(revisionDayPlan(user, pages, openAheadDay));
  }, [openAheadDay, user, pages, logs, sessionDay, addSection]);
  // Saved as soon as the last page is in (the render after the swipe).
  useEffect(() => {
    if (celebrate > 0) commitPendingPages();
    // Only when a swipe finishes the session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [celebrate]);
  // A good moment to ask for a rating (SESS-8, lib/rateAsk): the swipe that finished a day, with a streak of 7 days or
  // more. The day just finished may not be in the logs yet: one finished today counts toward the streak.
  const [rateAsk, setRateAsk] = useState(false);
  useEffect(() => {
    if (celebrate <= 0 || !user || !rateAskEnabled()) return;
    const today = getCurrentRevisionDay(user);
    const detail = streakDetailFromLogs({ user, pages, logs, today });
    const streak = lastSectionDay === today && !detail.done.has(today) ? detail.reading.streak + 1 : detail.reading.streak;
    let live = true;
    void maybeAskForRating({ streak, accountCreatedAt: user.createdAt, now: Date.now() }).then((ask) => {
      if (live && ask) setRateAsk(true);
    });
    return () => {
      live = false;
    };
    // Only when a swipe finishes the session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [celebrate]);

  const viewerPages = shownPages;

  // Force re-render of the pager's extraData when revision state of any page
  // changes (so any overlay can update). We don't actually render an overlay
  // per page right now, but keeping this hook in place makes that cheap to
  // add later.
  const extraData = useMemo(
    () => Array.from(completedPages).sort().join(','),
    [completedPages],
  );

  if (!user || !assignment) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          {error ? (
            <>
              <Text style={styles.errorTitle}>{t('revision.session.loadFailed')}</Text>
              <Text style={styles.errorMessage}>{error}</Text>
              <PillButton
                title={t('common.tryAgain')}
                onPress={loadData}
                style={styles.retryButton}
              />
            </>
          ) : (
            <Text style={styles.loadingText}>{t('revision.session.loading')}</Text>
          )}
        </View>
      </SafeAreaView>
    );
  }

  const todaysPages = assignment.pages;

  const resumePage = resumeOn ?? assignment.pages[0];
  const displayPageNumber = currentPageNumber || resumePage;
  // The day of the page on screen: its own pages and count (the header says
  // "Revising ahead" for a day revised ahead).
  const viewDay = pageDays.get(displayPageNumber) ?? sessionDay ?? '';
  const viewPages = sections.find((s) => s.day === viewDay)?.pages ?? todaysPages;
  const viewDone = viewPages.filter((p) => completedPages.has(p)).length;
  const totalPages = viewPages.length;
  // Only a later day's page is revised ahead. A catch-up page is credited to the earlier day it was missed (SESS-7), and
  // its session is today's: it said "Revising ahead · Wed" on a Thursday (Majd, Dec 10 2026).
  const aheadView = sessionDay != null && viewDay > sessionDay;
  const currentJuz = quranData.find((q) => q.pageNumber === displayPageNumber)?.juzNumber || 1;
  const currentHizb = getHizbForPage(displayPageNumber);
  const firstSurahOnPage = getSurahsForPage(displayPageNumber)[0];

  const isCurrentRevised = completedPages.has(displayPageNumber);

  const handleUndo = () => {
    if (!undoState) return;
    unmarkRevised(undoState.page);
    setUndoState(null);
  };

  // ===== Back =====
  // Saves and leaves; reopening the session resumes at the first page not yet
  // revised. Leaving any other way saves too (above).
  const handleSaveAndBack = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await commitPendingPages();
      haptics.success();
    } finally {
      setSaving(false);
      navigation.goBack();
    }
  };

  // ===== The Pages sheet =====

  // Mark all: the day on screen (today's, or the later day the session is on).
  const handleMarkAllComplete = () => setCompletedPages((prev) => new Set([...prev, ...viewerPages]));
  const handleMarkAllIncomplete = () =>
    setCompletedPages((prev) => new Set([...prev].filter((p) => !viewerPages.includes(p) || !canUncheck(p, handLogged))));
  const handleTogglePage = (pageNumber: number) => {
    if (completedPages.has(pageNumber)) unmarkRevised(pageNumber);
    else markRevised(pageNumber);
  };

  // A jump never marks a page (the pager's scrollToPage reports no advance).
  const handleJump = (pageNumber: number) => {
    setPagesOpen(false);
    pagerRef.current?.scrollToPage(pageNumber);
  };

  const palette = getReadPalette(isDark);
  // Testing's One clock (SESS-16): the time counted by itself is the clock in the timer's place, with a tap to pause. A timer started
  // elsewhere still shows, to be ended.
  const clockShown = clockPick === 'clock' && counting(user) === 'on' && timer == null;
  const timing = timer != null || clockShown;
  const crowded = recorder.phase !== 'idle' || timing;
  // Recording: the recorder is the whole capsule, the timer beside it (compact).
  const recordingLive = recorderTakesCapsule(recorder);
  const compact = capsuleCompact({ width, crowded, recording: recordingLive, timing });
  const recordButton = <RecordButton recorder={recorder} crowded={timing} />;
  const timerChip = clockShown ? (
    <ClockChip compact={compact} clock={{ ms: time.sittingMs, paused: time.paused, toggle: () => time.setPaused(!time.paused) }} />
  ) : (
    <TimerChip
      compact={compact}
      // A recording on: the card says End leaves it going (SESS-15).
      recording={recorder.phase !== 'idle'}
      onOpenQuran={() => {
        if (navigationRef.isReady()) navigationRef.navigate('Read');
      }}
    />
  );

  // Pages Insights put in front (ACT-24), named by their surahs or juz: "From Insights: Juz 1". It said
  // "the weak pages first" whatever put them there, Plan it and "Revise them tomorrow" too (Nov 8 2026).
  const insightsFirst = sessionDay ? [...insightsPagesOn(user, sessionDay)] : [];
  const fromInsights = insightsFirst.length > 0;
  return (
    <View style={[styles.container, { backgroundColor: palette.pageBg }]} onTouchStart={time.touched}>
      <ReaderFrame
        chromeVisible={recite.chromeVisible}
        keepStatusBar={recite.keepStatusBar}
        active={isScreenFocused}
        onBackgroundPress={recite.onTap}
        background={palette.pageBg}
        isDark={isDark}
        strip={<PageStrip pages={viewPages} done={completedPages} current={displayPageNumber} />}
        stripHeight={PAGE_STRIP_HEIGHT}
        quietHeader={
          <View style={styles.quietHeader}>
            <Text
              style={[styles.quietText, { color: palette.textSecondary }]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              testID="session-quiet-count"
            >
              {t('common.juzN', { n: currentJuz })}
              {between()}
              {formatNumber(viewDone)}/{formatNumber(totalPages)}
            </Text>
            {fromInsights ? (
              <Text
                style={[styles.quietText, { color: palette.textSecondary }]}
                numberOfLines={1}
                maxFontSizeMultiplier={1.3}
                testID="session-from-insights"
              >
                {t('revision.session.fromInsights', { what: describePassage(insightsFirst, { form: 'short' }) })}
              </Text>
            ) : null}
            {firstSurahOnPage ? (
              <View style={styles.crumbRight}>
                <Text style={[styles.quietText, { color: palette.textSecondary }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>
                  {firstSurahOnPage.name}
                </Text>
                {firstSurahOnPage.nameArabic ? (
                  <Text style={[styles.crumbArabic, { color: palette.textSecondary, fontSize: 13 }]}>
                    {firstSurahOnPage.nameArabic}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </View>
        }
        header={
          <View style={styles.header}>
            <RoundButton icon={backIcon()} label={t('common.back')} onPress={handleSaveAndBack} palette={palette} testID="session-back" />
            <View style={styles.titleCol}>
              <Text
                style={[styles.title, typeV2.name, { color: palette.textPrimary }]}
                numberOfLines={1}
                maxFontSizeMultiplier={1.3}
                testID="session-title"
              >
                {aheadView
                  ? t('revision.session.revisingAhead', { day: aheadDayLabel(sessionDay ?? viewDay, viewDay) })
                  : t('revision.session.revising', { scope: scopeLabel })}
                {between().startsWith(' ') ? ' ' : ''}
                <Text style={{ color: palette.textSecondary, fontWeight: '400' }}>
                  {between().trimStart()}
                  {formatNumber(viewDone)}/{formatNumber(totalPages)}
                </Text>
              </Text>
              <Text
                style={[styles.subtitle, typeV2.meta, { color: palette.textSecondary }]}
                numberOfLines={1}
                maxFontSizeMultiplier={1.3}
                testID="session-page"
              >
                {/* Which page of its surah; the printed page number is under the page. */}
                {t('revision.session.where', {
                  what: describePageRange(displayPageNumber, displayPageNumber),
                  juz: currentJuz,
                  hizb: currentHizb,
                })}
              </Text>
            </View>
            <RoundButton
              icon="list-outline"
              label={t('revision.pages.title')}
              onPress={() => setPagesOpen(true)}
              palette={palette}
              testID="session-pages"
            />
          </View>
        }
        footer={
          <View style={styles.footer}>
            {recite.bar ?? (
              <PlayerCapsule
                recording={recordingLive}
                player={verseActions.player}
                page={displayPageNumber}
                compact={compact}
                surface={{ background: palette.control, border: palette.divider }}
                record={recite.controls ?? recordButton}
                timer={timerChip}
              />
            )}
          </View>
        }
        footerHeight={FOOTER_HEIGHT}
        pageLabel={
          <View style={styles.pageLabel}>
            <Text style={[styles.pageNum, { color: palette.textPrimary }]} maxFontSizeMultiplier={1.3}>
              {formatNumber(displayPageNumber)}
            </Text>
            {isCurrentRevised ? (
              <>
                <Text style={[styles.pageNum, { color: palette.textSecondary }]} maxFontSizeMultiplier={1.3}>
                  {between().trim()}
                </Text>
                <Ionicons name="checkmark" size={13} color={colors.good} />
                <Text style={[styles.pageRevised, { color: colors.good }]} maxFontSizeMultiplier={1.3} testID="session-page-revised">
                  {t('revision.session.revised')}
                </Text>
              </>
            ) : null}
          </View>
        }
        activity={
          recite.activity ?? <ReaderActivity recorder={recorder} playback={verseActions.player.state} onPress={chrome.show} />
        }
        hint={
          tapHint.shown ? (
            <Text style={[styles.quietText, { color: palette.textSecondary }]} maxFontSizeMultiplier={1.3}>
              {t('revision.session.tapHint')}
            </Text>
          ) : null
        }
      >
        <MushafPager
          // One pager per revision day: a later day opens fresh on its first page.
          key={lastSectionDay}
          ref={pagerRef}
          pages={viewerPages}
          initialPage={resumePage}
          onPageChange={handlePageChange}
          onAdvance={handleSwipeAdvance}
          onLongPressAyah={verseActions.onLongPressAyah}
          // While a take runs the page shows only Recite's own colours.
          highlightedAyah={verseActions.highlightedAyah ?? (recite.busy ? null : intoShown)}
          onTap={recite.onTap}
          onUserSwipe={chrome.hide}
          extraData={recite.pager.extraData ? `${extraData}|${recite.pager.extraData}` : extraData}
          pageUnderlay={recite.pager.pageUnderlay}
          pageOverlay={recite.pager.pageOverlay}
          pageAccessories={recite.pager.pageAccessories}
          onTapPoint={recite.pager.onTapPoint}
          endCard={
            <SessionEndCard
              newBadge={badgeMoment}
              total={lastSectionPages.length}
              done={lastSectionPages.filter((p) => completedPages.has(p)).length}
              celebrate={celebrate}
              forDay={lastSectionDay === sessionDay ? undefined : aheadDayLabel(sessionDay ?? lastSectionDay, lastSectionDay)}
              what={describePassage(lastSectionPages, { order: 'given' })}
              next={
                keepGoingPlan
                  ? {
                      label: aheadDayLabel(sessionDay ?? keepGoingPlan.day, keepGoingPlan.day),
                      what: describePassage(keepGoingPlan.pages, { form: 'short', order: 'given', max: 2 }),
                      pages: keepGoingPlan.pages.length,
                      // Revising ahead goes on into the next cycle (AHEAD-3): "Next cycle · Al-Fatihah to …".
                      cycle: user ? startsCycle(user, pages, keepGoingPlan.day, keepGoingPlan.pages[0]) : false,
                    }
                  : null
              }
              onKeepGoing={keepGoing}
              onListenBack={
                listenBackId ? () => navigation.navigate('ListenBack', { recordingId: listenBackId }) : undefined
              }
              onRate={
                rateAsk
                  ? () => {
                      setRateAsk(false);
                      void openRatingPage();
                    }
                  : undefined
              }
              onDismissRate={() => {
                setRateAsk(false);
                void stopRatingAsks();
              }}
            />
          }
          onReachEnd={handleReachEnd}
        />
      </ReaderFrame>

      <RecordingSavedToast
        saved={savedRecording}
        onClose={() => setSavedRecording(null)}
        quiet={recite.micOn}
        bottomInset={insets.bottom - spacing.sm}
      />

      <UndoToast
        visible={!!undoState}
        message={undoState?.message ?? ''}
        onUndo={handleUndo}
        onDismiss={() => setUndoState(null)}
        bottomInset={insets.bottom - spacing.sm}
      />

      <HelpToast screen="session" bottomInset={insets.bottom - spacing.sm} />
      {help.sheet}

      <PagesSheet
        visible={pagesOpen}
        onClose={() => setPagesOpen(false)}
        pages={viewerPages}
        done={completedPages}
        current={displayPageNumber}
        onJump={handleJump}
        onToggle={handleTogglePage}
        onMarkAll={handleMarkAllComplete}
        onUnmarkAll={handleMarkAllIncomplete}
        onRate={smartTrackingEnabled ? () => setShowRating(true) : undefined}
        onHelp={help.shown ? help.open : undefined}
      />

      {verseActions.overlay}
      {recite.sheets}

      {smartTrackingEnabled && showRating && (
        <WeaknessModal
          pageNumber={displayPageNumber}
          surahName={
            quranData.find((q) => q.pageNumber === displayPageNumber)?.surahName ||
            ''
          }
          currentRating={
            localRatings.has(displayPageNumber)
              ? localRatings.get(displayPageNumber)
              : pages.find((p) => p.pageNumber === displayPageNumber)?.weaknessRating
          }
          onSave={(rating, applyToJuz) => {
            const next = new Map(localRatings);
            if (applyToJuz) {
              const pageJuz = quranData.find(
                (q) => q.pageNumber === displayPageNumber,
              )?.juzNumber;
              if (pageJuz) {
                quranData
                  .filter((q) => q.juzNumber === pageJuz)
                  .forEach((q) => next.set(q.pageNumber, rating));
              }
            } else {
              next.set(displayPageNumber, rating);
            }
            setLocalRatings(next);
          }}
          onClose={() => setShowRating(false)}
        />
      )}
    </View>
  );
}

const makeStyles = (theme: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.bg },
    loadingContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
    },
    loadingText: { ...typography.bodyMedium, color: theme.textSecondary },
    errorTitle: {
      ...typography.titleLarge,
      color: theme.textPrimary,
      marginBottom: spacing.xs,
      textAlign: 'center',
    },
    errorMessage: {
      ...typography.bodyMedium,
      color: theme.textSecondary,
      marginBottom: spacing.xl,
      textAlign: 'center',
    },
    retryButton: { minWidth: 160 },
    quietHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.md,
      gap: spacing.md,
    },
    quietText: { ...typography.caption },
    crumbRight: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: spacing.xs,
      flexShrink: 1,
    },
    crumbArabic: {
      fontFamily: fonts.arabic,
      fontSize: 14,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.sm,
      gap: spacing.sm,
    },
    titleCol: { flex: 1, alignItems: 'center' },
    title: { ...typography.titleSmall },
    subtitle: { ...typography.caption },
    footer: {
      flex: 1,
      paddingHorizontal: spacing.sm,
      paddingBottom: spacing.sm,
      justifyContent: 'flex-end',
    },
    pageLabel: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    pageNum: {
      textAlign: 'center',
      fontSize: 13,
      fontWeight: '500',
      fontVariant: ['tabular-nums'],
    },
    pageRevised: { fontSize: 13, fontWeight: '600' },
  });
