// The clock both drawings are on (ACT-51, ACT-52): sixty ticks, what each quarter is, and the middle with a figure in it. Never
// mirrored: a clock runs the same way in Arabic. Its words are part of the drawing and grow a little (1.2×); what it says is said
// again in words under it, so VoiceOver reads those.

import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTheme } from '../../context/ThemeContext';
import { formatNumber, t } from '../../i18n';
import { CLOCK, clockTicks, quarters } from '../../lib/howLong/rings';
import type { TimeKind } from '../../lib/howLong/times';
import { sunV2, typeV2, type PaletteV2 } from '../../theme/v2';
import { shrinkToFit } from '../v2/shrinkToFit';

const GROWS = 1.2;
const LABEL = { width: 64, height: 18 };
/** From the ticks to a quarter's words. */
const OFF = 12;

/** Revising is the accent's, memorizing ink, as Home's two rings are (HOME-11); reading is quiet. */
export const kindColour = (kind: TimeKind, palette: PaletteV2): string => (kind === 'revise' ? palette.doneText : kind === 'memorize' ? palette.text : palette.secondary);

/** The box's side on a screen this wide. */
export const clockSize = (width: number): number => Math.min(440, width);

export function Clock({
  size,
  hours,
  inner,
  figure,
  words,
  children,
}: {
  size: number;
  hours: number;
  /** The middle's radius; its figure, and the words under it. */
  inner: number;
  figure?: string;
  words?: string;
  /** What is drawn on it. */
  children?: React.ReactNode;
}) {
  const { palette, isDark } = useTheme();
  const core = sunV2(isDark, palette.accent).core;
  const ticks = useMemo(() => clockTicks(size), [size]);
  const c = size / 2;
  const r = size * CLOCK;
  const label = (m: number) => (m % 60 === 0 ? t('howLong.clockHours', { count: m / 60 }) : formatNumber(m));
  const [right, bottom, left, top] = quarters(hours).map(label);
  return (
    <View style={[styles.box, { width: size, height: size }]}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Path d={ticks.minutes} stroke={palette.text} strokeOpacity={0.22} strokeWidth={1} strokeLinecap="round" />
        <Path d={ticks.fives} stroke={palette.text} strokeOpacity={0.5} strokeWidth={1.5} strokeLinecap="round" />
        <Circle cx={c} cy={c} r={Math.max(0, inner - 3)} fill={core} />
      </Svg>
      <Text style={[typeV2.meta, styles.side, { color: palette.secondary, left: c + r + 8, top: c - LABEL.height / 2, textAlign: 'left' }]} maxFontSizeMultiplier={GROWS} testID="clock-right">
        {right}
      </Text>
      <Text style={[typeV2.meta, styles.side, { color: palette.secondary, left: 0, width: c - r - 8, top: c - LABEL.height / 2, textAlign: 'right' }]} maxFontSizeMultiplier={GROWS} testID="clock-left">
        {left}
      </Text>
      <Text style={[typeV2.meta, styles.end, { color: palette.secondary, left: 0, width: size, top: c - r - OFF - LABEL.height }]} maxFontSizeMultiplier={GROWS} testID="clock-top">
        {top}
      </Text>
      <Text style={[typeV2.meta, styles.end, { color: palette.secondary, left: 0, width: size, top: c + r + OFF - 4 }]} maxFontSizeMultiplier={GROWS} testID="clock-bottom">
        {bottom}
      </Text>
      {children}
      {figure ? (
        <View style={[styles.middle, { left: c - inner, top: c - inner, width: 2 * inner, height: 2 * inner }]} pointerEvents="none">
          <Text
            {...shrinkToFit([styles.figure, typeV2.numeral, { color: palette.text, width: inner * 1.5, fontSize: inner * 0.62, lineHeight: inner * 0.76 }])}
            numberOfLines={1}
            minimumFontScale={0.4}
            maxFontSizeMultiplier={1}
            testID="clock-figure"
          >
            {figure}
          </Text>
          {words ? (
            <Text style={[typeV2.meta, styles.words, { color: palette.secondary, width: inner * 1.6 }]} numberOfLines={1} maxFontSizeMultiplier={1} testID="clock-words">
              {words}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

// Physical sides throughout: the drawing isn't mirrored, so its words aren't either (React Native swaps left and right in Arabic
// unless the box says which way it runs).
const styles = StyleSheet.create({
  box: { direction: 'ltr' },
  side: { position: 'absolute', height: LABEL.height, lineHeight: LABEL.height, width: LABEL.width },
  end: { position: 'absolute', height: LABEL.height, lineHeight: LABEL.height, textAlign: 'center' },
  middle: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  figure: { fontWeight: '700', letterSpacing: -1, textAlign: 'center' },
  words: { textAlign: 'center' },
});
