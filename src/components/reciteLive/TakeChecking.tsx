// After Stop, until the take's answer (RECITE-11, Revisely Dev; Majd, Dec 7 2026: "shouldn't we show some aesthetic
// loading screen or something so the users atleast know that a summary is about to be generated with an option to skip
// the summary and view it later somewhere?"). The summary's own sheet shows this first and then becomes the summary, so
// no second sheet ever opens over the first (SHEET-1).
//
// Its line fills over Stop's wait for the final answer (lib STOP_BUDGET_MS): by the time it is full the summary shows,
// with the final answer or with what the take found (RECITE-11). It is the one honest progress there is: the checker
// says nothing of how far its last pass has gone.

import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTheme } from '../../context/ThemeContext';
import { layoutV2, typeV2 } from '../../theme/v2';
import { useReduceMotion } from '../../design/motion';
import { PillButton } from '../v2/PillButton';
import { Text } from '../v2/Text';
import { t } from '../../i18n';

const CHROME_MAX = 1.4;

/** How far along Stop's wait is, 0 to 1. */
export function checkingShare(since: number, budgetMs: number, now: number): number {
  if (budgetMs <= 0) return 1;
  return Math.max(0, Math.min(1, (now - since) / budgetMs));
}

/** The line that fills over the wait: the accent on the separator, from the start side. */
function CheckingLine({ since, budgetMs }: { since: number; budgetMs: number }) {
  const { palette } = useTheme();
  const reduceMotion = useReduceMotion();
  const share = useSharedValue(checkingShare(since, budgetMs, Date.now()));
  useEffect(() => {
    const left = Math.max(0, since + budgetMs - Date.now());
    // Reduce Motion: no travel, the line stands at where the wait is.
    share.value = reduceMotion ? checkingShare(since, budgetMs, Date.now()) : withTiming(1, { duration: left, easing: Easing.linear });
    // The shared value is the same one each render on a phone (Reanimated's Jest mock makes a new one).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [since, budgetMs, reduceMotion]);
  const fill = useAnimatedStyle(() => ({ width: `${share.value * 100}%` }));
  return (
    <View style={[styles.track, { backgroundColor: palette.separator }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="take-checking-line">
      <Animated.View style={[styles.fill, { backgroundColor: palette.primary }, fill]} />
    </View>
  );
}

/** The checking sheet's body: what was recited, the line, and what is happening, in two short lines. */
export function TakeChecking({ passage, since, budgetMs }: { passage: string; since: number; budgetMs: number }) {
  const { palette } = useTheme();
  return (
    <View style={styles.body} testID="take-checking">
      {passage ? (
        <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={CHROME_MAX} testID="take-checking-passage">
          {passage}
        </Text>
      ) : null}
      <Text style={[typeV2.sheetTitle, { color: palette.text }]} maxFontSizeMultiplier={CHROME_MAX} accessibilityRole="header" testID="take-checking-title">
        {t('reciteLive.checking.title')}
      </Text>
      <CheckingLine since={since} budgetMs={budgetMs} />
      <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={CHROME_MAX} testID="take-checking-sub">
        {t('reciteLive.checking.sub')}
      </Text>
    </View>
  );
}

/** Under it, kept on screen: Skip, and where the summary waits once skipped. */
export function TakeCheckingActions({ onSkip }: { onSkip: () => void }) {
  const { palette } = useTheme();
  return (
    <View style={styles.actions}>
      <PillButton
        title={t('reciteLive.checking.skip')}
        size="lg"
        variant="outline"
        onPress={onSkip}
        accessibilityLabel={t('reciteLive.checking.skipLabel')}
        testID="take-summary-skip"
      />
      <Text style={[typeV2.meta, styles.later, { color: palette.secondary }]} maxFontSizeMultiplier={CHROME_MAX} testID="take-checking-later">
        {t('reciteLive.checking.later')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: layoutV2.gutter, paddingTop: 20, paddingBottom: 12, gap: 10 },
  track: { height: 3, borderRadius: 1.5, overflow: 'hidden', marginVertical: 6 },
  fill: { position: 'absolute', start: 0, top: 0, bottom: 0, borderRadius: 1.5 },
  actions: { paddingHorizontal: layoutV2.gutter, paddingTop: 16, gap: 10 },
  later: { textAlign: 'center' },
});
