// The boxes under a mark card's line (RECITE-37): what was heard, on the mark's colour, and what it should be, on grey; each
// with the sign's name and the letter, or the word. One box across when there is one thing to say (dashed when nothing heard
// can be shown).

import React from 'react';
import { StyleSheet, Text, type TextStyle, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { amiriRoom, arabicFullV2, typeV2 } from '../../theme/v2';
import { spokenSide, type CardBody, type CardSide } from '../../lib/reciteLive/markSides';
import { drawnArabic } from '../../lib/recite/drawn';
import { START_TEXT } from '../../i18n/direction';
import { wordSizeIn, wordWidth } from './wordWidths';

const GAP = 8;
const PAD_X = 12;
const PAD_Y = 6;
/** A word goes beside its label when it can be this large there, else under it, with the box's whole width. */
const BESIDE_MIN = 22;
/** What a label takes of a box, beside a word. */
const LABEL = 74;

/** The ink a letter with its signs reaches, less the box's padding: every letter a card can draw is inside (letterInk.test). */
export const LETTER_ROOM = { above: 1.42, below: 0.66 };
/** A word's (AMIRI_INK). */
export const WORD_ROOM = { above: 1.48, below: 0.95 };
export const SIDE_PAD = { x: PAD_X, y: PAD_Y };

/** A line of Amiri on its whole line (arabicFullV2, so nothing is cut) that takes only `room` of it in the layout. */
export function amiriIn(size: number, room: { above: number; below: number }): TextStyle {
  const line = arabicFullV2(size, 1);
  const all = amiriRoom(size, line.lineHeight as number);
  return { ...line, marginTop: -(all.above - room.above * size), marginBottom: -(all.below - room.below * size) };
}

/** The words a card shows, to be measured before it is drawn. */
export const wordsOf = (body: CardBody): string[] =>
  (body.kind === 'pair' ? [body.heard, body.should] : body.kind === 'one' ? [body.side] : []).flatMap((s) => (s.word && s.arabic ? [s.arabic] : []));

function Side({ side, sub, fill, dashed, size, width, under }: { side: CardSide; sub?: string | null; fill: string; dashed?: boolean; size: number; width: number | undefined; under: boolean }) {
  const { palette } = useTheme();
  return (
    <View
      style={[styles.side, under && styles.sideUnder, dashed ? [styles.dashed, { borderColor: palette.highlightFirm }] : { backgroundColor: fill }]}
      accessible
      accessibilityLabel={spokenSide(side, sub)}
      testID={dashed ? 'mark-side-empty' : 'mark-side'}
    >
      <View style={under ? null : styles.sideText}>
        <Text style={[typeV2.meta, START_TEXT, { color: palette.text }]} maxFontSizeMultiplier={1.2} testID="mark-side-label">
          {side.label}
        </Text>
        {side.name ? (
          <Text style={[typeV2.name, START_TEXT, { color: palette.text }]} maxFontSizeMultiplier={1.15} testID="mark-side-name">
            {side.name}
          </Text>
        ) : null}
        {sub ? (
          <Text style={[typeV2.meta, START_TEXT, { color: palette.text }]} maxFontSizeMultiplier={1.2}>
            {sub}
          </Text>
        ) : null}
      </View>
      {side.arabic ? (
        <Text
          style={[amiriIn(size, side.word ? WORD_ROOM : LETTER_ROOM), styles.arabic, { color: palette.text, width }]}
          numberOfLines={1}
          ellipsizeMode="clip"
          allowFontScaling={false}
          testID={side.word ? 'mark-side-word' : 'mark-side-letter'}
        >
          {drawnArabic(side.arabic)}
        </Text>
      ) : null}
    </View>
  );
}

/** `width`: the boxes' together; `letter` and `word`: one letter's size, and the largest a word is drawn. */
export function MarkSides({ body, fill, width, letter, word }: { body: CardBody; fill: string; width: number; letter: number; word: number }) {
  const { palette } = useTheme();
  if (body.kind === 'none') return null;
  const pair = body.kind === 'pair';
  const inner = (pair ? (width - GAP) / 2 : width) - 2 * PAD_X;
  const words = wordsOf(body);
  // Both boxes the same way, at the same size: the smaller of the two words'.
  const beside = Math.min(word, ...words.map((w) => wordSizeIn(w, inner - LABEL, word)));
  const under = words.length > 0 && beside < Math.min(BESIDE_MIN, word);
  const size = under ? Math.min(word, ...words.map((w) => wordSizeIn(w, inner, word))) : beside;
  const of = (s: CardSide) => ({
    side: s,
    under,
    size: s.word ? size : letter,
    // A letter's own room holds its widest form and what reaches past it; under its label a word has the box's.
    width: !s.arabic ? undefined : !s.word ? Math.ceil(letter * 1.4) : under ? undefined : Math.min(Math.ceil(inner), wordWidth(s.arabic, size)),
  });
  return (
    <View style={styles.row} testID={under ? 'mark-sides-under' : 'mark-sides'}>
      {pair ? (
        <>
          <Side {...of(body.heard)} fill={fill} />
          <Side {...of(body.should)} fill={palette.highlight} />
        </>
      ) : (
        <Side {...of(body.side)} sub={body.sub} fill={fill} dashed={body.empty} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: GAP, marginTop: 8 },
  side: { flex: 1, minWidth: 0, minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 12, paddingHorizontal: PAD_X, paddingVertical: PAD_Y },
  sideUnder: { flexDirection: 'column', alignItems: 'stretch', justifyContent: 'center', gap: 0 },
  sideText: { flex: 1, minWidth: 0 },
  dashed: { borderWidth: 1.5, borderStyle: 'dashed' },
  arabic: { writingDirection: 'rtl', textAlign: 'center' },
});
