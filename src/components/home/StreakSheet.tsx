// The streak's sheet (HOME-18, Revisely Dev; Majd, Dec 7 2026, on Consistency: "what's even the difference between that and just a
// users streaks?", then "yes ur pick"): a tap on Home's "N-day streak" opens the streak, large, and this month's days revised in one
// line ("26 of 30 days revised this month"): a forgiving count that a missed day doesn't reset. That was Consistency's page's
// first figure; the page is gone, and its full cycles are a line on Coverage's (ACT-71).

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { formatNumber, t } from '../../i18n';
import { typeV2 } from '../../theme/v2';
import { Sheet } from '../v2/Sheet';
import { Text } from '../v2/Text';

/** Days with a revision this month, from its 1st to `today`, and how many days that is (today counted). */
export function monthRevised(days: Iterable<string>, today: string): { revised: number; of: number } {
  const month = today.slice(0, 7);
  const seen = new Set<string>();
  for (const d of days) if (d.slice(0, 7) === month && d <= today) seen.add(d.slice(0, 10));
  return { revised: seen.size, of: Number(today.slice(8, 10)) };
}

export function StreakSheet({
  visible,
  onClose,
  streak,
  month,
}: {
  visible: boolean;
  onClose: () => void;
  streak: number;
  month: { revised: number; of: number };
}) {
  const { palette } = useTheme();
  return (
    <Sheet visible={visible} onClose={onClose} headerRule="none" testID="streak-sheet">
      <View style={styles.body}>
        <Text style={[styles.number, { color: palette.text }]} maxFontSizeMultiplier={1.6} testID="streak-sheet-days">
          {t('home.today.streakSheet.days', { count: streak, n: formatNumber(streak) })}
        </Text>
        <Text style={[typeV2.body, styles.centre, { color: palette.secondary }]} maxFontSizeMultiplier={2} testID="streak-sheet-month">
          {t('home.today.streakSheet.month', { count: month.of, n: formatNumber(month.revised), of: formatNumber(month.of) })}
        </Text>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { alignItems: 'center', paddingTop: 8, paddingBottom: 28, paddingHorizontal: 24, gap: 8 },
  number: { fontSize: 34, lineHeight: 42, fontWeight: '700', textAlign: 'center' },
  centre: { textAlign: 'center' },
});
