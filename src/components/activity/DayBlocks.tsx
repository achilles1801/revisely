// Activity's day as blocks (C2, Activity spec sections 1–2): the Revised block from
// the day's revision items (one per day, with the credit to later days apart), and
// the Memorized block from its memorization items. Notes that still live in the
// daily log (revision and memorization kinds) appear under their block instead of
// as a parallel row. Shown with the Activity blocks (lib/activityBlocks: every account since Nov 2026).

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Text } from '../v2/Text';
import { useApp } from '../../context/AppContext';
import { useTheme } from '../../context/ThemeContext';
import * as firestoreService from '../../services/firestoreService';
import { buildDayView, type DayView, type RevisedBlock } from '../../lib/activityDayView';
import { stripCells, strengthCounts, stripSummary } from '../../lib/activityDayParts';
import { getFajrTimeFor } from '../../lib/fajrBoundary';
import { PageStrip, StrengthCounts, StripSummary, WindowFooter } from './DayParts';
import { DayBlock, ItemLine, PageChip } from './DayBlockFrame';
import { BlockMark, RevisedMark, WorkedMark } from './BlockMark';
import { creditLine, dayTitle, formatMinutesLong, windowFooter } from '../../lib/activityFormat';
import { useGoalOffer } from '../memorizing/useGoalOffer';
import { SessionRow, sessionTime } from '../memorizing/SessionRow';
import { isMarked, type MemorizingSession } from '../../lib/memorizing/session';
import { dropSession } from '../../lib/memorizing/sessionStore';
import { describePassage, fewSurahs, pageNameOfAyah, type PartialPages } from '../../lib/passages';
import { RecordingsList } from '../recordings/RecordingsList';
import { RecitedMark, TakeDayRow, TakePassageRow, dayTakeLine, useQuranWordsWhen, type TakeMenuAction } from '../reciteMemory/TakeRows';
import { groupByPassage, groupKey } from '../../lib/reciteMemory/recitedGroups';
import { useRecitedByPassage } from '../../lib/reciteCheck/settings';
import { ActionSheet } from '../v2/ActionSheet';
import { passageOf } from '../reciteLive/TakeSummarySheet';
import { RecitedSheet } from '../reciteMemory/RecitedSheet';
import { journalDesignEnabled } from '../../lib/release/journalDesign';
import { spotTestsTail } from '../../lib/spotTests';
import { deleteTake } from '../../lib/reciteMemory/apart';
import { useTakeRecordings } from '../../lib/reciteMemory/takeAudio';
import { takeAttachment } from '../../lib/revo/recitation';
import { openRevo } from '../../lib/revo/open';
import { useRevoPresent } from '../../lib/revo/presence';
import { useMemoryRecords } from '../../lib/reciteMemory/store';
import { clearedBy } from '../../lib/reciteMemory/memory';
import type { TakeRecord } from '../../lib/reciteMemory/record';
import { reciteLiveForAccount } from '../../lib/reciteLive/availability';
import { listRecordings, type RecordingMeta } from '../../lib/recordings';
import { sortTakeAudio } from '../../lib/reciteMemory/apart';
import { describeSurahRuns, describeSurahs, pageRuns } from '../../lib/pageRanges';
import { logger } from '../../lib/logger';
import { parseTag, tagFor } from '../../lib/noteTags';
import type { JournalNote, ReadingSession, RevisionLog } from '../../types';
import type { TimedSitting } from '../../types/firestore';
import { TimedSittingSheet } from './TimedSittingSheet';
import { CHROME_SCALE } from '../v2/NameValue';
import { Tap } from '../v2/Tap';
import { ContextMenu, type ContextMenuAction } from '../v2/ContextMenu';
import { copyText } from '../../lib/clipboard';
type SheetAction = ContextMenuAction;
import { typeV2 } from '../../theme/v2';
import { useActivityReload } from './useActivityReload';
import { keepSame } from '../../lib/sameData';
import { joinedSince, keepTaken, overlayDayItems, type DayItems } from '../../lib/offline/dayItems';
import { onApplied } from '../../lib/offline/sync';
import type { OutboxEntry } from '../../lib/offline/ops';
import { pendingEntries } from '../../lib/offline/outbox';
import { currentAccount, queueChange } from '../../lib/offline/queue';
import { sittingToRevise } from '../../lib/activityAdd';
import { carriedPagesFor, planDuePages } from '../../lib/carryOver';
import { creditIndex, creditWindow } from '../../lib/aheadCredit';
import { manualRevisionItem } from '../../lib/manualRevision';
import { sittingToReviseText } from '../../lib/sitting';
import { previousIsoDay } from '../../lib/streak';
import { REVISED_ICON } from './BlockMark';
import { isManualRevisionId } from '../../lib/manualRevision';
import { describeAyahs } from '../../lib/passages';
import { ayahOf, ayahsOnPage, pageOfAyah, sortedAyahs, suraOf } from '../../lib/ayahKeys';
import { amountWords } from '../../lib/memorizing/goal';
import { memorizedLineEnabled } from '../../lib/release/memorizedLine';
import { ayahsOfItem, memorizedAyahsOnPage, memorizedPageShare, partlyMemorizedAyahs, revisablePages } from '../../lib/memorizedAyahs';
import { customPlanAfterUnmemorizing } from '../../lib/memorizationChanges';
import { scheduledDaysFrom } from '../../lib/algorithm';
import { allFirstTomorrow, firstTomorrowPages } from '../../lib/weakSpotActions';
import { JOURNAL_KIND_LABELS, formatEntryTime, shiftDay } from '../../lib/journal';
import { AddMemorizedSheet, type SittingToAdd } from './AddMemorizedSheet';
import type { MemorizedEntry } from './EditMemorizedSheet';
import { JuzSheet } from './JuzSheet';
import { smartTrackingOn } from '../../lib/smartTracking';
import { juzOfPages } from '../../lib/juzSheet';
import { PillButton } from '../v2/PillButton';
import type { UserPage } from '../../types';
import { between, formatDate, formatTime, t, formatNumber } from '../../i18n';
import { chevron, wordsStart } from '../../i18n/direction';
import { duringTimer, restOfRevision } from '../../lib/time/revisedRows';
import { entryRest, memorizedTotal, pagesOn, underMemorized } from '../../lib/time/memorizedRows';
import { takeMinutes } from '../../lib/time/minutes';
import { TAKE } from '../../lib/time/revising';

const EMPTY_DAY: DayItems = { revisions: [], memorized: [], reads: [], doneAhead: [] };

/** The day's blocks, by the names Overview's preview rows use for them. */
export type DayBlockKind = 'revised' | 'memorized' | 'read' | 'notes' | 'recited';

/** Takes a day lists in its Recited block; past this, the newest TAKES_SHOWN − 1 and "All N takes" (the Recited sheet). */
export const TAKES_SHOWN = 5;

/** Whether the Activity blocks show (every account since the November 2026 release): lib/activityBlocks. */
export { activityBlocksEnabled } from '../../lib/activityBlocks';

interface Props {
  day: string;
  /** Today's revision day: a past day's Revised says what was left. */
  today?: string;
  /** The day's log notes of each kind this block shows. */
  revisionNotes: JournalNote[];
  memorizationNotes: JournalNote[];
  /** The day's timed sessions (their edit flow), and the log notes (its own kind). */
  readings: ReadingSession[];
  notes: JournalNote[];
  onEditReading: (session: ReadingSession) => void;
  /** A note's menu (ACT-6): Edit opens the Note sheet filled in; Delete goes at once, with Undo. */
  onEditNote: (note: JournalNote) => void;
  /** A take's "Add a note": a new note, already shown under that take (its tag). */
  onAddTakeNote?: (tag: string) => void;
  onDeleteNote: (note: JournalNote) => void;
  /** The Notes header's menu, with two or more notes: every note of the day (confirmed first). */
  onDeleteAllNotes: () => void;
  /** The day's own revision session (its Revised block), if any: deleting it removes the session. */
  revisedLog: RevisionLog | null;
  onDeleteRevised: (log: RevisionLog) => void;
  /** A memorization item of the day: deleting it un-marks its pages (the screen does that). */
  onDeleteMemorized: (item: { id: string; day: string; pages: number[]; verses?: number[] }) => void;
  /** A memorization item's Edit (ACT-6): the screen opens the entry itself (MEM-15), or the memorized pages at its pages. */
  onEditMemorized?: (item: MemorizedEntry) => void;
  /** A page of the strip: the reader at it, over the day (ACT-20). */
  /** A page opened from the day; `highlight`: the ayahs marked on it that day (the Memorized entry's line, MEM-5, Revisely Dev). */
  onOpenPage?: (page: number, highlight?: { sura: number; ayah: number; last?: { sura: number; ayah: number } }) => void;
  /** With a memorizing goal: the memorizing page, for the juz sheet's Continue (MEM-16). */
  onMemorize?: (page: number) => void;
  /** Opened at a block (a row of Overview's picked day, ACT-18): where that block sits, once laid out. */
  focusBlock?: DayBlockKind;
  onFocusBlockLayout?: (y: number) => void;
  /** Opens a recording (Listen back). */
  onOpenRecording: (id: string) => void;
  /** A recitation take on its page with its marks (Recite's memory, Revisely Dev). */
  onShowTake?: (take: TakeRecord, page: number) => void;
  /** All activity's Recitations (the Recited sheet's All recitations). */
  onSeeAllTakes?: () => void;
  /** Deletes a timed session (the screen confirms first). */
  onDeleteReading: (session: ReadingSession) => void;
  /** Memorized today, on an automatic plan: put the pages first tomorrow (Insights' Plan it). */
  onReviseTomorrow?: (pages: number[]) => void;
  /** Opens the schedule editor. */
  onEditSchedule?: () => void;
  /** Memorized today, on a custom plan: put the pages on a day of it (tomorrow's day in the editor). */
  onAddToPlan?: (pages: number[]) => void;
  /**
   * An add that can be undone (MEM-3): the screen shows its toast, on the screen rather than at the
   * end of this list, where a long day hid it. Null takes it away.
   */
  onUndoOffer?: (offer: UndoOffer | null) => void;
}

