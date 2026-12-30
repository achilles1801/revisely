// Activity's Calendar and Insights, from items (C3, mocks d3 and d4), with the Activity blocks
// (every account since the November 2026 release). The calendar is a month of rings and dots; the
// Insights are the spec's figures, each with its own definition (activityInsights).

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { usePagerGesture } from '../../navigation/PagerTabs';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { calendarScreenLabel, CALENDAR_SPAN_KEY, parseSpan, periodForGap, periodForSpan, shiftWeek, showsToday, weekDays, type CalendarGap, type CalendarSpan } from '../../lib/activityCalendar';
import { computeMemorizationStats } from '../../lib/memorizationStats';
import { memorizedAyahs } from '../../lib/memorizedAyahs';
import { getRevisionDayForUser } from '../../lib/fajrBoundary';
import { leftOffAyah } from '../../lib/memorizedPick';
import { memorizingEnabled } from '../../lib/release/memorizing';
import { memorizingByDay } from '../../lib/time/memorizedRows';
import { surahSetsEnabled } from '../../lib/release/surahSets';
import { readActive } from '../../lib/surahSets/picks';
import { activeAyah } from '../../lib/surahSets/start';
import { useMemorizedKept, withChanges } from '../../lib/memorizing/todayKept';
import { memorizingToday } from '../../lib/memorizing/today';
import { pendingEntries } from '../../lib/offline/outbox';
import { counting } from '../../lib/release/countTime';
import { takeMinutes } from '../../lib/time/minutes';
import { takesAddByDay } from '../../lib/time/dayTime';
import { withSessions } from '../../lib/howLong/sources';
import { useWaitingSessions } from './useWaitingSessions';
import { workedDays, type YearSession } from '../../lib/memorizing/session';
import { loadMemorizingYear, SESSION_DAYS, useItemsOver, useSessionsOver } from '../../hooks/useMemorizingYear';
import { useMemorizingStreak } from '../../hooks/useMemorizingStreak';
import { useEarlierMemorizing } from '../../hooks/useEarlierMemorizing';
import { keptYear } from '../../lib/memorizing/yearKept';
import { markedDays, type YearItem } from '../../lib/memorizing/year';
import { useMemorizing } from '../../hooks/useMemorizing';
import { weekStart as weekStartOf } from '../../lib/activityHeatmap';
import { StyleSheet, View as RNView } from 'react-native';
import { SESSIONS_READ, useApp } from '../../context/AppContext';
import * as firestoreService from '../../services/firestoreService';
import { monthGrid, shiftMonth } from '../../lib/activityHeatmap';
import { type Memorized, type Read, type Revised } from '../../lib/activityInsights';
import { ratedWeakCounts } from '../../lib/insightsView';
import { useRevoAvailable } from '../../lib/revo/availability';
import { logger } from '../../lib/logger';
import { layoutV2 } from '../../theme/v2';
import { PillTabs } from '../v2/PillTabs';
import { daysToLoad, rangeSpan } from '../../lib/insightsRange';
import { countedFrom } from '../../lib/countedFrom';
import { InsightsRangeChip, useInsightsRange } from './InsightsRangeChip';
import { activityOneTabEnabled } from '../../lib/release/activityOneTab';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { Tap } from '../v2/Tap';
import { ChromeText } from './ChromeText';
import { ramadanV2 } from '../../theme/v2';
import { Star8 } from '../ramadan/art';
import { useRamadanDecor } from '../ramadan/quiet';
import { RamadanRow } from '../ramadan/RamadanRow';
import { useRamadanMonth } from '../ramadan/useRamadanMonth';
import { journalFirstDay } from '../../lib/journal';
import { smartTrackingOn } from '../../lib/smartTracking';
import { gapsInsightsEnabled } from '../../lib/insightsGaps';
import { pushBack } from '../../lib/gapsCycle';
import { shelfData } from '../../lib/shelf/data';
import { ONE_NUMBER_PACE, paceOwnPage, usePaceVariant } from '../../lib/release/paceVariant';
import { partlyMemorizedAyahs, revisablePages } from '../../lib/memorizedAyahs';
import { carriedPagesFor, planDuePages } from '../../lib/carryOver';
import { creditWindow } from '../../lib/aheadCredit';
import { withCreditPages } from '../../lib/time/timed';
import { lastRevisedDay } from '../../lib/recency';
import { CalendarMonth } from './CalendarMonth';
import { WeekPanel } from './WeekPanel';
import { WEEKS_AHEAD } from './useWeekSwipe';
import { landedDay, startNames, weekBack, weeksBack } from '../../lib/weekPanel';
import { generateDailyAssignment } from '../../lib/algorithm';
import { getQuranData } from '../../lib/quranData';
import { dayProgress } from '../../lib/todaySnapshot';
import { daysBetween } from '../../lib/dayKeys';
import { InsightsView } from './InsightsView';
import { useRecitation } from '../../lib/reciteInsights/useRecitation';
import { useActivityReload } from './useActivityReload';
import { getAuth } from 'firebase/auth';
import { activityKept, askActivity, copyReaching, itemsToDraw, keepItems, keptItemsFrom, useActivityKept, type ItemsCopy } from '../../lib/activityKept';
import { keepSame, sameData, useKeptSame } from '../../lib/sameData';
import { listRecordings, onRecordingsChanged } from '../../lib/recordings';
import { sortTakeAudio } from '../../lib/reciteMemory/apart';
import { coverageSince } from '../../lib/recency';
import type { PreviewBlock, RecitedDay, RecordingCounts } from './CalendarMonth';
import { journalDesignEnabled } from '../../lib/release/journalDesign';
import type { SpotTestsDay } from '../../lib/spotTests';
import { useMemoryRecords } from '../../lib/reciteMemory/store';
import { reciteLiveForAccount } from '../../lib/reciteLive/availability';
import { useQuranWordsWhen } from '../reciteMemory/TakeRows';
import { activitySectionsEnabled, DEFAULT_SECTIONS, useActivitySections, type InsightsSection } from '../../lib/activitySections';
import { IconButton } from '../v2/TopBar';
import { SectionsSheet } from './SectionsSheet';
import { t } from '../../i18n';

/** Days read before the first day shown, for the pages revised ahead for it (AHEAD-2). */
const AHEAD_READ_DAYS = 7;

