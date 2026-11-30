// A button's done state once its pages go first tomorrow (ACT-24): quiet, with a check, not tappable twice. On a custom plan,
// "Add to plan" is under it, the deliberate step to keep them in the plan.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { radiusV2, typeV2 } from '../../theme/v2';
import { t } from '../../i18n';
import { AddToPlanLink } from './AddToPlanLink';
import { ChromeText } from './ChromeText';

export function FirstTomorrowDone({ pill, testID, onAddToPlan, centred }: { pill?: boolean; testID: string; onAddToPlan?: () => void; centred?: boolean }) {
  const { palette } = useTheme();
  if (onAddToPlan) {
    return (
      <View style={[styles.stack, centred && styles.stackCentred]}>
        <FirstTomorrowDone pill={pill} testID={testID} centred={centred} />
        <AddToPlanLink onPress={onAddToPlan} testID={testID.replace(/-done$/, '-add-to-plan')} />
      </View>
    );
  }
  return (
    <View
      style={pill ? [styles.pill, centred && styles.pillCentred, { borderColor: palette.separator }] : styles.link}
      accessible
      accessibilityRole="text"
      accessibilityLabel={t('activity.insights.goesFirstTomorrow')}
      testID={testID}
    >
      <Ionicons name="checkmark" size={16} color={palette.secondary} />
      <ChromeText style={[typeV2.name, { color: palette.secondary }]}>{t('activity.insights.firstTomorrow')}</ChromeText>
    </View>
  );
}

const styles = StyleSheet.create({
  link: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stack: { alignItems: 'flex-end', gap: 6 },
  stackCentred: { alignItems: 'center' },
  pill: {
    flexDirection: 'row',
    gap: 6,
    alignSelf: 'flex-start',
    minHeight: 36,
    borderRadius: radiusV2.pill,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  // Under the sun, in its button's place and height.
  pillCentred: { alignSelf: 'center', minHeight: 48, borderRadius: 24, paddingHorizontal: 26, marginTop: 0 },
});
