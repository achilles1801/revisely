// The days an answer comes from (ACT-63), as a month has them: each day's minutes written in it. A sheet, opened from "24 days".

import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../v2/Text';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { dayMonth, formatNumber, monthName, t, weekdayLetters } from '../../i18n';
import { backIcon, forwardIcon } from '../../i18n/direction';
import type { TimeKind } from '../../lib/howLong/times';
import type { DayOf } from '../../lib/pace/answer';
import { minutesWords, monthTotal, saidOf } from '../../lib/pace/words';
import { typeV2 } from '../../theme/v2';
import { Sheet } from '../v2/Sheet';
import { Tap } from '../v2/Tap';

const date = (d: string) => {
  const [y, m, n] = d.split('-').map(Number);
  return new Date(y, m - 1, n);
};

export function PaceCalendar({ visible, onClose, days, kind, about, thing }: { visible: boolean; onClose: () => void; days: readonly DayOf[]; kind: TimeKind; about: boolean; thing?: string }) {
  const { palette } = useTheme();
  const months = useMemo(() => [...new Set(days.map((d) => d.day.slice(0, 7)))].sort(), [days]);
  const [asked, setAsked] = useState<string | null>(null);
  const month = asked && months.includes(asked) ? asked : (months[months.length - 1] ?? null);
  if (month == null) return null;
  const by = new Map(days.map((d) => [d.day, d.minutes]));
  const [y, m] = month.split('-').map(Number);
  const length = new Date(y, m, 0).getDate();
  const lead = new Date(y, m - 1, 1).getDay();
  const i = months.indexOf(month);
  const cells: (number | null)[] = [...Array.from({ length: lead }, () => null), ...Array.from({ length }, (_, k) => k + 1)];
  const said = (minutes: number) => saidOf({ minutes, about, days: [0] });
  const total = days.filter((d) => d.day.startsWith(month)).reduce((n, d) => n + d.minutes, 0);
  const arrow = (to: number, icon: 'back' | 'forward') => (
    <Tap
      onPress={() => months[to] && setAsked(months[to])}
      disabled={!months[to]}
      accessibilityRole="button"
      accessibilityLabel={t(icon === 'back' ? 'pace.earlierMonth' : 'pace.laterMonth')}
      style={[styles.arrow, !months[to] && styles.off]}
      testID={`pace-calendar-${icon}`}
    >
      <Ionicons name={icon === 'back' ? backIcon() : forwardIcon()} size={22} color={palette.text} />
    </Tap>
  );
  return (
    <Sheet visible={visible} onClose={onClose} title={`${monthName(date(`${month}-01`))} ${y === new Date().getFullYear() ? '' : formatNumber(y, { useGrouping: false })}`.trim()} headerRule="full" testID="pace-calendar">
      <View style={styles.head}>
        {arrow(i - 1, 'back')}
        {arrow(i + 1, 'forward')}
      </View>
      <View style={styles.grid}>
        {weekdayLetters().map((l, k) => (
          <Text key={`w${k}`} style={[typeV2.meta, styles.cell, { color: palette.secondary }]} maxFontSizeMultiplier={1.2}>
            {l}
          </Text>
        ))}
        {cells.map((d, k) => {
          const day = d == null ? null : `${month}-${String(d).padStart(2, '0')}`;
          const minutes = day ? by.get(day) : undefined;
          return (
            <View
              key={k}
              style={styles.cell}
              accessible={day != null}
              accessibilityLabel={day ? (minutes ? t('pace.dayLabel', { day: dayMonth(date(day)), time: minutesWords(said(minutes)) }) : dayMonth(date(day))) : undefined}
              testID={day ? `pace-calendar-${day}` : undefined}
            >
              {d != null ? (
                <>
                  <Text allowFontScaling={false} style={[styles.date, { color: minutes ? palette.text : palette.secondary, fontWeight: minutes ? '700' : '400' }]}>
                    {formatNumber(d)}
                  </Text>
                  <Text allowFontScaling={false} numberOfLines={1} style={[styles.minutes, { color: palette.accentText }]}>
                    {minutes ? t('howLong.shortMinutes', { minutes: formatNumber(said(minutes)) }) : ' '}
                  </Text>
                </>
              ) : null}
            </View>
          );
        })}
      </View>
      <Text style={[typeV2.body, styles.total, { color: palette.secondary }]} testID="pace-calendar-total">
        {monthTotal(kind, said(total), month, thing)}
      </Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 4 },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.25 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingBottom: 8 },
  cell: { width: `${100 / 7}%`, alignItems: 'center', textAlign: 'center', paddingVertical: 5, minHeight: 40 },
  date: { fontSize: 16, lineHeight: 20 },
  minutes: { fontSize: 11, lineHeight: 14, fontWeight: '600' },
  total: { textAlign: 'center', paddingVertical: 12 },
});
