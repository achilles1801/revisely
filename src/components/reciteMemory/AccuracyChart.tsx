import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../../context/ThemeContext';
import { takeClock, takeDaysAgo } from '../../lib/reciteMemory/describe';
import { dayMonth, formatNumber, t } from '../../i18n';

/** The y axis's floor: a few points under the lowest take, on an even percent, at most 100 − 2. */
export function chartFloor(values: number[]): number {
  const low = Math.min(...values.map((v) => v * 100), 100);
  return Math.max(0, Math.min(98, Math.floor((low - 1) / 2) * 2));
}

/**
 * The top of a mistakes chart (RECITE-40): the most mistakes in a take, up to an even number, 2 at least, so 0, the middle and
 * the top are whole numbers and two equal takes never fill the chart.
 */
export function mistakesTop(values: readonly number[]): number {
  return Math.max(2, Math.ceil(Math.max(0, ...values) / 2) * 2);
}

/**
 * The x axis's two labels: the first take's and the last's. Takes of one day say their times ("10:03 AM" and "10:07 AM";
 * "12 Nov, 9:00 AM" first when that day isn't today), even in the same minute, as each is a dot of its own. Takes over
 * more days say their dates ("12 Nov" and "Today"), with the year when it isn't this one. A single take has one label.
 */
export function axisLabels(ats: readonly number[], now: number): [string, string | null] {
  const first = ats[0];
  const last = ats[ats.length - 1];
  const date = (at: number) => dayMonth(new Date(at), { month: 'short', year: new Date(at).getFullYear() !== new Date(now).getFullYear() });
  const daysAgo = takeDaysAgo(first, now);
  if (daysAgo === takeDaysAgo(last, now)) {
    const time = takeClock(first);
    return [daysAgo === 0 ? time : t('reciteMemory.dateAt', { date: date(first), time }), ats.length > 1 ? takeClock(last) : null];
  }
  return [date(first), takeDaysAgo(last, now) === 0 ? t('reciteMemory.chart.today') : date(last)];
}

/** Where each take's dot goes across the plot: a step a take, the first at its start and the last at its end; one alone in the middle. */
export function stepXs(count: number, lx: number, rx: number): number[] {
  if (count === 1) return [(lx + rx) / 2];
  return Array.from({ length: count }, (_, i) => lx + (i * (rx - lx)) / (count - 1));
}

/** A dot's radius for its step: the dots of many takes stay apart, down to a line with small beads. */
export function dotRadius(step: number): number {
  return Math.max(1.5, Math.min(4, step / 2.5));
}

/**
 * A passage's accuracy over its takes: one line in ink and a dot a take, a step apart, the newest larger (Majd's style
 * rule, Nov 15 2026: no coloured circles; the figures beside it carry the score's colours). Gridlines every 2%. Placed by
 * the clock before Nov 29 2026, two takes of one day were one dot in an empty chart (RMEM-9).
 *
 * The dates under it are text beside the plot, not SVG text: react-native-svg measured "Today" short on iOS, and the
 * right one, anchored at the plot's end, lost its last letter past the drawing's edge ("Toda", flow 18's rm03).
 */
