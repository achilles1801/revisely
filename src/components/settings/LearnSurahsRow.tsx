import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { t } from '../../i18n';
import { START_TEXT } from '../../i18n/direction';
import { layoutV2, typeV2 } from '../../theme/v2';
import { SettingIcon } from './SettingIcon';
import { SettingSwitch } from './SettingSwitch';

/** The row's words grow this far, as the memorized pickers' rows do: uncapped, at AX5 it outgrew an SE's screen. */
export const LEARN_SURAHS_MAX_SCALE = 1.6;

/** The room beside its words: the gutters, the icon with its margin, the gaps and the switch. */
export const LEARN_SURAHS_SIDES = 2 * layoutV2.gutter + (24 + 8) + 2 * 8 + 8 + 51;

/**
 * "Learn new surahs" (BEGIN-11): Settings → Revision, for accounts that started on the beginner path. Its line says what
 * it does, or, with every surah on the path memorized, what it still adds, or, while off with as much memorized outside the
 * path as it holds (`enough`), why (BEGIN-10).
 */
export function LearnSurahsRow({
  on,
  done,
  enough,
  onChange,
}: {
  on: boolean;
  done: boolean;
  enough: boolean;
  onChange: (on: boolean) => void;
}) {
  const { palette } = useTheme();
  const line = done ? t('beginner.setting.lineDone') : enough && !on ? t('beginner.setting.lineEnough') : t('beginner.setting.line');
  return (
    <View style={styles.row} testID="learn-surahs-row">
      <SettingIcon name="school-outline" />
      <View style={styles.words}>
        <Text style={[typeV2.body, START_TEXT, { color: palette.text }]} maxFontSizeMultiplier={LEARN_SURAHS_MAX_SCALE} testID="learn-surahs-title">
          {t('beginner.setting.title')}
        </Text>
        <Text style={[typeV2.meta, START_TEXT, { color: palette.secondary }]} maxFontSizeMultiplier={LEARN_SURAHS_MAX_SCALE} testID="learn-surahs-line">
          {line}
        </Text>
      </View>
      <SettingSwitch value={on} onValueChange={onChange} accessibilityLabel={t('beginner.setting.title')} testID="learn-surahs-switch" />
    </View>
  );
}

const styles = StyleSheet.create({
  // As Settings' other icon rows (SettingsScreen's iconRow).
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingVertical: 12,
    paddingHorizontal: layoutV2.gutter,
    gap: 8,
  },
  words: { flex: 1, marginEnd: 8 },
});
