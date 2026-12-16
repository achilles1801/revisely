// The clock on the page (SESS-16, Revisely Dev, Settings › Testing › Clock, One clock): the time counted by itself in this sitting, in
// the timer's place in the controls, and a tap to pause it (Majd, Dec 9 2026: "display a simple ui piece for it that can be paused
// manually"). Quiet while it counts, an outline and ❚❚ while paused. What it counts for is where the page was opened: the revision's
// (Revised), the memorizing page's (Memorized or Worked on).

import React from 'react';
import { StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../v2/Text';
import { Tap } from '../v2/Tap';
import { useTheme } from '../../context/ThemeContext';
import { useNow } from '../../context/ReadingTimerContext';
import { formatClock } from '../../lib/readingTimer';
import { t } from '../../i18n';
import { spacing } from '../../theme/spacing';
import { radius } from '../../theme/radius';
import { layoutV2, typeV2 } from '../../theme/v2';
import { TIMER_CHIP_SIZE } from './TimerChip';

export interface PageClock {
  /** What it has counted in this sitting so far (ms), read each second. */
  ms: () => number;
  paused: boolean;
  /** Paused: go on; counting: pause. */
  toggle: () => void;
}

export function ClockChip({ clock, compact }: { clock: PageClock; compact?: boolean }) {
  const { palette } = useTheme();
  const now = useNow(!clock.paused, 1000);
  // `now` redraws it each second; what is shown is the sitting's own count.
  void now;
  const shown = formatClock(clock.ms());
  return (
    <Tap
      onPress={clock.toggle}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={t(clock.paused ? 'timer.clock.paused' : 'timer.clock.running', { clock: shown })}
      style={[
        styles.pill,
        clock.paused ? { backgroundColor: 'transparent', borderColor: palette.outline } : { backgroundColor: palette.fill, borderColor: palette.fill },
      ]}
      testID={clock.paused ? 'clock-chip-paused' : 'clock-chip-running'}
    >
      {!compact && <Ionicons name={clock.paused ? 'pause' : 'time-outline'} size={14} color={palette.secondary} />}
      <Text style={[styles.clock, { color: clock.paused ? palette.secondary : palette.text }]} maxFontSizeMultiplier={1.2} testID="clock-chip-clock">
        {shown}
      </Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: TIMER_CHIP_SIZE,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.full,
    borderWidth: layoutV2.hairline,
    overflow: 'hidden',
  },
  clock: { ...typeV2.numeral, ...typeV2.button, fontSize: 14, lineHeight: 18 },
});
