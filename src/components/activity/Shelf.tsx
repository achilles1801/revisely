// The shelf itself (ACT-60): a book for each juz, with its days along its spine and its number at its foot; a late one pulled out, dark,
// with an edge and "late" at its head. lib/shelf/layout says where everything is. A tap picks a book, a finger slid along them each in
// turn; the rest of the page scrolls under a finger that goes up or down. Nothing on it is told by colour alone.

import React, { useCallback, useMemo, useRef } from 'react';
import { I18nManager, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS, useSharedValue } from 'react-native-reanimated';
import { useTheme } from '../../context/ThemeContext';
import { useHaptics } from '../../design/haptics';
import { currentLanguage, formatNumeral, t } from '../../i18n';
import type { Book } from '../../lib/shelf/books';
import { BOARD, bookAt, shelfStep, type BookPlace, type ShelfLayout } from '../../lib/shelf/layout';
import { partLabel, spine } from '../../lib/shelf/words';
import { bookCloth, bookInk, shelfV2, type PaletteV2, type ShelfTokens } from '../../theme/v2';
import { Tap } from '../v2/Tap';

/** The books beside what is picked: told apart from it, and still read. */
const DIM = 0.45;
/** A tick a book, this often at most. */
const TICK_MS = 50;

export interface ShelfProps {
  books: readonly Book[];
  layout: ShelfLayout;
  /** The books picked: one, or every one a surah is in; none, all of them stand as they are. */
  lit: ReadonlySet<number>;
  /** As of an earlier day (ACT-62). */
  then?: boolean;
  /** A book tapped, or the one a finger has slid to. */
  onPick: (juz: number, how: 'tap' | 'slide') => void;
}

export function Shelf({ books, layout, lit, then = false, onPick }: ShelfProps) {
  const { palette } = useTheme();
  const haptics = useHaptics();
  const tokens = useMemo(() => shelfV2(palette.accent), [palette.accent]);
  const byJuz = useMemo(() => new Map(books.map((b) => [b.number, b])), [books]);
  const latest = useRef({ onPick, tick: haptics.selection, ticked: 0 });
  latest.current.onPick = onPick;
  latest.current.tick = haptics.selection;
  const slid = useCallback((juz: number) => {
    const now = Date.now();
    if (now - latest.current.ticked >= TICK_MS) {
      latest.current.ticked = now;
      latest.current.tick();
    }
    latest.current.onPick(juz, 'slide');
  }, []);
  const tapped = useCallback((juz: number) => latest.current.onPick(juz, 'tap'), []);

  const at = useSharedValue(0);
  const { rows, width } = layout;
  const step = shelfStep(layout);
  const mirrored = I18nManager.isRTL;
  const slide = useMemo(() => {
    const go = (x: number, y: number) => {
      'worklet';
      const juz = bookAt(rows, step, mirrored ? width - x : x, y);
      if (juz === 0 || juz === at.value) return;
      at.value = juz;
      runOnJS(slid)(juz);
    };
    return Gesture.Pan()
      .activeOffsetX([-8, 8])
      .failOffsetY([-12, 12])
      .maxPointers(1)
      .onStart((e) => {
        at.value = 0;
        go(e.x, e.y);
      })
      .onUpdate((e) => go(e.x, e.y))
      .withTestId('shelf-slide');
  }, [at, mirrored, rows, slid, step, width]);

  return (
    <GestureDetector gesture={slide}>
      <View style={{ width, height: layout.height }} testID="shelf">
        {rows.map((row) => (
          <View key={row.top} style={[styles.row, { top: row.top, width, height: layout.pull + layout.book + BOARD }]}>
            {row.places.map((place) => {
              const book = byJuz.get(place.juz);
              return book ? (
                <BookView
                  key={place.juz}
                  book={book}
                  place={place}
                  layout={layout}
                  then={then}
                  state={lit.size === 0 ? 'rest' : lit.has(place.juz) ? 'lit' : 'dim'}
                  tokens={tokens}
                  palette={palette}
                  onPress={tapped}
                />
              ) : null;
            })}
            <View style={[styles.board, { backgroundColor: palette.outline }]} pointerEvents="none" />
          </View>
        ))}
      </View>
    </GestureDetector>
  );
}

interface BookProps {
  book: Book;
  place: BookPlace;
  layout: ShelfLayout;
  then: boolean;
  state: 'rest' | 'lit' | 'dim';
  tokens: ShelfTokens;
  palette: PaletteV2;
  onPress: (juz: number) => void;
}

