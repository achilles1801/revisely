// The time of the revision on screen (SESS-10, SESS-11, Revisely Dev): its clock when time is counted by itself, and the timer's when
// one runs, into the day's session (lib/time/revising), and how long each page was in front. In the store app, nothing: its saves count their own minutes, as before.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useApp } from '../context/AppContext';
import { useReadingTimer } from '../context/ReadingTimerContext';
import { counting } from '../lib/release/countTime';
import { logger } from '../lib/logger';
import { queueChange } from '../lib/offline/queue';
import {
  MAX_STILL,
  counted,
  countedUpTo,
  pauseClock,
  resumeClock,
  signOn,
  startClock,
  takeFrom,
  type Clock,
} from '../lib/time/clock';
import { addCounted, addTimedPages, flushTime, revisionOpened, saveHeldReadings } from '../lib/time/revising';
import { notePresence } from '../lib/time/presence';

/** What is counted is kept on the phone this often, so an app closed on a page loses half a minute at most. */
const KEEP_MS = 30_000;
const STILL = MAX_STILL.revise;

export interface RevisingTime {
  /** A touch on the page. */
  touched: () => void;
  /** Pages just marked. */
  marked: (pages: readonly number[]) => void;
  /** What is counted goes into the day's session, if it has one. */
  flush: () => Promise<void>;
  /** The revision is being left. */
  leave: () => Promise<void>;
  /** What the clock counted in this sitting (ms), and its pause (SESS-16: the clock on the page). */
  sittingMs: () => number;
  paused: boolean;
  setPaused: (paused: boolean) => void;
}

export function useRevisingTime({
  day,
  page,
  reading,
  sound,
}: {
  /** The session's revision day; null while it loads. */
  day: string | null;
  page: number | null;
  /** A page is in front: the screen has the focus, and isn't at its end card. */
  reading: boolean;
  /** A recitation plays, or they are being recorded or listened to: someone is there without a touch. */
  sound: boolean;
}): RevisingTime {
  const { user, sessionMinutes } = useApp();
  const { timer } = useReadingTimer();
  const uid = user?.id ?? null;
  const how = counting(user);
  const on = how !== 'before' && uid != null && day != null;
  const clock = useRef<Clock | null>(null);
  const now = useRef({ uid, day, timerOn: timer != null, counts: how === 'on', sound, sessionMinutes });
  now.current = { uid, day, timerOn: timer != null, counts: how === 'on', sound, sessionMinutes };
  /** The page whose time is running: what is counted before it changes is its own (SESS-12). */
  const timing = useRef(page);
  /** What it has banked in this sitting (ms): the clock on the page shows it with what is running (SESS-16). */
  const sitting = useRef(0);
  /** Paused by hand, from the clock on the page: nothing counts until it goes on, a touch or a sound neither (SESS-16). */
  const [paused, setPaused] = useState(false);

  /** What the clock has goes to the day's count; `underTimer`: whose stretch it was. */
  const bank = useCallback((underTimer = now.current.timerOn) => {
    const { uid: who, day: of, counts } = now.current;
    if (!clock.current || !who || !of) return;
    const at = Date.now();
    // Where the stretch it counted ends: no later than the last sign plus STILL (SESS-11 counts overlaps by it).
    const end = countedUpTo(clock.current, at, STILL);
    const taken = takeFrom(clock.current, at, STILL);
    clock.current = taken.clock;
    sitting.current += taken.ms;
    void addCounted(who, of, taken.ms, underTimer, { page: timing.current, counts, at: end });
  }, []);

  useEffect(() => (on ? revisionOpened(bank) : undefined), [on, bank]);

  const [front, setFront] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setFront(s === 'active'));
    return () => sub.remove();
  }, []);

  const flush = useCallback(async () => {
    bank();
    const { uid: who, day: of } = now.current;
    if (!on || !who || !of) return;
    await flushTime(
      who,
      of,
      (d) => now.current.sessionMinutes(d),
      async (op, at) => void (await queueChange(op, at)),
    ).catch((err) => logger.warn('Could not add the time revised', err));
  }, [bank, on]);

  // It runs while time is counted and a page is in front, the app too. Not counted, while a timer runs: the minutes are the timer's, and
  // how long each page was in front is the clock's (SESS-12).
  const running = on && (how === 'on' || timer?.runningSince != null) && reading && front && !paused;
  useEffect(() => {
    if (!running) return;
    clock.current = clock.current ? resumeClock(clock.current, Date.now()) : startClock(Date.now());
    const tick = setInterval(() => {
      if (now.current.sound && clock.current) clock.current = signOn(clock.current, Date.now(), STILL);
      bank();
    }, KEEP_MS);
    return () => {
      clearInterval(tick);
      if (clock.current) clock.current = pauseClock(clock.current, Date.now(), STILL);
      bank();
    };
  }, [running, bank]);

  const touched = useCallback(() => {
    if (clock.current) clock.current = signOn(clock.current, Date.now(), STILL);
  }, []);
  // A page turned: what came before it is the page's that was there. Then that, and a sound starting or ending, is a sign.
  useEffect(() => {
    if (timing.current !== page) {
      bank();
      // A page turned is a sign that someone is there for the timer too (SESS-13), however it turned.
      if (timing.current != null) notePresence();
    }
    timing.current = page;
    touched();
  }, [page, sound, touched, bank]);

  const marked = useCallback((pages: readonly number[]) => {
    const { uid: who, day: of, counts, timerOn } = now.current;
    if (counts && who && of) void addTimedPages(who, of, pages, timerOn);
  }, []);

  const leave = useCallback(async () => {
    const { uid: who } = now.current;
    await flush();
    if (!on || !who) return;
    // Timers ended here with nothing marked: readings, as they would have been.
    const of = now.current.day;
    await saveHeldReadings(
      who,
      (d) => d !== of || now.current.sessionMinutes(d) == null,
      async (op, at) => void (await queueChange(op, at)),
    ).catch((err) => logger.warn('Could not save a timer as a reading; it stays held', err));
  }, [flush, on]);

  const sittingMs = useCallback(
    () => sitting.current + (clock.current ? counted(clock.current, Date.now(), STILL) : 0),
    [],
  );

  return useMemo(
    () => ({ touched, marked, flush, leave, sittingMs, paused, setPaused }),
    [touched, marked, flush, leave, sittingMs, paused],
  );
}
