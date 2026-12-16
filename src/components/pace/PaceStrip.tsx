// Under Pace's clock, while a juz or a surah is asked (ACT-63): all thirty (or 114) in a row, bright where there is a time, the one
// asked tall and named under it. A thumb slid along it asks each with a time in turn, the nearest to it; VoiceOver has it as one adjustable.

import React, { useCallback, useMemo, useRef } from 'react';
import { I18nManager, StyleSheet, Text, View, type AccessibilityActionEvent, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS, useSharedValue } from 'react-native-reanimated';
import { useTheme } from '../../context/ThemeContext';
import { useHaptics } from '../../design/haptics';
import { formatNumber, t } from '../../i18n';
import { surahName } from '../../lib/passages';
import type { PartCut } from '../../lib/howLong/parts';
import { typeV2 } from '../../theme/v2';

export const STRIP_HEIGHT = 58;
const TICK_MS = 50;

export function PaceStrip({
  cut,
  n,
  timed,
  value,
  onPick,
}: {
  cut: PartCut;
  n: number;
  /** Those with a time. */
  timed: readonly number[];
  /** What VoiceOver hears of the one asked: "Juz 30, 50 minutes". */
  value: string;
  onPick: (n: number) => void;
}) {
  const { palette } = useTheme();
  const haptics = useHaptics();
  const count = cut === 'juz' ? 30 : 114;
  const has = useMemo(() => new Set(timed), [timed]);
  const list = useMemo(() => [...timed].sort((a, b) => a - b), [timed]);
  const width = useSharedValue(0);
  const at = useSharedValue(0);
  const mirrored = I18nManager.isRTL;
  const latest = useRef({ onPick, tick: haptics.selection, ticked: 0 });
  latest.current.onPick = onPick;
  latest.current.tick = haptics.selection;
  const picked = useCallback((k: number) => {
    const now = Date.now();
    if (now - latest.current.ticked >= TICK_MS) {
      latest.current.ticked = now;
      latest.current.tick();
    }
    latest.current.onPick(k);
  }, []);
  const gesture = useMemo(() => {
    const go = (x: number) => {
      'worklet';
      if (width.value <= 0) return;
      const share = Math.max(0, Math.min(0.9999, (mirrored ? width.value - x : x) / width.value));
      const under = Math.floor(share * count) + 1;
      // The nearest one with a time: there is nothing to say of the others.
      let k = 0;
      for (const t of list) if (k === 0 || Math.abs(t - under) < Math.abs(k - under)) k = t;
      if (k === 0 || k === at.value) return;
      at.value = k;
      runOnJS(picked)(k);
    };
    const slide = Gesture.Pan()
      .activeOffsetX([-6, 6])
      .failOffsetY([-14, 14])
      .onStart((e) => {
        at.value = 0;
        go(e.x);
      })
      .onUpdate((e) => go(e.x))
      .withTestId('pace-strip-slide');
    const tap = Gesture.Tap()
      .onEnd((e, ok) => {
        if (!ok) return;
        at.value = 0;
        go(e.x);
      })
      .withTestId('pace-strip-tap');
    return Gesture.Exclusive(slide, tap);
  }, [at, count, list, mirrored, picked, width]);
  const onAction = (e: AccessibilityActionEvent) => {
    const list = timed.length > 0 ? [...timed].sort((a, b) => a - b) : [n];
    const i = list.indexOf(n);
    const step = e.nativeEvent.actionName === 'increment' ? 1 : -1;
    const next = list[i < 0 ? 0 : Math.max(0, Math.min(list.length - 1, i + step))];
    if (next != null && next !== n) onPick(next);
  };
  const name = cut === 'juz' ? t('common.juzN', { n: formatNumber(n) }) : surahName(n);
  const ends = cut === 'juz' ? [1, 10, 20, 30] : [];
  return (
    <GestureDetector gesture={gesture}>
      <View
        style={styles.strip}
        onLayout={(e: LayoutChangeEvent) => {
          width.value = e.nativeEvent.layout.width;
        }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={t(cut === 'juz' ? 'pace.stripLabel' : 'pace.stripLabelSurah')}
        accessibilityHint={t('pace.stripHint')}
        accessibilityValue={{ text: value }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={onAction}
        testID="pace-strip"
      >
        <View style={styles.ticks}>
          {Array.from({ length: count }, (_, i) => {
            const k = i + 1;
            const on = has.has(k);
            return (
              <View key={k} style={styles.slot}>
                <View
                  style={[
                    styles.tick,
                    k === n
                      ? { height: 24, width: 3.5, backgroundColor: palette.text }
                      : on
                        ? { height: 12, width: count > 40 ? 2 : 3, backgroundColor: palette.accentText }
                        : { height: 6, width: 2, backgroundColor: palette.outline },
                  ]}
                  testID={k === n ? 'pace-strip-on' : undefined}
                />
              </View>
            );
          })}
        </View>
        <View style={styles.names}>
          {ends.map((e) =>
            Math.abs(e - n) > 3 ? (
              <Text key={e} style={[typeV2.meta, styles.end, { color: palette.secondary, start: `${((e - 0.5) / count) * 100}%` }]} maxFontSizeMultiplier={1.2}>
                {formatNumber(e)}
              </Text>
            ) : null,
          )}
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.2}
            style={[typeV2.name, styles.name, { color: palette.text }, n / count < 0.2 ? { start: 0 } : n / count > 0.8 ? { end: 0 } : { start: `${((n - 0.5) / count) * 100}%`, transform: [{ translateX: mirrored ? 60 : -60 }], width: 120, textAlign: 'center' }]}
            testID="pace-strip-name"
          >
            {name}
          </Text>
        </View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  strip: { height: STRIP_HEIGHT, marginHorizontal: 16 },
  ticks: { flexDirection: 'row', height: 30, alignItems: 'flex-end' },
  slot: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: 30 },
  tick: { borderRadius: 1.5 },
  names: { height: 24, marginTop: 4 },
  end: { position: 'absolute', top: 2, width: 30, marginStart: -15, textAlign: 'center' },
  name: { position: 'absolute', top: 1 },
});
