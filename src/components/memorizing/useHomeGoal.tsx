// "Set a memorizing goal" under Home's ring (HOME-12, Revisely Dev): for an account that never had a goal, until one is set or the
// line is dismissed. Its sheet and what it says are drawn by Home; with no line and nothing to say there is none of it.

import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../context/AppContext';
import { useTheme } from '../../context/ThemeContext';
import { useMemorizing } from '../../hooks/useMemorizing';
import { loadMemorizingYear } from '../../hooks/useMemorizingYear';
import { t } from '../../i18n';
import { goalNote } from '../../lib/howLong/words';
import { counting } from '../../lib/release/countTime';
import { goalWords, type MemorizingGoal, type Weekday } from '../../lib/memorizing/goal';
import { DISMISSED, isDismissed, offeredOnHome, withGoal, type MemorizingKept } from '../../lib/memorizing/prefs';
import { logger } from '../../lib/logger';
import { typeV2 } from '../../theme/v2';
import { UndoToast } from '../revision/UndoToast';
import { Tap } from '../v2/Tap';
import { GoalSheet } from './GoalSheet';

/** It grows as the quiet lines over it do (TodayRing). */
const LINE_MAX_SCALE = 1.6;

/** The line itself: its words, and × beside them, each 44 pt to the touch; the words stay in the middle. */
export function SetGoalLine({ onSet, onDismiss }: { onSet: () => void; onDismiss: () => void }) {
  const { palette } = useTheme();
  return (
    <View style={styles.line} testID="home-set-goal-line">
      <View style={styles.side} />
      <Tap onPress={onSet} accessibilityRole="button" style={styles.words} testID="home-set-goal">
        <Text style={[typeV2.meta, styles.center, { color: palette.accentText }]} maxFontSizeMultiplier={LINE_MAX_SCALE}>
          {t('activity.memorizing.goal.set')}
        </Text>
      </Tap>
      <Tap onPress={onDismiss} accessibilityRole="button" accessibilityLabel={t('home.memorizing.dismiss')} style={styles.side} testID="home-set-goal-dismiss">
        <Ionicons name="close" size={16} color={palette.secondary} />
      </Tap>
    </View>
  );
}

export function useHomeGoal(today: string, bottomInset: number) {
  const { user } = useApp();
  const { on, kept, save } = useMemorizing();
  // Drawn from the first tap until it has closed: the goal is kept, and the line gone, while it still closes.
  const [sheet, setSheet] = useState<'none' | 'open' | 'closing'>('none');
  const [said, setSaid] = useState<{ text: string; undo?: () => void } | null>(null);
  const takes = (goal: MemorizingGoal) => goalNote(goal, counting(user) !== 'off');
  const offered = on && offeredOnHome(kept);
  // As it is kept when Undo is tapped: a goal set meanwhile (another phone, Memorization's page) stays.
  const latest = useRef(kept);
  latest.current = kept;
  // Read while they choose, so the place Home first shows is after their latest entry: without the year it goes by the pages' dates,
  // and changed to another surah a moment after Save. Not before: nothing is read for someone who only sees the line.
  const choosing = offered && sheet === 'open';
  useEffect(() => {
    if (choosing) loadMemorizingYear(today).catch((err) => logger.log('[memorizing] the year was not read', err));
  }, [choosing, today]);
  const put = (next: MemorizingKept | null, then: () => void) => {
    save(next)
      .then(then)
      .catch((err) => {
        logger.warn('Could not keep what was chosen about a memorizing goal', err);
        setSaid({ text: t('activity.memorizing.goal.couldnt') });
      });
  };
  const keep = (goal: MemorizingGoal, rest: Weekday[]) =>
    put(withGoal(kept, goal, rest, today), () => setSaid({ text: t('activity.memorizing.goal.kept', { goal: goalWords(goal, rest, true) }) }));
  const undo = () => {
    if (latest.current && isDismissed(latest.current)) put(null, () => undefined);
  };
  const dismiss = () => put(DISMISSED, () => setSaid({ text: t('home.memorizing.dismissed'), undo }));

  const set = () => setSheet('open');
  return {
    line: offered ? <SetGoalLine onSet={set} onDismiss={dismiss} /> : null,
    // The same offer for Today (HOME-15), which runs each once it has gone (SHEET-1).
    offer: offered ? { onSet: set, onDismiss: dismiss } : null,
    extras:
      sheet !== 'none' || said ? (
        <>
          <GoalSheet visible={sheet === 'open'} onClose={() => setSheet('closing')} onHidden={() => setSheet('none')} goal={null} rest={[]} onSave={keep} takes={takes} />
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

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch', marginTop: 4 },
  side: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  words: { flexShrink: 1, minHeight: 44, justifyContent: 'center' },
  center: { textAlign: 'center', fontWeight: '600' },
});
