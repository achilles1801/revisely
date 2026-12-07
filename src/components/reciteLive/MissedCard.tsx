// "Missed one here" (RECITE-39, Revisely Dev's Testing): a tap on a word of a finished take that has no mark opens this
// card, like a mark's (a view in the screen, nothing dimmed, any touch outside closes it). Picking what kind of mistake the
// checker missed notes it and closes the card: two taps in all. A tap on the kind already noted takes it back.

import React, { useMemo, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../v2/Text';
import { Tap } from '../v2/Tap';
import { useTheme } from '../../context/ThemeContext';
import { arabicFullV2, layoutV2, typeV2 } from '../../theme/v2';
import { Box, placeMenu } from '../verse/menuPlacement';
import type { QuranWords } from '../../lib/recite/quranWords';
import { drawnArabic } from '../../lib/recite/drawn';
import { MISSED_KINDS, type MissedKind } from '../../lib/reciteMemory/truth';
import { t } from '../../i18n';

const CARD_MARGIN = 12;

/** Each kind's name ("Wrong haraka"). */
export const missedKindName = (kind: MissedKind): string =>
  ({
    word: t('reciteLive.truth.kind.word'),
    harakat: t('reciteLive.truth.kind.harakat'),
    letter: t('reciteLive.truth.kind.letter'),
    skipped: t('reciteLive.truth.kind.skipped'),
    tajweed: t('reciteLive.truth.kind.tajweed'),
  })[kind];

/** The kinds offered: tajweed only on a Strict take, where tajweed was checked. */
export const missedKinds = (strict: boolean): MissedKind[] => MISSED_KINDS.filter((k) => strict || k !== 'tajweed');

export function MissedCard({
  w,
  words,
  anchor,
  noted,
  strict,
  onPick,
  onClose,
}: {
  /** The word tapped (null: no card). */
  w: number | null;
  words: QuranWords;
  /** The word's box on screen (window coordinates). */
  anchor: Box | null;
  /** The kind already noted on this word, if any. */
  noted: MissedKind | null;
  strict: boolean;
  /** A kind, or null to take the noted one back. */
  onPick: (kind: MissedKind | null) => void;
  onClose: () => void;
}) {
  const { palette, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [frame, setFrame] = useState<{ width: number; height: number } | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const top = useMemo(() => {
    if (!frame || !size || !anchor) return null;
    return placeMenu({
      menu: size,
      verse: anchor,
      point: { x: anchor.x + anchor.width / 2, y: anchor.y + anchor.height / 2 },
      screen: frame,
      insets: { top: insets.top, bottom: insets.bottom + 120, left: 0, right: 0 },
    }).top;
  }, [frame, size, anchor, insets]);
  if (w == null || anchor == null) return null;
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="box-none"
      onLayout={(e: LayoutChangeEvent) => setFrame({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
      accessibilityViewIsModal
      onAccessibilityEscape={onClose}
      testID="missed-card-layer"
    >
      <View style={StyleSheet.absoluteFill} onStartShouldSetResponder={() => true} onResponderGrant={onClose} accessible={false} testID="missed-card-backdrop" />
      <View
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          if (!size || size.width !== width || size.height !== height) setSize({ width, height });
        }}
        style={[
          styles.card,
          {
            top: top ?? 0,
            opacity: top == null ? 0 : 1,
            backgroundColor: palette.sheet,
            borderColor: palette.outline,
            shadowColor: palette.shadow,
            shadowOpacity: isDark ? 0 : 0.14,
          },
        ]}
        testID="missed-card"
      >
        <View style={styles.head}>
          <View style={styles.headText}>
            <Text style={[typeV2.name, { color: palette.text }]} maxFontSizeMultiplier={1.4}>
              {t('reciteLive.truth.missedTitle')}
            </Text>
            <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={1.3}>
              {t('reciteLive.truth.missedSub')}
            </Text>
          </View>
          <View style={[styles.arWrap, { backgroundColor: palette.fill }]}>
            <Text style={[arabicFullV2(24, 1.6), { color: palette.text }]} maxFontSizeMultiplier={1.6} accessibilityLanguage="ar" testID="missed-card-word">
              {drawnArabic(words.uthmani(w))}
            </Text>
          </View>
        </View>
        <View style={styles.kinds}>
          {missedKinds(strict).map((kind) => {
            const on = noted === kind;
            return (
              <Tap
                key={kind}
                onPress={() => onPick(on ? null : kind)}
                hitSlop={4}
                style={[styles.pill, { borderColor: on ? palette.text : palette.outline, backgroundColor: on ? palette.text : 'transparent' }]}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={missedKindName(kind)}
                testID={`missed-card-${kind}`}
              >
                <Text style={[styles.pillText, { color: on ? palette.sheet : palette.text }]} maxFontSizeMultiplier={1.3}>
                  {missedKindName(kind)}
                </Text>
              </Tap>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    left: CARD_MARGIN,
    right: CARD_MARGIN,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 24,
    elevation: 8,
    paddingHorizontal: layoutV2.gutter,
    paddingVertical: 14,
  },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  headText: { flex: 1, minWidth: 0, gap: 2 },
  arWrap: { borderRadius: 7, paddingHorizontal: 6 },
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  pill: { height: 32, paddingHorizontal: 13, borderRadius: 16, borderWidth: 1, justifyContent: 'center' },
  pillText: { fontSize: 14, fontWeight: '600' },
});
