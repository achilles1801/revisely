// Pace's clock (ACT-63): a clock's own marks, what each quarter is, and the sweep, from 12 to the minutes it says. Never mirrored: a
// clock runs the same way in Arabic. VoiceOver reads what it says in the sentence over it, so the clock itself is one quiet element.

import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../v2/Text';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTheme } from '../../context/ThemeContext';
import { t } from '../../i18n';
import { faceOf, marksPath, sweepPath } from '../../lib/pace/face';
import { faceLabels } from '../../lib/pace/words';
import { sunV2, typeV2 } from '../../theme/v2';

/** The sweep's radius and width, over the box's side. */
const RING = 0.3;
const BAND = 0.075;
/** Beside it: room for the quarters' words at 3 and 9 ("45", "9 h"). */
export const CLOCK_SIDES = 44;
/** Its words grow a little, as a drawing's do. */
const GROWS = 1.2;

export function PaceClock({
  size,
  minutes,
  number,
  label,
}: {
  size: number;
  /** As said; null: nothing to sweep. */
  minutes: number | null;
  number: { hours: string | null; minutes: string | null; unit: string | null } | null;
  /** What VoiceOver hears of it. */
  label: string;
}) {
  const { palette, isDark } = useTheme();
  const tokens = sunV2(isDark, palette.accent);
  const face = faceOf(minutes ?? 0);
  const r = size * RING;
  const band = Math.max(14, size * BAND);
  const marks = useMemo(() => ({ short: marksPath(size, r + band / 2 + 6, false), long: marksPath(size, r + band / 2 + 6, true) }), [size, r, band]);
  const sweep = minutes == null ? '' : sweepPath(size, r, band, face.share);
  const c = size / 2;
  // The middle of the quarters' words: past the marks, by as much again as a word is tall.
  const out = r + band / 2 + 6 + 8 + 10;
  const labels = faceLabels(face.full);
  const big = size * 0.19;
  return (
    <View style={{ width: size, height: size }} accessible accessibilityRole="image" accessibilityLabel={label} testID="pace-clock">
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Path d={marks.short} stroke={palette.text} strokeOpacity={0.22} strokeWidth={1} strokeLinecap="round" />
        <Path d={marks.long} stroke={palette.text} strokeOpacity={0.55} strokeWidth={2} strokeLinecap="round" />
        <Circle cx={c} cy={c} r={r} fill="none" stroke={tokens.rim} strokeWidth={band} />
        {face.laps > 0 && minutes != null ? <Circle cx={c} cy={c} r={r} fill="none" stroke={tokens.mid} strokeOpacity={0.55} strokeWidth={band} testID="pace-clock-lap" /> : null}
        {sweep ? <Path d={sweep} fill={tokens.hot} testID="pace-clock-sweep" /> : null}
      </Svg>
      {labels.map((text, i) => (
        <Text
          key={i}
          maxFontSizeMultiplier={GROWS}
          numberOfLines={1}
          style={[
            typeV2.meta,
            styles.label,
            { color: palette.secondary, width: 72 },
            i === 0 ? { left: c - 36, top: c - out - 9, textAlign: 'center' } : i === 2 ? { left: c - 36, top: c + out - 9, textAlign: 'center' } : i === 1 ? { left: c + out - 18, top: c - 9, textAlign: 'left' } : { left: c - out - 54, top: c - 9, textAlign: 'right' },
          ]}
          testID={`pace-clock-label-${i}`}
        >
          {text}
        </Text>
      ))}
      {number ? (
        <View style={[StyleSheet.absoluteFill, styles.middle]} pointerEvents="none">
          {number.hours ? (
            <Text allowFontScaling={false} style={[styles.number, { color: palette.text, fontSize: big }]} testID="pace-clock-number">
              {number.hours}
              <Text style={{ fontSize: big * 0.4, color: palette.secondary }}>{` ${t('pace.hoursShort')}`}</Text>
            </Text>
          ) : null}
          {number.minutes ? (
            <Text allowFontScaling={false} style={[styles.number, { color: palette.text, fontSize: number.hours ? big * 0.5 : big * 1.15 }]} testID={number.hours ? 'pace-clock-minutes' : 'pace-clock-number'}>
              {number.minutes}
              {number.hours ? <Text style={{ fontSize: big * 0.3, color: palette.secondary }}>{` ${t('pace.minutesShort')}`}</Text> : null}
            </Text>
          ) : null}
          {number.unit ? (
            <Text maxFontSizeMultiplier={GROWS} style={[typeV2.menu, { color: palette.secondary }]} testID="pace-clock-unit">
              {number.unit}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { position: 'absolute' },
  middle: { alignItems: 'center', justifyContent: 'center' },
  number: { fontWeight: '700', textAlign: 'center', fontVariant: ['tabular-nums'] },
});
