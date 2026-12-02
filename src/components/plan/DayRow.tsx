import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../v2/Text';
import { Ionicons } from '@expo/vector-icons';
import { CHROME_SCALE, useLargeText } from '../v2/NameValue';
import { Tap } from '../v2/Tap';
import { useTheme } from '../../context/ThemeContext';
import { summarizeDay } from '../../lib/planDisplay';
import { layoutV2, typeV2 } from '../../theme/v2';
import { formatDate, formatNumber } from '../../i18n';
import { t } from '../../i18n';
import { forwardIcon } from '../../i18n/direction';
import { shrinkToFit } from '../v2/shrinkToFit';

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

/** "Today", "Tomorrow", "Thursday, 3 Oct" */
export function dayTitle(index: number, today: Date): string {
  if (index === 0) return t('common.today');
  if (index === 1) return t('common.tomorrow');
  return formatDate(addDays(today, index), {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  }, 'device');
}

/**
 * Leading calendar-style column: weekday over date number. The weekday is in
 * sentence case ("Today", "Tue"), today in the accent.
 */
export function DateBadge({ index, today }: { index: number; today: Date }) {
  const { palette } = useTheme();
  const date = addDays(today, index);
  const isToday = index === 0;
  const weekday = formatDate(date, { weekday: 'short' }, 'device');
  return (
    <View style={styles.badge} testID={`date-badge-${index}`}>
      <Text
        {...shrinkToFit([styles.weekdayV2, { color: isToday ? palette.accentText : palette.secondary }])}
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
      >
        {isToday ? t('common.today') : weekday}
      </Text>
      {/* A 40pt column: the date grows only so far, like other chrome text. */}
      <Text
        style={[styles.dateV2, typeV2.numeral, { color: isToday ? palette.accentText : palette.text }]}
        maxFontSizeMultiplier={1.3}
      >
        {formatNumber(date.getDate())}
      </Text>
    </View>
  );
}

/** Where a day's content starts: the gutter, the 40pt date column and 12pt. */
export const DAY_ROW_INSET = 16 + 40 + 12;

/** One cycle day in a grouped list. */
export function DayRow({
  index,
  pages,
  today,
  onPress,
  onLongPress,
  leading,
  trailing,
  showChevron = true,
}: {
  index: number;
  pages: number[];
  today: Date;
  onPress?: () => void;
  onLongPress?: () => void;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  showChevron?: boolean;
}) {
  const { palette } = useTheme();
  const large = useLargeText();
  const summary = summarizeDay(pages);
  const label = `${dayTitle(index, today)}: ${summary.title}, ${summary.subtitle}`;

  // The date column, then what's on the day as a feed row's name and meta.
  const row = (
    <View style={styles.rowV2}>
      {leading}
      <DateBadge index={index} today={today} />
      <View style={styles.textV2}>
        <Text style={[typeV2.name, { color: summary.isRest ? palette.secondary : palette.text }]} numberOfLines={large ? 2 : 1} maxFontSizeMultiplier={CHROME_SCALE}>
          {summary.title}
        </Text>
        {summary.subtitle ? (
          <Text style={[typeV2.meta, { color: palette.secondary }]} numberOfLines={large ? 4 : 2} maxFontSizeMultiplier={CHROME_SCALE}>
            {summary.subtitle}
          </Text>
        ) : null}
      </View>
      {trailing}
      {showChevron && (onPress || onLongPress) ? (
        <Ionicons name={forwardIcon()} size={16} color={palette.secondary} />
      ) : null}
    </View>
  );
  if (!onPress && !onLongPress) {
    return (
      <View accessible accessibilityLabel={label} testID={`day-row-${index}`}>
        {row}
      </View>
    );
  }
  return (
    <Tap
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={`day-row-${index}`}
    >
      {row}
    </Tap>
  );
}

const styles = StyleSheet.create({
  badge: {
    width: 40,
    alignItems: 'center',
  },
  weekdayV2: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
  dateV2: { fontSize: 20, lineHeight: 24, fontWeight: '600' },
  rowV2: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 61,
    paddingVertical: 10,
    paddingHorizontal: layoutV2.gutter,
    gap: 12,
  },
  textV2: { flex: 1, minWidth: 0 },
});