const BookView = React.memo(function BookView({ book, place, layout, then, state, tokens, palette, onPress }: BookProps) {
  const late = book.late > 0;
  // Not revised yet, and not late: a plain cover, no light to have gone from it.
  const plain = book.oldest.state !== 'dated' && !late;
  const cloth = late ? tokens.late : plain ? palette.fill : bookCloth(tokens, book.light);
  const ink = plain ? palette.text : bookInk(tokens, cloth);
  const up = place.pull + (state === 'lit' ? layout.lift : 0);
  const { width } = place;
  const { days, number, head, foot, wide, book: height } = layout;
  const tall = currentLanguage() === 'ar' ? 1.5 : 1.25;
  const inside = height - head - foot;
  return (
    <Tap
      onPress={() => onPress(book.number)}
      accessibilityRole="button"
      accessibilityLabel={partLabel(book, then)}
      accessibilityHint={t('shelf.bookHint')}
      accessibilityState={{ selected: state === 'lit' }}
      pressedOpacity={1}
      style={[styles.place, { start: place.start, width: place.slot, paddingBottom: BOARD + up }]}
      testID={`shelf-book-${book.number}`}
    >
      <View
        style={[
          styles.book,
          { width, height, backgroundColor: cloth, opacity: state === 'dim' ? DIM : 1 },
          late ? { borderWidth: 1.5, borderColor: tokens.rim } : plain ? { borderWidth: 1, borderColor: palette.outline } : null,
          state === 'lit' ? { borderWidth: 2, borderColor: palette.text } : null,
        ]}
        testID={`shelf-cover-${book.number}`}
      >
        <View style={[styles.edge, { width: width * 0.18, backgroundColor: ink, opacity: 0.07 }]} />
        <View style={[styles.band, { top: late ? head - 6 : 11, backgroundColor: ink }]} />
        <View style={[styles.band, { bottom: foot, backgroundColor: ink }]} />
        {late ? (
          <View style={[styles.head, { height: head - 8 }]}>
            <Text allowFontScaling={false} numberOfLines={1} style={[styles.words, wide ? null : styles.up, { color: ink, width: wide ? width : head - 8, fontSize: lateSize(layout, width), lineHeight: lateSize(layout, width) * tall }]}>
              {t('shelf.late')}
            </Text>
          </View>
        ) : null}
        <View style={[styles.spine, { top: head, height: inside }]}>
          <Text allowFontScaling={false} numberOfLines={1} style={[styles.words, styles.up, { color: ink, width: inside, fontSize: days, lineHeight: days * tall }]} testID={`shelf-days-${book.number}`}>
            {spine(book.oldest)}
          </Text>
        </View>
        <View style={[styles.foot, { height: foot }]}>
          {wide ? (
            <Text allowFontScaling={false} numberOfLines={1} style={[styles.words, styles.over, { color: ink, fontSize: number * 0.66, lineHeight: number * 0.66 * tall }]}>
              {t('shelf.juz')}
            </Text>
          ) : null}
          <Text allowFontScaling={false} numberOfLines={1} style={[styles.words, { color: ink, fontSize: number, lineHeight: number * 1.3 }]}>
            {formatNumeral(String(book.number))}
          </Text>
        </View>
      </View>
    </Tap>
  );
});

/** "late" across a wide book's head, along a thin one's: as large as either has room for. */
const lateSize = ({ wide, head, days }: ShelfLayout, width: number): number => Math.min(wide ? width * 0.38 : width * 0.82, (head - 8) * (wide ? 0.75 : 0.45), 14, days);

const styles = StyleSheet.create({
  row: { position: 'absolute', start: 0 },
  board: { position: 'absolute', start: 0, end: 0, bottom: 0, height: BOARD - 2, borderRadius: 3 },
  place: { position: 'absolute', top: 0, bottom: 0, alignItems: 'center', justifyContent: 'flex-end' },
  book: { borderRadius: 4, overflow: 'hidden' },
  edge: { position: 'absolute', top: 0, bottom: 0, start: 0 },
  band: { position: 'absolute', start: 0, end: 0, height: 1, opacity: 0.32 },
  head: { position: 'absolute', top: 2, start: 0, end: 0, alignItems: 'center', justifyContent: 'center' },
  spine: { position: 'absolute', start: 0, end: 0, alignItems: 'center', justifyContent: 'center' },
  foot: { position: 'absolute', start: 0, end: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  words: { fontWeight: '700', textAlign: 'center', flexShrink: 0 },
  up: { transform: [{ rotate: '-90deg' }] },
  over: { fontWeight: '500', opacity: 0.85 },
});