/** "Al-Mulk, ayahs 1–20 marked memorized · Undo": the toast's words and what Undo does. */
export type UndoOffer = { text: string; undo: () => void; /** How long Undo shows (ms). */ duration?: number };

/**
 * "8:05 – 8:23 AM": from the start to the start plus the minutes, the AM/PM said once when both
 * share it ("11:50 AM – 12:10 PM" otherwise); the start alone when the minutes aren't known.
 */
export const timeRange = (start: number | null | undefined, minutes: number | null) => {
  if (start == null) return '';
  const fmt = (ms: number) => formatTime(new Date(ms));
  if (minutes == null || minutes <= 0) return fmt(start);
  const from = fmt(start);
  const to = fmt(start + minutes * 60_000);
  const period = /\s?([AP]M)$/i;
  const a = from.match(period);
  const b = to.match(period);
  return a && b && a[1] === b[1] ? `${from.replace(period, '')} – ${to}` : `${from} – ${to}`;
};

/** A timed sitting by what it held: "Al-Mulk, ayahs 1–26" (REC-2); "Timed in Read" with no pages. */
const sittingName = (pages: number[]) => (pages.length > 0 ? describePassage(pages) : t('activity.day.timedInRead'));

/** "1 page", "18 pages", in the app's language. */
const pagesWord = (n: number) => t('common.pages', { count: n });
/** The surahs the pages fall in ("Al-Mulk 1–12"), or nothing; revised pages two surahs share by what is memorized of them (MEM-24). */
const surahsOf = (pages: number[], partial?: PartialPages) => (pages.length > 0 ? describeSurahRuns(pageRuns(pages), partial) : null);
/** How long two stretches share (ms). */
/** The sub-line of a block: its parts joined with " · ". */
const subline = (parts: (string | null | undefined)[]) => {
  const text = parts.filter((p): p is string => !!p).join(between());
  return text || undefined;
};

/** Destructive actions confirm first, and name what goes (Activity spec section 3). */
function confirmDelete(title: string, message: string, onConfirm: () => void) {
  Alert.alert(title, message, [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('common.delete'), style: 'destructive', onPress: onConfirm },
  ]);
}


// The 60 days of the schedule from tomorrow, behind "In revision from Thursday" (a day's memorized pages, today). Worked
// out once for an account, its pages and the day, not on every render of the day (TAB-9): 45 to 100 ms each time on CI's
// Android emulator, and the day renders several times as it opens.
const AHEAD_DAYS = 60;
let aheadKept: { user: unknown; pages: unknown; from: number; days: number[][] } | null = null;
function scheduleAhead(user: Parameters<typeof scheduledDaysFrom>[0], pages: UserPage[], from: Date): number[][] {
  if (aheadKept && aheadKept.user === user && aheadKept.pages === pages && aheadKept.from === from.getTime()) return aheadKept.days;
  const days = scheduledDaysFrom(user, revisablePages(pages), from, AHEAD_DAYS);
  aheadKept = { user, pages, from: from.getTime(), days };
  return days;
}

