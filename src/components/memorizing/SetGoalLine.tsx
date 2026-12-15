// "Set a memorizing goal" (HOME-12): the line alone, under the store app's ring and in Today (HOME-15). Apart from useHomeGoal so Today
// draws it without the account and its goal (what useHomeGoal reads).

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { t } from '../../i18n';
import { typeV2 } from '../../theme/v2';
import { Tap } from '../v2/Tap';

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

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch', marginTop: 4 },
  side: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  words: { flexShrink: 1, minHeight: 44, justifyContent: 'center' },
  center: { textAlign: 'center', fontWeight: '600' },
});
