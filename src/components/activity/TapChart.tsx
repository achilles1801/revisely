// Insights' one chart (ACT-41; Majd, Nov 27 2026: "i can't even click on an hour on that chart i need to hold it down
// like what bro", and his "yes build all seven screens" from the Insights v2 boards). Bars side by side, each a button:
// a tap picks it (the screen's line above the chart becomes that bar, the others fade), the same bar again clears it.
// Nothing needs a press-and-hold. A bar can be stacked (Recitation's mistakes by kind). The value shows above every bar
// when there are 7 or fewer, otherwise above the lit one only; the labels under them are all shown up to 10 bars, else
// the two ends and the pick (`labelShown`). Built from Memorization's chart (MEM-10, #1066), which uses it.
// The range pills (4 weeks, 3 months, a year) and Month | Day are `ChartPills`.
// A timeline, never a bar floating in an empty area (Nov 28 2026, a young account's Day view: one bar at the far right,
// nothing else): every empty slot, and every bar of nothing, has a faint mark on the baseline, and the first slot and the
// last are labelled, the first slot before any bar by `slotLabel`.

import React, { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../../context/ThemeContext';
import { typeV2 } from '../../theme/v2';
import { Tap } from '../v2/Tap';
import { PillButton } from '../v2/PillButton';
import { CHROME_MAX_SCALE, ChromeText } from './ChromeText';
import { t } from '../../i18n';

export interface ChartBar {
  /** Stable for the chart (a month "2026-11", a day "2026-11-27", a week's first day). */
  key: string;
  /** The bar's height, as a value (the sum of `parts` when stacked). */
  value: number;
  /** A stacked bar's parts, bottom first, in `colours`' order. */
  parts?: readonly number[];
  /** A single-colour bar's own colour, in place of `colours`' first (Consistency's busiest hours, ACT-43). */
  colour?: string;
  /** The value above the bar ("+3", "0.7"); none draws nothing there. */
  valueText?: string;
  /** Under the bar: a month's initial, a day's number, a week's date. */
  label: string;
  /** What VoiceOver says for the bar ("November, 3 pages"). */
  spoken: string;
}

/** Up to this many bars, every bar's value shows above it, when each has the room (`valuesAll`). */
export const VALUES_ALL_UP_TO = 7;
/** Up to this many bars, every label shows under its bar, when each fits its slot (`labelsAll`). */
export const LABELS_ALL_UP_TO = 10;
/** A label under its own bar shrinks to this at most, then it would be cut. */
export const LABEL_SHRINK = 0.6;
/** A value's room above its bar, at least. */
const VALUE_WIDTH = 48;

/**
 * About how wide a label or a value is drawn (typeV2.meta semibold), erring wide: a component can't measure. Letters at 0.72
 * of the size, digits 0.66, points and commas 0.32, Arabic's marks nothing (tapChart.property holds it to the system font).
 */
export function roughWidth(text: string, scale: number): number {
  let em = 0;
  for (const ch of text) em += /[.,·٫٬،\u2009\u00A0 ]/.test(ch) ? 0.32 : /[0-9٠-٩]/.test(ch) ? 0.66 : /[\u064B-\u0655\u2066-\u2069]/.test(ch) ? 0 : 0.72;
  return em * typeV2.meta.fontSize * scale;
}

/**
 * Whether every bar has its label under it: up to LABELS_ALL_UP_TO bars, when each fits its slot (Arabic's month names are
 * twice as wide as English's: at ten months on an SE «أغسطس» was cut at the largest text). Otherwise the ends and the pick.
 */
export function labelsAll(labels: readonly string[], slot: number, scale: number): boolean {
  return labels.length <= LABELS_ALL_UP_TO && labels.every((l) => roughWidth(l, scale) * LABEL_SHRINK <= slot);
}

/** Whether every bar has its value above it: up to VALUES_ALL_UP_TO bars, when none meets the next. Otherwise the lit one. */
export function valuesAll(values: readonly string[], step: number, scale: number): boolean {
  return values.length <= VALUES_ALL_UP_TO && values.every((v) => roughWidth(v, scale) <= step);
}

/**
 * How far a value moves from its bar's middle to stay inside the chart: the last of thirty days is 5 pt from its end, and
 * "+404" above it ran past the screen's edge at the largest text.
 */
export function valueShift(centre: number, valueWidth: number, width: number): number {
  const half = Math.min(valueWidth, width) / 2;
  return Math.max(half, Math.min(width - half, centre)) - centre;
}

/**
 * Never one block (Majd, Nov 28 2026, of a month drawn as one full-width bar: "plz ensure something like this never
 * happens (garbage ui)"): a bar is at most MAX_BAR_WIDTH wide, and the chart has at least MIN_SLOTS slots, the bars at
 * the end (the newest at the right) with the slots before them empty.
 */
export const MAX_BAR_WIDTH = 28;
export const MIN_SLOTS = 7;

/** Memorization's chart (MEM-12): a bar's widest and the fewest slots, by month and by day. */
export const MEM_CHART = { month: { maxBar: 28, minSlots: 6 }, day: { maxBar: 14, minSlots: 7 } } as const;

/** Where the bars go in `width` points: the slots, the gap between them, each slot's width and each bar's. */
export function chartLayout(
  n: number,
  width: number,
  maxBar: number = MAX_BAR_WIDTH,
  minSlots: number = MIN_SLOTS,
): { slots: number; lead: number; gap: number; slot: number; bar: number } {
  const slots = Math.max(n, minSlots);
  const gap = slots > 60 ? 1 : slots > 14 ? 2 : 6;
  const slot = Math.max(0, (width - gap * (slots - 1)) / slots);
  return { slots, lead: slots - n, gap, slot, bar: Math.min(maxBar, slot) };
}

/** The bar lit: the one picked, else the newest. */
export function litIndex(n: number, picked: number | null): number {
  return picked ?? n - 1;
}

/**
 * Whether bar `i` of `n` has its label: every one up to LABELS_ALL_UP_TO (`all`), else the two ends and the pick. An end within
 * `room` bars of the pick gives way to it, so two labels never run into each other (`labelRoom`: how many bars a label
 * spans past ten; 1 when a label is no wider than a bar).
 */
export function labelShown(n: number, i: number, picked: number | null, room = 1, all = n <= LABELS_ALL_UP_TO): boolean {
  if (all) return true;
  if (i === picked) return true;
  if (i !== 0 && i !== n - 1) return false;
  return picked == null || Math.abs(i - picked) > room;
}

/**
 * Past ten bars a label is no longer held to its bar's slot (on a year of weeks a slot is 5 pt; "31 Aug" was cut to
 * nothing): it gets LABEL_WIDTH points of its own (times the text size, chrome's at most), centred on its bar and kept
 * inside the chart, the first from the chart's start and the last to its end. An end gives way to the pick when the two
 * would meet: within this many bars.
 */
export const LABEL_WIDTH = 64;
export function labelRoom(step: number, labelWidth: number): number {
  return Math.max(1, Math.ceil((1.5 * labelWidth) / Math.max(step, 1e-6)));
}

/** Where a label past ten bars sits: its left edge in the chart, kept inside it. */
export function labelLeft(i: number, lead: number, step: number, gap: number, labelWidth: number, width: number): number {
  const centre = (lead + i) * step + (step - gap) / 2;
  return Math.max(0, Math.min(width - labelWidth, centre - labelWidth / 2));
}

/** Whether bar `i` of `n` shows its value above it: all of them (`all`), else the lit one. */
export function valueShown(n: number, i: number, picked: number | null, all = n <= VALUES_ALL_UP_TO): boolean {
  return all || i === litIndex(n, picked);
}

export function TapChart({
  bars,
  picked,
  onPick,
  colours,
  gradient,
  max,
  height = 72,
  testID,
  barTestID,
  empty,
  maxBar = MAX_BAR_WIDTH,
  minSlots = MIN_SLOTS,
  slotLabel,
}: {
  bars: readonly ChartBar[];
  /** The picked bar's key, or none. */
  picked: string | null;
  /** A bar tapped: its key, or null when it was the one picked (cleared). */
  onPick: (key: string | null) => void;
  /** One colour a part (stacked), or one for every bar. */
  colours: readonly string[];
  /** A single-colour bar drawn as a gradient, top to bottom (Memorization's ring colours). */
  gradient?: readonly [string, string];
  /** The value at the chart's top; the tallest bar's by default. */
  max?: number;
  height?: number;
  testID: string;
  /** Each bar's test id (by default `${testID}-bar-${key}`). */
  barTestID?: (key: string) => string;
  /** With no bars, what the chart says instead (an empty frame never shows). */
  empty?: string;
  /** A bar's widest (MEM-12: 28 pt by month, 14 by day) and the fewest slots (6 months, 7 days). */
  maxBar?: number;
  minSlots?: number;
  /**
   * The label of an empty slot `before` slots ahead of the first bar (1: just before it): the month, day or week it stands
   * for. The first slot is labelled with it, so a lone bar reads as a point on a timeline.
   */
  slotLabel?: (before: number) => string;
}) {
  const { palette } = useTheme();
  const { width: window, fontScale } = useWindowDimensions();
  // The chart's width, measured; until then the screen's less the section's gutters.
  const [measured, setMeasured] = useState<number | null>(null);
  const n = bars.length;
  if (n === 0) {
    return (
      <View style={[styles.empty, { minHeight: height + 21 }]} testID={`${testID}-empty`}>
        <ChromeText style={[typeV2.meta, { color: palette.secondary, textAlign: 'center' }]}>{empty ?? t('activity.insights.chartEmpty')}</ChromeText>
      </View>
    );
  }
  const width = measured ?? window - 32;
  const layout = chartLayout(n, width, maxBar, minSlots);
  const pickedIndex = picked == null ? null : bars.findIndex((b) => b.key === picked);
  const pickAt = pickedIndex != null && pickedIndex >= 0 ? pickedIndex : null;
  const lit = litIndex(n, pickAt);
  // Past ten bars, a label's own room (LABEL_WIDTH), grown with the text as chrome grows, never past half the chart.
  const step = layout.slot + layout.gap;
  const scale = Math.min(Math.max(fontScale, 1), CHROME_MAX_SCALE);
  const labelWidth = Math.min(width / 2, LABEL_WIDTH * scale);
  const room = labelRoom(step, labelWidth);
  // The first slot's label when there are empty slots before the bars (the month, the day's number it stands for).
  const leadLabel = layout.lead > 0 && slotLabel ? slotLabel(layout.lead) : null;
  const everyLabel = labelsAll([...bars.map((b) => b.label), ...(leadLabel ? [leadLabel] : [])], layout.slot, scale);
  const everyValue = valuesAll(bars.map((b) => (b.value > 0 ? (b.valueText ?? '') : '')), step, scale);
  const top = Math.max(max ?? 0, ...bars.map((b) => b.value), 1e-9);
  const { gap, lead } = layout;
  // A value has the room it needs, and moves from its bar's middle only as far as it must to stay inside the chart.
  const valuePlace = (text: string, i: number) => {
    const wide = Math.max(VALUE_WIDTH, Math.ceil(roughWidth(text, scale)));
    return { width: wide, start: valueShift((lead + i) * step + layout.slot / 2, roughWidth(text, scale), width) };
  };
  // A faint mark on the baseline where a slot has nothing: an empty slot, or a bar of nothing.
  const mark = <View style={[styles.mark, { width: layout.bar, backgroundColor: palette.track }]} testID={`${testID}-mark`} />;
  const blanks = Array.from({ length: lead }, (_, i) => (
    <View key={`lead-${i}`} style={styles.col} testID={`${testID}-slot-empty`}>
      {mark}
    </View>
  ));
  return (
    <View testID={testID} onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}>
      <View style={[styles.bars, { height: height + 21, gap }]}>
        {blanks}
        {bars.map((b, i) => {
          const on = i === lit;
          const faded = pickAt != null && !on;
          const h = b.value > 0 ? Math.max(4, Math.round((height * b.value) / top)) : 0;
          const parts = b.parts ?? [b.value];
          return (
            <Tap
              key={b.key}
              onPress={() => onPick(picked === b.key ? null : b.key)}
              style={styles.col}
              accessibilityRole="button"
              accessibilityLabel={b.spoken}
              accessibilityState={{ selected: picked === b.key }}
              testID={barTestID ? barTestID(b.key) : `${testID}-bar-${b.key}`}
            >
              {b.valueText && b.value > 0 && valueShown(n, i, pickAt, everyValue) ? (
                <ChromeText
                  style={[typeV2.meta, styles.value, valuePlace(b.valueText, i), { color: on ? palette.text : palette.secondary }]}
                  numberOfLines={1}
                  testID={`${testID}-value-${b.key}`}
                >
                  {b.valueText}
                </ChromeText>
              ) : null}
              {h > 0 ? (
                gradient && !b.parts ? (
                  <LinearGradient colors={[gradient[1], gradient[0]]} style={[styles.bar, { width: layout.bar, height: h, opacity: faded ? 0.45 : 1 }]} testID={`${testID}-fill-${b.key}`} />
                ) : (
                  <View style={[styles.bar, styles.stack, { width: layout.bar, height: h, opacity: faded ? 0.45 : 1 }]} testID={`${testID}-fill-${b.key}`}>
                    {[...parts.keys()].reverse().map((k) =>
                      parts[k] > 0 ? (
                        <View
                          key={k}
                          style={{ flex: parts[k], backgroundColor: !b.parts && b.colour ? b.colour : (colours[k] ?? colours[0]) }}
                          testID={`${testID}-part-${b.key}-${k}`}
                        />
                      ) : null,
                    )}
                  </View>
                )
              ) : (
                mark
              )}
            </Tap>
          );
        })}
      </View>
      {everyLabel ? (
        <View style={[styles.labels, { gap }]}>
          {Array.from({ length: lead }, (_, i) =>
            // The first slot names where the timeline starts; the others stay quiet.
            i === 0 && leadLabel ? (
              <ChromeText
                key="lead-0"
                style={[typeV2.meta, styles.label, { color: palette.secondary }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={LABEL_SHRINK}
                testID={`${testID}-label-first`}
              >
                {leadLabel}
              </ChromeText>
            ) : (
              <View key={`lead-${i}`} style={styles.label} />
            ),
          )}
          {bars.map((b, i) => (
            <ChromeText
              key={b.key}
              style={[typeV2.meta, styles.label, { color: i === pickAt ? palette.text : palette.secondary, fontWeight: i === pickAt ? '600' : '400' }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={LABEL_SHRINK}
              testID={`${testID}-label-${b.key}`}
            >
              {b.label}
            </ChromeText>
          ))}
        </View>
      ) : (
        // Past ten bars, or where a label wouldn't fit its slot: the ends and the pick, each in room of its own at its bar
        // (LABEL_WIDTH), never cut to its slot. With empty slots first, the first of them is the start's end.
        <View style={[styles.labelsFree, { height: Math.ceil(18 * scale) }]}>
          {leadLabel && !(pickAt != null && pickAt + lead <= room) ? (
            <ChromeText
              style={[typeV2.meta, styles.labelFree, { start: 0, width: labelWidth, textAlign: 'auto', color: palette.secondary }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              testID={`${testID}-label-first`}
            >
              {leadLabel}
            </ChromeText>
          ) : null}
          {bars.map((b, i) => {
            if (!labelShown(n, i, pickAt, room, false) || (leadLabel && i === 0 && n > 1 && pickAt !== 0)) return null;
            const left = labelLeft(i, lead, step, gap, labelWidth, width);
            const align = left <= 0 ? 'left' : left >= width - labelWidth ? 'right' : 'center';
            return (
              <ChromeText
                key={b.key}
                style={[
                  typeV2.meta,
                  styles.labelFree,
                  { start: left, width: labelWidth, textAlign: align, color: i === pickAt ? palette.text : palette.secondary, fontWeight: i === pickAt ? '600' : '400' },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                testID={`${testID}-label-${b.key}`}
              >
                {b.label}
              </ChromeText>
            );
          })}
        </View>
      )}
    </View>
  );
}

/** The chart's choices in a row of small pills: the range (4 weeks, 3 months, a year), or Month | Day. */
export function ChartPills<K extends string>({
  options,
  value,
  onChange,
  testID,
}: {
  options: readonly { key: K; label: string }[];
  value: K;
  onChange: (key: K) => void;
  testID: string;
}) {
  return (
    // The row's own id is `${testID}-pills`: `testID` is often the section's own (insights-memorization), and two
    // elements with one id break a lookup by it.
    <View style={styles.pills} testID={`${testID}-pills`}>
      {options.map((o) => (
        <PillButton key={o.key} title={o.label} size="sm" variant={o.key === value ? 'solid' : 'outline'} onPress={() => onChange(o.key)} testID={`${testID}-${o.key}`} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bars: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 10 },
  col: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  bar: { borderRadius: 5, overflow: 'hidden' },
  stack: { flexDirection: 'column' },
  value: { textAlign: 'center', fontWeight: '600', marginBottom: 3 },
  labels: { flexDirection: 'row', marginTop: 6 },
  label: { flex: 1, textAlign: 'center' },
  labelsFree: { marginTop: 6 },
  labelFree: { position: 'absolute', top: 0 },
  // An empty slot's mark: a short faint line on the baseline, as wide as a bar.
  mark: { height: 3, borderRadius: 1.5 },
  // Wraps rather than run off an SE at the largest text (Recitation's three pills, ACT-44).
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 14 },
  empty: { alignItems: 'center', justifyContent: 'center', marginTop: 10, paddingHorizontal: 16 },
});