export function DayBlocks({
  day,
  today = day,
  revisionNotes,
  memorizationNotes,
  readings,
  notes,
  onEditReading,
  onEditNote,
  onAddTakeNote,
  onDeleteNote,
  onDeleteAllNotes,
  revisedLog,
  onDeleteRevised,
  onDeleteMemorized,
  onEditMemorized,
  onOpenPage,
  onMemorize,
  focusBlock,
  onFocusBlockLayout,
  onOpenRecording,
  onShowTake,
  onSeeAllTakes,
  onDeleteReading,
  onReviseTomorrow,
  onEditSchedule,
  onAddToPlan,
  onUndoOffer,
}: Props) {
  const { pages, user, logs, updatePages, saveUser, refreshPageStates, sessionFor } = useApp();
  const userNow = useRef(user);
  userNow.current = user;
  // Undo runs seconds after the add: it reads the pages as they are then.
  const pagesNow = useRef(pages);
  pagesNow.current = pages;
  // A sitting's Add to memorized (MEM-1): the sheet, opened on its pages, and the add's Undo.
  const [sittingToAdd, setSittingToAdd] = useState<SittingToAdd | null>(null);
  // A timer of the revision being edited (ACT-64).
  const [editingTimer, setEditingTimer] = useState<TimedSitting | null>(null);
  // Mounted from the first Add on (so it can slide away after), never before: it loads the day's reads.
  const [sheetUsed, setSheetUsed] = useState(false);
  // A sitting's Add to revised while it saves (REC-3): one tap logs it once.
  const [revisingSitting, setRevisingSitting] = useState<string | null>(null);
  // The juz sheet (ACT-21), from the Revised block's header: mounted from its first opening on.
  const [juzShown, setJuzShown] = useState<number | null>(null);
  const [juzUsed, setJuzUsed] = useState(false);
  const { palette } = useTheme();
  // Strength only with Smart Tracking: without it no page is rated (ACT-19).
  const smartTracking = smartTrackingOn(user);
  // Opened at a block: its place is told once, the first time it is laid out.
  const focusTold = useRef(false);
  const layoutFor = (kind: DayBlockKind) =>
    kind === focusBlock && onFocusBlockLayout
      ? (e: { nativeEvent: { layout: { y: number } } }) => {
          if (focusTold.current) return;
          focusTold.current = true;
          onFocusBlockLayout(e.nativeEvent.layout.y);
        }
      : undefined;
  // A hold on a row opens its menu (C4): Edit and Copy, or Delete (which confirms first).
  const [menu, setMenu] = useState<{ title: string; text?: string; actions: SheetAction[] } | null>(null);
  // A block header holds a menu (Edit / Delete, confirmed where it deletes); VoiceOver offers the
  // same actions as custom actions. A note holds its own (Edit, Copy, Delete; ACT-6).
  const headerMenu = (title: string, actions: SheetAction[], text?: string) =>
    actions.length === 0
      ? {}
      : {
          onLongPress: () => setMenu({ title, text, actions }),
          a11yActions: actions.map((a) => ({ name: a.key, label: a.label })),
          onA11yAction: (name: string) => actions.find((a) => a.key === name)?.onPress(),
        };
  const [items, setItems] = useState<Awaited<ReturnType<typeof firestoreService.getActivityItemsForDay>> | null>(null);

  // The day's recordings hang off their block: revision ones under Revised, reading ones under Read.
  const [recs, setRecs] = useState<RecordingMeta[]>([]);
  // Stable: useActivityReload runs `load` in a focus effect keyed on it, so a new function
  // each render reloaded the day on every render, forever (ACT-9).
  // Loads can overlap (an add joins the outbox, then reaches the server a moment later): only the
  // newest one's answer is shown, or an older read from before the server had the add could land
  // last and hide it.
  const loads = useRef(0);
  // The server's last answer for this day, under the changes still waiting, and those changes' ids.
  const served = useRef<{ day: string; items: DayItems } | null>(null);
  const waiting = useRef<Set<string>>(new Set());
  // Changes to this day the server has taken while it shows: laid over every answer, so a read that
  // comes back without one never hides it (lib/offline/dayItems keepTaken).
  const taken = useRef<{ day: string; entries: OutboxEntry[] }>({ day, entries: [] });
  useEffect(() => {
    taken.current = { day, entries: [] };
    return onApplied((uid, entry) => {
      if (uid === currentAccount()) keepTaken(taken.current.entries, entry, day);
    });
  }, [day]);
  const load = useCallback(() => {
    const n = ++loads.current;
    // What the server has, with the changes still waiting on this phone laid over it (ACT-13): an
    // add shows at once, offline too; a revision session as this phone holds it (SYNC-9).
    const uid = currentAccount();
    const pending = uid ? pendingEntries(uid) : [];
    const withPending = (items: DayItems) => {
      const now = currentAccount();
      const kept = taken.current.day === day ? taken.current.entries : [];
      return now ? overlayDayItems(items, [...kept, ...pendingEntries(now)], day, now, sessionFor) : items;
    };
    // At once, from the last answer, when a change has just joined: an add shows without waiting for
    // the read below. (One that left is in what's shown already.)
    const since = joinedSince(waiting.current, pending, day);
    waiting.current = since.ids;
    if (since.joined && served.current?.day === day) setItems(withPending(served.current.items));
    firestoreService
      // Shown only (SYNC-11): the queries stay listened to.
      .getActivityItemsForDay(day, undefined, true)
      .then((items) => {
        if (n !== loads.current) return;
        served.current = { day, items };
        // The same answer keeps the day as drawn (TAB-6).
        const shown = withPending(items);
        setItems((had) => keepSame(had, shown));
      })
      .catch((err) => {
        logger.warn('Could not load the day’s Activity items', err);
        if (n !== loads.current) return;
        // Offline and not in Firestore's memory: what is waiting here still shows.
        const shown = withPending(EMPTY_DAY);
        if (shown !== EMPTY_DAY) setItems(shown);
      });
    sortTakeAudio()
      .then(() => listRecordings())
      .then((all) => {
        const mine = all.filter((r) => r.day === day);
        setRecs((had) => keepSame(had, mine));
      })
      .catch((err) => logger.warn('Could not list the day’s recordings', err));
  }, [day, sessionFor]);
  // Recite's memory (Revisely Dev): the day's recitation takes have a block of their own, with their recordings.
  const memoryRecords = useMemoryRecords(user?.id, reciteLiveForAccount(user));
  const dayTakes = useMemo(
    () => memoryRecords.filter((r): r is TakeRecord => r.kind === 'take' && !r.deleted && r.day === day).sort((a, b) => a.createdAt - b.createdAt),
    [memoryRecords, day],
  );
  // A spot test is its own block (ACT-34), apart from the day's Recited takes.
  const spotTakes = useMemo(() => (journalDesignEnabled() ? dayTakes.filter((x) => x.spotTest) : []), [dayTakes]);
  // A take made in the revision is one of its rows (ACT-64, the session's `take:` rows); one made memorizing is its session's (MEM-19).
  // Recited has the rest (Majd, Dec 8 2026: "don't u think the way time spent revising total is kinda confusing?").
  const revisionTakes = useMemo(
    () => new Set((revisedLog?.timed ?? []).filter((x) => x.id.startsWith(TAKE)).map((x) => x.id.slice(TAKE.length))),
    [revisedLog],
  );
  const memorizingTakes = useMemo(() => new Set((items?.sessions ?? []).flatMap((x) => x.takes)), [items]);
  const recitedTakes = useMemo(
    () => dayTakes.filter((x) => !(spotTakes.length > 0 && x.spotTest) && !revisionTakes.has(x.id) && !memorizingTakes.has(x.id)),
    [dayTakes, spotTakes, revisionTakes, memorizingTakes],
  );
  const newestTakes = useMemo(() => [...recitedTakes].reverse(), [recitedTakes]);
  // Recited by passage (RMEM-10, Settings › Testing): a passage's takes are one row; else a take a row, as before.
  const byPassage = useRecitedByPassage();
  const recitedRows = useMemo(() => (byPassage ? groupByPassage(newestTakes) : newestTakes.map((x) => [x])), [byPassage, newestTakes]);
  const shownRows = recitedRows.length > TAKES_SHOWN ? recitedRows.slice(0, TAKES_SHOWN - 1) : recitedRows;
  const shownRecited = useMemo(() => shownRows.flat(), [shownRows]);
  // The passages opened to their takes, by their oldest take (a new take of it keeps it open).
  const [openPassages, setOpenPassages] = useState<ReadonlySet<string>>(() => new Set());
  const togglePassage = (key: string) =>
    setOpenPassages((open) => {
      const next = new Set(open);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  /** The takes the day lists, each with the notes shown under it (ACT-11). */
  const shownTakeIds = useMemo(() => new Set([...shownRecited, ...spotTakes].map((x) => x.id)), [shownRecited, spotTakes]);
  const takeRecordings = useMemo(() => new Set(dayTakes.map((t) => t.recordingId).filter((id): id is string => id != null)), [dayTakes]);
  const notTake = useCallback((r: RecordingMeta) => !takeRecordings.has(r.id), [takeRecordings]);
  const takeWords = useQuranWordsWhen(dayTakes.length > 0);
  // The day's takes in their own block (RMEM-5, RMEM-6), each a row of its own; a day with more than TAKES_SHOWN has
  // the rest in the Recited sheet. A day opened at its takes (the take summary's "In today's Recited") scrolls to them.
  const [recitedOpen, setRecitedOpen] = useState(false);
  // A take held in the block: its menu.
  const [heldTake, setHeldTake] = useState<TakeRecord | null>(null);
  const takeAudio = useTakeRecordings(dayTakes.length > 0);
  // A take's menu (RINS-3): Show on the page, and Ask Revo about this take while Revo is on (the take goes with
  // the question, as Revo's + attaches it).
  const revoOn = useRevoPresent();
  const showTake = (take: TakeRecord) => {
    if (!takeWords) return;
    setRecitedOpen(false);
    onShowTake?.(take, takeWords.pageOf(take.from));
  };
  const takeActions = (take: TakeRecord): TakeMenuAction[] => {
    if (!takeWords) return [];
    const out: TakeMenuAction[] = [{ key: 'show', label: t('activity.day.showOnPage'), onPress: () => showTake(take) }];
    if (revoOn) {
      out.push({
        key: 'ask-revo',
        label: t('activity.day.askRevoTake'),
        onPress: () => {
          setRecitedOpen(false);
          const attach = takeAttachment(memoryRecords, take, takeWords, today);
          openRevo(attach ? { attach } : {});
        },
      });
    }
    // A note shown under this take (ACT-11; Majd, Nov 25 2026: "notes: yes to all").
    if (onAddTakeNote) {
      out.push({ key: 'note', label: t('activity.day.addTakeNote'), onPress: () => onAddTakeNote(tagFor('take', take.id)) });
    }
    // A take is no recording (RMEM-6): it is deleted here, with its marks and its audio.
    if (user?.id) {
      const uid = user.id;
      out.push({
        key: 'delete',
        label: t('activity.day.deleteTake'),
        onPress: () =>
          Alert.alert(t('activity.day.deleteTakeTitle'), t('activity.day.deleteTakeBody'), [
            { text: t('common.cancel'), style: 'cancel' },
            {
              text: t('common.delete'),
              style: 'destructive',
              onPress: () => {
                deleteTake(uid, take).catch((err) => logger.warn('Could not delete the take', err));
              },
            },
          ]),
      });
    }
    return out;
  };
  const revRecs = recs.filter((r) => r.kind === 'revision');
  // The day's memorizing sessions (MEM-19), oldest first; none where nobody reads them. Their recordings are under them, not under Read.
  const sessions = useMemo(() => [...(items?.sessions ?? [])].sort((a, b) => a.startedAt - b.startedAt), [items]);
  const sessionRecordings = useMemo(() => new Set(sessions.flatMap((s) => s.recordings)), [sessions]);
  const notOfSession = useCallback((r: RecordingMeta) => notTake(r) && !sessionRecordings.has(r.id), [notTake, sessionRecordings]);
  const readRecs = recs.filter((r) => r.kind === 'reading' && notOfSession(r));
  useActivityReload(load, day);

  const memorizedSet = useMemo(() => new Set(pages.filter((p) => p.status === 'memorized').map((p) => p.pageNumber)), [pages]);
  const ratingByPage = useMemo(() => new Map(pages.map((p) => [p.pageNumber, p.weaknessRating])), [pages]);
  // The window the day covers: Fajr to Fajr when the Fajr boundary is on, else midnight.
  const dayWindow = useMemo(() => {
    if (!user?.fajrBoundaryEnabled || !user.locationCoords) return null;
    const [y, m, d] = day.split('-').map(Number);
    const from = getFajrTimeFor(new Date(y, m - 1, d), user);
    const to = getFajrTimeFor(new Date(y, m - 1, d + 1), user);
    return from && to ? { from, to } : null;
  }, [day, user]);
  const footerText = useMemo(() => {
    const fmt = (x: Date) => formatTime(x);
    return windowFooter(day, dayWindow ? { from: fmt(dayWindow.from), to: fmt(dayWindow.to) } : null);
  }, [day, dayWindow]);
  const view: DayView | null = useMemo(
    () => (items ? buildDayView(day, { ...items, notes: [] }, memorizedSet) : null),
    [items, day, memorizedSet],
  );
  // A memorizing goal's one offer (MEM-17): under today's Memorized entry.
  const goalOffer = useGoalOffer(user?.id, today, day === today && (items?.memorized.length ?? 0) > 0);
  if (!view) return null;

  const [revisedRaw, memorized] = view.blocks as [RevisedBlock, { items: { id: string; pages: number[]; minutes?: number | null; verses?: number[] }[] }];
  const revised = revisedRaw;
  const doneAhead = items?.doneAhead ?? [];
  const readItems = view.blocks[2] as { items: { id: string; pages: number[]; minutes: number | null; occurredAt?: number | null }[] };
  const readMinutes = readItems.items.reduce((n, i) => n + (i.minutes ?? 0), 0);

  // Memorized: Edit and Delete, nothing else (Majd, Nov 8 2026). Edit opens the entry (MEM-15; the
  // memorized pages at it, in the store app); with several entries each pair names its own.
  const oneMemorized = memorized.items.length === 1;
  // Marked or worked on is read from the day's entry, each time (MEM-19). One worked on, on a page the day marked, was memorizing it: a
  // row of Memorized, in time order with the one that marked (Majd, Dec 9 2026: his four sessions on the page under "Worked on · Nothing
  // marked" beside the 15 minutes that marked it). Worked on keeps those on pages nothing was marked on.
  const dayMarked = new Set(memorized.items.flatMap((i) => ayahsOfItem(i)));
  const dayPageSet = new Set(memorized.items.flatMap((i) => i.pages));
  const hereSessions = sessions.filter((s) => underMemorized(s, dayMarked, dayPageSet));
  const workedSessions = sessions.filter((s) => !hereSessions.includes(s));
  const workedHere = hereSessions.filter((s) => !isMarked(s, dayMarked));
  // Deleting a session (ACT-7): Worked on's, and Memorized's that marked nothing (its entry has its own Delete).
  const deleteSession = (s: MemorizingSession, alone: boolean) => ({
    key: `delete-${s.id}`,
    label: alone ? t('activity.memorizing.session.delete') : t('activity.memorizing.session.deleteThing', { label: formatTime(new Date(s.startedAt)) }),
    icon: 'trash-outline' as const,
    destructive: true,
    onPress: () =>
      confirmDelete(t('activity.memorizing.session.deleteTitle'), t('activity.memorizing.session.deleteBody'), () => {
        const uid = currentAccount();
        if (uid) dropSession(uid, s.id).catch((err) => logger.warn('Could not delete the memorizing session', err));
      }),
  });
  const memorizedMenu = headerMenu(
    t('activity.day.memorized'),
    memorized.items.flatMap((i) => {
      const name = oneMemorized ? '' : ` ${describePassage(i.pages, { form: 'short' })}`;
      return [
        ...(onEditMemorized
          ? [{ key: `edit-${i.id}`, label: `Edit${name}`, icon: 'create-outline' as const, onPress: () => onEditMemorized({ ...i, day }) }]
          : []),
        {
          key: `delete-${i.id}`,
          label: `Delete${name}`,
          icon: 'trash-outline' as const,
          destructive: true,
          onPress: () =>
            confirmDelete(
              t('activity.day.deleteMemorizationTitle'),
              // Its own ayahs (ACT-7): an entry for part of a page names that part.
              t('activity.day.backToNotMemorized', { ayahs: describeAyahs(ayahsOfItem(i), { form: 'compact' }) }),
              () => onDeleteMemorized({ id: i.id, day, pages: i.pages, ...(i.verses ? { verses: i.verses } : {}) }),
            ),
        },
      ];
    }).concat(workedHere.map((s) => deleteSession(s, false))),
    oneMemorized ? describePassage(memorized.items[0].pages) : undefined,
  );
  const readMenu = headerMenu(
    t('activity.day.read'),
    readItems.items.flatMap((i) => {
      const session = readings.find((r) => r.id === i.id);
      if (!session) return [];
      const label = timeRange(i.occurredAt, i.minutes) || (i.pages.length > 0 ? describePassage(i.pages, { form: 'short' }) : t('activity.day.session'));
      return [
        { key: `edit-${i.id}`, label: t('activity.day.editThing', { label }), icon: 'create-outline' as const, onPress: () => onEditReading(session) },
        { key: `delete-${i.id}`, label: t('activity.day.deleteThing', { label }), icon: 'trash-outline' as const, destructive: true, onPress: () => onDeleteReading(session) },
      ];
    }),
  );
  // Tagged notes (#248): a note tagged to one of the day's items shows under that item. A note
  // whose item is gone, or an untagged note, stays in the Notes block. While the items load, a
  // tagged note shows nowhere, so it never flickers into Notes.
  const targetExists = (n: JournalNote): boolean => {
    const t = parseTag(n.tag);
    // A take's note shows under the take while the day lists it (a take in the Recited sheet only: in Notes).
    if (t?.kind === 'take') return shownTakeIds.has(t.id);
    if (!t || !items) return false;
    if (t.kind === 'revision') return t.id === day && items.revisions.some((r) => r.countsFor === day);
    if (t.kind === 'memorization') return items.memorized.some((m) => m.id === t.id);
    return items.reads.some((r) => r.id === t.id);
  };
  const taggedTo = (kind: 'revision' | 'memorization' | 'read' | 'take', id?: string) =>
    notes.filter((n) => {
      const t = parseTag(n.tag);
      return t != null && t.kind === kind && (id === undefined || t.id === id) && targetExists(n);
    });
  const notesBlock = items == null ? notes.filter((n) => !parseTag(n.tag)) : notes.filter((n) => !targetExists(n));

  const hasRevised = revised.revised.length > 0 || revised.credits.length > 0 || revisionNotes.length > 0 || revRecs.length > 0 || doneAhead.length > 0 || taggedTo('revision').length > 0;
  const hasMemorized = memorized.items.length > 0 || memorizationNotes.length > 0 || taggedTo('memorization').length > 0;
  // The block headers' menus: Revised (its session, and each entry added by hand), Memorized (each
  // entry), Read (each timed session). Every item can be deleted, confirmed first (ACT-6, ACT-7): an
  // entry added by hand had no way out before (Nov 2026).
  const sessionRevised = revisedLog ? new Set(revisedLog.pagesRevised).size : 0;
  const handAdded = (items?.revisions ?? []).filter((r) => r.day === day && r.countsFor === day && isManualRevisionId(r.id) && r.pages.length > 0);
  const revisedMenu = headerMenu(t('activity.day.revised'), [
    ...(revisedLog
      ? [
          {
            key: 'delete',
            label: t('activity.day.deleteSession'),
            icon: 'trash-outline' as const,
            destructive: true,
            onPress: () =>
              confirmDelete(
                t('activity.day.deleteSessionTitle'),
                t('activity.day.deleteSessionBody', { count: sessionRevised }),
                () => onDeleteRevised(revisedLog),
              ),
          },
        ]
      : []),
    ...handAdded.map((a) => ({
      key: `delete-${a.id}`,
      label: t('activity.day.deleteHandAdded', { passage: describePassage(a.pages, { form: 'short' }) }),
      icon: 'trash-outline' as const,
      destructive: true,
      onPress: () =>
        confirmDelete(t('activity.day.deletePagesTitle'), t('activity.day.deletePagesBody', { passage: describePassage(a.pages) }), () => {
          queueChange({ kind: 'revision.delete', day, id: a.id })
            // The pages' last revised day and count go back without it (ACT-16).
            .then(() => refreshPageStates?.())
            .catch((err) => logger.warn('Could not delete pages added by hand', err));
        }),
    })),
  ]);
  const timeOf = (at: number) => formatTime(new Date(at));
  // A note's menu (ACT-6): Edit, Copy (with text to copy) and Delete, the last with Undo rather than a confirmation.
  const noteActions = (n: JournalNote): SheetAction[] => [
    { key: 'edit', label: t('common.edit'), icon: 'create-outline', onPress: () => onEditNote(n) },
    ...(n.text.trim() !== ''
      ? [{ key: 'copy', label: t('common.copy'), icon: 'copy-outline' as const, onPress: () => copyText(n.text.trim()) }]
      : []),
    { key: 'delete', label: t('common.delete'), icon: 'trash-outline', destructive: true, onPress: () => onDeleteNote(n) },
  ];
  // The row of a note or a log entry: a tap or a hold opens its menu, and VoiceOver has its actions.
  const noteTap = (n: JournalNote, children: React.ReactNode) => {
    const actions = noteActions(n);
    const open = () => setMenu({ title: t('activity.day.noteAt', { time: timeOf(n.at) }), text: n.text.trim() || undefined, actions });
    return (
      <Tap
        key={n.id}
        onPress={open}
        onLongPress={open}
        accessibilityRole="button"
        accessibilityLabel={[JOURNAL_KIND_LABELS[n.kind], n.text.trim(), formatEntryTime(n.at, day, user)].filter(Boolean).join(', ')}
        accessibilityActions={actions.map((a) => ({ name: a.key, label: a.label }))}
        onAccessibilityAction={(e) => actions.find((a) => a.key === e.nativeEvent.actionName)?.onPress()}
        testID={`day-note-${n.id}`}
      >
        {children}
      </Tap>
    );
  };
  // A tagged note (ACT-11): "Note · 9:40 PM", then its text.
  const noteItem = (n: JournalNote) =>
    noteTap(
      n,
      <ItemLine icon="document-text-outline">
        <Text maxFontSizeMultiplier={CHROME_SCALE} style={[typeV2.meta, { color: palette.secondary }]}>{t('activity.day.noteAt', { time: timeOf(n.at) })}</Text>
        <Text maxFontSizeMultiplier={CHROME_SCALE} style={[typeV2.body, wordsStart(n.text), { color: palette.text }]}>{n.text.trim()}</Text>
      </ItemLine>,
    );
  // A hand entry (a revision or memorization line written in the log): its text, then time · minutes.
  const handItem = (n: JournalNote) =>
    noteTap(
      n,
      <ItemLine
        icon="create-outline"
        right={[timeOf(n.at), n.minutes != null && n.minutes > 0 ? formatMinutesLong(n.minutes) : null].filter(Boolean).join(between())}
      >
        <Text maxFontSizeMultiplier={CHROME_SCALE} style={[typeV2.body, wordsStart(n.text), { color: palette.text }]}>{n.text.trim()}</Text>
      </ItemLine>,
    );
  const lineItem = (key: string, text: string, testID?: string) => (
    <Text maxFontSizeMultiplier={CHROME_SCALE} key={key} testID={testID} style={[typeV2.meta, { color: palette.secondary }]}>
      {text}
    </Text>
  );

  // The revision's rows (ACT-64), in time order: each timer run in it (when, and its minutes; a tap edits them or deletes one) and each
  // take made in it, as Recited lists one. A take during a timer says so: its moments count once, in the timer's.
  const timers = (revisedLog?.timed ?? []).filter((x) => !x.id.startsWith(TAKE));
  const takeById = new Map(dayTakes.map((x) => [x.id, x]));
  const timerItem = (x: TimedSitting) => (
    <Tap
      key={`timer-${x.id}`}
      onPress={() => setEditingTimer(x)}
      accessibilityRole="button"
      accessibilityLabel={t('activity.timedSitting.a11y', { time: formatMinutesLong(x.minutes), from: formatTime(new Date(x.from)) })}
      testID={`activity-timer-${x.id}`}
    >
      <ItemLine icon="stopwatch-outline" right={formatMinutesLong(x.minutes)}>
        <Text maxFontSizeMultiplier={CHROME_SCALE} style={[typeV2.body, { color: palette.text }]}>
          {`${formatTime(new Date(x.from))} – ${formatTime(new Date(x.to))}`}
        </Text>
      </ItemLine>
    </Tap>
  );
  const takeItem = (x: TimedSitting) => {
    const take = takeById.get(x.id.slice(TAKE.length));
    if (!take) return [];
    const during = duringTimer(x, timers);
    return [
      <View key={`take-${take.id}`} testID={`activity-revision-take-${take.id}`}>
        <TakeDayRow
          take={take}
          words={takeWords}
          cleared={clearedBy(memoryRecords, take).length}
          playable={take.recordingId != null && takeAudio.has(take.recordingId)}
          onShow={showTake}
          onPlay={onOpenRecording}
          onHold={() => setHeldTake(take)}
          actions={takeActions(take)}
          note={during ? t('activity.day.duringTimer') : undefined}
        />
      </View>,
      ...taggedTo('take', take.id).map(noteItem),
    ];
  };
  const timerItems = [...(revisedLog?.timed ?? [])].sort((a, b) => a.from - b.from).flatMap((x) => (x.id.startsWith(TAKE) ? takeItem(x) : [timerItem(x)]));
  // What Count my time counted besides the timers and takes (it counts the takes too): a row of its own, so the rows add up to Revised's
  // minutes (ACT-64; Majd's Dec 8 2026: takes of 3, 12 and 8 under a Revised of 28, the other 5 nowhere).
  const rest = restOfRevision(revised.minutes, revisedLog?.timed ?? [], (id) => takeById.has(id));
  const restItem =
    rest > 0 ? (
      <View key="rest" testID="activity-revision-rest">
        <ItemLine icon="time-outline" right={formatMinutesLong(rest)}>
          <Text maxFontSizeMultiplier={CHROME_SCALE} style={[typeV2.body, { color: palette.text }]}>
            {t('activity.day.restOfRevision')}
          </Text>
        </ItemLine>
      </View>
    ) : null;
  const revisedItems: React.ReactNode[] = [
    ...timerItems,
    ...(restItem ? [restItem] : []),
    ...(revRecs.length > 0
      ? [<RecordingsList key="recordings" day={day} kind="revision" emptyText={null} variant="block" onOpen={(r) => onOpenRecording(r.id)} />]
      : []),
    ...taggedTo('revision').map(noteItem),
    ...revisionNotes.map(handItem),
    // Pages that count for another day (AHEAD-2; a catch-up page for the day it was missed, SESS-7).
    ...revised.credits.map((c) => lineItem(`credit-${c.countsFor}`, creditLine(day, c), 'activity-credit')),
    ...doneAhead.map((a) => lineItem(`ahead-${a.fromDay}`, creditLine(day, a), 'activity-done-ahead')),
  ];
  const memorizedPages = memorized.items.flatMap((i) => i.pages);
  const memorizedMinutes = memorized.items.reduce((n, i) => n + (i.minutes ?? 0), 0);
  // By the ayah (MEM-1): the day's ayahs, and the pages it left partly memorized.
  const pageByNumber = new Map<number, UserPage>(pages.map((p) => [p.pageNumber, p]));
  // Every ayah the day's items hold, a page added whole counting with all of its ayahs (MEM-5): Al-Mulk's 1st page whole and its 2nd
  // by the ayah is one run of both pages, not the 2nd page's ayahs alone (E2E flow 12, Dec 2026).
  const dayAyahs = sortedAyahs([...new Set(memorized.items.flatMap((i) => ayahsOfItem(i)))]);
  const partlyHere = memorizedPages.filter((p) => pageByNumber.get(p)?.status === 'in_progress');
  const lastPartly = partlyHere.length > 0 ? pageByNumber.get(Math.max(...partlyHere)) : undefined;
  const finishesIt = lastPartly
    ? (() => {
        const mine = new Set(memorizedAyahsOnPage(lastPartly));
        const rest = ayahsOnPage(lastPartly.pageNumber).filter((k) => !mine.has(k));
        return rest.length > 0 ? t('activity.day.finishesPage', { page: pageNameOfAyah(rest[0]) }) : null;
      })()
    : null;
  // Revisely Dev: the Memorized entry is one line, a chip for each run of pages, where and how much (MEM-5).
  const oneLine = memorizedLineEnabled();
  const memorizedRuns = pageRuns(memorizedPages).map((run) => {
    const runPages = Array.from({ length: run.last - run.first + 1 }, (_, k) => run.first + k);
    const inRun = new Set(runPages);
    const ayahs = dayAyahs.filter((k) => inRun.has(pageOfAyah(k)));
    const whole = ayahs.length === 0 || runPages.every((p) => ayahsOnPage(p).every((k) => ayahs.includes(k)));
    const first = ayahs[0];
    const last = ayahs[ayahs.length - 1];
    const label = whole
      ? `${describePassage(runPages, { form: 'short' })}${between()}${pagesWord(runPages.length)}`
      : `${describeAyahs(ayahs, { form: 'compact' })}${between()}${amountWords({ kind: 'ayahs', n: ayahs.length })}`;
    // Part of a page: those ayahs highlighted where it opens (Majd, Dec 4 2026: "i expected to see that one verse that i memorized
    // highlited"). A whole page is all of it.
    const highlight =
      !whole && first != null ? { sura: suraOf(first), ayah: ayahOf(first), ...(last !== first ? { last: { sura: suraOf(last), ayah: ayahOf(last) } } : {}) } : undefined;
    return { ...run, label, highlight };
  });
  // A sitting whose pages were memorized that day stands under Memorized, not Read.
  const nestsUnderMemorized = (i: { pages: number[] }) => memorized.items.length > 0 && i.pages.length > 0 && i.pages.every((p) => dayPageSet.has(p));
  const nested = readItems.items.filter(nestsUnderMemorized);
  const readHere = readItems.items.filter((i) => !nestsUnderMemorized(i));
  // Memorized today: where the pages stand in the plan (an automatic plan takes them by itself, when
  // its cycle comes round to them; a custom plan doesn't).
  const planLine = (() => {
    if (day !== today || memorized.items.length === 0 || !user) return null;
    const mine = memorizedPages.filter((p) => {
      const page = pageByNumber.get(p);
      return page != null && (page.status === 'memorized' || page.status === 'in_progress');
    });
    if (mine.length === 0) return null;
    if (user.customPlan) {
      const planned = new Set(user.customPlan.days.flat());
      const outside = mine.filter((p) => !planned.has(p));
      if (outside.length === 0 || !onAddToPlan) return null;
      return { title: t('activity.day.notInCustomPlan'), links: [{ label: t('activity.day.addToPlan'), arrow: true, onPress: () => onAddToPlan(outside), id: 'activity-add-to-plan' }] };
    }
    const [y, m, d] = today.split('-').map(Number);
    const days = scheduleAhead(user, pages, new Date(y, m - 1, d + 1));
    const at = days.findIndex((ps) => ps.some((p) => mine.includes(p)));
    const when =
      at < 0
        ? null
        : at === 0
          ? t('activity.day.inRevisionTomorrow')
          : t('activity.day.inRevisionFrom', { when: formatDate(new Date(y, m - 1, d + 1 + at), { weekday: 'long', day: 'numeric', month: 'long' }, 'en-GB') });
    // Already first tomorrow (its link was tapped, or Insights put them there): it says so, and the link
    // goes, so it can't be tapped twice (ACT-24).
    const first = allFirstTomorrow(mine, firstTomorrowPages(user, shiftDay(today, 1)));
    const links = [
      ...(onReviseTomorrow && at !== 0 && !first ? [{ label: t('activity.day.reviseTomorrow'), arrow: false, onPress: () => onReviseTomorrow(mine), id: 'activity-revise-tomorrow' }] : []),
      ...(onEditSchedule ? [{ label: t('activity.day.editSchedule'), arrow: true, onPress: onEditSchedule, id: 'activity-edit-schedule' }] : []),
    ];
    return { title: first ? t('activity.day.firstTomorrow') : (when ?? t('activity.day.inRevision')), links };
  })();
  const sittingRow = (i: { id: string; pages: number[]; minutes: number | null; occurredAt?: number | null }) => {
    const session = readings.find((r) => r.id === i.id);
    return (
      <Tap onPress={() => session && onEditReading(session)} accessibilityRole="button" accessibilityLabel={t('activity.day.sittingEdit', { name: sittingName(i.pages) })}>
        <ItemLine icon="stopwatch-outline" right={timeRange(i.occurredAt, i.minutes)}>
          {/* What the sitting held, by surah and ayah (REC-2), or "Timed in Read" when no pages are known. */}
          <Text maxFontSizeMultiplier={CHROME_SCALE} style={[typeV2.body, { color: palette.text }]}>{sittingName(i.pages)}</Text>
        </ItemLine>
      </Tap>
    );
  };
  const readRecordings = (
    <View style={styles.underItem}>
      <RecordingsList day={day} kind="reading" emptyText={null} variant="block" only={notOfSession} onOpen={(r) => onOpenRecording(r.id)} />
    </View>
  );
  // Memorized's minutes are its rows' added up (ACT-64): its sessions', its sittings', and what the entry says that no row does.
  const sittingMinutes = nested.reduce((n, i) => n + (i.minutes ?? 0), 0);
  const entryLeft = entryRest(memorizedMinutes, sessions, sittingMinutes);
  const restRow = hereSessions.length + nested.length > 0 ? entryLeft : 0;
  const memorizedTime = sessions.length > 0 || oneLine ? memorizedTotal(hereSessions, sittingMinutes, hereSessions.length + nested.length > 0 ? entryLeft : memorizedMinutes) : memorizedMinutes;
  const sessionNode = (s: MemorizingSession, passage: string | null) => {
    const its = new Set(s.recordings);
    const here = recs.filter((r) => its.has(r.id));
    return (
      <View key={`session-${s.id}`} testID={`activity-session-${s.id}`}>
        <SessionRow session={s} passage={passage} recordings={here.length} takes={dayTakes.filter((x) => s.takes.includes(x.id)).length} />
        {here.length > 0 ? (
          <View style={styles.underItem}>
            <RecordingsList day={day} emptyText={null} variant="block" only={(r) => its.has(r.id)} onOpen={(r) => onOpenRecording(r.id)} />
          </View>
        ) : null}
        {/* Its takes, as Recited lists one: they were memorizing, not apart from it (Majd, Dec 8 2026). */}
        {dayTakes
          .filter((x) => s.takes.includes(x.id))
          .map((take) => (
            <View key={`take-${take.id}`} style={styles.underItem} testID={`activity-session-take-${take.id}`}>
              <TakeDayRow
                take={take}
                words={takeWords}
                cleared={clearedBy(memoryRecords, take).length}
                playable={take.recordingId != null && takeAudio.has(take.recordingId)}
                onShow={showTake}
                onPlay={onOpenRecording}
                onHold={() => setHeldTake(take)}
                actions={takeActions(take)}
              />
            </View>
          ))}
      </View>
    );
  };
  const placeOf = (s: MemorizingSession) => (s.pages.length > 0 ? describePassage(s.pages, { form: 'compact' }) : null);
  const workedMenu = headerMenu(
    t('activity.memorizing.workedOn'),
    workedSessions.map((s) => deleteSession(s, workedSessions.length === 1)),
    workedSessions.length === 1 ? sessionTime(workedSessions[0]) : undefined,
  );
  // Where, where it tells the rows apart: one that marked, what it marked; one worked on, its page when the day marked more than one.
  const herePassage = (s: MemorizingSession) =>
    hereSessions.length < 2
      ? null
      : isMarked(s, dayMarked)
        ? describeAyahs(s.ayahs.filter((k) => dayMarked.has(k)), { form: 'compact' })
        : dayPageSet.size > 1
          ? describePassage(pagesOn(s), { form: 'compact' })
          : null;
  const memorizedItems: React.ReactNode[] = [
    ...hereSessions.map((s) => sessionNode(s, herePassage(s))),
    // A sitting memorized that day, with its recording when every sitting of the day is here.
    ...nested.map((i, idx) => (
      <View key={i.id} testID={`activity-sitting-${i.id}`}>
        {sittingRow(i)}
        {idx === nested.length - 1 && readHere.length === 0 && readRecs.length > 0 ? readRecordings : null}
      </View>
    )),
    // The minutes the entry says that no row does (typed in its sheet), so the rows add up to Memorized's (ACT-64).
    ...(restRow > 0
      ? [
          <View key="memorized-rest" testID="activity-memorized-rest">
            <ItemLine icon="time-outline" right={formatMinutesLong(restRow)}>
              <Text maxFontSizeMultiplier={CHROME_SCALE} style={[typeV2.body, { color: palette.text }]}>
                {t('activity.day.memorizedByHand')}
              </Text>
            </ItemLine>
          </View>,
        ]
      : []),
    ...(planLine
      ? [
          <ItemLine key="plan" icon="calendar-outline">
            <Text maxFontSizeMultiplier={CHROME_SCALE} style={[typeV2.body, { color: palette.text }]} testID="activity-plan-line">
              {planLine.title}
            </Text>
            <View style={styles.links}>
              {planLine.links.map((l) => (
                <Tap key={l.id} onPress={l.onPress} accessibilityRole="button" testID={l.id}>
                  <Text maxFontSizeMultiplier={CHROME_SCALE} style={[typeV2.meta, styles.link, { color: palette.link }]}>{`${l.label}${l.arrow ? ` ${chevron()}` : ''}`}</Text>
                </Tap>
              ))}
            </View>
          </ItemLine>,
        ]
      : []),
    ...(goalOffer
      ? [
          <ItemLine key="goal" icon="flag-outline">
            <Text maxFontSizeMultiplier={CHROME_SCALE} style={[typeV2.body, { color: palette.text }]} testID="activity-goal-offer">
              {goalOffer.text}
            </Text>
            {goalOffer.link ? (
              <View style={styles.links}>
                <Tap onPress={goalOffer.link.onPress} accessibilityRole="button" hitSlop={12} testID="activity-goal-offer-set">
                  <Text maxFontSizeMultiplier={CHROME_SCALE} style={[typeV2.meta, styles.link, { color: palette.link }]}>{`${goalOffer.link.label} ${chevron()}`}</Text>
                </Tap>
              </View>
            ) : null}
            {goalOffer.sheet}
          </ItemLine>,
        ]
      : []),
    ...memorized.items.flatMap((i) => taggedTo('memorization', i.id).map(noteItem)),
    ...memorizationNotes.map(handItem),
  ];
  // What the day still has to revise (REC-3), as Revised elsewhere reads it: today or yesterday, its
  // session's assignment (the plan's pages without one), less what is revised for it already.
  const reviseWord: 'today' | 'yesterday' | null = day === today ? 'today' : day === previousIsoDay(today) ? 'yesterday' : null;
  const dueToRevise = reviseWord == null ? [] : revised.assigned.length > 0 ? revised.assigned : user ? planDuePages(user, day, revisablePages(pages)) : [];
  const revisedForDay = [...revised.revised, ...doneAhead.flatMap((a) => a.pages)];
  const addSittingRevised = async (id: string, toRevise: number[]) => {
    if (!user || revisingSitting) return;
    setRevisingSitting(id);
    try {
      // Logged by hand, as Revised elsewhere logs them (ACT-13, ACT-14): no strength, no minutes.
      await queueChange({ kind: 'revision.add', item: manualRevisionItem({ uid: user.id, day, now: Date.now(), pages: toRevise, minutes: null }) });
      refreshPageStates?.().catch((err) => logger.warn('Could not re-derive the pages after a log', err));
    } catch (err) {
      logger.warn('Could not add the sitting as revised', err);
    } finally {
      setRevisingSitting(null);
    }
  };
  const readItemNodes: React.ReactNode[] = [
    ...readHere.map((i, idx) => {
      const last = idx === readHere.length - 1;
      // One offer per sitting. Pages it held that aren't all memorized: Add to memorized (MEM-1).
      const open = i.pages.filter((p) => pageByNumber.get(p)?.status !== 'memorized');
      // Otherwise the day's pages it held that aren't revised yet: Add to revised (REC-3).
      const toRevise =
        open.length === 0 && reviseWord != null ? sittingToRevise({ held: i.pages, due: dueToRevise, revised: revisedForDay, memorized: memorizedSet }) : null;
      return (
        <View key={i.id}>
          {sittingRow(i)}
          {/* Its recording hangs under it, with no line of its own. */}
          {last && readRecs.length > 0 ? readRecordings : null}
          {open.length > 0 ? (
            <View style={styles.offer} testID={`activity-sitting-offer-${i.id}`}>
              <Text maxFontSizeMultiplier={CHROME_SCALE} style={[typeV2.meta, { color: palette.secondary }]}>
                {t(open.some((p) => pageByNumber.get(p)?.status === 'in_progress') ? 'activity.day.notAllMemorized' : 'activity.day.notMemorized', { passage: describePassage(open) })}
              </Text>
              <PillButton
                title={t('activity.day.addToMemorized')}
                variant="outline"
                size="sm"
                icon="leaf-outline"
                onPress={() => {
                  setSheetUsed(true);
                  setSittingToAdd({ pages: i.pages, minutes: i.minutes });
                }}
                style={styles.offerButton}
                testID={`activity-add-memorized-${i.id}`}
              />
            </View>
          ) : toRevise && toRevise.pages.length > 0 && reviseWord ? (
            <View style={styles.offer} testID={`activity-sitting-offer-${i.id}`}>
              <Text maxFontSizeMultiplier={CHROME_SCALE} style={[typeV2.meta, { color: palette.secondary }]} testID={`activity-sitting-to-revise-${i.id}`}>
                {sittingToReviseText(toRevise.pages, toRevise.left, reviseWord)}
              </Text>
              <PillButton
                title={t('activity.day.addToRevised')}
                variant="outline"
                size="sm"
                icon={REVISED_ICON}
                disabled={revisingSitting != null}
                onPress={() => void addSittingRevised(i.id, toRevise.pages)}
                style={styles.offerButton}
                testID={`activity-add-revised-${i.id}`}
              />
            </View>
          ) : null}
        </View>
      );
    }),
    ...(readItems.items.length === 0 && readRecs.length > 0
      ? [<RecordingsList key="recordings" day={day} kind="reading" emptyText={null} variant="block" only={notTake} onOpen={(r) => onOpenRecording(r.id)} />]
      : []),
    ...readItems.items.flatMap((i) => taggedTo('read', i.id).map(noteItem)),
  ];
  const notesItems: React.ReactNode[] = notesBlock.map((n) =>
    noteTap(
      n,
      <>
        <Text maxFontSizeMultiplier={CHROME_SCALE} style={[typeV2.meta, { color: palette.secondary }]}>{timeOf(n.at)}</Text>
        <Text maxFontSizeMultiplier={CHROME_SCALE} style={[typeV2.body, { color: palette.text }]} numberOfLines={4}>
          {n.text.trim()}
        </Text>
      </>,
    ),
  );
  // Every note of the day at once, from the Notes header, with two or more (it was the old log page's last row).
  const notesMenu = headerMenu(
    t('activity.day.notes'),
    notes.length >= 2
      ? [{ key: 'delete-all', label: t('activity.day.deleteAllNotes'), icon: 'trash-outline' as const, destructive: true, onPress: onDeleteAllNotes }]
      : [],
  );
  const readPagesCount = readItems.items.reduce((n, i) => n + i.pages.length, 0);
  // The sub-line names the assignment's surahs, as it names its juz: the figure says how much of it was revised. Pages in a row, first
  // to last ("Al-Mujadila to At-Tahrim"); pages apart, their surahs ("Yusuf and 2 more", as the day's card says), never "Yusuf to
  // Maryam" over the surahs between (Dec 8 2026).
  // A page two surahs share is named by what is memorized of it (MEM-24): a day that starts on Yusuf's first page isn't "Hud to Yusuf".
  const partialPages = partlyMemorizedAyahs(pages);
  // A page of the day's revised ahead on an earlier day counts for it (AHEAD-2): "10 of 10", not "9 of 10" as though one were
  // missed (Majd, Dec 14 2026). Its line under the block says which ("Done ahead on Saturday 12 December: …"). On the
  // automatic plan, a page revised ahead for a day a page memorized since has moved it from counts here too (AHEAD-4).
  const revisable = revisablePages(pages);
  const window = user ? creditWindow(user, revisable.length) : 0;
  const before = (logs ?? []).filter((l) => l.date < day);
  const aheadHere = new Set([
    ...doneAhead.filter((a) => a.fromDay < day).flatMap((a) => a.pages),
    ...(window > 0 ? (creditIndex(before, window).get(day) ?? []) : []),
  ]);
  // The day's plan: its session's; or, with none (done ahead whole, or partly and then not opened), the schedule's, as the
  // streak reads it. None after today.
  const ownPlan = revised.assigned.length > 0 ? revised.assigned : aheadHere.size > 0 && user && day <= today ? planDuePages(user, day, revisable) : [];
  // Today with pages added from earlier days (CARRY-2, CARRY-3): they come first, and the day counts them as Home's ring and its
  // session do, "2 of 10", those caught up among them revised (ACT-32). Its own plan alone read "0 of 1" over Al-Fajr while every
  // page revised went to the line under it (Majd's Dev, Dec 15 2026: "i revised another page and today's journal didn't update").
  // An earlier day's, as its session kept them (lib/carryOver): it reads the same the next day.
  const carriedNow = user && day === today ? [...carriedPagesFor(user, day)] : [];
  const carried = carriedNow.length > 0 ? carriedNow : ((logs ?? []).find((l) => l.date === day)?.carriedPages ?? []);
  const plan = carried.length > 0 ? [...new Set([...carried, ...ownPlan])] : ownPlan;
  const caughtUpHere = carried.length > 0 ? revised.credits.filter((c) => c.countsFor < day).flatMap((c) => c.pages) : [];
  const namedPages = plan.length > 0 ? plan : revised.revised;
  const assignedSurahs =
    namedPages.length === 0
      ? null
      : pageRuns(namedPages).length === 1
        ? describeSurahs({ first: Math.min(...namedPages), last: Math.max(...namedPages) }, partialPages)
        : fewSurahs(namedPages, partialPages);
  // A day that is over with pages left says how many, in the surahs' place (mock d2: "Juz 27 · 9 min ·
  // 14 not revised"); today, the strip shows what is left.
  const revisedSet = new Set([...revised.revised, ...aheadHere, ...caughtUpHere]);
  // "18 of 20": of the pages assigned, those revised. A page added by hand that wasn't assigned shows in
  // the counts below, not in this figure (it read "22 of 20", Nov 2026).
  const assignedDone = plan.filter((p) => revisedSet.has(p)).length;
  const left = day < today ? new Set(plan.filter((p) => !revisedSet.has(p))).size : 0;
  // The Revised header opens the juz the day's pages were mostly in.
  const dayJuz = onOpenPage ? juzOfPages(plan.length > 0 ? plan : revised.revised) : null;
  const strip = stripCells(
    plan,
    [...revisedSet],
    revised.skipped,
    smartTracking ? new Set(plan.filter((p) => (ratingByPage.get(p) ?? 4) <= 2)) : new Set<number>(),
  );
  // Strength, of the pages revised for the day (the plan's revised ahead too, ACT-8): the counts add up to the strip.
  const strengthOf = [...new Set([...revised.revised, ...caughtUpHere, ...plan.filter((p) => aheadHere.has(p))])];
  const revisedSubline =
    left > 0
      ? subline([revised.juzLabel, revised.minutes != null ? formatMinutesLong(revised.minutes) : null, t('activity.day.notRevisedCount', { n: left })])
      : subline([revised.juzLabel, assignedSurahs, revised.minutes != null ? formatMinutesLong(revised.minutes) : null]);

  return (
    <>
      {hasRevised && (
        <DayBlock
          mark={
            <RevisedMark
              fraction={plan.length > 0 ? assignedDone / plan.length : 0}
              done={plan.length > 0 && assignedDone >= plan.length}
            />
          }
          title={t('activity.day.revised')}
          figure={plan.length > 0 ? t('common.nOfTotal', { n: assignedDone, total: plan.length }) : undefined}
          subline={revisedSubline}
          summary={
            plan.length > 0 ? (
              <>
                <PageStrip cells={strip} onOpenPage={onOpenPage} />
                {/* Strength with Smart Tracking (ACT-8); without it, what the strip shows (ACT-19). */}
                {smartTracking ? (
                  <StrengthCounts counts={strengthCounts(strengthOf, (p) => ratingByPage.get(p))} />
                ) : (
                  <StripSummary text={stripSummary(strip)} />
                )}
              </>
            ) : undefined
          }
          items={revisedItems}
          header={revisedMenu}
          onPress={
            dayJuz != null
              ? () => {
                  setJuzUsed(true);
                  setJuzShown(dayJuz);
                }
              : undefined
          }
          pressHint={dayJuz != null ? t('activity.day.opensJuz', { juz: dayJuz }) : undefined}
          onLayout={layoutFor('revised')}
          testID="activity-block-revised"
        />
      )}
      {hasMemorized && (
        <DayBlock
          mark={<BlockMark kind="memorized" />}
          title={t('activity.day.memorized')}
          // Revisely Dev: said with the title, drawn in the one line (MEM-5).
          spokenFigure={
            !oneLine || memorized.items.length === 0
              ? undefined
              : dayAyahs.length > 0 && memorizedRuns.some((r) => r.highlight)
                ? amountWords({ kind: 'ayahs', n: dayAyahs.length })
                : pagesWord(memorizedPages.length)
          }
          // In ayahs when part of a page was memorized (MEM-1), else in pages.
          figure={
            oneLine || memorized.items.length === 0
              ? undefined
              : dayAyahs.length > 0 && partlyHere.length > 0
                ? `${dayAyahs.length} ${dayAyahs.length === 1 ? 'ayah' : 'ayahs'}`
                : pagesWord(memorizedPages.length)
          }
          subline={
            oneLine
              ? // Its time, its rows added up (ACT-64; Majd, Dec 9 2026: "same way we have a revised time total, shouldn't we show a
                // memorized time total"); what and where is the one line under it (Dec 4: "it should rly just be one line saying what i
                // memorized and where").
                memorizedTime > 0
                ? formatMinutesLong(memorizedTime)
                : undefined
              : subline([
                  memorized.items.some((i) => (i.verses?.length ?? 0) > 0) ? describeAyahs(dayAyahs, { form: 'compact' }) : memorizedPages.length > 0 ? describePassage(memorizedPages, { form: 'compact' }) : null,
                  memorizedTime > 0 ? formatMinutesLong(memorizedTime) : null,
                ])
          }
          summary={
            memorized.items.length > 0 && oneLine ? (
              <View style={styles.chips}>
                {/* Where and how much, by the ayah where part of a page was (MEM-1); it opens the page with that day's ayahs highlighted. */}
                {memorizedRuns.map((run) => (
                  <PageChip
                    key={`${run.first}-${run.last}`}
                    onPress={onOpenPage ? () => onOpenPage(run.first, run.highlight) : undefined}
                    testID={`activity-memorized-chip-${run.first}`}
                    label={run.label}
                  />
                ))}
              </View>
            ) : memorized.items.length > 0 ? (
              <View style={styles.chips}>
                {/* By surah, not page (Majd, Nov 7 2026): "Start of Al-Mulk". */}
                {pageRuns(memorizedPages).map((run) => (
                  <PageChip
                    key={`${run.first}-${run.last}`}
                    onPress={onOpenPage ? () => onOpenPage(run.first) : undefined}
                    testID={`activity-memorized-chip-${run.first}`}
                    label={describePassage(Array.from({ length: run.last - run.first + 1 }, (_, k) => run.first + k), { form: 'short' })}
                  />
                ))}
                <Text maxFontSizeMultiplier={CHROME_SCALE} style={[typeV2.meta, styles.chipsNote, { color: palette.secondary }]}>
                  {partlyHere.length > 0
                    ? t('activity.day.quranShareInAll', { share: percentOf(memorizedPageShare(pages)) })
                    : t('activity.day.pagesMemorizedInAll', { count: memorizedSet.size })}
                </Text>
                {finishesIt ? (
                  <Text maxFontSizeMultiplier={CHROME_SCALE} style={[typeV2.meta, styles.finishes, { color: palette.secondary }]} testID="activity-finishes-page">
                    {finishesIt}
                  </Text>
                ) : null}
              </View>
            ) : undefined
          }
          items={memorizedItems}
          header={memorizedMenu}
          onLayout={layoutFor('memorized')}
          testID="activity-block-memorized"
        />
      )}
      {workedSessions.length > 0 && (
        <DayBlock
          mark={<WorkedMark />}
          title={t('activity.memorizing.workedOn')}
          subline={t('activity.memorizing.session.nothingMarked')}
          // Where is the row's, whole: a block's sub-line is cut at the usual text.
          items={workedSessions.map((s) => sessionNode(s, placeOf(s)))}
          header={workedMenu}
          testID="activity-block-worked"
        />
      )}
      {(readHere.length > 0 || (readRecs.length > 0 && nested.length === 0)) && (
        <DayBlock
          mark={<BlockMark kind="read" />}
          title={t('activity.day.read')}
          figure={readHere.length > 0 ? pagesWord(readHere.reduce((n, i) => n + i.pages.length, 0)) : undefined}
          subline={subline([surahsOf(readHere.flatMap((i) => i.pages)), readHere.reduce((n, i) => n + (i.minutes ?? 0), 0) > 0 ? formatMinutesLong(readHere.reduce((n, i) => n + (i.minutes ?? 0), 0)) : null])}
          items={readItemNodes}
          header={readMenu}
          onLayout={layoutFor('read')}
          testID="activity-block-read"
        />
      )}
      {recitedTakes.length > 0 && (
        // The day's takes, each a row (RMEM-5): apart from its recordings (RMEM-6), but there to see.
        <DayBlock
          mark={<RecitedMark />}
          title={t('activity.day.recited')}
          figure={t('activity.day.takes', { count: recitedTakes.length })}
          subline={subline([
            takeWords ? surahsOf(recitedTakes.map((t) => takeWords.pageOf(t.from))) : null,
            // Its rows' minutes added up (ACT-64): never a minute off what its rows say.
            formatMinutesLong(recitedTakes.reduce((n, t) => n + takeMinutes(t.secs), 0)),
          ])}
          items={[
            // Newest first, as the take's summary leaves it: the one just recited is at the top. A passage's takes, one row
            // (RMEM-10): its takes under it while open, their notes under it either way.
            ...shownRows.flatMap((row) => {
              const takeRow = (x: TakeRecord, nested: boolean) => (
                <TakeDayRow
                  key={x.id}
                  take={x}
                  words={takeWords}
                  cleared={clearedBy(memoryRecords, x).length}
                  playable={x.recordingId != null && takeAudio.has(x.recordingId)}
                  onShow={showTake}
                  onPlay={onOpenRecording}
                  onHold={() => setHeldTake(x)}
                  actions={takeActions(x)}
                  nested={nested}
                />
              );
              if (row.length === 1) return [takeRow(row[0], false), ...taggedTo('take', row[0].id).map(noteItem)];
              const key = groupKey(row);
              const open = openPassages.has(key);
              return [
                <TakePassageRow key={`passage-${key}`} takes={row} words={takeWords} open={open} onToggle={() => togglePassage(key)} />,
                ...row.flatMap((x) => [...(open ? [takeRow(x, true)] : []), ...taggedTo('take', x.id).map(noteItem)]),
              ];
            }),
            ...(recitedRows.length > TAKES_SHOWN
              ? [
                  <Tap key="all-takes" onPress={() => setRecitedOpen(true)} accessibilityRole="button" hitSlop={6} testID="activity-takes-all">
                    <Text style={[typeV2.body, { color: palette.link }]} maxFontSizeMultiplier={1.4}>
                      {t('activity.day.allTakes', { count: recitedTakes.length })}
                    </Text>
                  </Tap>,
                ]
              : []),
          ]}
          onLayout={layoutFor('recited')}
          testID="activity-block-recited"
        />
      )}
      {spotTakes.length > 0 && (
        // Spot tests, each a row saying whether it finished or stopped early (ACT-34).
        <DayBlock
          mark={<RecitedMark />}
          title={t('activity.day.spotTest')}
          figure={spotTestsTail({ tests: spotTakes.length, stopped: spotTakes.filter((x) => !x.spotTest?.finished).length, pages: [] })}
          subline={subline([takeWords ? surahsOf(spotTakes.map((x) => takeWords.pageOf(x.from))) : null])}
          items={[...spotTakes].reverse().flatMap((x) => [
            <TakeDayRow
              key={x.id}
              take={x}
              words={takeWords}
              cleared={clearedBy(memoryRecords, x).length}
              playable={x.recordingId != null && takeAudio.has(x.recordingId)}
              onShow={showTake}
              onPlay={onOpenRecording}
              onHold={() => setHeldTake(x)}
              actions={takeActions(x)}
            />,
            ...taggedTo('take', x.id).map(noteItem),
          ])}
          testID="activity-block-spot"
        />
      )}
      {(revisedLog?.timed?.length ?? 0) > 0 ? (
      <TimedSittingSheet
        sitting={editingTimer}
        onClose={() => setEditingTimer(null)}
        onSave={(x, minutes) => {
          setEditingTimer(null);
          if (revisedLog) queueChange({ kind: 'session.timed', id: revisedLog.id, entry: x.id, minutes }).catch((err) => logger.warn('Could not change the timer', err));
        }}
        onDelete={(x) =>
          confirmDelete(t('activity.timedSitting.deleteTitle'), t('activity.timedSitting.deleteBody', { time: formatMinutesLong(x.added) }), () => {
            setEditingTimer(null);
            if (revisedLog) queueChange({ kind: 'session.timed', id: revisedLog.id, entry: x.id, minutes: null }).catch((err) => logger.warn('Could not delete the timer', err));
          })
        }
      />
      ) : null}
      {dayTakes.length > 0 ? (
        <ActionSheet
          visible={heldTake != null}
          onClose={() => setHeldTake(null)}
          title={heldTake && takeWords ? passageOf(takeWords, heldTake.from, heldTake.to) : t('activity.day.recited')}
          message={heldTake ? dayTakeLine(heldTake, clearedBy(memoryRecords, heldTake).length) : undefined}
          actions={(heldTake ? takeActions(heldTake) : []).map((a) => ({
            ...a,
            icon: a.key === 'ask-revo' ? 'sparkles-outline' : a.key === 'delete' ? 'trash-outline' : 'book-outline',
            destructive: a.key === 'delete',
          }))}
          testID="activity-take-menu"
        />
      ) : null}
      {dayTakes.length > 0 ? (
        <RecitedSheet
          visible={recitedOpen}
          dayLabel={dayTitle(day, today).title}
          takes={dayTakes}
          words={takeWords}
          clearedOf={(t) => clearedBy(memoryRecords, t).length}
          playable={takeAudio}
          onShow={showTake}
          onPlay={(id) => {
            setRecitedOpen(false);
            onOpenRecording(id);
          }}
          actionsFor={takeActions}
          onSeeAll={
            onSeeAllTakes
              ? () => {
                  setRecitedOpen(false);
                  onSeeAllTakes();
                }
              : undefined
          }
          onClose={() => setRecitedOpen(false)}
        />
      ) : null}
      {notesBlock.length > 0 && (
        <DayBlock
          mark={<BlockMark kind="notes" />}
          title={t('activity.day.notes')}
          figure={formatNumber(notesBlock.length)}
          items={notesItems}
          header={notesMenu}
          onLayout={layoutFor('notes')}
          testID="activity-block-notes"
        />
      )}
      <WindowFooter text={footerText} />
      {juzUsed && onOpenPage ? <JuzSheet juz={juzShown} onClose={() => setJuzShown(null)} today={today} onOpenPage={onOpenPage} onContinue={onMemorize} /> : null}
      {sheetUsed ? (
      <AddMemorizedSheet
        visible={sittingToAdd != null}
        onClose={() => setSittingToAdd(null)}
        day={day}
        dayName={day === today ? 'today' : undefined}
        sitting={sittingToAdd}
        onAdded={(added) => {
          const itemPagesBefore = memorizedPages;
          const itemAyahsBefore = new Set(memorized.items.flatMap((i) => ayahsOfItem(i)));
          onUndoOffer?.({
            text: t('activity.day.markedMemorized', { ayahs: describeAyahs(added.ayahs) }),
            undo: () => {
              // Each page back as it was, and the ayahs it brought out of this day's item alone (MEM-3,
              // ACT-7: another day's item keeps the ayahs it holds).
              const before = new Map(added.previous.map((p) => [p.pageNumber, p] as const));
              const next = (pagesNow.current ?? []).map((p) => before.get(p.pageNumber) ?? p);
              void updatePages(next, [...before.keys()]);
              void queueChange({
                kind: 'memorization.unmark',
                day,
                pages: added.pages.filter((p) => !itemPagesBefore.includes(p)),
                verses: added.ayahs.filter((k) => !itemAyahsBefore.has(k)),
              });
              // The custom plan, as Delete leaves it.
              const plan = customPlanAfterUnmemorizing(userNow.current?.customPlan, next);
              if (plan && userNow.current) void saveUser({ ...userNow.current, customPlan: plan });
            },
          });
        }}
      />
      ) : null}
      <ContextMenu
        visible={menu != null}
        onClose={() => setMenu(null)}
        preview={menu ? { label: menu.title, text: menu.text } : undefined}
        actions={menu?.actions ?? []}
        testID="activity-row-menu"
      />
    </>
  );
}

/** Of the 604 pages, to one decimal, as Home writes it ("50.6%"). */
const percentOf = (pages: number) => {
  const p = Math.round((pages / 604) * 1000) / 10;
  return p <= 0 ? '0%' : p >= 100 ? '100%' : `${p.toFixed(1)}%`;
};

const styles = StyleSheet.create({
  underItem: { marginTop: 10 },
  offer: { marginTop: 10, gap: 8, alignItems: 'flex-start' },
  offerButton: { alignSelf: 'flex-start' },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 18, marginTop: 4 },
  link: { fontWeight: '600' },
  finishes: { width: '100%', marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  chipsNote: { marginLeft: 4 },
});