const shiftDays = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export type ViewKind = 'calendar' | 'insights';

interface Props {
  today: string;
  /** Weak spots' actions (Insights): the weak pages to tomorrow's front; the untouched juz to the plan. */
  onReviseTomorrow: (weak: number[]) => void;
  onPlanIt: (pages: number[]) => void;
  /** A custom plan's "Add to plan" under Plan it's "First tomorrow" (ACT-24). */
  onAddToPlan?: (pages: number[]) => void;
  /** A weak spot's row: the reader at that page. */
  onOpenPage: (page: number) => void;
  /** The Recitation section's rows (Revisely Dev, RINS-2): the reader at those ayahs, highlighted. */
  onOpenAyahs?: (sura: number, from: number, to: number) => void;
  /** Pages already first tomorrow (Insights' carry): their buttons show they're done (ACT-24). */
  firstTomorrow?: ReadonlySet<number>;
  /** Weak spots' "See all pages by strength" (ACT-12). */
  onSeeAllPages?: () => void;
  /** Gaps' "When did I last revise…?" (ACT-30); its full revision line asks for longest waiting first. */
  onOpenLastRevised?: (sort?: 'waiting') => void;
  /** Smart Tracking off: Insights' line that opens Settings at its switch (ACT-12). */
  onTurnOnSmartTracking?: () => void;
  /** Memorization's "Edit memorized pages" (MEM-10, Revisely Dev). */
  onEditMemorized?: () => void;
  /** Memorization's "Set a memorizing goal" (MEM-17, Revisely Dev): on its page, while a goal can be set. */
  onSetGoal?: () => void;
  /** Memorization's Pick up, when it opens the memorizing page (MEM-16); absent: the reader, as onOpenPage. */
  onPickUp?: (page: number) => void;
  /** The shelf's "Start with today's pages" (ACT-60). */
  onStartToday?: () => void;
  /** The top bar's magnifier is open (ACT-61), and closed again. */
  finding?: boolean;
  onFound?: () => void;
  /** Days with a note in the log (the calendar's note dot). */
  noteDays: Set<string>;
  /** The day's note and the day entry's Add a note (ACT-34). */
  noteOf?: (day: string) => string | null;
  onAddNote?: (day: string) => void;
  /** A day; at a block when a preview row opened it (ACT-18). */
  onOpenDay: (day: string, block?: PreviewBlock) => void;
  /** The tab on show changed (Overview or Insights): the top bar's help explains that one. */
  onViewChange?: (view: ViewKind) => void;
  /** Insights opened Overview's calendar: the screen scrolls to its top, so the month's title and the calendar show. */
  onShowTop?: () => void;
  /** Filled with what reads the items again, for the screen's pull to refresh (ACT-27). */
  refreshRef?: React.MutableRefObject<(() => Promise<unknown>) | null>;
  /** A section's own page (ACT-35): that section alone, drawn in full; no calendar. */
  section?: InsightsSection;
  /** The one tab's rows (ACT-35): a section's page. */
  onOpenSection?: (id: InsightsSection) => void;
  /** A section's page: Consistency's figure or a gap opens the tab's calendar, there (ACT-23, ACT-28). */
  onOpenCalendar?: (month: string, gap?: Omit<CalendarGap, 'key'>) => void;
  /** The month page, sent there by a section's page: that month, the gap marked. */
  calendarAt?: { month: string; gap?: Omit<CalendarGap, 'key'> } | null;
  /** The one tab's "Month ›" (Majd's T1): the full calendar on a page of its own. */
  onOpenMonth?: () => void;
  /** The Ramadan row (THEME-6): its own page. */
  onOpenRamadan?: () => void;
  /** That page (ACT-35): the month, Week | Month, Today and the arrows, and the picked day in C2's form. */
  monthPage?: boolean;
}

/** The weeks a swipe can go back with no first day known (an account always has one), and the items read for them at a time. */
const MOST_WEEKS = 520;
const STRIP_READ_DAYS = 91;

/** How often a read that failed with nothing to draw is tried again, while connected. */
const RETRY_MS = 5000;

const NO_YEAR: YearItem[] = [];
const NO_SESSIONS: YearSession[] = [];

