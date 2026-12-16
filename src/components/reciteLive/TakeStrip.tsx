// The take's strip (RECITE-44, Revisely Dev): the stretch recited as one line, right to left as the mushaf reads, broken at
// each ayah's end, its findings as dots in their highlight colours where their words are, a mark taken off as a grey dot
// crossed through and a peek as a grey ring. A tap on a dot shows that step. With no findings, the line is whole in the
// clean colour.

import React, { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { Tap } from '../v2/Tap';
import type { QuranWords } from '../../lib/recite/quranWords';
import { isUnclear } from '../../lib/reciteLive/contract';
import type { SummaryStep } from '../../lib/reciteLive/summarySteps';
import { markTitle } from '../../lib/reciteLive/describe';
import { placeDots, takeStrip } from '../../lib/reciteLive/takeStrip';
import { fromLeftEdge } from '../../i18n/direction';
import { t } from '../../i18n';
import { markFill } from './markColours';

/** A dot's size, and the line's. */
const DOT = 14;
const LINE = 3;
/** The break at an ayah's end. */
const BREAK = 5;

export function TakeStrip({
  words,
  from,
  to,
  steps,
  selected,
  onSelect,
}: {
  words: QuranWords;
  from: number;
  to: number;
  /** The summary's steps (lib/reciteLive/summarySteps): findings, marks taken off, peeks. */
  steps: readonly SummaryStep[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const { palette } = useTheme();
  const [width, setWidth] = useState(0);
  const strip = takeStrip(words, from, to, steps);
  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w !== width) setWidth(w);
  };
  const byId = new Map(steps.map((s) => [s.id, s]));
  const findings = steps.filter((s) => s.type === 'finding').length;
  const placed = width > 0 ? placeDots(strip.dots, width, DOT) : [];
  // Right to left: a place's distance from the right edge, drawn from the left (fromLeftEdge undoes React Native's swap in RTL).
  const fromRight = (d: number, size: number) => fromLeftEdge(Math.max(0, width - d - size));
  // The line's pieces: from the right edge to the first ayah's end, and so on.
  const ends = [0, ...strip.ayahEnds, 1];
  const clean = findings === 0;
  return (
    <View
      style={styles.strip}
      onLayout={onLayout}
      accessible
      accessibilityLabel={t('reciteLive.strip.label', { count: findings })}
      testID="take-summary-strip"
    >
      {width > 0
        ? ends.slice(1).map((end, i) => {
            const a = ends[i] * width + (i > 0 ? BREAK / 2 : 0);
            const b = end * width - (i < ends.length - 2 ? BREAK / 2 : 0);
            return (
              <View
                key={`line-${i}`}
                style={[styles.line, fromRight(a, Math.max(0, b - a)), { width: Math.max(0, b - a), backgroundColor: clean ? palette.good : palette.separator }]}
                testID="take-summary-strip-line"
              />
            );
          })
        : null}
      {strip.dots.map((d, i) => {
        const s = byId.get(d.id)!;
        const x = placed[i] ?? 0;
        const on = d.id === selected;
        // A finding in its highlight colour (Not clear hollow); a mark taken off grey and crossed through; a peek a grey ring.
        const fill = s.type === 'finding' ? markFill(palette, s.mark) : s.type === 'removed' ? palette.separator : palette.bg;
        const edge = s.type === 'finding' ? fill : palette.secondary;
        const hollow = s.type === 'peeked' || (s.type === 'finding' && isUnclear(s.mark));
        const label =
          s.type === 'finding'
            ? markTitle(s.mark)
            : s.type === 'removed'
              ? t('reciteLive.strip.removed', { title: markTitle(s.mark) })
              : t('reciteLive.peeked', { count: s.words.length });
        const id = s.type === 'finding' ? 'take-summary-strip-dot' : `take-summary-strip-${s.type}`;
        return (
          <Tap
            key={d.id}
            onPress={() => onSelect(d.id)}
            hitSlop={{ top: 12, bottom: 12, left: 4, right: 4 }}
            style={[styles.dot, fromRight(x, DOT), { borderColor: on ? palette.text : edge, backgroundColor: hollow ? palette.bg : fill }, on && styles.on]}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ selected: on }}
            testID={on ? `${id}-on` : id}
          >
            {s.type === 'removed' ? <View style={[styles.cross, { backgroundColor: palette.secondary }]} /> : null}
          </Tap>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { height: DOT + 12, justifyContent: 'center', marginTop: 10, marginBottom: 4 },
  line: { position: 'absolute', top: (DOT + 12 - LINE) / 2, height: LINE, borderRadius: LINE / 2 },
  dot: { position: 'absolute', top: 6, width: DOT, height: DOT, borderRadius: DOT / 2, borderWidth: 2 },
  on: { transform: [{ scale: 1.25 }] },
  // The stroke through a mark taken off, corner to corner inside its dot.
  cross: { position: 'absolute', top: (DOT - 4) / 2 - 1, left: -1, width: DOT - 2, height: 2, borderRadius: 1, transform: [{ rotate: '-45deg' }] },
});
