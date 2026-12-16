import React from 'react';
import { SettingSwitch } from './settings/SettingSwitch';
import { SettingsRow } from './settings/SettingsRow';
import { CarryOverMode, DEFAULT_CARRY_OVER_MODE } from '../lib/carryOver';
import { t } from '../i18n';

/**
 * Settings row: how "Add to today" (yesterday's leftovers) makes room. The
 * subtitle explains the choice.
 */
export function CarryOverSetting({
  mode,
  onChange,
}: {
  mode: CarryOverMode | undefined;
  onChange: (mode: CarryOverMode) => void;
}) {
  const keepAmount = (mode ?? DEFAULT_CARRY_OVER_MODE) === 'shift';

  // No info buttons: the line under the label says what the switch does as it
  // is now set.
  return (
    <SettingsRow
      icon="arrow-redo-outline"
      label={t('plan.carryOver.label')}
      subtitle={keepAmount ? t('plan.carryOver.keep') : t('plan.carryOver.add')}
      subtitleTestID="carry-over-explainer"
      rightSlot={
        <SettingSwitch
          value={keepAmount}
          onValueChange={(v) => onChange(v ? 'shift' : 'add')}
          accessibilityLabel={t('plan.carryOver.label')}
        />
      }
    />
  );
}
