import { devAreaOn } from '../../lib/release/devFeatures';
import { useCallback, useEffect, useRef, useState } from 'react';
import { logger } from '../../lib/logger';
import type { StartTimes } from '../../lib/reciteLive/startTimes';
import type { ScreenNumbers } from '../../lib/reciteLive/screenNumbers';
import type { QuranWords } from '../../lib/recite/quranWords';
import { settleUnfinished, startNotFound, type LiveState } from '../../lib/reciteLive/state';
import { isATake } from '../../lib/reciteLive/takeEnough';
import { testFinished } from '../../lib/reciteLive/testMe';
import type { WhereAnswer } from '../../lib/reciteLive/where';
import { recordFromTake, sameTake } from '../../lib/reciteMemory/fromTake';
import { openWordsBetween } from '../../lib/reciteMemory/memory';
import type { Mark } from '../../lib/reciteLive/contract';
import type { Clip } from '../../lib/reciteLive/phrase';
import { hearPhraseEnabled } from '../../lib/release/hearPhrase';
import { memoryId, MemoryRecord, TakeLevel, TakeRecord } from '../../lib/reciteMemory/record';
import { remember } from '../../lib/reciteMemory/store';
import type { TakeTruth } from '../../lib/reciteMemory/truth';
import { deleteRecording } from '../../lib/recordings';
import { bankNow, revisionOpen, takeEnded } from '../../lib/time/revising';
import { takePageMs } from '../../lib/time/takePages';

/** "Not a mistake" and Put back come in bursts: one write for them. */
const SETTLE_MS = 800;

/** What the hook reads of a live take (components/reciteLive/useLiveRecitation). */
export interface LiveTakeView {
  state: LiveState;
  mode: 'recite' | 'check' | null;
  words: QuranWords | null;
  seconds: number;
  /** The take's own number, one more at each start (0 before the first): how a new take is told (RMEM-1). */
  takeNo: number;
  wordTime: (w: number) => number | null;
  /** What Your recitation plays at a mark: kept with it (RECITE-36). */
  phraseFor?: (m: Mark) => Clip | null;
  /** A recitation longer than the checker's cap: its takes (RECITE-22). */
  links?: Array<{ take: string | null; from: number }> | null;
  /** Where the take ran and why (ONDEV-4); null when nothing routed it. */
  ranWhere?: WhereAnswer | null;
  /**
   * The take as kept: with a late final answer the screen holds until the summary is next opened (RECITE-11). The
   * account keeps it at once; the summary's rows (`current`) stay the take as shown.
   */
  kept?: { state: LiveState; links?: Array<{ take: string | null; from: number }> | null };
}

/** Today in the phone's zone, when there's no revision day to file a take under. */
function localDay(at: number): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Remembers each take with Mark mistakes on the account (lib/reciteMemory), once the checker's final answer is in,
 * and again whenever its marks change after that ("Not a mistake", Put back) or its recording is saved. A take that
 * never found where the reciter started, a failed one, or a Recite take (following only) leaves nothing.
 *
 * Returns `noteRecording`, for the reader's onRecordingSaved: the take's recording joins its record; `forget`, the
 * summary's "Delete this take" (RMEM-6): the record goes (a tombstone once it reached the account), with its audio; and
 * `setTruth`, Majd's answers on its marks (RECITE-39): kept with the record, written as its marks' changes are.
 */
