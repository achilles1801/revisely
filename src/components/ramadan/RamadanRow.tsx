// Insights' first row while the Ramadan theme shows (BEHAVIOUR.md THEME-6; Majd's pick of the v2 mocks, Nov 26 2026),
// laid out as the one Activity tab's section rows (ACT-35): before the month "Ramadan in 75 days", during it the day and
// a moon for each day, on Eid's days "Eid Mubarak" and the month as it ended. It opens the month's own page. It stands
// out on a warm band in the theme's gold (Majd, Nov 27 2026: "shouldn't the ramadan card stand out more? maybe like some
// highlite"), and its figure, its words and its grey line are one line each, its name uncut, as every row's are (ACT-37). The band
// is narrower than a row: rowInside says by how much.

import React from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { forwardIcon, START_TEXT } from '../../i18n/direction';
import { formatNumeral, t } from '../../i18n';
import { daysBetween } from '../../lib/dayKeys';
import { QURAN_PAGES } from '../../lib/ramadanStats';
import { layoutV2, ramadanV2, typeV2 } from '../../theme/v2';
import { FittingLine } from '../activity/FittingLine';
import { Tap } from '../v2/Tap';
import { Crescent } from './art';
import { MoonStrip } from './MoonStrip';
import type { RamadanMonth } from './useRamadanMonth';
import { countFigure, FIGURE_GAP, FIGURE_MOST, RAMADAN_BAND, RAMADAN_CRESCENT, ROW_GAP, ROW_STACK_AT, type Ladder } from '../../lib/activityRowValues';

/** The row's words: its title, its grey line (the longest first, ACT-37), figure and the words after it, for the month's phase. */
export function ramadanRowValue(month: Pick<RamadanMonth, 'phase' | 'stats' | 'dates'>): { title: string; lines: Ladder; figure: string; unit: string | null } {
  const { phase, stats, dates } = month;
  const length = daysBetween(dates.start, dates.eid);
  const done = stats.revisedDays.length;
  let title: string = t('ramadan.row.title');
  let lines: string[];
  let figure: string;
  let unit: string | null;
  if (phase.kind === 'before') {
    lines = [t('ramadan.row.before'), t('ramadan.row.beforeShort'), t('ramadan.row.beforeShortest')];
    figure = countFigure(phase.daysTo, 'days');
    // The word for two days says the days too («يومان»).
    unit = phase.daysTo === 2 && figure !== '2' ? null : t('ramadan.row.daysTo', { count: phase.daysTo });
  } else if (phase.kind === 'during') {
    lines = [
      phase.lastTen
        ? t('ramadan.row.lastTen', { day: phase.day })
        : done === phase.day
          ? t('ramadan.row.everyDay', { day: phase.day })
          : t('ramadan.row.day', { day: phase.day }),
      t('ramadan.row.dayShort', { day: phase.day }),
    ];
    figure = String(done);
    unit = t('ramadan.row.ofDays', { count: phase.day });
  } else {
    title = t('ramadan.row.eid');
    lines = [
      ...(stats.covered >= QURAN_PAGES ? [t('ramadan.row.eidLineKhatmah', { done, length })] : []),
      t('ramadan.row.eidLine', { done, length }),
      t('ramadan.row.eidShort', { done, length }),
    ];
    figure = String(done);
    unit = t('ramadan.row.ofDays', { count: length });
  }
  return { title, lines, figure, unit };
}

export function RamadanRow({ month, onPress }: { month: RamadanMonth; onPress: () => void }) {
  const { isDark, palette } = useTheme();
  const stacked = useWindowDimensions().fontScale >= ROW_STACK_AT;
  const { phase, stats, dates } = month;
  const length = daysBetween(dates.start, dates.eid);
  const { title, lines, figure, unit } = ramadanRowValue(month);
  const tokens = ramadanV2(isDark, palette.accent);
  const today = phase.kind === 'during' ? phase.day : phase.kind === 'eid' ? length + 1 : 0;
  return (
    <Tap
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[title, [figure, unit].filter(Boolean).join(' '), lines[0]].join(', ')}
      accessibilityHint={t('ramadan.row.opens')}
      style={[styles.row, { backgroundColor: tokens.band, borderColor: tokens.bandEdge }]}
      testID="ramadan-row"
    >
      <View style={styles.top}>
        <View style={styles.words}>
          <View style={styles.titleRow}>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Crescent size={RAMADAN_CRESCENT.size} tokens={tokens} />
            </View>
            <Text style={[START_TEXT, styles.title, { color: palette.text }]} maxFontSizeMultiplier={1.4} testID="ramadan-row-name">
              {title}
            </Text>
          </View>
          <FittingLine lines={lines} color={palette.secondary} testID="ramadan-row-line" />
        </View>
        <View style={[styles.figure, stacked && styles.figureStacked]} testID="ramadan-row-figure">
          <Text style={[styles.number, { color: palette.text }]} numberOfLines={1} maxFontSizeMultiplier={1.4} testID="ramadan-row-number">
            {formatNumeral(figure)}
          </Text>
          {unit ? (
            <Text style={[typeV2.meta, { color: palette.secondary }]} numberOfLines={1} maxFontSizeMultiplier={1.4} testID="ramadan-row-unit">
              {unit}
            </Text>
          ) : null}
        </View>
        <Ionicons name={forwardIcon()} size={16} color={palette.secondary} />
      </View>
      {phase.kind !== 'before' ? <MoonStrip length={length} today={today} revised={stats.revisedDays} size={9} gap={3} stars={phase.kind === 'during' && phase.lastTen} /> : null}
    </Tap>
  );
}

const styles = StyleSheet.create({
  // Inset by the gutter on both sides, so the band reads as one highlight, with the sections' rows under it.
  row: {
    paddingVertical: 12,
    paddingHorizontal: RAMADAN_BAND.padding,
    marginHorizontal: RAMADAN_BAND.margin,
    marginVertical: 6,
    borderRadius: 14,
    borderWidth: RAMADAN_BAND.edge,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: ROW_GAP, minHeight: 40 },
  words: { flex: 1, minWidth: 0, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: RAMADAN_CRESCENT.gap },
  title: { fontSize: 17, lineHeight: 22, fontWeight: '600', flexShrink: 1 },
  figure: { flexDirection: 'row', alignItems: 'baseline', gap: FIGURE_GAP, maxWidth: `${FIGURE_MOST * 100}%`, justifyContent: 'flex-end' },
  figureStacked: { flexDirection: 'column', alignItems: 'flex-end', gap: 0 },
  number: { fontSize: 20, lineHeight: 24, fontWeight: '700' },
});
