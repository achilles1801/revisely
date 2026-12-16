// E2E builds only: a mark's card as a phone draws it (RECITE-37; flow 31), every kind of mark by its word on page 379, and
// every letter a card can draw in a box of its own. Flow 31 takes a screenshot of each page; scripts/verify/mark-card-letters.py
// checks the letters' ink in them against the font's own outlines: none cut, none outside its box.

import React, { useState, useSyncExternalStore } from 'react';
import { Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { initialWindowMetrics, SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';
import { getReadPalette } from '../../theme/readPalette';
import { typeV2 } from '../../theme/v2';
import { Tap } from '../../components/v2/Tap';
import { MarkCard } from '../../components/reciteLive/MarkCard';
import { amiriIn, LETTER_ROOM, SIDE_PAD } from '../../components/reciteLive/MarkSides';
import { Wash } from '../../components/reciteLive/Wash';
import { markFirm } from '../../components/reciteLive/markColours';
import { BOUNDS_WIDTH, PAGE_IMAGE_ASPECT } from '../ayahBounds';
import { getCachedPageUri } from '../pageCache';
import { pageImageProps } from '../quranImages';
import { useQuranWordsWhen } from '../../components/reciteMemory/TakeRows';
import { markHighlight, wordBox } from '../reciteLive/geometry';
import { shaped } from '../reciteLive/letterPlace';
import { e2eMarkCardBoard, onMarkCardBoardChange } from './markCard';
import { WordHistoryCard } from '../../components/reciteMemory/WordHistoryCard';
import { wordMemories } from '../reciteMemory/memory';
import type { MemoryRecord } from '../reciteMemory/record';
import type { Mark } from '../reciteLive/contract';
import { CARD_LETTERS, MARK_CARD_CASES, PAST_CARD_CASES, type PastCardCase } from './markCardCases';

const HEADER = 44;
const BAR = 52;
const none = () => undefined;

/** What is shown and Next, where a take's bar is. */
function Foot({ text, onNext }: { text: string; onNext?: () => void }) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.foot, { bottom: insets.bottom + 12, backgroundColor: palette.sheet, borderColor: palette.outline }]}>
      <Text style={[typeV2.meta, { color: palette.text }]} allowFontScaling={false} testID="mark-card-board-page">
        {text}
      </Text>
      {onNext ? (
        <Tap onPress={onNext} accessibilityRole="button" testID="mark-card-board-next" style={styles.next}>
          <Text style={[typeV2.meta, { color: palette.text }]} allowFontScaling={false}>
            Next
          </Text>
        </Tap>
      ) : null}
    </View>
  );
}

const DAY_MS = 86_400_000;
const dayKey = (at: number) => new Date(at).toISOString().slice(0, 10);

/** A case's takes as Recite's memory keeps them, and what it makes of its word. */
function memoryOf(c: PastCardCase, now: number) {
  const take = (daysAgo: number, right: boolean, i: number) => ({
    id: `t${i}`, kind: 'take', take: `t${i}`, createdAt: now - daysAgo * DAY_MS - 1000 + i, rev: 1, day: dayKey(now - daysAgo * DAY_MS), level: 'strict', hidden: false,
    from: c.mark.w, to: c.mark.w, secs: 10, mistakes: right ? 0 : 1, tajweed: 0, unclear: 0, accuracy: 0.9, marks: right ? [] : [c.mark], passed: [], recordingId: null,
  });
  const records: unknown[] = c.takes.map((x, i) => take(x.daysAgo, x.right === true, i));
  const made = () => [...wordMemories(records as MemoryRecord[]).values()][0];
  if (c.cleared) records.push({ id: 'c', kind: 'clear', createdAt: now, rev: 1, day: dayKey(now), w: c.mark.w, group: made().group });
  return made();
}

