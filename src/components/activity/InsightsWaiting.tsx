// Where a section's figures will be (BEHAVIOUR.md ACT-36): nothing, until they can be true; with no connection, why.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { t } from '../../i18n';
import { layoutV2, typeV2 } from '../../theme/v2';
import { ChromeText } from './ChromeText';

export function InsightsWaiting({ why }: { why?: 'reading' | 'offline' | null }) {
  const { palette } = useTheme();
  return (
    <View style={styles.waiting} testID="insights-waiting">
      {why === 'offline' ? <ChromeText style={[typeV2.meta, { color: palette.secondary }]}>{t('common.checkConnection')}</ChromeText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // About a section's figure and chart, so what follows doesn't jump far.
  waiting: { minHeight: 160, paddingHorizontal: layoutV2.gutter, paddingTop: layoutV2.rowPad },
});
