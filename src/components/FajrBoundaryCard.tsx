import React, { useMemo, useState } from 'react';
import { Alert, View } from 'react-native';
import * as Location from 'expo-location';
import { SettingSwitch } from './settings/SettingSwitch';
import { SettingsRow } from './settings/SettingsRow';
import { ActionSheet } from './v2/ActionSheet';
import { useApp } from '../context/AppContext';
import {
  FAJR_CALCULATION_METHODS,
  getFajrTimeFor,
  DEFAULT_FAJR_METHOD,
} from '../lib/fajrBoundary';
import { t, formatTime } from '../i18n';

/**
 * Settings card for the fajr-based day boundary (`compact`: the toggle alone,
 * in Settings → Prayer, where Calculation holds the method). Wires the location prompt,
 * persists coords + chosen calculation method, and surfaces today's fajr
 * time so the user can see the boundary they just configured.
 */
export function FajrBoundaryCard({ compact = false }: { compact?: boolean } = {}) {
  const { user, saveUser } = useApp();
  const [busy, setBusy] = useState(false);
  const [methodOpen, setMethodOpen] = useState(false);

  const todaysFajr = useMemo(() => {
    if (!user || !user.fajrBoundaryEnabled || !user.locationCoords) return null;
    return getFajrTimeFor(new Date(), user);
  }, [user]);

  const resetsAt = todaysFajr
    ? t('settings.fajr.resetsAt', { time: formatTime(todaysFajr) })
    : t('settings.fajr.resetsAtMidnight');

  if (!user) return null;

  const enabled = user.fajrBoundaryEnabled;
  const hasCoords = !!user.locationCoords;
  const currentMethodLabel =
    FAJR_CALCULATION_METHODS.find(
      (m) => m.id === (user.fajrCalculationMethod || DEFAULT_FAJR_METHOD),
    )?.label ?? t('prayer.methods.NorthAmerica.label');

  const requestLocation = async (): Promise<{ latitude: number; longitude: number } | null> => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        t('settings.fajr.locationNeeded'),
        t('settings.fajr.locationNeededBody'),
      );
      return null;
    }
    try {
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      return { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
    } catch (e) {
      Alert.alert(t('settings.fajr.noLocation'), e instanceof Error ? e.message : t('settings.fajr.tryLater'));
      return null;
    }
  };

  const handleToggle = async (value: boolean) => {
    setBusy(true);
    try {
      if (value) {
        let coords = user.locationCoords;
        if (!coords) coords = await requestLocation();
        if (!coords) {
          return;
        }
        await saveUser({
          ...user,
          fajrBoundaryEnabled: true,
          locationCoords: coords,
          fajrCalculationMethod: user.fajrCalculationMethod || DEFAULT_FAJR_METHOD,
        });
      } else {
        await saveUser({ ...user, fajrBoundaryEnabled: false });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRefreshLocation = async () => {
    setBusy(true);
    try {
      const coords = await requestLocation();
      if (coords) {
        await saveUser({ ...user, locationCoords: coords });
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePickMethod = async (id: string) => {
    setMethodOpen(false);
    await saveUser({ ...user, fajrCalculationMethod: id });
  };

  const method = user.fajrCalculationMethod || DEFAULT_FAJR_METHOD;

  // Settings rows: the glyph, the label (and what it does now under it), the
  // control; no dividers inside the group.
  return (
    <View testID="fajr-boundary-v2">
      <SettingsRow
        icon="moon-outline"
        label={t('settings.fajr.label')}
        subtitle={resetsAt}
        subtitleTestID="fajr-resets-at"
        rightSlot={
          <SettingSwitch
            value={enabled}
            onValueChange={handleToggle}
            disabled={busy}
            accessibilityLabel={t('settings.fajr.label')}
            testID="fajr-boundary-switch"
          />
        }
      />
      {/* In Settings → Prayer the method is under Calculation (shared with prayer times). */}
      {enabled && !compact && (
        <SettingsRow
          icon="calculator-outline"
          label={t('settings.fajr.method')}
          value={currentMethodLabel}
          onPress={() => setMethodOpen(true)}
          accessibilityLabel={t('settings.fajr.methodLabel', { method: currentMethodLabel })}
          testID="fajr-method"
        />
      )}
      <ActionSheet
        visible={methodOpen}
        onClose={() => setMethodOpen(false)}
        title={t('settings.fajr.methodTitle')}
        actions={[
          ...FAJR_CALCULATION_METHODS.map((m) => ({
            key: m.id,
            label: m.label,
            selected: method === m.id,
            onPress: () => handlePickMethod(m.id),
          })),
          {
            key: 'location',
            label: hasCoords ? t('settings.fajr.updateLocation') : t('settings.fajr.setLocation'),
            icon: 'location-outline' as const,
            section: t('settings.fajr.location'),
            onPress: handleRefreshLocation,
          },
        ]}
        testID="fajr-method-sheet"
      />
    </View>
  );
}