function Cards({ past }: { past: boolean }) {
  const { palette, isDark } = useTheme();
  const read = getReadPalette(isDark);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const words = useQuranWordsWhen(true);
  const [n, setN] = useState(0);
  const cases: { name: string; marks: Mark[]; similar?: boolean }[] = past ? PAST_CARD_CASES.map((p) => ({ ...p, marks: [p.mark] })) : MARK_CARD_CASES;
  const c = cases[n];
  const uri = getCachedPageUri(379);
  if (!words || !uri) return <Foot text="waiting" />;
  const pageWidth = Math.min(width, (height - insets.top - HEADER - insets.bottom - 12 - BAR - 12) * PAGE_IMAGE_ASPECT);
  const scale = pageWidth / BOUNDS_WIDTH;
  const left = (width - pageWidth) / 2;
  const top = insets.top + HEADER;
  const box = wordBox(words, c.marks[0].w);
  const anchor = { x: left + box.x0 * scale, y: top + box.y0 * scale, width: (box.x1 - box.x0) * scale, height: (box.y1 - box.y0) * scale };
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: read.pageBg }]}>
      {/* The card hides what is beside it from a screen reader, and so from iOS's flows: Next is not beside it. */}
      <View style={StyleSheet.absoluteFill} collapsable={false}>
        <View style={[styles.page, { left, top, width: pageWidth, height: pageWidth / PAGE_IMAGE_ASPECT }]}>
          <Wash box={markHighlight(words, c.marks[0])} scale={scale} colour={markFirm(palette, c.marks[0])} />
          <Image source={{ uri }} {...pageImageProps()} fadeDuration={0} style={[StyleSheet.absoluteFill, { width: pageWidth, height: pageWidth / PAGE_IMAGE_ASPECT }, read.pageTint != null && { tintColor: read.pageTint, opacity: 0.92 }]} />
        </View>
        {past ? (
          <WordHistoryCard
            key={n}
            memory={memoryOf(PAST_CARD_CASES[n], Date.now())}
            words={words}
            anchor={anchor}
            now={Date.now()}
            today={dayKey(Date.now())}
            canPlay={() => PAST_CARD_CASES[n].playable === true}
            onPlay={none}
            onClear={none}
            onHear={none}
            hearVoice={PAST_CARD_CASES[n].voice}
            onSimilar={none}
            hasSimilar={c.similar === true}
            onSeeAll={PAST_CARD_CASES[n].alone ? undefined : none}
            onClose={none}
          />
        ) : (
          <MarkCard
            key={n}
            marks={c.marks}
            words={words}
            anchor={anchor}
            onDismiss={none}
            onHear={none}
            onYours={none}
            onSimilar={none}
            hasSimilar={c.similar === true}
            onClose={none}
          />
        )}
      </View>
      <Foot text={`${past ? 'past' : 'card'} ${n + 1} of ${cases.length} · ${c.name}`} onNext={n + 1 < cases.length ? () => setN(n + 1) : undefined} />
    </View>
  );
}

/** The letters' sizes on a card: its largest and its smallest. */
const SIZES = [36, 23];
const COLUMNS = 6;

function Letters() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [n, setN] = useState(0);
  const boxOf = (size: number) => ({ width: Math.ceil(size * 1.4), height: (LETTER_ROOM.above + LETTER_ROOM.below) * size + 2 * SIDE_PAD.y });
  const pages = SIZES.flatMap((size) => {
    const columns = Math.max(COLUMNS, Math.floor((width - 16) / (boxOf(size).width + 12)));
    const rows = Math.floor((height - insets.top - 20 - insets.bottom - BAR - 24) / (boxOf(size).height + 10));
    const each = columns * rows;
    return Array.from({ length: Math.ceil(CARD_LETTERS.length / each) }, (_, i) => ({ size, columns, letters: CARD_LETTERS.slice(i * each, (i + 1) * each), from: i * each }));
  });
  const p = pages[n];
  const box = boxOf(p.size);
  return (
    <View style={[StyleSheet.absoluteFill, styles.letters, { paddingTop: insets.top + 20 }]}>
      {Array.from({ length: Math.ceil(p.letters.length / p.columns) }, (_, r) => (
        <View key={r} style={styles.row}>
          {p.letters.slice(r * p.columns, (r + 1) * p.columns).map((l) => (
            // A card's box, whatever is in it: its padding, and the letter on its line.
            <View key={l} style={[styles.tile, { width: box.width }]}>
              <Text style={[amiriIn(p.size, LETTER_ROOM), styles.letter, { width: box.width }]} numberOfLines={1} ellipsizeMode="clip" allowFontScaling={false}>
                {shaped(l)}
              </Text>
            </View>
          ))}
        </View>
      ))}
      <Foot text={`letters ${n + 1} of ${pages.length} · ${p.size} pt · from ${p.from} · ${p.columns} across`} onNext={n + 1 < pages.length ? () => setN(n + 1) : undefined} />
    </View>
  );
}

export function MarkCardBoard() {
  const shown = useSyncExternalStore(onMarkCardBoardChange, e2eMarkCardBoard);
  if (!shown) return null;
  return (
    // Over the whole window (as E2ERoot's verse sheet): with no size of its own it shared the screen with the app.
    <SafeAreaProvider initialMetrics={initialWindowMetrics} style={StyleSheet.absoluteFill}>
      <View style={StyleSheet.absoluteFill} testID="mark-card-board">
        {shown === 'letters' ? <Letters /> : <Cards key={shown} past={shown === 'past'} />}
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  page: { position: 'absolute', direction: 'ltr' },
  foot: { position: 'absolute', start: 12, end: 12, height: BAR, borderRadius: 26, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  next: { paddingVertical: 12, paddingHorizontal: 16 },
  letters: { backgroundColor: '#000000', paddingHorizontal: 8 },
  row: { flexDirection: 'row', direction: 'ltr', gap: 12, marginBottom: 10 },
  // The letters' boxes are the one place in the app with colours of their own: the script finds them by theirs.
  tile: { backgroundColor: '#2040C0', paddingVertical: SIDE_PAD.y },
  letter: { color: '#FFFFFF', textAlign: 'center', writingDirection: 'rtl' },
});
