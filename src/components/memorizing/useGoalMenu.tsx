// Memorization's goal (MEM-17, Revisely Dev): ⋯ in its header while there is one (Goal, Remove goal), and the sheet that sets and
// changes it, with a line that says it was kept. Everything of it is drawn by the screen that calls this.

import React, { useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { t } from '../../i18n';
import { useMemorizing } from '../../hooks/useMemorizing';
import { useKeptYear } from '../../hooks/useMemorizingYear';
import { useUsual } from '../../hooks/useUsual';
import { goalNote } from '../../lib/howLong/words';
import { counting } from '../../lib/release/countTime';
import { goalWords, type MemorizingGoal, type Weekday } from '../../lib/memorizing/goal';
import { sinceBack, withBreak, withGoal, withoutBreak, withoutGoal, type MemorizingKept } from '../../lib/memorizing/prefs';
import { markedDays } from '../../lib/memorizing/year';
import { logger } from '../../lib/logger';
import { UndoToast } from '../revision/UndoToast';
import { ActionSheet } from '../v2/ActionSheet';
import { IconButton } from '../v2/TopBar';
import { GoalSheet } from './GoalSheet';

export function useGoalMenu(today: string, bottomInset: number) {
  const { user } = useApp();
  const { on, prefs, kept: asKept, save } = useMemorizing();
  // What is changed is changed from what holds: a break that a mark has ended isn't kept as one past it (MEM-18).
  const year = useKeptYear(user?.id, prefs != null);
  const marked = useMemo(() => markedDays(year?.items ?? []), [year]);
  const kept = useMemo(() => (asKept ? sinceBack(asKept, marked) : null), [asKept, marked]);
  const onBreak = kept?.pausedOn != null;
  const usual = useUsual();
  const takes = (goal: MemorizingGoal) => goalNote(goal, usual?.memorize ?? null, counting(user) !== 'off');
  const [menu, setMenu] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [said, setSaid] = useState<{ text: string; undo?: () => void } | null>(null);
  // As it is kept when Undo is tapped: what changed since (another phone, a break) isn't put back over.
  const latest = useRef(kept);
  latest.current = asKept;
  const put = (next: MemorizingKept) => {
    save(next).catch((err) => {
      logger.warn('Could not keep the memorizing goal', err);
      setSaid({ text: t('activity.memorizing.goal.couldnt') });
    });
  };

  const keep = (goal: MemorizingGoal, rest: Weekday[]) => {
    save(withGoal(kept, goal, rest, today))
      .then(() => setSaid({ text: t('activity.memorizing.goal.kept', { goal: goalWords(goal, rest, true) }) }))
      .catch((err) => {
        logger.warn('Could not keep the memorizing goal', err);
        setSaid({ text: t('activity.memorizing.goal.couldnt') });
      });
  };
  // At once, with Undo (the app's other undoable changes). What went with the goal stays kept: the days off, a break, what held before.
  const remove = () => {
    if (!prefs) return;
    const { goal } = prefs;
    save(withoutGoal(asKept ?? prefs))
      .then(() => setSaid({ text: t('activity.memorizing.goal.removed'), undo: () => latest.current && put({ ...latest.current, goal }) }))
      .catch((err) => {
        logger.warn('Could not remove the memorizing goal', err);
        setSaid({ text: t('activity.memorizing.goal.couldnt') });
      });
  };
  const hide = (hidden: boolean) => prefs && put({ ...prefs, hidden });

  return {
    /** There is a goal. */
    on: prefs != null,
    /** A goal can be set: the account has memorizing, and no goal yet. */
    open: on && !prefs ? () => setSheet(true) : undefined,
    /** The goal set, or changed (the time tab, ACT-59). */
    edit: on ? () => setSheet(true) : undefined,
    button: prefs ? <IconButton icon="ellipsis-horizontal" onPress={() => setMenu(true)} label={t('activity.memorizing.goal.menu')} testID="memorizing-menu" /> : null,
    sheets: on ? (
      <>
        <ActionSheet
          visible={menu}
          onClose={() => setMenu(false)}
          title={t('activity.memorizing.goal.menuTitle')}
          actions={[
            {
              key: 'goal',
              label: t('activity.memorizing.goal.goal'),
              subtitle: prefs ? goalWords(prefs.goal, prefs.rest) : undefined,
              icon: 'flag-outline',
              onPress: () => setSheet(true),
            },
            ...(prefs && kept
              ? [
                  onBreak
                    ? { key: 'back', label: t('home.memorizing.imBack'), icon: 'play-outline' as const, onPress: () => put(withoutBreak(kept, today)) }
                    : { key: 'break', label: t('activity.memorizing.streak.break'), subtitle: t('activity.memorizing.streak.breakDetail'), icon: 'pause-outline' as const, onPress: () => put(withBreak(kept, today, marked.has(today))) },
                  prefs.hidden
                    ? { key: 'show', label: t('activity.memorizing.goal.show'), icon: 'eye-outline' as const, onPress: () => hide(false) }
                    : { key: 'hide', label: t('activity.memorizing.goal.hide'), subtitle: t('activity.memorizing.goal.hideDetail'), icon: 'eye-off-outline' as const, onPress: () => hide(true) },
                ]
              : []),
            { key: 'remove', label: t('activity.memorizing.goal.remove'), icon: 'trash-outline', destructive: true, onPress: remove },
          ]}
          testID="memorizing-menu-sheet"
        />
        <GoalSheet visible={sheet} onClose={() => setSheet(false)} goal={prefs?.goal ?? null} rest={kept?.rest ?? []} onSave={keep} takes={takes} />
        <UndoToast
          visible={said != null}
          message={said?.text ?? ''}
          onUndo={
            said?.undo
              ? () => {
                  const { undo } = said;
                  setSaid(null);
                  undo?.();
                }
              : undefined
          }
          duration={said?.undo ? 6000 : 4000}
          onDismiss={() => setSaid(null)}
          bottomInset={bottomInset}
        />
      </>
    ) : null,
  };
}
