// Home's memorizing card, three versions that belong to Home's look rather than sit on it as a box (HOME-17, Revisely Dev; Majd, Dec 7
// 2026: "the memorized card we show on home doesn't fit the revisely aesthetic it's kinda displaced like just a random gray box with
// info in it -- let's get different subtle yet aesthetic ideas going"). Each says what Original says, or less: the surah he is
// memorizing, how far along, today's goal, and Continue (to where he stopped; on a break, I'm back); its words open Your surahs. No background, no frame: Home's ring and
// glow stay the one thing on the screen.
//
//   Quiet line   centred words under the day's lines, as Home writes, a hairline of gold for how far, Continue as a link.
//   Gold thread  the surah's name in Arabic in gold, a thin thread across with a gold bead where he is, Continue at its end.
//   Small ring   a little gold ring for how far (Home's ring, small), the name and pages beside it, Continue outlined.

import React, { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { t } from '../../../i18n';
import { forwardIcon } from '../../../i18n/direction';
import { getSurah } from '../../../lib/quranData';
import { SEAL_GOLD } from '../../../theme/seal';
import { arabicV2, typeV2 } from '../../../theme/v2';
import { Tap } from '../../v2/Tap';
import { Text } from '../../v2/Text';
import type { ActiveSurahOnHome } from '../HomeMemorizing';

/** These lines grow with Dynamic Type as far as Home's own lines do. */
const MAX_SCALE = 1.4;
const NBSP = ' ';

const clamp01 = (x: number | null) => Math.max(0, Math.min(1, x ?? 0));
/** Past this text size the Small ring's button goes under its words, as Original's does. */
const STACK_AT = 1.3;
const said = (a: ActiveSurahOnHome) => [a.name, a.progress, a.goal].filter(Boolean).join(', ');

/** Continue, as a link in the accent, with its chevron. */
function ContinueLink({ onPress, label, centred }: { onPress: () => void; label?: string | null; centred?: boolean }) {
  const { palette } = useTheme();
  return (
    <Tap
      onPress={onPress}
      accessibilityRole="button"
      hitSlop={10}
      style={[styles.link, centred && styles.centred]}
      testID="today-active-continue"
    >
      <Text style={[typeV2.name, { color: palette.link }]} maxFontSizeMultiplier={MAX_SCALE} numberOfLines={1}>
        {label ?? t('surahSets.continueShort')}
        {NBSP}
        <Ionicons name={forwardIcon()} size={13} color={palette.link} allowFontScaling />
      </Text>
    </Tap>
  );
}

/** Quiet line: the words centred as Home's lines are, a short hairline of gold under them, Continue as a link. */
export function QuietLine({ active }: { active: ActiveSurahOnHome }) {
  const { palette, isDark } = useTheme();
  return (
    <View style={styles.quiet} testID="today-active-surah">
      <Tap
        onPress={active.onOpen}
        accessibilityRole="button"
        accessibilityLabel={said(active)}
        style={styles.centredWords}
      >
        <Text
          style={[typeV2.name, styles.center, { color: palette.text }]}
          maxFontSizeMultiplier={MAX_SCALE}
          testID="today-active-name"
        >
          {active.name}
        </Text>
        <Text
          style={[typeV2.meta, styles.center, { color: palette.secondary }]}
          maxFontSizeMultiplier={MAX_SCALE}
          testID="today-active-progress"
        >
          {active.progress}
        </Text>
      </Tap>
      {active.fraction != null ? (
        <View style={[styles.hairline, { backgroundColor: palette.separator }]} testID="today-active-bar">
          <View
            style={[
              styles.hairlineFill,
              {
                width: `${Math.round(clamp01(active.fraction) * 100)}%`,
                backgroundColor: isDark ? SEAL_GOLD.mid : SEAL_GOLD.lo,
              },
            ]}
          />
        </View>
      ) : null}
      {active.goal ? (
        <Text
          style={[typeV2.meta, styles.center, styles.goal, { color: palette.secondary }]}
          maxFontSizeMultiplier={MAX_SCALE}
          testID="today-active-goal"
        >
          {active.goal}
        </Text>
      ) : null}
      <ContinueLink onPress={active.onContinue} label={active.button} centred />
    </View>
  );
}

/** Gold thread: the surah's name in Arabic, gold; a thin thread across with a gold bead where he is; how far, and Continue at its end. */
export function GoldThread({ active }: { active: ActiveSurahOnHome }) {
  const { palette, isDark } = useTheme();
  // At large text Continue goes under the words, as the Small ring's does: beside them "11 left" was alone on its line (an SE).
  const stacked = useWindowDimensions().fontScale > STACK_AT;
  const [width, setWidth] = useState(0);
  const gold = isDark ? SEAL_GOLD.mid : SEAL_GOLD.lo;
  const arabic = active.surah ? getSurah(active.surah)?.nameArabic : undefined;
  const f = clamp01(active.fraction);
  const BEAD = 9;
  return (
    <View style={styles.thread} testID="today-active-surah">
      <Tap
        onPress={active.onOpen}
        accessibilityRole="button"
        accessibilityLabel={said(active)}
        style={styles.centredWords}
      >
        {arabic ? (
          <Text
            style={[arabicV2(22, 1.2), styles.center, { color: gold }]}
            maxFontSizeMultiplier={1.2}
            accessible={false}
            testID="today-active-arabic"
          >
            {arabic}
          </Text>
        ) : null}
        <Text
          style={[typeV2.meta, styles.center, styles.spaced, { color: palette.secondary }]}
          maxFontSizeMultiplier={MAX_SCALE}
          testID="today-active-name"
        >
          {active.name}
        </Text>
      </Tap>
      {/* The thread: how far along, from where the line starts; the bead is where he is. */}
      {active.fraction != null ? (
        <View
          style={styles.threadLine}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          testID="today-active-bar"
        >
          <View style={[styles.threadTrack, { backgroundColor: palette.separator }]} />
          <View style={[styles.threadFill, { width: `${Math.round(f * 100)}%`, backgroundColor: gold }]} />
          {width > 0 ? (
            <View
              style={[
                styles.bead,
                {
                  start: Math.max(0, Math.min(width - BEAD, f * width - BEAD / 2)),
                  width: BEAD,
                  height: BEAD,
                  borderRadius: BEAD / 2,
                  backgroundColor: SEAL_GOLD.hi,
                  borderColor: gold,
                },
              ]}
            />
          ) : null}
        </View>
      ) : null}
      <View style={[styles.threadFoot, stacked && styles.threadFootStacked]}>
        {/* Beside Continue it takes the room left; under it, its own height (flex there would have none). */}
        <View style={stacked ? styles.full : styles.grow}>
          <Text
            style={[typeV2.meta, { color: palette.secondary }]}
            maxFontSizeMultiplier={MAX_SCALE}
            numberOfLines={2}
            testID="today-active-progress"
          >
            {active.progress}
          </Text>
          {active.goal ? (
            <Text
              style={[typeV2.meta, { color: palette.secondary }]}
              maxFontSizeMultiplier={MAX_SCALE}
              numberOfLines={2}
              testID="today-active-goal"
            >
              {active.goal}
            </Text>
          ) : null}
        </View>
        <ContinueLink onPress={active.onContinue} label={active.button} />
      </View>
    </View>
  );
}

/** Small ring: how far as a little gold ring, as Home's own ring is drawn; the name and pages beside it; Continue outlined. */
export function SmallRing({ active }: { active: ActiveSurahOnHome }) {
  const { palette, isDark } = useTheme();
  const stacked = useWindowDimensions().fontScale > STACK_AT;
  const SIZE = 44;
  const STROKE = 3.5;
  const r = (SIZE - STROKE) / 2;
  const c = 2 * Math.PI * r;
  const f = clamp01(active.fraction);
  return (
    <View style={[styles.small, stacked && styles.smallStacked]} testID="today-active-surah">
      <Tap
        onPress={active.onOpen}
        accessibilityRole="button"
        accessibilityLabel={said(active)}
        style={styles.smallWords}
      >
        <Svg width={SIZE} height={SIZE} testID="today-active-bar">
          <Circle cx={SIZE / 2} cy={SIZE / 2} r={r} stroke={palette.track} strokeWidth={STROKE} fill="none" />
          {active.fraction != null && f > 0 ? (
            <Circle
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={r}
              stroke={isDark ? SEAL_GOLD.mid : SEAL_GOLD.lo}
              strokeWidth={STROKE}
              fill="none"
              strokeDasharray={`${c * f} ${c}`}
              strokeLinecap="round"
              transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
            />
          ) : null}
        </Svg>
        <View style={styles.grow}>
          <Text
            style={[typeV2.name, { color: palette.text }]}
            maxFontSizeMultiplier={MAX_SCALE}
            numberOfLines={2}
            testID="today-active-name"
          >
            {active.name}
          </Text>
          <Text
            style={[typeV2.meta, { color: palette.secondary }]}
            maxFontSizeMultiplier={MAX_SCALE}
            numberOfLines={2}
            testID="today-active-progress"
          >
            {active.progress}
          </Text>
          {active.goal ? (
            <Text
              style={[typeV2.meta, { color: palette.secondary }]}
              maxFontSizeMultiplier={MAX_SCALE}
              numberOfLines={2}
              testID="today-active-goal"
            >
              {active.goal}
            </Text>
          ) : null}
        </View>
      </Tap>
      <Tap
        onPress={active.onContinue}
        accessibilityRole="button"
        hitSlop={8}
        style={[styles.outlined, stacked && styles.outlinedStacked, { borderColor: palette.primary }]}
        testID="today-active-continue"
      >
        <Text
          style={[typeV2.name, styles.center, { color: palette.accentText }]}
          maxFontSizeMultiplier={MAX_SCALE}
          numberOfLines={1}
        >
          {active.button ?? t('surahSets.continueShort')}
        </Text>
      </Tap>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  centred: { alignSelf: 'center' },
  grow: { flex: 1, minWidth: 0 },
  spaced: { letterSpacing: 0.6 },
  centredWords: { alignItems: 'center', gap: 1 },
  link: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 8 },
  quiet: { alignSelf: 'stretch', alignItems: 'center', marginTop: 18 },
  hairline: { width: '42%', height: 2, borderRadius: 1, marginTop: 9, overflow: 'hidden' },
  hairlineFill: { height: 2, borderRadius: 1 },
  thread: { alignSelf: 'stretch', marginTop: 18, paddingHorizontal: 6 },
  threadLine: { height: 12, justifyContent: 'center', marginTop: 8 },
  threadTrack: { position: 'absolute', start: 0, end: 0, height: 1.5, borderRadius: 1 },
  threadFill: { position: 'absolute', start: 0, height: 1.5, borderRadius: 1 },
  bead: { position: 'absolute', borderWidth: 1.5 },
  threadFoot: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  threadFootStacked: { flexDirection: 'column', alignItems: 'flex-start', gap: 2 },
  full: { alignSelf: 'stretch' },
  small: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    gap: 12,
    marginTop: 16,
    paddingHorizontal: 4,
  },
  smallStacked: { flexDirection: 'column', alignItems: 'stretch' },
  outlinedStacked: { alignSelf: 'flex-start' },
  goal: { marginTop: 6 },
  smallWords: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  outlined: { minHeight: 38, paddingHorizontal: 16, borderRadius: 19, borderWidth: 1.5, justifyContent: 'center' },
});