export function useRememberTake({
  uid,
  enabled,
  live,
  hidden,
  day,
  level,
  records,
  peeked = null,
  spotTest = null,
  starts,
  screen,
}: {
  uid: string | null | undefined;
  enabled: boolean;
  live: LiveTakeView;
  hidden: boolean;
  /** The revision day (null: the phone's date). */
  day: string | null;
  level: TakeLevel;
  /** The account's records (for the words that had a remembered mistake). */
  records: readonly MemoryRecord[];
  /** The words shown by hand during this take (RMEM-8: kept, so its summary lists them when opened again). */
  peeked?: ReadonlySet<number> | null;
  /** The spot test this take is (RECITE-8): its length and last word. */
  spotTest?: { pages: number; last: number } | null;
  /** What the reciter saw in this take's first seconds (RECITE-50, Revisely Dev), as of now. */
  starts?: () => StartTimes | null;
  /** How well the screen kept up with this take (RECITE-50, Revisely Dev), as of now. */
  screen?: () => ScreenNumbers | null;
}): {
  noteRecording: (saved: { recordingId: string }) => void;
  forget: () => void;
  setTruth: (update: (truth: TakeTruth | undefined) => TakeTruth | undefined) => void;
  current: TakeRecord | null;
} {
  const status = live.state.status;
  // This take: its record's id and start, whether the page was hidden, its recording, what was written last.
  // `left`: the screen went before the take's final answer; it's kept unfinished, from what it had found.
  const take = useRef<{
    id: string;
    createdAt: number;
    hidden: boolean;
    recordingId: string | null;
    written: TakeRecord | null;
    left?: boolean;
    spotTest: { pages: number; last: number } | null;
    /** Majd's answers on its marks (RECITE-39). */
    truth?: TakeTruth;
    /** Its record as the screen shows it (`current`), when a late answer is held (RECITE-11). */
    shown?: TakeRecord | null;
  } | null>(null);
  // The take as last rendered, for the screen's way out (useRememberTake's own cleanup runs after the live take's).
  const liveRef = useRef(live);
  liveRef.current = live;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<TakeRecord | null>(null);
  const uidRef = useRef(uid);
  uidRef.current = uid;
  // This take's record as last built (the summary's rows read it): null until its final answer, and again once closed.
  const [current, setCurrent] = useState<TakeRecord | null>(null);
  // Takes deleted from their summary ("Delete this take", RMEM-6): never written again, and their audio, saved a
  // moment after the microphone stops, is deleted as it arrives.
  const forgotten = useRef(new Set<string>());
  // Records sent to the account (a deleted one leaves a tombstone only if it got there).
  const sent = useRef(new Set<string>());

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const r = pending.current;
    pending.current = null;
    const forUid = uidRef.current;
    if (!r || !forUid) return;
    sent.current.add(r.id);
    remember(forUid, r).catch((err) => logger.warn('Recite memory: the take was not kept', err));
    // Made in a revision (Revisely Dev): its time is the revision's, counted once with the clock's and the timer's (SESS-11).
    if (devAreaOn('reciteExtras') && revisionOpen()) {
      // Its pages' own seconds too, by when it reached each (SESS-12): Pace knows a page by them.
      const words = liveRef.current.words;
      const pages = words ? takePageMs(words, r.from, r.to, r.secs, liveRef.current.wordTime) : {};
      // The clock's stretch so far first, so the take's pages get only what it didn't give them (SESS-11).
      bankNow();
      void takeEnded(forUid, r.day, { id: r.id, from: r.createdAt, to: r.createdAt + r.secs * 1000 }, pages);
    }
  }, []);

  // The take before (Recite again starts the next one before the last one's recording is saved).
  const prev = useRef<typeof take.current>(null);
  // A new take begins: a fresh record id and start time, once it runs (the last one's answer stays its own until then). It is
  // told by its number, not by its `connecting` being drawn: the phone's engine says `ready` within milliseconds, often before
  // the screen has drawn the take starting, and a take whose `connecting` never showed had no record, so it was never kept:
  // it had its summary, then was nowhere (Majd's phone takes, Dec 7–8 2026: "I don't see it in today's journal at all").
  const takeNo = live.takeNo;
  const seenTake = useRef(0);
  useEffect(() => {
    if (takeNo === seenTake.current || status === 'idle' || status === 'done') return;
    seenTake.current = takeNo;
    flush();
    prev.current = take.current;
    take.current = { id: memoryId(), createdAt: Date.now(), hidden, recordingId: null, written: null, spotTest };
    setCurrent(null);
    // Only when a take starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [takeNo, status]);

  // The page hidden at any time while reciting makes it a take "with the page hidden".
  useEffect(() => {
    if (hidden && take.current && (status === 'listening' || status === 'connecting')) take.current.hidden = true;
  }, [hidden, status]);

  // `asShown`: the take as the screen shows it, not as kept (a late answer the screen holds, RECITE-11).
  const build = useCallback((asShown = false): TakeRecord | null => {
    const t = take.current;
    const view = t?.left ? liveRef.current : live;
    const words = view.words;
    if (!enabled || !t || !words || view.mode !== 'check' || startNotFound(view.state)) return null;
    const now = !asShown && view.kept ? view.kept : { state: view.state, links: view.links };
    // A take the screen let go before its answer: what it had found, unfinished.
    const state = t.left ? settleUnfinished(now.state, view.seconds) : now.state;
    if (!isATake(state, words, now.links)) return null; // RECITE-27
    return recordFromTake(state, words, {
      id: t.id,
      createdAt: t.createdAt,
      rev: Date.now(),
      day: day ?? localDay(t.createdAt),
      level,
      hidden: t.hidden,
      secs: view.seconds,
      recordingId: t.recordingId,
      timeOf: view.wordTime,
      phraseOf: hearPhraseEnabled() ? view.phraseFor : undefined,
      openWords: (from, to) => openWordsBetween(records, from, to),
      links: now.links,
      peeked,
      ranWhere: view.ranWhere,
      spotTest: t.spotTest ? { pages: t.spotTest.pages, finished: testFinished(words, t.spotTest, state) } : null,
      truth: t.truth ?? null,
      starts: starts?.() ?? null,
      screen: screen?.() ?? null,
    });
    // `starts` and `screen` read the screen's refs: as of when it's built.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, live, day, level, records, peeked]);

  const schedule = useCallback(() => {
    const t = take.current;
    if (t && forgotten.current.has(t.id)) return;
    const r = build();
    if (!t || !r) return;
    // A late answer held (RECITE-11): kept now, while the summary's rows stay the take as shown.
    const held = live.kept != null && live.kept.state !== live.state;
    const shown = held ? build(true) : r;
    if (!sameTake(shown, t.shown ?? null)) {
      t.shown = shown;
      setCurrent(shown);
    }
    if (sameTake(r, t.written)) return;
    t.written = r;
    pending.current = r;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, SETTLE_MS);
  }, [build, flush]);

  // The final answer, and every change to its marks after it; a late answer held (RECITE-11) as it comes.
  const marks = live.state.marks;
  const kept = live.kept?.state;
  useEffect(() => {
    if (status === 'done') {
      // Less than an ayah isn't a take (RECITE-27): no record, and its audio goes, now or as it arrives.
      if (live.words && !isATake(live.state, live.words, live.links)) forget();
      else schedule();
    } else if (status === 'idle') {
      flush();
      setCurrent(null);
    }
    // `marks` changes with Not a mistake and Put back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, marks, kept]);

  // Leaving the reader: what's waiting is written now. A take not yet written (still listening, or checking after Stop)
  // is kept from what it had found, unfinished (long takes, Nov 20 2026: Majd left a take whose Stop spun, and it was
  // gone from Recited). Its recording, saved a moment after the microphone stops, joins it when it comes.
  useEffect(
    () => () => {
      flush();
      const t = take.current;
      const view = liveRef.current;
      const st = view.state.status;
      if (!t || t.written || forgotten.current.has(t.id)) return;
      if (st !== 'listening' && st !== 'checking' && st !== 'connecting' && st !== 'failed') return;
      t.left = true;
      const r = build();
      const forUid = uidRef.current;
      if (!r && view.words && !startNotFound(view.state) && !isATake(settleUnfinished(view.state, view.seconds), view.words, view.links)) {
        forget();
        return;
      }
      if (!r || !forUid) return;
      t.written = r;
      sent.current.add(r.id);
      remember(forUid, r).catch((err) => logger.warn('Recite memory: the unfinished take was not kept', err));
    },
    // Only on the way out.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const noteRecording = useCallback(
    (saved: { recordingId: string }) => {
      const t = take.current;
      // A take still recording can't have been saved yet: this is the take before's (Recite again). Unless the screen
      // has let this one go (its microphone stopped on the way out).
      const reciting = (status === 'connecting' || status === 'listening') && !t?.left;
      const before = prev.current;
      const owner = reciting ? before : t;
      if (owner && forgotten.current.has(owner.id)) {
        deleteRecording(saved.recordingId).catch((err) => logger.warn('Recite memory: a deleted take’s audio stayed', err));
        return;
      }
      if (reciting && before?.written && before.recordingId == null) {
        before.recordingId = saved.recordingId;
        const r: TakeRecord = { ...before.written, recordingId: saved.recordingId, rev: Date.now() };
        before.written = r;
        const forUid = uidRef.current;
        if (forUid) {
          sent.current.add(r.id);
          remember(forUid, r).catch((err) => logger.warn('Recite memory: the take’s recording was not noted', err));
        }
        return;
      }
      if (!t) return;
      t.recordingId = saved.recordingId;
      if (t.written) schedule();
    },
    [schedule, status],
  );
  // "Delete this take" (the summary's ⋯, RMEM-6): its record goes (a tombstone if it was written) with its audio.
  const forget = useCallback(() => {
    const t = take.current;
    if (!t) return;
    forgotten.current.add(t.id);
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    pending.current = null;
    const forUid = uidRef.current;
    if (t.written && forUid && sent.current.has(t.id)) {
      remember(forUid, { ...t.written, rev: Date.now(), deleted: true }).catch((err) =>
        logger.warn('Recite memory: the take was not deleted', err),
      );
    }
    if (t.recordingId) deleteRecording(t.recordingId).catch((err) => logger.warn('Recite memory: a deleted take’s audio stayed', err));
    setCurrent(null);
  }, []);
  // Right, Wrong or Missed one here on this take (RECITE-39): its record again, with them, once it has its final answer.
  const setTruth = useCallback(
    (update: (truth: TakeTruth | undefined) => TakeTruth | undefined) => {
      const t = take.current;
      if (!t) return;
      t.truth = update(t.truth);
      schedule();
    },
    [schedule],
  );
  return { noteRecording, forget, setTruth, current };
}
