// Insights' first row while the Ramadan theme shows (BEHAVIOUR.md THEME-6): before the month "Ramadan" and the days to go,
// during it the days revised and a moon for each day, on Eid's days "Eid Mubarak" and the month as it ended. It opens the
// month's own page. It is one of the one Activity tab's rows (ACT-45), with their edges, figure, › and hairline; what sets it
// apart is the crescent, its name in gold and the moons (Majd, Nov 29 2026: "The crescent and the moons", "name in gold too",
// after the band: "it seems out of place"). Nothing on it wraps or is cut (ACT-37).

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { forwardIcon } from '../../i18n/direction';
import { t } from '../../i18n';
import { daysBetween } from '../../lib/dayKeys';
import { layoutV2, ramadanV2 } from '../../theme/v2';
import { ChromeText } from '../activity/ChromeText';
import { RowFigure } from '../activity/SectionRow';
import { Tap } from '../v2/Tap';
import { Crescent } from './art';
import { MoonStrip } from './MoonStrip';
import type { RamadanMonth } from './useRamadanMonth';
import { countFigure, NAME_MIN_SCALE, RAMADAN_CRESCENT, RAMADAN_FIGURE, ROW_CHEVRON, ROW_CHEVRON_GAP, ROW_GAP } from '../../lib/activityRowValues';
import { shrinkToFit } from '../v2/shrinkToFit';

/** The row's words: its name, its figure and the words after it, for the month's phase. */
export function ramadanRowValue(month: Pick<RamadanMonth, 'phase' | 'stats' | 'dates'>): { title: string; figure: string; unit: string | null } {
  const { phase, stats, dates } = month;
  const length = daysBetween(dates.start, dates.eid);
  const done = String(stats.revisedDays.length);
  if (phase.kind === 'before') {
    const figure = countFigure(phase.daysTo, 'days');
    // The word for two days says the days too («يومان»).
    return { title: t('ramadan.row.title'), figure, unit: phase.daysTo === 2 && figure !== '2' ? null : t('ramadan.row.daysTo', { count: phase.daysTo }) };
  }
  if (phase.kind === 'during') return { title: t('ramadan.row.title'), figure: done, unit: t('ramadan.row.ofDays', { count: phase.day }) };
  return { title: t('ramadan.row.eid'), figure: done, unit: t('ramadan.row.ofDays', { count: length }) };
}

export function RamadanRow({ month, onPress }: { month: RamadanMonth; onPress: () => void }) {
  const { isDark, palette } = useTheme();
  const { phase, stats, dates } = month;
  const length = daysBetween(dates.start, dates.eid);
  const { title, figure, unit } = ramadanRowValue(month);
  const tokens = ramadanV2(isDark, palette.accent);
  const today = phase.kind === 'during' ? phase.day : phase.kind === 'eid' ? length + 1 : 0;
  return (
    <Tap
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[title, [figure, unit].filter(Boolean).join(' ')].join(', ')}
      accessibilityHint={t('ramadan.row.opens')}
      style={[styles.row, { borderBottomColor: palette.separator }]}
      testID="ramadan-row"
    >
      <View style={styles.top}>
        <View style={styles.titleRow}>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Crescent size={RAMADAN_CRESCENT.size} tokens={tokens} />
          </View>
          <ChromeText {...shrinkToFit([styles.title, { color: tokens.goldText }])} numberOfLines={1} minimumFontScale={NAME_MIN_SCALE} testID="ramadan-row-name">
            {title}
          </ChromeText>
        </View>
        <View style={styles.end}>
          <RowFigure figure={figure} unit={unit} size={RAMADAN_FIGURE} testID="ramadan-row" />
          <Ionicons name={forwardIcon()} size={ROW_CHEVRON} color={palette.secondary} />
        </View>
      </View>
      {phase.kind !== 'before' ? <MoonStrip length={length} today={today} revised={stats.revisedDays} size={9} gap={3.2} stars={phase.kind === 'during' && phase.lastTen} /> : null}
    </Tap>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: 9, marginStart: layoutV2.gutter, paddingEnd: layoutV2.gutter, borderBottomWidth: StyleSheet.hairlineWidth },
  top: { flexDirection: 'row', alignItems: 'center', gap: ROW_GAP, minHeight: 24 },
  titleRow: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: RAMADAN_CRESCENT.gap },
  title: { flex: 1, minWidth: 0, fontSize: 16, lineHeight: 21, fontWeight: '600' },
  end: { flexDirection: 'row', alignItems: 'center', gap: ROW_CHEVRON_GAP },
});
