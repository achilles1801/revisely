// The one quiet offer of a goal (MEM-17, Revisely Dev): a line under today's Memorized entry the first time there is one, never
// again after (lib/memorizing/offer). Its link opens the goal's sheet, and the line then says the goal.

import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { t } from '../../i18n';
import { useMemorizing } from '../../hooks/useMemorizing';
import { goalNote } from '../../lib/howLong/words';
import { counting } from '../../lib/release/countTime';
import { goalWords, type MemorizingGoal, type Weekday } from '../../lib/memorizing/goal';
import { takeGoalOffer } from '../../lib/memorizing/offer';
import { withGoal } from '../../lib/memorizing/prefs';
import { logger } from '../../lib/logger';
import { GoalSheet } from './GoalSheet';

/** `due`: today's page, with something memorized. Null until it's due, and once it was shown. */
export function useGoalOffer(uid: string | undefined, today: string, due: boolean) {
  const { user } = useApp();
  const { on, prefs, kept: was, save } = useMemorizing();
  const [shown, setShown] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [kept, setKept] = useState<string | null>(null);
  const asked = useRef(false);
  // Not for one who took the line off Home (HOME-12).
  const ready = uid != null && on && due && !prefs && !was?.hidden;
  useEffect(() => {
    if (!ready || asked.current || !uid) return;
    asked.current = true;
    let gone = false;
    void takeGoalOffer(uid).then((first) => {
      if (first && !gone) setShown(true);
    });
    return () => {
      gone = true;
    };
  }, [ready, uid]);
  if (!shown || (prefs && !kept)) return null;
  const keep = (goal: MemorizingGoal, rest: Weekday[]) => {
    setKept(goalWords(goal, rest, true));
    save(withGoal(was, goal, rest, today)).catch((err) => {
      logger.warn('Could not keep the memorizing goal', err);
      setKept(null);
    });
  };
  return {
    /** The line: the offer, or the goal once set. */
    text: kept ? t('activity.memorizing.goal.kept', { goal: kept }) : t('activity.memorizing.goal.offer'),
    link: kept ? null : { label: t('activity.memorizing.goal.set'), onPress: () => setSheet(true) },
    sheet: <GoalSheet visible={sheet} onClose={() => setSheet(false)} goal={prefs?.goal ?? null} rest={was?.rest ?? []} onSave={keep} takes={(goal) => goalNote(goal, null, counting(user) !== 'off')} />,
  };
}
