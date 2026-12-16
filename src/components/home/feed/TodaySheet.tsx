// What Home's ring opens (HOME-15, Revisely Dev; Majd, Dec 2 2026: "“Today ›” inside the ring: Chosen"): the rest of today, one tap
// away so Home itself is one ring, one title, one line and one button. The revision's pages and where they start (Change: Jump to), the
// catch-up (HOME-5), the next day's pages ahead, and the goal's offer (HOME-12). Each acts once the sheet has gone (SHEET-1). Nothing of
// memorizing beyond that offer: Home's memorizing card has it (HOME-16; Majd, Dec 7 2026: "is the whole memorized stuff even needed on
// that pop up? it's redundant since we already show it on home"). The offer's words and × act once Today has gone too: the goal's
// sheet is Home's, and waited behind Today's turn until Today was closed by hand (SHEET-1).

import React, { useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../v2/Text';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { between, t } from '../../../i18n';
import { forwardIcon } from '../../../i18n/direction';
import { NBSP, type TodayLines, type TodayStatus } from '../../../lib/todayLines';
import { typeV2 } from '../../../theme/v2';
import { FirstWords } from '../../v2/FirstWords';
import { Sheet } from '../../v2/Sheet';
import { Tap } from '../../v2/Tap';
import { SetGoalLine } from '../../memorizing/SetGoalLine';

export function TodaySheet({
  visible,
  onClose,
  lines,
  title,
  status,
  onJump,
  catchUp,
  onCarryOver,
  carrying,
  ahead,
  onAhead,
  goal,
}: {
  visible: boolean;
  onClose: () => void;
  lines: TodayLines;
  title: string;
  status: TodayStatus;
  onJump: () => void;
  catchUp: { title: string; label: string } | null;
  onCarryOver: () => void;
  carrying: boolean;
  ahead: { text: string; label: string } | null;
  onAhead?: () => void;
  /** The goal's offer (HOME-12): its line's actions, each run once Today has gone. */
  goal?: { onSet: () => void; onDismiss: () => void } | null;
}) {
  const { palette } = useTheme();
  const then = useRef<(() => void) | null>(null);
  const after = (act: () => void) => () => {
    then.current = act;
    onClose();
  };
  const hidden = () => {
    const act = then.current;
    then.current = null;
    act?.();
  };
  const done = status === 'completed';
  return (
    <Sheet visible={visible} onClose={onClose} onHidden={hidden} title={t('home.today.sheetTitle')} headerRule="full" scroll testID="today-sheet">
      <View style={styles.body}>
        {lines.empty ? null : (
          <Tap
            onPress={after(onJump)}
            accessibilityRole="button"
            accessibilityLabel={lines.label}
            accessibilityHint={t('home.today.changeHint')}
            style={styles.row}
            testID="today-sheet-revision"
          >
            <Text style={[typeV2.name, { color: palette.text }]} maxFontSizeMultiplier={1.6}>
              {done ? t('home.today.ringDone') : title}
            </Text>
            <FirstWords words={lines.words} testID="today-sheet-first-words" />
            <Text style={[typeV2.body, { color: palette.secondary }]} maxFontSizeMultiplier={1.6} testID="today-sheet-detail">
              {lines.brief}
              {lines.brief ? between('held') : ''}
              <Text style={{ color: palette.accentText }}>{t('home.today.change')}</Text>
            </Text>
          </Tap>
        )}
        {catchUp ? (
          <Tap
            onPress={after(onCarryOver)}
            disabled={carrying}
            accessibilityRole="button"
            accessibilityLabel={t('home.today.addToTodayLabel', { line: catchUp.label })}
            style={[styles.row, styles.rule, { borderTopColor: palette.separator }]}
            testID="today-sheet-carry-over"
          >
            <Text style={[typeV2.body, { color: palette.text }]} maxFontSizeMultiplier={1.6}>
              {catchUp.title}
              {NBSP}
              {NBSP}
              <Text style={{ color: palette.accentText, fontWeight: '600' }}>{t('home.today.addToToday').split(' ').join(NBSP)}</Text>
            </Text>
          </Tap>
        ) : null}
        {ahead && onAhead ? (
          <Tap
            onPress={after(onAhead)}
            accessibilityRole="button"
            accessibilityLabel={ahead.label}
            style={[styles.row, styles.rule, { borderTopColor: palette.separator }]}
            testID="today-sheet-ahead"
          >
            <Text style={[typeV2.body, { color: palette.text }]} maxFontSizeMultiplier={1.6}>
              {ahead.text}
              {NBSP}
              <Ionicons name={forwardIcon()} size={14} color={palette.secondary} allowFontScaling />
            </Text>
          </Tap>
        ) : null}
        {goal ? (
          <View style={[styles.row, styles.rule, { borderTopColor: palette.separator }]}>
            <SetGoalLine onSet={after(goal.onSet)} onDismiss={after(goal.onDismiss)} />
          </View>
        ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingBottom: 12 },
  row: { paddingVertical: 14, gap: 3, alignItems: 'flex-start' },
  rule: { borderTopWidth: StyleSheet.hairlineWidth },
});