export function AccuracyChart({
  points,
  width,
  height = 146,
  now,
  byMistakes = false,
}: {
  points: Array<{ at: number; accuracy: number; mistakes?: number }>;
  width: number;
  height?: number;
  now: number;
  /** Takes by their mistakes (RECITE-40): each take's mistakes, up from 0, in place of a percentage axis zoomed to them. */
  byMistakes?: boolean;
}) {
  const { palette } = useTheme();
  if (points.length === 0 || width <= 0) return null;
  const lx = 34;
  const rx = width - 8;
  const ty = 10;
  const by = height - 24;
  const xs = stepXs(points.length, lx, rx);
  const r = dotRadius(points.length > 1 ? xs[1] - xs[0] : rx - lx);
  // A point's height for its value (a percentage 0–100, or mistakes), and the gridlines with their labels.
  let y: (v: number) => number;
  let grid: Array<{ v: number; label: string }>;
  let value: (p: (typeof points)[number]) => number;
  if (byMistakes) {
    const top = mistakesTop(points.map((p) => p.mistakes ?? 0));
    y = (m) => by - (m / top) * (by - ty);
    grid = [top, top / 2, 0].map((v) => ({ v, label: formatNumber(v) }));
    value = (p) => p.mistakes ?? 0;
  } else {
    const floor = chartFloor(points.map((p) => p.accuracy));
    y = (pc) => by - ((pc - floor) / (100 - floor)) * (by - ty);
    grid = [];
    for (let g = 100; g >= floor; g -= Math.max(2, Math.ceil((100 - floor) / 4 / 2) * 2)) grid.push({ v: g, label: `${g}%` });
    value = (p) => p.accuracy * 100;
  }
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xs[i].toFixed(1)},${y(value(p)).toFixed(1)}`).join(' ');
  const [fromLabel, toLabel] = axisLabels(points.map((p) => p.at), now);
  return (
    <View testID="progress-chart" accessible accessibilityLabel={t(byMistakes ? 'reciteMemory.chart.labelMistakes' : 'reciteMemory.chart.label', { count: points.length })}>
      <Svg width={width} height={by + 8}>
        {grid.map((g) => (
          <React.Fragment key={g.v}>
            <Line x1={lx} x2={rx} y1={y(g.v)} y2={y(g.v)} stroke={palette.separator} strokeWidth={1} />
            <SvgText x={lx - 6} y={y(g.v) + 4} fontSize={11} textAnchor="end" fill={palette.secondary} testID="progress-grid-label">
              {g.label}
            </SvgText>
          </React.Fragment>
        ))}
        <Path d={path} fill="none" stroke={palette.text} strokeWidth={1.8} strokeLinejoin="round" opacity={0.5} />
        {points.map((p, i) => (
          <Circle key={i} cx={xs[i]} cy={y(value(p))} r={i === points.length - 1 ? 5 : r} fill={palette.text} stroke={palette.sheet} strokeWidth={i === points.length - 1 || r >= 3 ? 1.5 : 0} testID="progress-dot" />
        ))}
      </Svg>
      <View style={[styles.dates, toLabel ? null : styles.alone, { paddingLeft: lx, paddingRight: width - rx, minHeight: height - by - 8 }]}>
        <Text style={[styles.date, { color: palette.secondary }]} maxFontSizeMultiplier={1.4} numberOfLines={1} testID="progress-chart-from">
          {fromLabel}
        </Text>
        {toLabel ? (
          <Text style={[styles.date, { color: palette.secondary }]} maxFontSizeMultiplier={1.4} numberOfLines={1} testID="progress-chart-to">
            {toLabel}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The plot runs left to right in Arabic too (its drawing isn't mirrored), so its labels stay under their dots.
  dates: { direction: 'ltr', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  alone: { justifyContent: 'center' },
  date: { fontSize: 11 },
});

/** The summary row's small trend: the same line, no axes. */
export function Sparkline({ values, width = 44, height = 24 }: { values: number[]; width?: number; height?: number }) {
  const { palette } = useTheme();
  if (values.length < 2) return null;
  const lo = Math.min(...values);
  const hi = Math.max(...values, lo + 0.005);
  const xs = values.map((_, i) => 2 + (i * (width - 4)) / (values.length - 1));
  const ys = values.map((v) => height - 3 - ((v - lo) / (hi - lo)) * (height - 6));
  const path = xs.map((x0, i) => `${i === 0 ? 'M' : 'L'}${x0.toFixed(1)},${ys[i].toFixed(1)}`).join(' ');
  return (
    <Svg width={width} height={height} testID="progress-sparkline">
      <Path d={path} fill="none" stroke={palette.text} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" opacity={0.55} />
      <Circle cx={xs[xs.length - 1]} cy={ys[ys.length - 1]} r={2.6} fill={palette.text} />
    </Svg>
  );
}
