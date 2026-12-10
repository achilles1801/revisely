// Settings → On-device model's first section (RECITE-52, Revisely Dev; Majd, Dec 10 2026: "i don't know what model im
// using in dev like if the fixes are in or not"): what's on in this build, in plain words. The app update running, the
// phone's engine and the pack it has open, then each fix on with the day it reached Dev, and the Testing switches on.

import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { layoutV2, typeV2 } from '../../theme/v2';
import { formatDate, t } from '../../i18n';
import { currentRelease } from '../../lib/releaseInfo';
import * as engineModule from '../../lib/onDevice/engine';
import { openEngineInfo } from '../../lib/onDevice/engine';
import { useReciteCheckSettings } from '../../lib/reciteCheck/settings';
import { onDay, runningNow, whatsOn, type OnItem } from '../../lib/reciteLive/whatsOn';

/** `refresh`: changes when the engine may have opened since (the bench's self-check), so its pack is read again. */
export function WhatsOnSection({ refresh }: { refresh?: unknown }) {
  const { palette } = useTheme();
  // The account's, as Settings loaded them (this screen doesn't hold the user).
  const settings = useReciteCheckSettings(null);
  const w = useMemo(() => {
    const release = currentRelease();
    const info = openEngineInfo();
    const running = runningNow(engineModule);
    return whatsOn({
      on: info ? 'phone' : null,
      info,
      running,
      switches: settings,
      update: release.updateShort,
      updateAt: release.updateCreatedAt ?? null,
    });
    // `refresh`: read again once the engine may have opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings, refresh]);
  const line = (text: string, testID?: string) => (
    <Text style={[typeV2.meta, { color: palette.secondary }]} testID={testID}>
      {text}
    </Text>
  );
  const items = (list: OnItem[], testID: string) =>
    list.length
      ? list.map((i, n) => (
          <Text key={`${testID}-${n}`} style={[typeV2.meta, { color: palette.text }]} testID={testID}>
            {i.since ? t('settings.whatsOn.itemDated', { text: i.text, day: onDay(i.since) }) : t('settings.whatsOn.item', { text: i.text })}
          </Text>
        ))
      : line(t('settings.whatsOn.none'));
  return (
    <View style={styles.section} testID="whats-on">
      <Text style={[typeV2.body, styles.title, { color: palette.text }]}>{t('settings.whatsOn.title')}</Text>
      {line(
        w.update
          ? t('settings.whatsOn.updateLine', {
              id: w.update,
              when: w.updateAt ? formatDate(w.updateAt, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '–',
            })
          : t('settings.whatsOn.updateLineBuilt'),
        'whats-on-update',
      )}
      {w.engine
        ? line(
            w.packDate
              ? t('settings.whatsOn.engineLineDated', { engine: w.engine, pack: w.pack ?? '–', day: onDay(w.packDate) })
              : t('settings.whatsOn.engineLine', { engine: w.engine, pack: w.pack ?? '–' }),
            'whats-on-engine',
          )
        : line(t('settings.whatsOn.noEngine'), 'whats-on-engine')}
      <Text style={[typeV2.meta, styles.head, { color: palette.text }]}>{t('settings.whatsOn.appFixes')}</Text>
      {items(w.fixes, 'whats-on-fix')}
      {w.pack_features.length ? (
        <>
          <Text style={[typeV2.meta, styles.head, { color: palette.text }]}>{t('settings.whatsOn.packFixes')}</Text>
          {items(w.pack_features, 'whats-on-pack')}
        </>
      ) : null}
      <Text style={[typeV2.meta, styles.head, { color: palette.text }]}>{t('settings.whatsOn.switches')}</Text>
      {items(w.switches, 'whats-on-switch')}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { paddingHorizontal: layoutV2.gutter, paddingTop: 16, gap: 2 },
  title: { fontWeight: '600', marginBottom: 4 },
  head: { fontWeight: '600', marginTop: 8 },
});