export function ActivityBlocksViews({ today, noteDays, noteOf, onAddNote, onOpenDay, onReviseTomorrow, onPlanIt, onAddToPlan, onOpenPage, onOpenAyahs, onSeeAllPages, onOpenLastRevised, onTurnOnSmartTracking, onEditMemorized, onSetGoal, onPickUp, onStartToday, finding, onFound, firstTomorrow, onViewChange, onShowTop, refreshRef, section, onOpenSection, onOpenCalendar, calendarAt, onOpenMonth, onOpenRamadan, monthPage }: Props) {
  const { pages, logs, user, offline } = useApp();
  const { juzFractions: memorizedJuz, share: memorizedShare } = useMemo(() => computeMemorizationStats(pages), [pages]);
  // A revised page two surahs share is named by what is memorized of it (MEM-24).
  const partialPages = useMemo(() => partlyMemorizedAyahs(pages), [pages]);
  const memorizing = useMemorizing();
  const { palette, isDark } = useTheme();
  // The Ramadan theme (THEME-5, THEME-6): the list's star and its first row.
  const ramadanDecor = useRamadanDecor();
  const ramadanMonth = useRamadanMonth();
  // One Activity tab (ACT-35, Revisely Dev until released): the calendar and the day, then the sections as rows.
  const oneTab = activityOneTabEnabled();
  const revo = useRevoAvailable(user);
  const recitation = useRecitation(user);
  // The sections each tab shows, and in what order (ACT-29): the user's, kept on this phone for the account.
  const editable = activitySectionsEnabled(user);
  const sections = useActivitySections(user?.id, editable);
  const [editing, setEditing] = useState<ViewKind | null>(null);
  const [view, setView] = useState<ViewKind>('calendar');
  const viewChange = useRef(onViewChange);
  viewChange.current = onViewChange;
  useEffect(() => viewChange.current?.(view), [view]);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [span, setSpanState] = useState<CalendarSpan>('month');
  const [week, setWeek] = useState(weekStartOf(today));
  const [picked, setPickedState] = useState<string | null>(null);
  // The panel's week (ACT-46), in weeks back from this one.
  const strip = oneTab && !section && !monthPage;
  const [back, setBack] = useState(0);
  // A gap from Insights marked on the calendar (ACT-28). It stays while the arrows or a swipe step on, so a gap
  // across weeks or months can be followed, and fades at the first touch on the calendar itself: a day picked,
  // Today, or Week | Month.
  const [gapMark, setGapMark] = useState<CalendarGap | null>(null);
  const setPicked = (day: string | null) => {
    setGapMark(null);
    setPickedState(day);
  };
  // The last Week | Month choice is kept on the phone (a per-device convenience, not synced).
  useEffect(() => {
    AsyncStorage.getItem(CALENDAR_SPAN_KEY)
      .then((v) => setSpanState(parseSpan(v)))
      .catch(() => undefined);
  }, []);
  // Switching keeps you where you were: the picked day (or today) stays on screen.
  const setSpan = (next: CalendarSpan) => {
    const period = periodForSpan(next, { span, month, week, picked, today });
    setMonth(period.month);
    setWeek(period.week);
    setGapMark(null);
    setSpanState(next);
    AsyncStorage.setItem(CALENDAR_SPAN_KEY, next).catch(() => undefined);
  };
  // Today (ACT-18): back to today's month or week, with today picked and highlighted as a tapped day is
  // (Majd, Nov 8 2026: it came back to today's month without marking today).
  const toToday = () => {
    setMonth(today.slice(0, 7));
    setWeek(weekStartOf(today));
    setPicked(today);
  };
  // Insights' range (ACT-22): one for the whole of Activity, kept on the phone like Week | Month (every chip shows it).
  // Coverage's own page has none (ACT-60): its times round are since the account's first day.
  const [pickedRange] = useInsightsRange();
  // Pace's own page on the one tab (ACT-63): three months, and the months before as far as they were read. "One number" (ACT-65): all
  // time, from the account's first day.
  const paceDev = oneTab && paceOwnPage();
  const pacePage = section === 'pace' && paceDev;
  const paceAllTime = usePaceVariant() === ONE_NUMBER_PACE;
  const range = section === 'coverage' || (pacePage && paceAllTime) ? 'all' : pacePage ? 90 : pickedRange;
  // The sections read in full: Insights on show, or always on the one tab (its rows) and a section's page.
  const insightsOn = view === 'insights' || oneTab || section != null;
  const [loaded, setLoaded] = useState<ItemsCopy | null>(null);
  const [failed, setFailed] = useState(false);

  // The days on screen (the month grid) and the days the insights read: the range and as long before
  // it (Pace compares the two), 90 days at least.
  const shown = useMemo(
    () => (span === 'week' ? weekDays(week) : monthGrid(month).flat().filter((d): d is string => d != null)),
    [span, week, month],
  );
  // All time reads from the account's first day (its creation; the items go back that far).
  const accountStart = useMemo(() => journalFirstDay(user, []), [user]);
  const loadDays = daysToLoad(range, today, accountStart);
  // And the week before the days shown: the pages revised ahead for them on the days before count for them (AHEAD-2). A month
  // older than the read began on its first day, and its 1st read "9 of 10" with the page revised ahead on the 31st.
  const earliest = [shiftDays(today, -loadDays), shiftDays([...shown].sort()[0], -AHEAD_READ_DAYS)].sort()[0];
  // A week swiped back to past them (ACT-46) is read with the quarter it is in, so each swipe isn't a read of its own.
  const stripFrom = strip ? weekBack(today, back + WEEKS_AHEAD)[0] : earliest;
  const rangeFrom = stripFrom < earliest ? shiftDays(today, -STRIP_READ_DAYS * Math.ceil(daysBetween(stripFrom, today) / STRIP_READ_DAYS)) : earliest;
  const rangeTo = [today, ...shown].sort().reverse()[0];
  // A revision session changed on this phone shows at once, before the server has its items (SYNC-9).
  const { lay, asking, answered } = useWaitingSessions();
  const userId = user?.id;
  const load = useCallback(() => {
    const owner = getAuth().currentUser?.uid;
    const ask = owner ? askActivity(owner) : null;
    const asked = asking();
    return firestoreService
      // Shown only (SYNC-11): the queries stay listened to.
      .getActivityItemsBetween(rangeFrom, rangeTo, undefined, true, undefined, true)
      .then((got) => {
        // As useActivitySources: the answer is the account's that asked, whoever is signed in when it comes.
        if (owner !== getAuth().currentUser?.uid) return;
        answered(asked);
        const copy = { from: rangeFrom, to: rangeTo, data: got };
        // Read here: React can run the update below after keepItems, when what is kept is this answer.
        const keptBefore = activityKept(userId);
        // The same answer keeps the copy on screen: nothing is drawn or built again (TAB-6).
        setLoaded((had) => {
          if (had) return keepSame(had, copy);
          // The first answer of a launch, with the phone's kept copy on screen (ACT-36): the same items leave the
          // screen drawing from that copy, so the tab is not built a second time for nothing.
          const onScreen = keptItemsFrom(keptBefore, rangeFrom);
          return onScreen && sameData(onScreen, keptItemsFrom({ items: copy }, rangeFrom)) ? had : copy;
        });
        setFailed(false);
        if (ask) keepItems(ask, copy);
      })
      .catch((err) => {
        setFailed(true);
        logger.warn('Could not load the Activity items for the calendar', err);
      });
  }, [rangeFrom, rangeTo, asking, answered, userId]);
  // Until the server's answer is in, the items the phone kept from the last read (ACT-36): no outlines.
  const kept = useActivityKept(user?.id);
  // One copy for what the days say and for whether they are read (calendarWaiting): one that reaches back over the whole
  // range, or, while the weeks before are read, to the days on screen (ACT-46). Chosen apart, a week of the kept copy counted
  // as read and was drawn from nothing: "0 of 7 days revised" (Dec 30 2026).
  const reaching = copyReaching([loaded, kept?.items], [rangeFrom, strip ? weekBack(today, back)[0] : shown[0]]);
  const calendarWaiting = reaching == null;
  const drawnFrom = reaching ?? loaded;
  // The server's answer after the kept copy is another object with, most days, the same items: what is built from them
  // (the calendar, the day, every section) stays as it is (TAB-6). Until Dec 19 2026 the first visit after each launch
  // built the whole tab twice, the second time for nothing (one build is 750 ms in a single render on CI's Android emulator).
  const shownData = useKeptSame(
    useMemo(() => {
      if (!drawnFrom) return null;
      const data = drawnFrom === loaded ? drawnFrom.data : (keptItemsFrom({ items: drawnFrom }, rangeFrom) ?? drawnFrom.data);
      return lay(data, rangeFrom, rangeTo);
    }, [drawnFrom, loaded, rangeFrom, rangeTo, lay]),
  );
  // The sections draw only from items that reach back over all they count, read now or kept; until there are some they say
  // nothing, never a zero (ACT-36; Consistency read "0 of 1 day" at every tap until the server answered, Nov 29 2026).
  const sectionsFrom = shiftDays(today, -loadDays);
  const baseFrom = sectionsFrom;
  const items = useKeptSame(
    useMemo(() => {
      const drawn = itemsToDraw([loaded, kept?.items], [sectionsFrom, baseFrom]);
      return drawn ? { ...drawn, data: lay(drawn.data, drawn.from, rangeTo) } : drawn;
    }, [loaded, kept, sectionsFrom, baseFrom, rangeTo, lay]),
  );
  // Also when the outbox sends a change: a session saved before the screen opened shows once the server
  // has it, without leaving the screen (ACT-27).
  useActivityReload(load, undefined, true);
  useEffect(() => {
    load();
  }, [load]);
  // Something is still missing (everything, or Consistency's year) and the read failed, no connection: again once there is
  // one, and while there is, until it answers (the first read after a connection comes back can still fail).
  const waiting = items == null;
  const missing = waiting || items.from > sectionsFrom;
  // With no connection a read can hang instead of failing (Android's airplane mode): the app's own word counts too.
  const why = failed || offline ? ('offline' as const) : ('reading' as const);
  useEffect(() => {
    if (!missing || !failed) return;
    let connected = false;
    const off = NetInfo.addEventListener((s) => {
      connected = s.isConnected === true && s.isInternetReachable !== false;
      if (connected) load();
    });
    const again = setInterval(() => {
      if (connected) load();
    }, RETRY_MS);
    return () => {
      off();
      clearInterval(again);
    };
  }, [missing, failed, load]);

  // The recordings on this phone, by day and kind (the picked day's mic and count, mock d3).
  const [recordings, setRecordings] = useState<Map<string, RecordingCounts>>(new Map());
  useEffect(() => {
    const read = () => {
      // Old takes' audio out of the recordings first (RMEM-6): once a launch; marking them reads again.
      sortTakeAudio()
        .then(() => listRecordings())
        .then((all) => {
          const out = new Map<string, RecordingCounts>();
          for (const r of all) {
            const c = out.get(r.day) ?? { revision: 0, reading: 0 };
            if (r.kind === 'revision') c.revision += 1;
            else if (r.kind === 'reading') c.reading += 1;
            out.set(r.day, c);
          }
          setRecordings(out);
        })
        .catch((err) => logger.warn('Could not list the recordings for the calendar', err));
    };
    read();
    return onRecordingsChanged(read);
  }, []);

  // Recite's takes by day (Revisely Dev): the picked day's Recited row (RMEM-5), its passages once the words are in.
  const memory = useMemoryRecords(user?.id, reciteLiveForAccount(user));
  const takeWords = useQuranWordsWhen(memory.length > 0);
  const { recited, spotTests } = useMemo(() => {
    const out = new Map<string, RecitedDay>();
    const tests = new Map<string, SpotTestsDay>();
    for (const r of memory) {
      if (r.kind !== 'take' || r.deleted) continue;
      // A spot test is its own kind of entry (ACT-34), not one of the day's Recited takes.
      const test = journalDesignEnabled() ? r.spotTest : undefined;
      const d: { pages: number[] } = test ? (tests.get(r.day) ?? { tests: 0, stopped: 0, pages: [] }) : (out.get(r.day) ?? { takes: 0, pages: [] });
      if (takeWords) {
        for (let p = takeWords.pageOf(r.from); p <= takeWords.pageOf(r.to); p++) if (!d.pages.includes(p)) d.pages.push(p);
      }
      if (test) {
        const day = d as SpotTestsDay;
        day.tests += 1;
        if (!test.finished) day.stopped += 1;
        tests.set(r.day, day);
      } else {
        const day = d as RecitedDay;
        day.takes += 1;
        // Its stretch and its minutes, for the day's time (ACT-64).
        day.stretches = [...(day.stretches ?? []), { id: r.id, from: r.createdAt, to: r.createdAt + r.secs * 1000, minutes: takeMinutes(r.secs) }];
        day.minutes = (day.minutes ?? 0) + takeMinutes(r.secs);
        out.set(r.day, day);
      }
    }
    return { recited: out, spotTests: tests };
  }, [memory, takeWords]);

  // Swipe between weeks or months (a horizontal drag on the calendar).
  const stepRef = useRef<(delta: number) => void>(() => undefined);
  stepRef.current = (delta: number) => (span === 'week' ? setWeek(shiftWeek(week, delta)) : setMonth(shiftMonth(month, delta)));
  // Activity is a tab (TAB-2): the tab pager takes sideways swipes anywhere on the screen, so the swipe is on the days
  // alone, and the pager waits for it to fail (a vertical scroll, a tap) before it can start (`blocksExternalGesture`).
  const pager = usePagerGesture();
  const gridSwipe = useMemo(() => {
    const pan = Gesture.Pan()
      .runOnJS(true)
      .activeOffsetX([-10, 10])
      .failOffsetY([-10, 10])
      .onEnd((e) => {
        if (e.translationX < -50) stepRef.current(1);
        else if (e.translationX > 50) stepRef.current(-1);
      })
      .withTestId('calendar-grid-swipe');
    return pager ? pan.blocksExternalGesture(pager) : pan;
  }, [pager]);

  // Insights' twelve months of memorization (the calendar's window is 90 days).
  const [loadedYear, setYearOfMemorizing] = useState<{ list: YearItem[]; sessions: YearSession[] | null } | null>(null);
  const keptOne = useMemo(() => (kept?.year ? keptYear(user?.id) : null), [kept?.year, user?.id]);
  // In Revisely Dev with the changes still waiting on this phone laid over them (MEM-14, MEM-18), and the memorizing sessions (MEM-19).
  const yearOfMemorizing = useItemsOver(loadedYear?.list ?? keptOne?.list ?? NO_YEAR, user?.id);
  const leftOff = useMemo(() => {
    if (!memorizingEnabled()) return null;
    const memorized = new Set(memorizedAyahs(pages));
    const at = leftOffAyah(pages, memorized, { items: yearOfMemorizing, dayOf: (iso) => getRevisionDayForUser(user, new Date(iso)) });
    // With a surah chosen, Pick up goes on in it (SEAL-9).
    return surahSetsEnabled() ? activeAyah(readActive(user?.activeSurah), memorized, at) : at;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages, yearOfMemorizing, user?.fajrBoundaryEnabled, user?.activeSurah]);
  const yearOfSessions = useSessionsOver(loadedYear?.sessions ?? keptOne?.sessions ?? NO_SESSIONS, user?.id);
  // What each day's takes add to its time (ACT-64), with Count my time off: those not made in its revision (a row of it, in its minutes
  // already), less what of them a timer counted already (the revision's, a timed reading's, a timed memorizing's). With it on, a take is in
  // the time counted, and the day's time adds none of them.
  const countsOff = counting(user) === 'off';
  const recitedTime = useMemo(() => {
    if (!countsOff) return recited;
    const elsewhere = [
      ...(shownData?.reads ?? []).flatMap((r) => (r.occurredAt != null && r.minutes ? [{ day: r.day, from: r.occurredAt, to: r.occurredAt + r.minutes * 60_000 }] : [])),
      ...yearOfSessions.flatMap((m) => ('timedSecs' in m && m.timedSecs > 0 ? [{ day: m.day, from: m.startedAt, to: m.endedAt }] : [])),
    ];
    const adds = takesAddByDay(new Map([...recited].map(([day, d]) => [day, d.stretches ?? []])), logs, elsewhere);
    return new Map([...recited].map(([day, d]) => [day, { ...d, adds: adds.get(day) ?? 0 }]));
  }, [countsOff, recited, logs, shownData, yearOfSessions]);
  // The goal with a break that a mark has ended already ended, and the streak (MEM-18): with a goal alone.
  const yearMarked = useMemo(() => markedDays(yearOfMemorizing), [yearOfMemorizing]);
  const yearWorked = useMemo(() => new Set(yearOfSessions.map((s) => s.day)), [yearOfSessions]);
  const streakOf = useMemorizingStreak({
    uid: user?.id,
    today,
    prefs: memorizing.prefs,
    marked: yearMarked,
    worked: yearWorked,
    from: loadedYear || keptOne ? (loadedYear ? shiftDays(today, -SESSION_DAYS) : keptOne!.from) : null,
    ready: !offline && getAuth().currentUser?.uid === user?.id,
  });
  // Today's memorizing ring on its card, as Home draws it (HOME-11): from the copy of today Home keeps, with what is waiting laid over it.
  const keptToday = useMemorizedKept(user?.id ?? null, today);
  const todayInner = useMemo(() => {
    const uid = user?.id;
    if (!memorizingEnabled() || !uid || !keptToday || !memorizing.prefs || memorizing.prefs.hidden) return null;
    const { items, sessions } = withChanges(keptToday, pendingEntries(uid), today, uid);
    return memorizingToday({ prefs: streakOf?.held ?? memorizing.prefs, items, sessions, streak: streakOf?.streak ?? null, leftOff, lastDay: null, today })?.ring ?? null;
    // A change that joins the outbox changes the year's items too.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keptToday, memorizing.prefs, streakOf, leftOff, today, user?.id, yearOfMemorizing]);
  const streakNow = useMemo(() => (streakOf?.streak ? { kept: streakOf.held, streak: streakOf.streak, onBreak: streakOf.held.pausedOn != null } : null), [streakOf]);
  // Older than the year, on Memorization's page, when its timeline gets there.
  const oldestHere = useMemo(() => [...yearOfMemorizing, ...yearOfSessions].reduce<string | null>((n, i) => (n == null || i.day < n ? i.day : n), null), [yearOfMemorizing, yearOfSessions]);
  const onTimeline = memorizingEnabled() && section === 'memorization';
  const earlier = useEarlierMemorizing(onTimeline ? user?.id : null, oldestHere ?? shiftDays(today, -SESSION_DAYS));
  const loadYear = useCallback(async () => {
    if (!insightsOn) return;
    await loadMemorizingYear(today)
      .then((year) => setYearOfMemorizing((had) => keepSame(had, year)))
      .catch((err) => logger.warn('Could not load the year of memorization for Insights', err));
  }, [insightsOn, today]);
  useActivityReload(loadYear, undefined, true);
  useEffect(() => {
    loadYear();
  }, [loadYear]);
  // The screen's pull to refresh reads the items again too (ACT-27): it read only the readings and notes.
  useEffect(() => {
    if (!refreshRef) return;
    refreshRef.current = () => Promise.all([load(), loadYear()]);
    return () => {
      refreshRef.current = null;
    };
  }, [refreshRef, load, loadYear]);

  const memorizedSet = useMemo(() => new Set(pages.filter((p) => p.status === 'memorized').map((p) => p.pageNumber)), [pages]);
  // Pages being learned (`in_progress`): a juz with some, and none memorized, gets the tile's dot.
  const learningSet = useMemo(() => new Set(pages.filter((p) => p.status === 'in_progress').map((p) => p.pageNumber)), [pages]);
  const ratingByPage = useMemo(() => new Map(pages.map((p) => [p.pageNumber, p.weaknessRating])), [pages]);
  // Each page's last revision on record, all time (what isn't covered says how long ago).
  const lastRevisedOn = useMemo(
    // A page's record is a timestamp ("2026-11-02T09:00:00.000Z"): its day is what counts.
    () => new Map(pages.filter((p) => p.lastRevisedDate).map((p) => [p.pageNumber, (p.lastRevisedDate as string).slice(0, 10)])),
    [pages],
  );
  // Consistency's figure (ACT-23): Overview at that month, with today (or nothing) picked. A gap from Gaps (ACT-28):
  // where it shows, marked (lib/activityCalendar periodForGap).
  const openCalendar = (m: string, gap?: Omit<CalendarGap, 'key'>) => {
    // A section's own page: the calendar is the tab's (ACT-35).
    if (section && onOpenCalendar) {
      onOpenCalendar(m, gap);
      return;
    }
    setView('calendar');
    onShowTop?.();
    if (gap) {
      const period = periodForGap(gap);
      setMonth(period.month);
      setWeek(period.week);
      setPicked(null);
      setGapMark({ ...gap, key: Date.now() });
      return;
    }
    setMonth(m);
    setWeek(weekStartOf(m === today.slice(0, 7) ? today : `${m}-01`));
    setPicked(null);
  };
  // Sent here by a section's page (ACT-35): the calendar at that month, the gap marked.
  const openCalendarRef = useRef(openCalendar);
  openCalendarRef.current = openCalendar;
  useEffect(() => {
    if (calendarAt) openCalendarRef.current(calendarAt.month, calendarAt.gap);
  }, [calendarAt]);
  // The account's first day: a range longer than the account counts from it ("50 of 56 days").
  const firstDay = useMemo(() => journalFirstDay(user, (items?.data ?? shownData)?.revisions.map((r) => ({ date: r.day })) ?? []), [user, items, shownData]);
  // The day each memorized page counts from when never revised: under 30 days, "not revised yet" (ACT-25).
  const coverageSinceByPage = useMemo(() => {
    const out = new Map<number, string>();
    for (const p of pages) {
      if (p.status !== 'memorized') continue;
      const since = coverageSince(p.dateMemorized, firstDay);
      if (since) out.set(p.pageNumber, since);
    }
    return out;
  }, [pages, firstDay]);
  const ratedWeak = useMemo(() => ratedWeakCounts(logs, today, rangeSpan(range, today, firstDay).window), [logs, today, range, firstDay]);
  // Gaps' full revision against the plan (ACT-28): only while Insights shows it.
  const gapsOn = gapsInsightsEnabled(user);
  const fullRevision = useMemo(() => {
    // The one tab's list and Coverage's page have the shelf's own reading of the plan.
    if (!gapsOn || !insightsOn || strip || section === 'coverage' || !user) return null;
    const plan = revisablePages(pages);
    const lastBy = new Map(plan.filter((p) => p.lastRevisedDate).map((p) => [p.pageNumber, lastRevisedDay(user, p.lastRevisedDate as string)]));
    return pushBack({ user, memorized: plan, today, lastRevised: (p) => lastBy.get(p) ?? null, since: (p) => coverageSinceByPage.get(p) ?? null });
  }, [gapsOn, insightsOn, strip, section, user, pages, today, coverageSinceByPage]);
  // The shelf (ACT-60), Coverage's row and its own page: from the account's pages and its plan alone, so it waits for no items.
  const shelfOn = strip || section === 'coverage' || section === 'pace';
  const shelf = useMemo(() => (shelfOn && user ? shelfData(user, pages, logs, today) : null), [shelfOn, user, pages, logs, today]);

  const revised: Revised[] = useMemo(() => (shownData?.revisions ?? []).map((r) => ({ day: r.day, countsFor: r.countsFor, pages: r.pages, assigned: r.assigned, minutes: r.minutes, timedPages: r.timedPages })), [shownData]);
  const memorized: Memorized[] = useMemo(() => (shownData?.memorized ?? []).map((m) => ({ day: m.day, pages: m.pages, verses: m.verses })), [shownData]);
  // Days worked on with nothing marked (MEM-19, Revisely Dev), for the calendar, the week and the day's card.
  const worked = useMemo(
    () => (yearOfSessions.length > 0 ? workedDays(yearOfSessions, new Set([...memorized, ...yearOfMemorizing].filter((m) => m.pages.length > 0).map((m) => m.day))) : undefined),
    [yearOfSessions, memorized, yearOfMemorizing],
  );
  const read: Read[] = useMemo(() => (shownData?.reads ?? []).map((r) => ({ day: r.day, pages: r.pages, minutes: r.minutes })), [shownData]);
  // A day no session of its own holds, with pages revised ahead for it (AHEAD-2): its plan as the streak reads it, so a day
  // done ahead whole reads as done. None after today. And how long a page revised ahead stays done (AHEAD-4).
  const revisable = useMemo(() => revisablePages(pages), [pages]);
  const planOf = useCallback((day: string): readonly number[] => (user && day <= today ? planDuePages(user, day, revisable) : []), [user, today, revisable]);
  const aheadWindow = user ? creditWindow(user, revisable.length) : 0;
  // A day's pages added from earlier days (CARRY-2, CARRY-3): its figure counts them as Home's ring does, "1 of 10", not its own
  // plan alone, "0 of 1" beside the page caught up (ACT-32; Majd's Dev, Dec 15 2026). Today's from the carry-over; an earlier
  // day's as its session kept them, so it reads the same the next day.
  const carriedOn = useCallback(
    (day: string): readonly number[] => {
      if (!user) return [];
      const carried = day === today ? [...carriedPagesFor(user, day)] : [];
      return carried.length > 0 ? carried : (logs.find((l) => l.date === day)?.carriedPages ?? []);
    },
    [user, today, logs],
  );
  // Each day's memorizing minutes for its card (ACT-64): Memorized's and Worked on's, each moment once (Revisely Dev).
  const memorizingMinutes = useMemo(
    () => (memorizingEnabled() ? memorizingByDay(yearOfMemorizing, yearOfSessions, read) : undefined),
    [yearOfMemorizing, yearOfSessions, read],
  );

  // The day Gaps and Consistency count from: the first revision (ACT-31).
  const itemsFrom = items?.from ?? rangeFrom;
  const counted = useMemo(
    () => countedFrom({ revised: items?.data.revisions ?? [], read: items?.data.reads ?? [], itemsFrom, today, firstDay, logs, logsRead: SESSIONS_READ, lastRevisedOn }),
    [items, itemsFrom, today, firstDay, logs, lastRevisedOn],
  );

  // How long things take (ACT-49): from the items, with the sessions this phone holds laid over them, and the year of memorizing.
  const timeSources = useMemo(
    () => ({ revised: withSessions(items?.data.revisions ?? [], logs), read: items?.data.reads ?? [], memorized: yearOfMemorizing, sessions: yearOfSessions }),
    [items, logs, yearOfMemorizing, yearOfSessions],
  );
  const timeCounted = counting(user) !== 'off';
  // Pace (ACT-63), its row on the one tab and its page: the same minutes, and all they have by their plan. Revisely Dev's alone: the store
  // app's Pace is as it was, whatever else of the one tab it has (SET-9).
  const pace = useMemo(
    () =>
      paceDev
        ? {
            sources: timeSources,
            today,
            from: counted.revised ?? firstDay,
            memorized: shelf?.input.memorized ?? [],
            // A page two surahs share is a surah's only by its own memorized ayahs there (MEM-24).
            partial: shelf?.input.partial,
            plan: shelf && shelf.perDay > 0 && (shelf.input.comesRound?.size ?? 0) > 0 ? { pages: shelf.input.comesRound!.size, perDay: shelf.perDay } : null,
            counted: timeCounted,
            uid: user?.id ?? null,
          }
        : undefined,
    [paceDev, timeSources, today, counted.revised, firstDay, shelf, timeCounted, user?.id],
  );

  // What every section reads (ACT-22), for Insights, the one tab's rows and a section's page alike.
  // A session's minutes went into the pages it revised ahead or caught up too (Pace, AHEAD-2).
  const insightsRevised = useMemo(() => withCreditPages(items?.data.revisions ?? []), [items]);
  const insightsData = {
    today,
    memorized: memorizedSet,
    learning: learningSet,
    partial: partialPages,
    rating: (p: number) => ratingByPage.get(p),
    ratedWeak,
    revised: insightsRevised,
    read: items?.data.reads ?? [],
    // Until they are in, the sections say nothing (ACT-36).
    waiting: waiting ? why : null,
    memorizationsWaiting: loadedYear == null && kept?.year == null,
    cyclesWaiting: !waiting && missing ? why : null,
    memorizations: yearOfMemorizing,
    memorizingSessions: yearOfSessions,
    memorizingStreak: streakNow,
    memorizingEarlier: onTimeline ? earlier : undefined,
    capacity: user?.dailyPageCapacity ?? 20,
    revo,
    smartTracking: smartTrackingOn(user),
    range,
    firstDay,
    lastRevisedOn,
    coverageSince: coverageSinceByPage,
    firstTomorrow,
    // Gaps waits for the items: drawn from none, it fell back on the pages' last revisions and read "Today you
    // revised" over a strip of "revised on 0 days" while they loaded (ACT-28).
    gaps: gapsOn && !waiting,
    pushBack: fullRevision,
    shelf,
    pace,
    counted: timeCounted,
    itemsFrom,
    revisedFrom: counted.revised,
    activeFrom: counted.active,
    recitation,
    // Each juz's memorized share, by the page (MEM-2), for Memorization's juz dots (MEM-10).
    memorizedJuz,
    memorizedShare,
    leftOff,
    ...(memorizing.on ? { memorizingGoal: { offered: true, set: memorizing.prefs != null } } : {}),
    // The sessions' ratings: Weak spots' page reads them week by week (ACT-39).
    logs,
  };
  const insightsActions = {
    onOpenDay,
    onOpenCalendar: openCalendar,
    onReviseTomorrow,
    onPlanIt,
    onAddToPlan,
    onOpenPage,
    onOpenAyahs,
    onSeeAllPages,
    onOpenLastRevised,
    onTurnOnSmartTracking,
    onEditMemorized,
    onSetGoal,
    onPickUp,
    onStartToday,
    finding,
    onFound,
  };
  // Recitation only for an account that recites, Gaps where it is open (on the one tab it is in Coverage's page, ACT-60); Weak
  // spots with Smart Tracking off is its invite.
  // Edit sections offers only what the tab can have: no Gaps and no Consistency on the one tab (ACT-60, ACT-71).
  const sectionsHas = (id: InsightsSection) =>
    id === 'recitation' ? recitation != null && onOpenAyahs != null : id === 'gaps' ? gapsOn && !oneTab : id === 'consistency' ? !oneTab : true;
  // The one tab's panel (ACT-45, ACT-46): the week, and the picked day's card under it. The weeks go back to the account's first.
  const firstOnRecord = useMemo(
    () => journalFirstDay(user, [...logs.map((l) => ({ date: l.date })), ...[...revised, ...memorized, ...read].map((i) => ({ date: i.day }))]),
    [user, logs, revised, memorized, read],
  );
  const most = firstOnRecord ? weeksBack(firstOnRecord, today) : MOST_WEEKS;
  const shownBack = Math.min(back, most);
  const pickedInWeek = picked != null && weeksBack(picked, today) === shownBack && picked <= weekBack(today, 0)[6];
  const dayShown = pickedInWeek ? picked : landedDay(picked ?? today, today, shownBack);
  const landOn = (next: number) => {
    setPicked(landedDay(dayShown, today, next));
    setBack(next);
  };
  // Today, before anything is revised: how many pages it has and where to start, as Home counts it (lib/todaySnapshot).
  const revisedToday = revised.some((r) => r.day === today && r.pages.length > 0);
  const startToday = useMemo(() => {
    if (!strip || !user || revisedToday) return null;
    const [y, m, d] = today.split('-').map(Number);
    const assignment = generateDailyAssignment(pages, getQuranData(), user, new Date(y, m - 1, d)).pages;
    const progress = dayProgress({ user, pages, logs, day: today, assignment, history: null });
    if (progress.pages.length === 0 || progress.status !== 'not_started' || progress.done.size > 0) return null;
    return { total: progress.pages.length, lines: startNames(progress.pages[0], partlyMemorizedAyahs(pages)) };
  }, [strip, user, revisedToday, today, pages, logs]);
  const panel = (
    <RNView testID="activity-calendar">
      <WeekPanel
        today={today}
        day={dayShown}
        back={shownBack}
        most={most}
        onBack={landOn}
        onToday={() => {
          setPicked(null);
          setBack(0);
        }}
        onPick={setPicked}
        onOpen={onOpenDay}
        onMonth={onOpenMonth}
        data={{ revised, memorized, read, noteDays, worked, memorizing: memorizingMinutes, waiting: calendarWaiting, planOf, aheadWindow, carriedOn }}
        countedFrom={counted.revised ?? firstDay}
        start={startToday}
        // With Your surahs the memorize card's bar carries memorizing (HOME-11): no ring of its own.
        todayInner={surahSetsEnabled() ? null : todayInner}
        recited={recitedTime}
        spotTests={spotTests}
      />
    </RNView>
  );
  // 'month': the one tab's month page; 'two': Overview as before.
  const calendar = (mode: 'month' | 'two') => (
    <RNView testID="activity-calendar">
      <CalendarMonth
        gridSwipe={gridSwipe}
        month={month}
        week={week}
        span={span}
        onSpan={setSpan}
        onToday={showsToday(span, { month, week }, today) ? undefined : toToday}
        today={today}
        picked={picked}
        data={{ revised, memorized, read, noteDays, worked, memorizing: memorizingMinutes, waiting: calendarWaiting, planOf, aheadWindow, carriedOn }}
        partial={partialPages}
        onStep={(delta) => stepRef.current(delta)}
        onPick={setPicked}
        onOpen={onOpenDay}
        noteOf={noteOf}
        onAddNote={onAddNote}
        gap={gapMark}
        recordings={recordings}
        recited={recitedTime}
        spotTests={spotTests}
        // The one tab: the calendar, its key and totals and the day are its basics (Majd, Nov 25 2026), always shown; the day
        // shows no note there (ACT-35).
        sections={mode === 'two' ? sections.overview : DEFAULT_SECTIONS.overview}
        showNote={mode === 'two'}
      />
    </RNView>
  );

  // The one tab's month page (ACT-35): the full calendar, the picked day in C2's form.
  if (monthPage) return <RNView testID="activity-blocks-views">{calendar('month')}</RNView>;

  // A section's own page (ACT-35): that section alone, in full.
  if (section) {
    return (
      <RNView testID="activity-blocks-views">
        <InsightsView data={insightsData} {...insightsActions} sections={{ order: [section], hidden: [] }} alone />
      </RNView>
    );
  }

  // One Activity tab (ACT-35, version A): the calendar and the picked day, then "Your revision" with the range, the sections
  // as quiet rows that open their own pages, and Edit sections last.
  if (oneTab) {
    return (
      <RNView testID="activity-blocks-views">
        {panel}
        <RNView style={styles.listHead} testID="activity-sections-list">
          <RNView style={styles.listTitleRow}>
            {/* The Ramadan theme (THEME-5): the site's eight-point star before the list's name. */}
            {ramadanDecor ? (
              <RNView accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="ramadan-star">
                <Star8 size={10} color={ramadanV2(isDark, palette.accent).gold} />
              </RNView>
            ) : null}
            <ChromeText style={[styles.listTitle, { color: palette.text }]} numberOfLines={1} accessibilityRole="header">
              {t('activity.oneTab.yourRevision')}
            </ChromeText>
          </RNView>
          <InsightsRangeChip firstDay={firstDay} />
        </RNView>
        {/* The Ramadan row first (THEME-6): before the month, during it, on Eid. */}
        {ramadanMonth && onOpenRamadan ? <RamadanRow month={ramadanMonth} onPress={onOpenRamadan} /> : null}
        <InsightsView
          data={insightsData}
          {...insightsActions}
          mode="rows"
          onOpenSection={onOpenSection}
          sections={sections.insights}
          onEditSections={editable ? () => setEditing('insights') : undefined}
        />
        {editable ? (
          <>
            <Tap onPress={() => setEditing('insights')} accessibilityRole="button" style={styles.editRow} testID="activity-edit-sections">
              <Ionicons name="options-outline" size={17} color={palette.secondary} />
              <ChromeText style={[styles.editText, { color: palette.secondary }]} numberOfLines={1}>{t('activity.insights.editSections')}</ChromeText>
            </Tap>
            <SectionsSheet
              tab="insights"
              visible={editing === 'insights'}
              onClose={() => setEditing(null)}
              layout={sections.insights}
              has={sectionsHas}
              notes={smartTrackingOn(user) ? {} : { weak: t('activity.blocks.smartTrackingOff') }}
            />
          </>
        ) : null}
      </RNView>
    );
  }

  return (
    <RNView testID="activity-blocks-views">
      <RNView style={styles.switch}>
        <PillTabs
          options={[
            { value: 'calendar', label: calendarScreenLabel() },
            { value: 'insights', label: t('activity.blocks.insights') },
          ]}
          value={view}
          onChange={(v) => {
            setGapMark(null);
            setView(v);
          }}
          testID="activity-views"
          tone="ink"
          hug
        />
        <RNView style={styles.ends}>
          {/* Insights' range (ACT-22; mock i1): at the end of the tabs row, on Insights only. */}
          {view === 'insights' ? <InsightsRangeChip firstDay={firstDay} /> : null}
          {/* Edit sections (ACT-29): what the tab on show shows, and in what order. */}
          {editable ? (
            <IconButton icon="options-outline" label={t('activity.insights.editSections')} onPress={() => setEditing(view)} size={22} testID="activity-edit-sections" />
          ) : null}
        </RNView>
      </RNView>
      {view === 'calendar' ? (
        calendar('two')
      ) : (
        <InsightsView
          data={insightsData}
          {...insightsActions}
          sections={sections.insights}
          onEditSections={editable ? () => setEditing('insights') : undefined}
        />
      )}
      {editable ? (
        <>
          <SectionsSheet tab="overview" visible={editing === 'calendar'} onClose={() => setEditing(null)} layout={sections.overview} />
          <SectionsSheet
            tab="insights"
            visible={editing === 'insights'}
            onClose={() => setEditing(null)}
            layout={sections.insights}
            has={sectionsHas}
            notes={smartTrackingOn(user) ? {} : { weak: t('activity.blocks.smartTrackingOff') }}
          />
        </>
      ) : null}
    </RNView>
  );
}

const styles = StyleSheet.create({
  // The sections' list under the panel (ACT-35, ACT-45): its title and the range chip, set apart by space alone.
  listHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: 36,
    paddingBottom: 4,
    paddingHorizontal: layoutV2.gutter,
  },
  listTitle: { fontSize: 16, lineHeight: 21, fontWeight: '700', flexShrink: 1 },
  listTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  editRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, marginTop: 4 },
  editText: { fontSize: 14, lineHeight: 18, fontWeight: '600' },
  // The range chip wraps under the tabs when the row can't hold all three (large text, an SE).
  switch: { paddingHorizontal: layoutV2.gutter, paddingTop: layoutV2.rowPad, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 8, rowGap: 8 },
  // The range chip and Edit sections, together at the end of the row.
  ends: { flexDirection: 'row', alignItems: 'center', gap: 14, marginLeft: 'auto' },
});
