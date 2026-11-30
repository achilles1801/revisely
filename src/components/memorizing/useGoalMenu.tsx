// Memorization's goal (MEM-17, Revisely Dev): ⋯ in its header while there is one (Goal, Remove goal), and the sheet that sets and
// changes it, with a line that says it was kept. Everything of it is drawn by the screen that calls this.

import React, { useRef, useState } from 'react';
import { t } from '../../i18n';
import { useMemorizing } from '../../hooks/useMemorizing';
import { goalWords, type MemorizingGoal, type Weekday } from '../../lib/memorizing/goal';
import { withGoal, withoutGoal, type MemorizingKept } from '../../lib/memorizing/prefs';
import { logger } from '../../lib/logger';
import { UndoToast } from '../revision/UndoToast';
import { ActionSheet } from '../v2/ActionSheet';
import { IconButton } from '../v2/TopBar';
import { GoalSheet } from './GoalSheet';

export function useGoalMenu(today: string, bottomInset: number) {
  const { on, prefs, kept, save } = useMemorizing();
  const [menu, setMenu] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [said, setSaid] = useState<{ text: string; undo?: () => void } | null>(null);
  // As it is kept when Undo is tapped: what changed since (another phone, a break) isn't put back over.
  const latest = useRef(kept);
  latest.current = kept;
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
    save(withoutGoal(prefs))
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
            ...(prefs
              ? [
                  prefs.hidden
                    ? { key: 'show', label: t('activity.memorizing.goal.show'), icon: 'eye-outline' as const, onPress: () => hide(false) }
                    : { key: 'hide', label: t('activity.memorizing.goal.hide'), subtitle: t('activity.memorizing.goal.hideDetail'), icon: 'eye-off-outline' as const, onPress: () => hide(true) },
                ]
              : []),
            { key: 'remove', label: t('activity.memorizing.goal.remove'), icon: 'trash-outline', destructive: true, onPress: remove },
          ]}
          testID="memorizing-menu-sheet"
        />
        <GoalSheet visible={sheet} onClose={() => setSheet(false)} goal={prefs?.goal ?? null} rest={kept?.rest ?? []} onSave={keep} />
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
