import React, { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Alert, AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { hapticOf } from '../design/haptics';
import * as Notifications from 'expo-notifications';
import { useApp } from './AppContext';
import { getCurrentRevisionDay } from '../lib/algorithm';
import {
  ActiveReadingTimer,
  completesAt,
  formatDuration,
  isTimerComplete,
  MIN_SESSION_SECONDS,
  KEEP_SECONDS,
  notePageVisited,
  noteRevisedPages as addRevisedPages,
  pauseTimer,
  ReadingTimerPurpose,
  readingSessionFromTimer,
  resumeTimer,
  startTimer,
  notePageOnScreen,
  signTimer,
  stopIfAway,
  timerRuns,
  noteAway,
  noteBack,
  noteInFront,
  noteLeft,
} from '../lib/readingTimer';
import type { OutboxOp } from '../lib/offline/ops';
import { queueChange } from '../lib/offline/queue';
import { madeBeforeReset, madeNow, onResetAdopted } from '../lib/offline/reset';
import { onTimerDropped, TIMER_KEY } from '../lib/time/running';
import { autoId } from '../lib/offline/apply';
import { alertSessionSaved } from '../components/timer/sessionSavedAlert';
import { logger } from '../lib/logger';
import { sittingsEnabled } from '../lib/sitting';
import { holdTimed, memorizingPageOpen, saveHeld } from '../lib/memorizing/timed';
import { endLeftOver } from '../lib/memorizing/sessionStore';
import { counting } from '../lib/release/countTime';
import {
  bankRevising,
  flushTime,
  revisionOpen,
  saveHeldReadings,
  timerDiscarded,
  timerEnded,
} from '../lib/time/revising';
import { setBusy } from '../lib/updates/busy';
import { onPresence, soundNow } from '../lib/time/presence';
import { REMINDER_CHANNEL_ID } from '../lib/notificationChannels';
import { ReadingTimerMode } from '../types';
import { t } from '../i18n';

const NOTIFICATION_ID = 'reading-timer-complete';
/** A sign is kept on the phone at most this often (each touch is one): an app closed meanwhile is off by this much at most. */
const SIGN_KEPT_MS = 30_000;

/** Where a timer's time went as it ended: a timed reading (its id), the revision's time (SESS-11), held for a mark, or nothing (too short). */
export type TimerSaved = { sessionId: string | null; into: 'reading' | 'revision' | 'held' | 'none' };

interface ReadingTimerContextValue {
  timer: ActiveReadingTimer | null;
  start: (mode: ReadingTimerMode, targetSeconds: number | null, purpose?: ReadingTimerPurpose) => void;
  pause: () => void;
  resume: () => void;
  /** Saves the timer: where its time went (a reading's id; null when too short to keep, or not a reading), or null if saving failed. */
  finish: () => Promise<TimerSaved | null>;
  /** The note that a stopwatch stopped by itself has been seen (SESS-13). */
  sawAway: () => void;
  /** Stop without saving. */
  discard: () => void;
  /** Record that the reader showed `page` while the timer ran. */
  notePage: (page: number) => void;
  /** The reader isn't in front any more (SESS-12): no page's time runs. */
  leavePage: () => void;
  /** Record pages marked revised on the revision screen while the timer ran. */
  noteRevisedPages: (pages: number[]) => void;
}

const ReadingTimerContext = createContext<ReadingTimerContextValue | undefined>(undefined);

async function scheduleCompletionNotification(timer: ActiveReadingTimer) {
  await Notifications.cancelScheduledNotificationAsync(NOTIFICATION_ID).catch(() => {});
  const at = completesAt(timer, Date.now());
  if (at == null) return;
  try {
    await Notifications.scheduleNotificationAsync({
      identifier: NOTIFICATION_ID,
      content: {
        title: t('timer.readingComplete'),
        body: t('timer.logged', { duration: formatDuration(timer.targetSeconds ?? 0) }),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(at),
        channelId: REMINDER_CHANNEL_ID,
      },
    });
  } catch (err) {
    logger.log('Could not schedule reading timer notification', err);
  }
}

export function ReadingTimerProvider({ children }: { children: ReactNode }) {
  const { user, sessionMinutes } = useApp();
  const uid = user?.id ?? null;
  const how = counting(user);
  const [timer, setTimerState] = useState<ActiveReadingTimer | null>(null);
  const timerRef = useRef<ActiveReadingTimer | null>(null);
  const finishingRef = useRef(false);

  const setTimer = useCallback((next: ActiveReadingTimer | null) => {
    timerRef.current = next;
    setTimerState(next);
    if (next) AsyncStorage.setItem(TIMER_KEY, JSON.stringify(next)).catch(() => {});
    else AsyncStorage.removeItem(TIMER_KEY).catch(() => {});
  }, []);

  // A sitting in the reader is saved with the pages it held (REC-2).
  const holdPages = sittingsEnabled(user);
  const save = useCallback(
    async (t: ActiveReadingTimer, now: number): Promise<TimerSaved> => {
      // Stopped by itself (SESS-13): it ended then, whenever End is tapped.
      const end = t.away && t.runningSince == null ? Math.min(now, t.away.at) : now;
      const session = readingSessionFromTimer(t, end, { pagesHeld: holdPages, pageSecs: how !== 'before' });
      const { durationSeconds } = session;
      if (durationSeconds < MIN_SESSION_SECONDS) return { sessionId: null, into: 'none' };
      // Too short to show anywhere (Revisely Dev): not kept, and End says so. In a revision, the clock's count under it is the day's again.
      if (how !== 'before' && durationSeconds < KEEP_SECONDS) {
        if (uid) {
          bankRevising(true);
          await timerDiscarded(uid, t.date);
        }
        return { sessionId: null, into: 'none' };
      }
      // Saved on the phone at once; it reaches the server when it can.
      const id = autoId();
      // Started on the memorizing page and ended there: held for what they mark (MEM-16), not a reading of its own yet.
      if (t.purpose === 'memorizing' && memorizingPageOpen() && uid) {
        await holdTimed(uid, { id, session });
        return { sessionId: null, into: 'held' };
      }
      // A timer run in a revision is revising time, not a reading beside it (SESS-11): into the day's session, or, ended before a page
      // of it is marked, held for the mark.
      const revised = t.pagesRevised ?? [];
      if (how !== 'before' && uid && (revised.length > 0 || t.purpose === 'revision')) {
        const reading = { id, session };
        bankRevising(true);
        await timerEnded(uid, t.date, reading, revised, timerRuns(t, end));
        const taken = await flushTime(uid, t.date, sessionMinutes, async (op, at) => void (await queueChange(op, at)));
        // Ended away from the revision, with nothing of it marked: the reading it would have been.
        if (!taken && !revisionOpen()) {
          await saveHeldReadings(
            uid,
            (d) => sessionMinutes(d) == null,
            async (op, at) => void (await queueChange(op, at)),
          );
          return { sessionId: id, into: 'reading' };
        }
        return { sessionId: null, into: taken ? 'revision' : 'held' };
      }
      await queueChange({ kind: 'reading.add', id, session });
      return { sessionId: id, into: 'reading' };
    },
    [holdPages, uid, how, sessionMinutes],
  );

  const finish = useCallback(async (): Promise<TimerSaved | null> => {
    const running = timerRef.current;
    if (!running || finishingRef.current) return null;
    finishingRef.current = true;
    const now = Date.now();
    try {
      setTimer(null);
      Notifications.cancelScheduledNotificationAsync(NOTIFICATION_ID).catch(() => {});
      // Its id: "Saved to today · Undo" takes it back (REC-1).
      return await save(running, now);
    } catch (err) {
      logger.error('Failed to save reading session', err);
      Alert.alert(t('timer.saveFailed'), t('common.pleaseTryAgain'));
      // Keep the recorded time, but paused so it doesn't keep growing.
      setTimer(pauseTimer(running, now));
      return null;
    } finally {
      finishingRef.current = false;
    }
  }, [save, setTimer]);

  // A timed session reached its target: save it and offer its day in Activity.
  const complete = useCallback(async () => {
    const running = timerRef.current;
    if (!running || finishingRef.current) return;
    hapticOf('success').catch(() => {});
    const saved = await finish();
    if (!saved) return;
    // Held by the memorizing page, which says so itself.
    if (running.purpose === 'memorizing' && memorizingPageOpen()) return;
    alertSessionSaved(running.date, running.targetSeconds ?? 0, t('timer.sessionComplete'), {
      pages: [],
      sessionId: saved.sessionId,
      into: saved.into,
    });
  }, [finish]);

  // A restart for an update waits while a timer is on (lib/updates/busy).
  const timerOn = timer != null;
  useEffect(() => {
    setBusy('timer', timerOn);
  }, [timerOn]);
  useEffect(() => () => setBusy('timer', false), []);

  // Restore a timer that was running when the app was closed.
  useEffect(() => {
    AsyncStorage.getItem(TIMER_KEY)
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw) as ActiveReadingTimer;
        timerRef.current = saved;
        setTimerState(saved);
      })
      .catch(() => {});
  }, []);

  // Thrown away from outside, unsaved: the account deleted, or its data reset or replaced (lib/time/forget). Reset on another phone, or
  // while the app was closed, it goes once the account's mark is known: what it was timing is gone (RESET-1, RESET-2).
  const drop = useCallback(() => {
    if (!timerRef.current) return;
    setTimer(null);
    Notifications.cancelScheduledNotificationAsync(NOTIFICATION_ID).catch(() => {});
  }, [setTimer]);
  useEffect(() => onTimerDropped(drop), [drop]);
  const restored = timer != null;
  useEffect(() => {
    if (!uid) return;
    const check = () => {
      const t = timerRef.current;
      if (t && madeBeforeReset(uid, t.made ?? { at: t.startedAt })) drop();
    };
    check();
    return onResetAdopted(check);
  }, [uid, restored, drop]);

  // The memorizing page the app closed on (MEM-19), and time held for a mark that never came (MEM-16).
  useEffect(() => {
    if (!uid || memorizingPageOpen()) return;
    // A session left over first: its time goes with it. What no session took is a timed reading.
    void endLeftOver(uid).then(() => saveHeld(uid));
  }, [uid]);

  // A revision's timers the app closed on, with no page of their day marked (SESS-11): readings. Once the account is here to say so.
  const here = user != null;
  useEffect(() => {
    if (!uid || !here || how === 'before' || revisionOpen()) return;
    const today = getCurrentRevisionDay(user);
    const queue = async (op: OutboxOp, at?: number) => void (await queueChange(op, at));
    void flushTime(uid, today, sessionMinutes, queue)
      .then(() => saveHeldReadings(uid, (d) => d !== today || sessionMinutes(d) == null, queue))
      .catch((err) => logger.warn('Could not save a timer as a reading; it stays held', err));
    // Once a start of the account.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, here]);

  // Watch for the target being reached — while open and on returning to the app.
  useEffect(() => {
    if (!timer || timer.targetSeconds == null || timer.runningSince == null) return;
    const check = () => {
      const t = timerRef.current;
      if (t && isTimerComplete(t, Date.now())) complete();
    };
    check();
    const interval = setInterval(check, 500);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') check();
    });
    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, [timer, complete]);

  const start = useCallback(
    (mode: ReadingTimerMode, targetSeconds: number | null, purpose?: ReadingTimerPurpose) => {
      // What the revision's clock had before it is its own (SESS-11).
      bankRevising(false);
      const next = startTimer(
        mode,
        targetSeconds,
        getCurrentRevisionDay(user),
        Date.now(),
        purpose ?? (memorizingPageOpen() ? 'memorizing' : how !== 'before' && revisionOpen() ? 'revision' : undefined),
      );
      const started = uid ? { ...next, made: madeNow(uid) } : next;
      setTimer(started);
      scheduleCompletionNotification(started);
    },
    [user, uid, setTimer, how],
  );

  const pause = useCallback(() => {
    const t = timerRef.current;
    if (!t) return;
    setTimer(pauseTimer(t, Date.now()));
    Notifications.cancelScheduledNotificationAsync(NOTIFICATION_ID).catch(() => {});
  }, [setTimer]);

  const resume = useCallback(() => {
    const t = timerRef.current;
    if (!t) return;
    const next = resumeTimer(t, Date.now());
    setTimer(next);
    scheduleCompletionNotification(next);
  }, [setTimer]);

  const discard = useCallback(() => {
    const t = timerRef.current;
    if (t && uid && how !== 'before') {
      bankRevising(true);
      void timerDiscarded(uid, t.date);
    }
    setTimer(null);
    Notifications.cancelScheduledNotificationAsync(NOTIFICATION_ID).catch(() => {});
  }, [setTimer, uid, how]);

  const notePage = useCallback(
    (page: number) => {
      const t = timerRef.current;
      if (!t || t.runningSince == null) return;
      // The first time it is seen, and how long each page stays on screen (REC-1).
      const now = Date.now();
      // Back after nobody was there: it stopped by itself, and says so (SESS-13).
      const stopped = how === 'before' ? t : stopIfAway(t, now);
      if (stopped !== t) {
        setTimer(stopped);
        return;
      }
      const seen = notePageOnScreen(notePageVisited(t, page), page, now);
      // A page turned is a sign that someone is there (SESS-13).
      const next = how === 'before' ? seen : signTimer(noteInFront(seen, page, now), now);
      if (next !== t) setTimer(next);
    },
    [setTimer, how],
  );

  // How long each page is in front (SESS-12): not once the reader is left, nor while the app is away.
  const leavePage = useCallback(() => {
    const t = timerRef.current;
    const next = t && how !== 'before' ? noteLeft(t, Date.now()) : t;
    if (next !== t) setTimer(next);
  }, [setTimer, how]);
  useEffect(() => {
    if (how === 'before') return undefined;
    const sub = AppState.addEventListener('change', (s) => {
      const t = timerRef.current;
      if (!t) return;
      const next = s === 'active' ? noteBack(t, Date.now()) : noteAway(t, Date.now());
      if (next !== t) setTimer(next);
    });
    return () => sub.remove();
  }, [setTimer, how]);

  // A stopwatch left running with nobody there stops by itself (SESS-13, Revisely Dev): at the last sign plus the same minutes time counted
  // by itself waits (SESS-10). Each touch, page turned and sound is a sign; one is kept on the phone every half minute at most.
  const keptSign = useRef(0);
  const checkAway = useCallback(() => {
    const t = timerRef.current;
    if (!t || how === 'before') return;
    const now = Date.now();
    const signed = soundNow() ? signTimer(t, now) : t;
    const next = stopIfAway(signed, now);
    if (next !== t) {
      keptSign.current = next.sign ?? 0;
      setTimer(next);
    }
  }, [how, setTimer]);
  useEffect(() => {
    if (how === 'before') return undefined;
    return onPresence((at) => {
      const t = timerRef.current;
      if (!t || t.runningSince == null) return;
      // Back after it stopped by itself: it says so first (the sign doesn't start it again).
      const stopped = stopIfAway(t, at);
      if (stopped !== t) {
        keptSign.current = stopped.sign ?? 0;
        setTimer(stopped);
        return;
      }
      const next = signTimer(t, at);
      if (next === t) return;
      if (at - keptSign.current >= SIGN_KEPT_MS) {
        keptSign.current = at;
        setTimer(next);
      } else timerRef.current = next;
    });
  }, [how, setTimer]);
  const ticking = timer != null && timer.runningSince != null && timer.targetSeconds == null && how !== 'before';
  useEffect(() => {
    if (!ticking) return undefined;
    checkAway();
    const interval = setInterval(checkAway, SIGN_KEPT_MS);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') checkAway();
    });
    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, [ticking, checkAway]);
  const sawAway = useCallback(() => {
    const t = timerRef.current;
    if (t?.away && !t.away.said) setTimer({ ...t, away: { ...t.away, said: true } });
  }, [setTimer]);

  const noteRevisedPages = useCallback(
    (pages: number[]) => {
      const t = timerRef.current;
      if (!t || t.runningSince == null) return;
      const next = addRevisedPages(t, pages);
      if (next !== t) setTimer(next);
    },
    [setTimer],
  );

  return (
    <ReadingTimerContext.Provider
      value={{ timer, start, pause, resume, finish, discard, notePage, leavePage, noteRevisedPages, sawAway }}
    >
      {children}
    </ReadingTimerContext.Provider>
  );
}

export function useReadingTimer() {
  const ctx = useContext(ReadingTimerContext);
  if (!ctx) throw new Error('useReadingTimer must be used within ReadingTimerProvider');
  return ctx;
}

/** Re-renders the caller every `intervalMs` while `active`. */
export function useNow(active: boolean, intervalMs: number = 1000): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [active, intervalMs]);
  return now;
}
