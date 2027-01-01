// Home moves an account from before to the mushaf's own ajzaʼ (SCHED-2, lib/juzSwitch), once, when nothing is in the way.

import { useCallback, useEffect, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useApp } from '../context/AppContext';
import { forgetNotMoved, reportNotMoved } from '../lib/juzSwitchReport';
import { forgetWait, waitedLongEnough } from '../lib/juzSwitchWait';
import { logger } from '../lib/logger';
import { juzDaysSwitchEnabled } from '../lib/release/juzDaysSwitch';

export function useJuzSwitch({
  day,
  ready,
  offered,
}: {
  /** The revision day. */
  day: string;
  /** Home has read everything it shows, and no sheet of its own is changing the schedule. */
  ready: boolean;
  /** Missed pages are on offer ("Add to today"): the move would end the offer, so it waits, a week at most. */
  offered: boolean;
}): void {
  const { user, pages, logs, pendingChanges, offline, onboardingComplete, moveToMushafJuz } = useApp();
  const uid = user?.id;
  // Absent: an account from before, not moved yet. Null: one put back, which stays as it is.
  const toMove = juzDaysSwitchEnabled() && user != null && user.juzDays === undefined && onboardingComplete;
  const busy = useRef(false);
  /** The account and day it was refused or had to wait on: tried again on another day, or when the app next starts. */
  const notToday = useRef<string | null>(null);

  // Only with Home in front: a schedule editor open over it was opened on the days as they were. Kept in a ref, so a swipe
  // between tabs renders nothing.
  const inFront = useRef(false);
  const attempt = () => {
    if (!inFront.current || !toMove || !uid || !ready || offline || pendingChanges > 0 || busy.current) return;
    const key = `${uid}:${day}`;
    if (notToday.current === key) return;
    busy.current = true;
    void (async () => {
      try {
        if (offered && !(await waitedLongEnough(uid, day))) return;
        const moved = await moveToMushafJuz();
        if (moved === 'waits') {
          notToday.current = key;
          await reportNotMoved(uid, day, 'today_added');
        } else if (moved === 'moved') {
          await Promise.all([forgetWait(uid), forgetNotMoved(uid)]);
        }
      } catch (err) {
        notToday.current = key;
        logger.warn('Could not move the plan to the mushaf’s own juz', err);
        // Refused by the rules (the fullest accounts, on some days), not a lost connection.
        if ((err as { code?: string } | null)?.code === 'permission-denied') await reportNotMoved(uid, day, 'refused');
      } finally {
        busy.current = false;
      }
    })();
  };
  const latest = useRef(attempt);
  latest.current = attempt;
  useFocusEffect(
    useCallback(() => {
      inFront.current = true;
      latest.current();
      return () => {
        inFront.current = false;
      };
    }, []),
  );
  // `pages` and `logs`: asked again once the server's answer is in ('notYet').
  useEffect(() => latest.current(), [toMove, uid, day, ready, offered, offline, pendingChanges, pages, logs]);
}
