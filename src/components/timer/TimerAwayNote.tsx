// "Timer stopped at 14 min: you'd been away." (SESS-13, Revisely Dev; Majd, Dec 5 2026: "i left and forgot to end the timer so when i
// came back it was still going"). A stopwatch left with nobody there stops by itself; this says so when they're back. It shows from the
// moment it stopped, stays until a few seconds after the first sign that someone is back (a touch, the app in front), and goes at once
// when tapped. It takes no touches but its own.

import React, { useEffect } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReadingTimer } from '../../context/ReadingTimerContext';
import { useTheme } from '../../context/ThemeContext';
import { formatMinutesLong } from '../../lib/activityFormat';
import { onPresence } from '../../lib/time/presence';
import { say } from '../reciteLive/a11y';
import { typeV2 } from '../../theme/v2';
import { Tap } from '../v2/Tap';
import { Text } from '../v2/Text';
import { t } from '../../i18n';

/** How long it stays once someone is back. */
export const AWAY_NOTE_MS = 6_000;

export function TimerAwayNote() {
  const { timer, sawAway } = useReadingTimer();
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const away = timer?.away && !timer.away.said && timer.runningSince == null ? timer.away : null;
  const text = away ? t('timer.away.note', { time: formatMinutesLong(away.ms / 60_000) }) : '';
  const at = away?.at ?? null;
  useEffect(() => {
    if (at == null) return undefined;
    say(text);
    let hide: ReturnType<typeof setTimeout> | null = null;
    const back = () => {
      if (!hide) hide = setTimeout(sawAway, AWAY_NOTE_MS);
    };
    const off = onPresence(back);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') back();
    });
    return () => {
      off();
      sub.remove();
      if (hide) clearTimeout(hide);
    };
    // Once for each time it stops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);
  if (!away) return null;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { top: insets.top + 6 }]}>
      <Tap
        onPress={sawAway}
        accessibilityRole="button"
        accessibilityLabel={text}
        accessibilityHint={t('timer.away.dismiss')}
        style={[styles.note, { backgroundColor: palette.sheet, borderColor: palette.outline, shadowColor: palette.shadow }]}
        testID="timer-away-note"
      >
        <Ionicons name="stopwatch-outline" size={16} color={palette.secondary} />
        <Text style={[typeV2.meta, styles.words, { color: palette.text }]} maxFontSizeMultiplier={1.4}>
          {text}
        </Text>
      </Tap>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: '100%',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  words: { flexShrink: 1, fontSize: 14, lineHeight: 19 },
});
