// "Set a memorizing goal" (MEM-17, Revisely Dev): the way in, at the top of Memorization's page while there is no goal.

import React from 'react';
import { StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { t } from '../../i18n';
import { forwardIcon } from '../../i18n/direction';
import { typeV2 } from '../../theme/v2';
import { ChromeText } from '../activity/ChromeText';
import { Tap } from '../v2/Tap';

export function SetGoalRow({ onPress }: { onPress: () => void }) {
  const { palette } = useTheme();
  return (
    <Tap onPress={onPress} accessibilityRole="button" accessibilityLabel={t('activity.memorizing.goal.set')} style={[styles.row, { borderBottomColor: palette.separator }]} testID="memorizing-set-goal">
      <Ionicons name="flag-outline" size={24} color={palette.text} />
      <ChromeText style={[typeV2.body, styles.flex, { color: palette.text }]}>{t('activity.memorizing.goal.set')}</ChromeText>
      <Ionicons name={forwardIcon()} size={16} color={palette.secondary} />
    </Tap>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 52, paddingBottom: 12, marginBottom: 14, borderBottomWidth: StyleSheet.hairlineWidth },
});
