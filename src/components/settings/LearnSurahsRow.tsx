import React from 'react';
import { t } from '../../i18n';
import { SettingsRow } from './SettingsRow';
import { SettingSwitch } from './SettingSwitch';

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
  const line = done ? t('beginner.setting.lineDone') : enough && !on ? t('beginner.setting.lineEnough') : t('beginner.setting.line');
  return (
    <SettingsRow
      icon="school-outline"
      label={t('beginner.setting.title')}
      subtitle={line}
      subtitleTestID="learn-surahs-line"
      rightSlot={<SettingSwitch value={on} onValueChange={onChange} accessibilityLabel={t('beginner.setting.title')} testID="learn-surahs-switch" />}
      testID="learn-surahs-row"
    />
  );
}
