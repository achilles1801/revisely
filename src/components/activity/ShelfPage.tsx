// Coverage's own page (ACT-60; Revisely Dev's one Activity tab; Majd, Dec 1 2026: "A: your juz as books on a shelf: Chosen", in the
// sun's place; ~/Documents/revisely-today-mocks/meaning-dec1/revised-a.html). One sentence says how they stand, the shelf shows it, and
// under it is one action. A book picked has its own sentence and its surahs under it; picked again, or the empty ground, and it is put
// back. The magnifier (ACT-61) goes to any juz or surah; the list button (the screen's) has every one and its date.

import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
// Gesture Handler's, as the page's own: a sideways drag on it is never the shelf's or the page's.
import { ScrollView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';
import { currentLanguage, t } from '../../i18n';
import { recencyShort } from '../../lib/lastRevised';
import { firstRevised, knowsThePast, pastDays, shelfOn, type RevisedOn } from '../../lib/shelf/past';
import { pickedPart, shelfAction, shelfOf, surahsIn, type Part, type Picked } from '../../lib/shelf/books';
import type { ShelfData } from '../../lib/shelf/data';
import { MOST_SCALE, shelfLayout } from '../../lib/shelf/layout';
import { asOfWords, partLabel, partName, pastDayName, pastPicked, pastWords, pickedWords, restWords, spine, spineLetters } from '../../lib/shelf/words';
import { useRevoFootprint } from '../../lib/revo/presence';
import { allFirstTomorrow } from '../../lib/weakSpotActions';
import { useTabBarFootprint } from '../../navigation/TabBar';
import { layoutV2, radiusV2, typeV2 } from '../../theme/v2';
import { Ionicons } from '@expo/vector-icons';
import { ActionSheet } from '../v2/ActionSheet';
import { Tap } from '../v2/Tap';
import { ChromeText } from './ChromeText';
import { FindSheet, type FindItem } from './FindSheet';
import { FirstTomorrowDone } from './FirstTomorrowDone';
import { Shelf } from './Shelf';
import { Action, BAR, Words } from './pageParts';

/** Beside the shelf: its books have the width. */
const SIDE = 8;
/** Over the shelf and under it. */
const GAP = 8;

export interface ShelfPageProps {
  data: ShelfData;
  firstTomorrow?: ReadonlySet<number>;
  onReviseTomorrow: (pages: number[]) => void;
  onAddToPlan?: (pages: number[]) => void;
  onStartToday?: () => void;
  /** What was revised since the account's first day, once it is in: an earlier day is told from it (ACT-62). */
  revised?: readonly RevisedOn[] | null;
  /** Full cycles in one line (ACT-71): the one under way against the plan's days, else the last. Under the shelf, today only. */
  cycle?: string | null;
  /** The top bar's magnifier was tapped. */
  finding?: boolean;
  onFound?: () => void;
}

/** A page's own, and how a search finds it: every juz and surah there is something of. */
export const findItems = (parts: readonly Part[], then: boolean): FindItem[] =>
  parts.map((p) => ({ of: p.of, number: p.number, name: partName(p), value: then ? spine(p.oldest) : recencyShort(p.oldest), label: partLabel(p, then) }));

export function ShelfPage({ data, firstTomorrow, onReviseTomorrow, onAddToPlan, onStartToday, revised = null, cycle = null, finding = false, onFound }: ShelfPageProps) {
  const { palette } = useTheme();
  const { input, perDay, firstRoundUntil } = data;
  const { today } = input;
  // ── As of an earlier day, where what was revised says it all (ACT-62) ──
  const past = useMemo(() => (revised && knowsThePast(input, revised) ? pastDays(today, firstRevised(revised)) : []), [input, revised, today]);
  const [asked, setAsked] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const then = past.find((d) => d.day === asked) ?? null;
  const shelf = useMemo(() => shelfOf(then && revised ? shelfOn(input, revised, then.day) : input), [input, revised, then]);
  const [picked, setPicked] = useState<Picked | null>(null);
  const part = pickedPart(shelf, picked);
  // Nothing of it is memorized any more: it isn't picked either.
  useEffect(() => {
    if (picked != null && part == null) setPicked(null);
  }, [picked, part]);

  const { width, height, fontScale } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const revo = useRevoFootprint();
  const page = height - top - BAR - useTabBarFootprint();
  const scale = Math.min(Math.max(1, fontScale), MOST_SCALE);
  const title = width >= 400 ? 30 : width >= 360 ? 27 : 24;
  // The words keep their room whatever they say, so the shelf never moves under a finger: two lines of a title and two under it.
  const tall = currentLanguage() === 'ar' ? 1.4 : 1.2;
  const words = Math.ceil((title * tall * 2 + 22 * 2) * scale + 6);
  // The cycle's line (ACT-71) has a line of its own in the foot, so the shelf is laid out for it from the start.
  const foot = Math.ceil((cycle ? 84 : 60) * scale);
  const room = page - revo - words - foot - 2 * GAP - layoutV2.rowPad;
  const layout = useMemo(
    () => shelfLayout(shelf.books, { width: width - 2 * SIDE, height: room, fontScale, letters: spineLetters(shelf.books) }),
    [shelf.books, width, room, fontScale],
  );

  // Where the shelf needs that room, what is under it goes beside Revo's button instead of over it.
  const beside = layout.height > room ? revo : 0;

  const said = then ? (part ? pastPicked(part) : pastWords(shelf)) : part ? pickedWords(part, { today, plan: shelf.plan }) : restWords(shelf, { today, firstRoundUntil });
  const lit = useMemo(() => new Set(part == null ? [] : part.juz), [part]);
  const action = then ? null : shelfAction(shelf, { perDay, todayLeft: data.todayLeft && onStartToday != null });
  const onPick = (juz: number, how: 'tap' | 'slide') =>
    setPicked((was) => (how === 'tap' && was?.of === 'juz' && was.number === juz ? null : { of: 'juz', number: juz, from: juz }));
  // The book whose surahs are under it: the one picked, or the one its surah was picked from.
  const open = part == null ? null : (picked?.from ?? part.juz[0]);
  const surahs = useMemo(() => (open == null ? [] : surahsIn(shelf, open)), [shelf, open]);
  const items = useMemo(() => findItems([...shelf.books, ...[...shelf.surahs.values()].sort((a, b) => a.number - b.number)], then != null), [shelf, then]);
  const first = action?.kind === 'first' ? action.pages : null;
  const done = first != null && allFirstTomorrow(first, firstTomorrow ?? new Set());

  return (
    <>
      <Pressable
        onPress={() => setPicked(null)}
        disabled={part == null}
        accessible={false}
        // Down to the tab bar, under Revo's button, so the empty ground is the page's too.
        style={[styles.page, { minHeight: page - layoutV2.rowPad, marginBottom: -revo, paddingBottom: revo - beside }]}
        testID="insights-coverage"
      >
        <View style={[styles.words, { minHeight: words }]}>
          <Words words={said} size={title} testID="shelf-words" />
          {past.length > 0 && (part == null || then) ? (
            <Tap
              onPress={() => setChoosing(true)}
              accessibilityRole="button"
              accessibilityLabel={asOfWords(then)}
              accessibilityHint={t('shelf.past.hint')}
              hitSlop={{ top: 8, bottom: 12, left: 16, right: 16 }}
              style={styles.asOf}
              testID="shelf-as-of"
            >
              <ChromeText style={[styles.asOfWords, { color: palette.accentText }]}>{asOfWords(then)}</ChromeText>
              <Ionicons name="chevron-down" size={15} color={palette.accentText} />
            </Tap>
          ) : null}
        </View>
        <View style={styles.shelf} accessibilityLabel={t('shelf.shelfLabel')}>
          <Shelf books={shelf.books} layout={layout} lit={lit} then={then != null} onPick={onPick} />
        </View>
        <View style={[styles.foot, { minHeight: foot, paddingEnd: open == null ? beside : 0 }]}>
          {/* Full cycles (ACT-71): one quiet line, today's shelf only (not an earlier day's, nor with a book picked). */}
          {cycle && open == null && then == null ? (
            <ChromeText style={[typeV2.meta, styles.cycle, { color: palette.secondary }]} numberOfLines={2} testID="shelf-cycle">
              {cycle}
            </ChromeText>
          ) : null}
          {open != null ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={[styles.surahs, { paddingEnd: 12 + beside }]}
              accessibilityLabel={t('shelf.surahsLabel', { name: partName({ of: 'juz', number: open }) })}
              testID="shelf-surahs"
            >
              {surahs.map((s) => {
                const on = picked?.of === 'surah' && picked.number === s.number;
                return (
                  <Tap
                    key={s.number}
                    onPress={() => setPicked(on ? { of: 'juz', number: open, from: open } : { of: 'surah', number: s.number, from: open })}
                    accessibilityRole="button"
                    accessibilityLabel={partLabel(s, then != null)}
                    accessibilityState={{ selected: on }}
                    style={[styles.surah, { backgroundColor: on ? palette.text : palette.fill }]}
                    testID={`shelf-surah-${s.number}`}
                  >
                    <ChromeText style={[typeV2.name, { color: on ? palette.bg : palette.text }]}>{partName(s)}</ChromeText>
                    <ChromeText style={[typeV2.meta, { color: on ? palette.bg : palette.secondary }]}>{then ? spine(s.oldest) : recencyShort(s.oldest)}</ChromeText>
                  </Tap>
                );
              })}
            </ScrollView>
          ) : action == null ? null : first && done ? (
            <View style={styles.action}>
              <FirstTomorrowDone pill centred testID="shelf-first-tomorrow-done" onAddToPlan={onAddToPlan ? () => onAddToPlan(first) : undefined} />
            </View>
          ) : (
            <View style={styles.action}>
              <Action
                label={first ? t('shelf.reviseFirst', { count: shelf.books.filter((b) => b.late > 0).length }) : t('shelf.startToday')}
                onPress={first ? () => onReviseTomorrow(first) : () => onStartToday?.()}
                side={width < 400 ? 18 : 26}
                testID={first ? 'shelf-first-tomorrow' : 'shelf-start-today'}
              />
            </View>
          )}
        </View>
      </Pressable>
      <ActionSheet
        visible={choosing}
        onClose={() => setChoosing(false)}
        title={t('shelf.past.title')}
        actions={[null, ...past].map((d) => ({
          key: d?.day ?? 'today',
          label: pastDayName(d),
          selected: (then?.day ?? null) === (d?.day ?? null),
          onPress: () => setAsked(d?.day ?? null),
        }))}
        testID="shelf-as-of-sheet"
      />
      <FindSheet visible={finding} items={items} onPick={({ of, number }) => setPicked({ of, number })} onClose={() => onFound?.()} />
    </>
  );
}

const styles = StyleSheet.create({
  page: { alignItems: 'stretch' },
  words: { paddingHorizontal: 18, justifyContent: 'flex-start', alignItems: 'center' },
  asOf: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 24 },
  asOfWords: { fontSize: 17, lineHeight: 22, fontWeight: '500' },
  // What is left over is over it and under it, so a short shelf stands in the middle.
  shelf: { paddingHorizontal: SIDE, paddingTop: GAP, paddingBottom: GAP, flexGrow: 1, justifyContent: 'center' },
  foot: { justifyContent: 'flex-start' },
  cycle: { textAlign: 'center', marginBottom: 8, paddingHorizontal: 24 },
  action: { alignItems: 'center', paddingHorizontal: 18, paddingTop: 6 },
  surahs: { paddingStart: 12, gap: 8, alignItems: 'flex-start' },
  surah: { minHeight: 48, borderRadius: radiusV2.media, paddingHorizontal: 14, paddingVertical: 7, justifyContent: 'center' },
});
