// The hour, drawn (ACT-52; lib/howLong/hour says what): what is to do today round a clock, a petal a page, what is done in full
// colour and the rest quieter. A picture only: the figures over it and the line under it say it, and VoiceOver reads those.

import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../../context/ThemeContext';
import { t } from '../../i18n';
import { hourDrawing, type HourInput } from '../../lib/howLong/hour';
import type { TimeKind } from '../../lib/howLong/times';
import { timeShort, timeWords } from '../../lib/howLong/words';
import { Clock, kindColour } from './Clock';

/** What isn't done yet, once something is. */
const TODO = 0.45;

export function Hour({ input, kind, size, words }: { input: HourInput; kind: TimeKind; size: number; words: string }) {
  const { palette } = useTheme();
  const { pages, done, aPage } = input;
  const drawing = useMemo(() => hourDrawing({ pages, done, aPage }, size), [pages, done, aPage, size]);
  if (!drawing) return null;
  const colour = kindColour(kind, palette);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={t('howLong.hourLabel', { time: timeWords(drawing.minutes) })} testID="how-long-hour">
      <Clock size={size} hours={drawing.hours} inner={drawing.inner} figure={timeShort(drawing.minutes)} words={words}>
        <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
          {drawing.todo ? <Path d={drawing.todo} fill={colour} fillOpacity={drawing.done ? TODO : 1} testID="how-long-todo" /> : null}
          {drawing.done ? <Path d={drawing.done} fill={colour} testID="how-long-done" /> : null}
        </Svg>
      </Clock>
    </View>
  );
}
