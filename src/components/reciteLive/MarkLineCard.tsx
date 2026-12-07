// A mark's card with the page's own line (RECITE-37; Majd, Nov 29 2026: "the words r so compressed i can't even tell what the
// mistake is", then board B of the mocks page, "Your page's own word, enlarged: Chosen"): the line its word is on, enlarged
// from the page, and under it what was heard and what it should be. It never covers its word (lib/reciteLive/cardFit).

import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { type LayoutChangeEvent, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';
import { layoutV2, typeV2 } from '../../theme/v2';
import { spacing } from '../../theme/spacing';
import { CAPSULE_HEIGHT } from '../reader/PlayerCapsule';
import type { Box } from '../verse/menuPlacement';
import type { QuranWords } from '../../lib/recite/quranWords';
import type { Mark } from '../../lib/reciteLive/contract';
import { markPlace, markTitle } from '../../lib/reciteLive/describe';
import { cardBody } from '../../lib/reciteLive/markSides';
import { type CardFit, cardRoom, cardSizes, fitCard, FULL_FIT, placeCard, roomiest } from '../../lib/reciteLive/cardFit';
import { markFill } from './markColours';
import { MarkHead, type HeadButton } from './MarkHead';
import { MarkSides, wordsOf } from './MarkSides';
import { PageLineStrip } from './PageLineStrip';
import { useWordWidths } from './wordWidths';
import { START_TEXT } from '../../i18n/direction';

const CARD_MARGIN = 12;
const PAD_Y = 14;
/** The card's borders and padding, above and below what is in it. */
const CHROME = 2 * PAD_Y + 2 * StyleSheet.hairlineWidth;
/** The fade at the foot of a card that scrolls. */
const FADE = 34;

/**
 * One mark's part of the card: its head, the line (the first mark's: they are all on one word), the boxes, a line. A take's
 * mark and a past one (reciteMemory/WordHistoryCard) are drawn by it alike.
 */
export function MarkLineBlock({
  mark,
  words,
  fit,
  width,
  first,
  place,
  button,
  truth = null,
}: {
  mark: Mark;
  words: QuranWords;
  fit: CardFit;
  /** The card's inside. */
  width: number;
  first: boolean;
  /** Its place's line. */
  place: string;
  button: HeadButton | null;
  /** Right and Wrong on it (RECITE-39), last in its part. */
  truth?: React.ReactNode;
}) {
  const { palette } = useTheme();
  const fill = markFill(palette, mark);
  const body = cardBody(words, mark);
  const sizes = cardSizes(fit.k);
  return (
    <View style={first ? null : [styles.next, { borderTopColor: palette.separator }]} testID={`mark-card-${mark.kind}`}>
      <MarkHead mark={mark} title={markTitle(mark, words)} place={fit.place && first ? place : null} button={button} />
      {first ? (
        <View style={styles.strip}>
          <PageLineStrip words={words} mark={mark} fill={fill} width={width} height={sizes.strip} zoom={sizes.zoom} />
        </View>
      ) : null}
      <MarkSides body={body} fill={fill} width={width} letter={sizes.letter} word={sizes.word} />
      {body.note ? (
        <Text style={[typeV2.meta, START_TEXT, styles.note, { color: palette.secondary }]} maxFontSizeMultiplier={1.4} testID="mark-card-slip">
          {body.note}
        </Text>
      ) : null}
      {truth}
    </View>
  );
}

export function MarkLineCard({
  marks,
  words,
  anchor,
  button,
  place = markPlace,
  onClose,
  below = null,
  actions,
  version = '',
  clearOf = 0,
  id = 'mark-card',
  truth,
}: {
  marks: Mark[];
  words: QuranWords;
  /** The word's box on screen (window coordinates). */
  anchor: Box;
  /** The button beside each mark's title. */
  button: (mark: Mark) => HeadButton | null;
  place?: (mark: Mark) => string;
  onClose: () => void;
  /** What goes under the marks, over the buttons (a past mark's history). */
  below?: React.ReactNode;
  /** Hear it, Your recitation, Similar phrases. */
  actions: React.ReactNode;
  /** What changes the height of `below`. */
  version?: string;
  /** Points more to stay off at the screen's foot where the card fits without them (outside a take: the page's slider). */
  clearOf?: number;
  id?: 'mark-card' | 'past-card';
  /** Right and Wrong under each mark (RECITE-39, Revisely Dev's Testing): absent, none. */
  truth?: (mark: Mark) => React.ReactNode;
}) {
  const { palette, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const [frame, setFrame] = useState<{ width: number; height: number } | null>(null);
  const [end, setEnd] = useState(false);
  const bodies = useMemo(() => marks.map((m) => cardBody(words, m)), [marks, words]);
  const { ready, measure } = useWordWidths(bodies.flatMap(wordsOf));
  // What is in the card, at its fullest: its height decides how large it is drawn.
  const what = `${marks.map((m) => `${m.id}${m.corrected ? 'c' : ''}`).join()}|${frame?.width ?? 0}|${fontScale}|${ready}|${version}|${truth ? 't' : ''}`;
  const [full, setFull] = useState<{ of: string; height: number } | null>(null);
  const [drawn, setDrawn] = useState<{ of: string; height: number } | null>(null);
  const boxes = bodies.some((b) => b.kind === 'pair' && b.heard.arabic != null);
  const known = full?.of === what ? full.height : null;
  const foot = insets.bottom + spacing.sm + CAPSULE_HEIGHT;
  const roomOver = (bottom: number) => (frame ? cardRoom(anchor, frame, { top: insets.top, bottom }) : null);
  const clear = roomOver(foot + clearOf);
  const room = clear && (known == null || known + CHROME <= roomiest(clear)) ? clear : roomOver(foot);
  const fit =
    known != null && room ? fitCard(known + CHROME, roomiest(room), Math.ceil((typeV2.meta.lineHeight as number) * Math.min(Math.max(fontScale, 1), 1.3)), boxes) : FULL_FIT;
  const whole = fit.k === 1 && fit.place;
  const at = `${what}|${fit.k}|${fit.place}`;
  const height = known == null ? null : whole ? known : drawn?.of === at ? drawn.height : null;
  const placed = ready && height != null && room ? placeCard(height + CHROME, room) : null;
  const scrolls = placed != null && height != null && placed.height < height + CHROME - 0.5;
  const inside = Math.round((frame?.width ?? windowWidth) - 2 * CARD_MARGIN - 2 * layoutV2.gutter - 2 * StyleSheet.hairlineWidth);
  const onFrame = (w: number, h: number) => {
    if (w > 0 && h > 0) setFrame((f) => (f?.width === w && f.height === h ? f : { width: w, height: h }));
  };
  const onInside = (h: number) => {
    if (h <= 0) return;
    if (whole) setFull((f) => (f?.of === what && Math.abs(f.height - h) < 0.5 ? f : { of: what, height: h }));
    else setDrawn((d) => (d?.of === at && Math.abs(d.height - h) < 0.5 ? d : { of: at, height: h }));
  };
  // Asked for after each commit, not only told (onLayout): nothing is said when a size stays the same, and on Android every
  // card drawn before its screen's size was known stayed hidden, its height never told (E2E, Nov 30 2026).
  const layer = useRef<View>(null);
  const inner = useRef<View>(null);
  useLayoutEffect(() => {
    layer.current?.measure((_x, _y, w, h) => onFrame(w, h));
    inner.current?.measure((_x, _y, _w, h) => onInside(h));
  });
  return (
    <View
      ref={layer}
      style={StyleSheet.absoluteFill}
      pointerEvents="box-none"
      onLayout={(e: LayoutChangeEvent) => onFrame(e.nativeEvent.layout.width, e.nativeEvent.layout.height)}
      accessibilityViewIsModal
      onAccessibilityEscape={onClose}
      testID={`${id}-layer`}
    >
      <View
        style={StyleSheet.absoluteFill}
        onStartShouldSetResponder={() => true}
        onResponderGrant={onClose}
        accessible={false}
        testID="mark-card-backdrop"
      />
      {measure}
      <View
        style={[
          styles.card,
          {
            top: placed?.top ?? 0,
            opacity: placed == null ? 0 : 1,
            backgroundColor: palette.sheet,
            borderColor: palette.outline,
            shadowColor: palette.shadow,
            shadowOpacity: isDark ? 0 : 0.14,
          },
        ]}
        testID={id}
      >
        <ScrollView
          style={[styles.scroll, placed ? { maxHeight: placed.height - CHROME } : null]}
          scrollEnabled={scrolls}
          bounces={false}
          showsVerticalScrollIndicator={scrolls}
          scrollEventThrottle={32}
          onScroll={(e) => {
            const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
            setEnd(contentOffset.y + layoutMeasurement.height >= contentSize.height - 1);
          }}
          testID="mark-card-scroll"
        >
          <View ref={inner} onLayout={(e) => onInside(e.nativeEvent.layout.height)} collapsable={false} testID="mark-card-inside">
            {marks.map((m, i) => (
              <MarkLineBlock key={m.id} mark={m} words={words} fit={fit} width={inside} first={i === 0} place={place(m)} button={button(m)} truth={truth?.(m)} />
            ))}
            {below}
            {actions}
          </View>
        </ScrollView>
        {scrolls && !end ? (
          <LinearGradient colors={[`${palette.sheet}00`, palette.sheet]} style={styles.fade} pointerEvents="none" testID="mark-card-fade" />
        ) : null}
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
    paddingVertical: PAD_Y,
  },
  scroll: { flexGrow: 0 },
  strip: { marginTop: 8 },
  note: { marginTop: 8 },
  next: { marginTop: 12, paddingTop: 12, borderTopWidth: layoutV2.hairline },
  fade: { position: 'absolute', start: 0, end: 0, bottom: PAD_Y, height: FADE },
});
