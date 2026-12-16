// Memorization, "Collect and seal" (MEM-21; Revisely Dev, one of Settings › Testing's Memorization pages; the mock:
// side-session-notes/…/memorization-page-4/seals-collect). One idea: everything earned is gold. His surahs are cards that swipe, the one
// he is memorizing in the middle with its frame filled in gold as far as it has come (Your surahs' own card); under it one button; then
// the days as one line ending at today, a gold coin for a day with its ayahs (lib/memorizing/strand), and one line of words for the day
// tapped; at the foot his seals (Your surahs' own), the pages and ✎.
//
// The cards move 1:1 with the finger on the UI thread, one card a swipe, as Activity's week does (useWeekSwipe, whose rules these are):
// nothing renders in React while they move. Another surah in the middle makes the button "Switch to …", which asks as Your surahs does
// (SEAL-8, hooks/useStartSurah).

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { I18nManager, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, ScrollView } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, interpolate, runOnJS, useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import { useStartSurah } from '../../hooks/useStartSurah';
import { useSurahSets } from '../../hooks/useSurahSets';
import { between } from '../../i18n/between';
import { forwardIcon } from '../../i18n/direction';
import { formatDate, formatNumber, t, weekdayLetters } from '../../i18n';
import { capital, durationWords, gapDates } from '../../lib/insightsGaps';
import { memorizedAyahs } from '../../lib/memorizedAyahs';
import { memorizingStrand, type StrandCell, type StrandDay, type StrandGap } from '../../lib/memorizing/strand';
import { spokenText, surahName } from '../../lib/passages';
import type { SurahCard, SurahSets } from '../../lib/surahSets/model';
import { FLING_VELOCITY, pagerAt, snapPage, usePagerGesture } from '../../navigation/PagerTabs';
import type { HomeStackParamList } from '../../navigation/MainNavigator';
import { SEAL_GOLD } from '../../theme/seal';
import { typeV2 } from '../../theme/v2';
import { Seal } from '../surahSets/Seal';
import { SurahCardView } from '../surahSets/SurahCard';
import { PillButton } from '../v2/PillButton';
import { shrinkToFit } from '../v2/shrinkToFit';
import { IconButton } from '../v2/TopBar';
import { Tap } from '../v2/Tap';
import { ChromeText, STACK_AT_SCALE } from './ChromeText';
import { dayLine } from './MemorizationWeeks';

// Right to left, the next card is to the left: the finger's travel and the row's shift are multiplied by this (PagerTabs).
const DIR = I18nManager.isRTL ? -1 : 1;
const SPRING = { damping: 32, stiffness: 320, mass: 1, overshootClamping: true } as const;
/** Between two cards. */
const GAP = 18;
/** Cards drawn either side of the one in the middle. */
const BESIDE = 2;
/** A day's mark: the coin, the ring round the day chosen, and the room they stand in. */
const COIN = 38;
const RING = 48;
const MARKS = 52;
/** A day's width at the usual text size; it grows with the text as far as its label does. */
const CELL = 54;
const LABEL_MAX_SCALE = 1.3;
/** Seals shown before the next one (two at large text, where a narrow phone has no room for more). */
const SEALS = 4;

/** The card's width: about half the page, never so wide its height crowds the days off an SE. */
export const cardWidth = (window: number) => Math.max(132, Math.min(220, Math.round(window * 0.48)));

/** Where the cards open: the surah he is memorizing, else the first not memorized, else the first. */
export function openingCard(cards: readonly SurahCard[], current: SurahCard | null): number {
  const at = current ? cards.findIndex((c) => c.surah === current.surah) : cards.findIndex((c) => !c.done);
  return Math.max(0, at);
}

/** The button under the card in the middle. */
export function buttonWords(card: SurahCard, current: SurahCard | null): string {
  const surah = surahName(card.surah);
  if (card.done) return t('activity.memorizing.collect.read', { surah });
  if (current?.surah === card.surah) return t('surahSets.continueShort');
  return current ? t('activity.memorizing.collect.switchTo', { surah }) : t('activity.memorizing.collect.start', { surah });
}

/** A gap in one line: its dates and how long. */
export const gapLine = (g: StrandGap) =>
  [gapDates({ first: g.first, last: g.last, open: false, atLeast: false }), t('activity.memorizing.none', { time: durationWords(g.days) })].join(between());

/** The seal after his: the juz he is memorizing in, else the one his picks would seal soonest (Your surahs' shelf). */
function nextJuz(m: SurahSets): number | null {
  if (m.currentJuz != null && !m.juz[m.currentJuz - 1].sealed) return m.currentJuz;
  return m.nextSeal?.juz ?? null;
}

const utc = (day: string) => new Date(`${day}T00:00:00Z`);

/** One card of the row: full size in the middle, smaller and fainter beside it, by where the row is. */
function DeckCard({ index, position, start, width, children }: { index: number; position: SharedValue<number>; start: number; width: number; children: React.ReactNode }) {
  const style = useAnimatedStyle(() => {
    const away = Math.min(1, Math.abs(position.value - index));
    return { opacity: interpolate(away, [0, 1], [1, 0.5]), transform: [{ scale: interpolate(away, [0, 1], [1, 0.86]) }] };
  });
  return <Animated.View style={[styles.deckCard, { start, width }, style]}>{children}</Animated.View>;
}

/** His surahs as cards, one in the middle; a swipe or a tap on a neighbour brings another there. */
function Deck({ cards, current, at, onLand, onOpen, width }: { cards: readonly SurahCard[]; current: SurahCard | null; at: number; onLand: (i: number) => void; onOpen: () => void; width: number }) {
  const card = cardWidth(width);
  const step = card + GAP;
  const height = Math.round(card * 1.36);
  const position = useSharedValue(at);
  const start = useSharedValue(at);
  const hi = useSharedValue(cards.length - 1);
  const stepWidth = useSharedValue(step);
  useEffect(() => {
    hi.value = cards.length - 1;
    stepWidth.value = step;
  }, [cards.length, step, hi, stepWidth]);
  // Another card from outside the swipe (a tap, a switch made in Your surahs): the row goes to it.
  useEffect(() => {
    if (Math.round(position.value) === at) return;
    cancelAnimation(position);
    position.value = withSpring(at, SPRING);
  }, [at, position]);
  const latest = useRef({ at, onLand });
  latest.current = { at, onLand };
  const land = useCallback((i: number) => {
    if (i !== latest.current.at) latest.current.onLand(i);
  }, []);
  const pager = usePagerGesture();
  const pan = useMemo(() => {
    const g = Gesture.Pan()
      .activeOffsetX([-12, 12])
      .failOffsetY([-10, 10])
      .onStart(() => {
        cancelAnimation(position);
        start.value = position.value;
      })
      .onUpdate((e) => {
        position.value = pagerAt(start.value - (DIR * e.translationX) / stepWidth.value, 0, hi.value);
      })
      .onEnd((e) => {
        const velocity = (-DIR * e.velocityX) / stepWidth.value;
        const released = pagerAt(start.value - (DIR * e.translationX) / stepWidth.value, 0, hi.value);
        const page = snapPage(start.value, released, velocity, FLING_VELOCITY / stepWidth.value, 0, hi.value);
        position.value = withSpring(page, { ...SPRING, velocity }, (finished) => {
          if (finished) runOnJS(land)(page);
        });
      })
      .withTestId('collect-swipe');
    return pager ? g.blocksExternalGesture(pager) : g;
  }, [pager, land, position, start, hi, stepWidth]);
  const row = useAnimatedStyle(() => ({ transform: [{ translateX: -DIR * position.value * stepWidth.value }] }));
  const side = (width - card) / 2;
  return (
    <GestureDetector gesture={pan}>
      <View style={[styles.deck, { height: height + 8 }]} testID="collect-deck">
        <Animated.View style={[styles.deckRow, row]}>
          {cards.map((c, i) =>
            Math.abs(i - at) > BESIDE ? null : (
              <DeckCard key={c.surah} index={i} position={position} start={side + i * step} width={card}>
                <SurahCardView
                  card={c}
                  width={card}
                  active={current?.surah === c.surah}
                  fills
                  onPress={i === at ? onOpen : () => onLand(i)}
                  testID={i === at ? 'collect-card' : `collect-card-${c.surah}`}
                />
              </DeckCard>
            ),
          )}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

/** A day's mark: a gold coin with its ayahs; a gold card for a day a surah was finished on; a small ring for a day worked on; a dot. */
function Mark({ cell, today, chosen }: { cell: StrandDay; today: string; chosen: boolean }) {
  const { palette } = useTheme();
  const ring = chosen ? <View style={[styles.ring, { borderColor: palette.accentText }]} pointerEvents="none" /> : null;
  if (cell.ayahs.length > 0) {
    const done = cell.finished.length > 0;
    return (
      <View style={styles.mark}>
        {ring}
        <LinearGradient
          colors={[SEAL_GOLD.hi, SEAL_GOLD.mid, SEAL_GOLD.lo]}
          start={{ x: 0.2, y: 0 }}
          end={{ x: 0.8, y: 1 }}
          style={[done ? styles.goldCard : styles.coin, { borderColor: SEAL_GOLD.edge }]}
        >
          {done ? (
            <Ionicons name="checkmark" size={20} color={SEAL_GOLD.ink} />
          ) : (
            <ChromeText {...shrinkToFit([styles.coinText, { color: SEAL_GOLD.ink }])} numberOfLines={1} minimumFontScale={0.6} allowFontScaling={false}>
              {formatNumber(cell.ayahs.length)}
            </ChromeText>
          )}
        </LinearGradient>
      </View>
    );
  }
  if (cell.day === today) {
    return (
      <View style={styles.mark}>
        {ring}
        <View style={[styles.todayRing, { borderColor: cell.worked ? palette.text : palette.secondary, backgroundColor: palette.bg }]} />
      </View>
    );
  }
  return (
    <View style={styles.mark}>
      {ring}
      {cell.worked ? <View style={[styles.worked, { borderColor: palette.secondary, backgroundColor: palette.bg }]} /> : <View style={[styles.dot, { backgroundColor: palette.outline }]} />}
    </View>
  );
}

const keyOf = (c: StrandCell) => (c.kind === 'day' ? c.day : `gap-${c.first}`);

/**
 * The days as one line, the earliest first, ending at today; it opens at today and scrolls back. Drawn as an inverted list is (the
 * newest first, the row and each day mirrored): it then opens on today with no scroll to make, left to right and right to left alike.
 * A scroll to the end went to the oldest day in Arabic on iOS, where a row's offsets run the other way (Dec 6 2026).
 */
function Strand({ cells, today, picked, onPick }: { cells: readonly StrandCell[]; today: string; picked: string; onPick: (key: string) => void }) {
  const { palette } = useTheme();
  const { fontScale } = useWindowDimensions();
  const cell = Math.round(CELL * Math.min(LABEL_MAX_SCALE, Math.max(1, fontScale)));
  const letters = weekdayLetters();
  const newestFirst = useMemo(() => cells.map((_, i) => cells.length - 1 - i), [cells]);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strand} style={[styles.strandBleed, styles.mirrored]} testID="collect-days">
      {newestFirst.map((i) => {
        const c = cells[i];
        const key = keyOf(c);
        const next = cells[i + 1];
        const joinedOn = next?.kind === 'day' && next.joined;
        if (c.kind === 'gap') {
          return (
            <Tap key={key} onPress={() => onPick(key)} accessibilityRole="button" accessibilityLabel={spokenText(gapLine(c))} accessibilityState={{ selected: picked === key }} style={[styles.mirrored, { width: cell * 2 }]} testID={`collect-gap-${c.first}`}>
              <View style={styles.month} />
              <View style={styles.marks}>
                <View style={styles.gapDots} pointerEvents="none">
                  {Array.from({ length: 9 }, (_, d) => (
                    <View key={d} style={[styles.gapDot, { backgroundColor: palette.outline }]} />
                  ))}
                </View>
              </View>
              <ChromeText style={[typeV2.meta, styles.label, { color: picked === key ? palette.text : palette.secondary }]} maxFontSizeMultiplier={LABEL_MAX_SCALE} numberOfLines={1}>
                {durationWords(c.days)}
              </ChromeText>
            </Tap>
          );
        }
        const date = utc(c.day);
        const first = i === 0 || c.day.endsWith('-01') || cells[i - 1].kind === 'gap';
        const month = first ? formatDate(date, { month: 'short', timeZone: 'UTC' }, 'en-GB') : null;
        const label = c.day === today ? t('common.today') : `${letters[date.getUTCDay()]} ${formatNumber(date.getUTCDate())}`;
        const here = picked === key;
        return (
          <Tap key={key} onPress={() => onPick(key)} accessibilityRole="button" accessibilityLabel={spokenText(dayLine(c, today))} accessibilityState={{ selected: here }} style={[styles.mirrored, { width: cell }]} testID={`collect-day-${c.day}`}>
            <View style={styles.month}>
              {month ? (
                <ChromeText style={[typeV2.meta, styles.monthText, { color: palette.secondary }]} maxFontSizeMultiplier={LABEL_MAX_SCALE} numberOfLines={1}>
                  {month}
                </ChromeText>
              ) : null}
            </View>
            <View style={styles.marks}>
              {i > 0 ? <View style={[styles.half, styles.halfStart, c.joined ? [styles.join, { backgroundColor: SEAL_GOLD.mid }] : { backgroundColor: palette.separator }]} pointerEvents="none" /> : null}
              {next ? <View style={[styles.half, styles.halfEnd, joinedOn ? [styles.join, { backgroundColor: SEAL_GOLD.mid }] : { backgroundColor: palette.separator }]} pointerEvents="none" /> : null}
              <Mark cell={c} today={today} chosen={here} />
            </View>
            <ChromeText style={[typeV2.meta, styles.label, { color: here ? palette.text : palette.secondary }, here && styles.strong]} maxFontSizeMultiplier={LABEL_MAX_SCALE} numberOfLines={1}>
              {label}
            </ChromeText>
          </Tap>
        );
      })}
    </ScrollView>
  );
}

export function MemorizationCollect({
  items,
  sessions,
  today,
  pages,
  share,
  onEditMemorized,
  onOpenDay,
}: {
  items: readonly { day: string; pages: readonly number[]; verses?: readonly number[] | null }[];
  sessions?: readonly { day: string }[];
  today: string;
  /** The pages memorized (a part of a page by its share) and their share of the Qur'an ("17% of the Quran"). */
  pages: number;
  share: string | null;
  onEditMemorized?: () => void;
  onOpenDay?: (day: string) => void;
}) {
  const { palette } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const { width: window, fontScale } = useWindowDimensions();
  const stacked = fontScale >= STACK_AT_SCALE;
  const [measured, setMeasured] = useState<number | null>(null);
  const width = measured ?? window;
  const { pages: userPages } = useApp();
  const surahSets = useSurahSets();
  const { model } = surahSets;
  const cards = surahSets.on ? model.cards : [];
  const current = surahSets.on ? model.current : null;
  const start = useStartSurah({ current, choose: surahSets.choose });

  // The card in the middle, by its surah: it holds when a pick is added, and follows the surah being memorized when that changes.
  const [middle, setMiddle] = useState<number | null>(null);
  const followed = useRef(current?.surah ?? null);
  useEffect(() => {
    if (followed.current === (current?.surah ?? null)) return;
    followed.current = current?.surah ?? null;
    setMiddle(null);
  }, [current?.surah]);
  const found = middle == null ? -1 : cards.findIndex((c) => c.surah === middle);
  const at = found >= 0 ? found : openingCard(cards, current);
  const shown = cards[at] ?? null;

  const memorized = useMemo(() => new Set(memorizedAyahs(userPages)), [userPages]);
  const cells = useMemo(() => memorizingStrand(items, today, sessions, memorized), [items, today, sessions, memorized]);
  const [picked, setPicked] = useState(today);
  const cell = cells.find((c) => keyOf(c) === picked) ?? cells[cells.length - 1];
  const line = cell.kind === 'gap' ? gapLine(cell) : dayLine(cell, today);
  const opens = cell.kind === 'day' && (cell.ayahs.length > 0 || cell.worked) && !!onOpenDay;

  const next = surahSets.on ? nextJuz(model) : null;
  const sealed = surahSets.on ? model.sealed : [];
  const nextState = next != null ? model.juz[next - 1] : null;
  const figure = [sealed.length > 0 ? t('surahSets.seals.of30', { count: formatNumber(sealed.length) }) : null, `${formatNumber(pages)} ${t('activity.insights.pagesWord', { count: pages })}`]
    .filter(Boolean)
    .join(between());

  return (
    <View onLayout={(e) => setMeasured(e.nativeEvent.layout.width)} testID="memorization-collect">
      {shown ? (
        <>
          <Deck cards={cards} current={current} at={at} onLand={(i) => setMiddle(cards[i]?.surah ?? null)} onOpen={() => navigation.navigate('SurahSets')} width={width} />
          <View style={styles.buttonRow}>
            <PillButton title={buttonWords(shown, current)} onPress={() => start(shown)} style={styles.button} testID="collect-button" />
          </View>
        </>
      ) : surahSets.on ? (
        <View style={styles.none} testID="collect-none">
          <ChromeText style={[typeV2.name, styles.center, { color: palette.text }]}>{t('surahSets.main.pickLove')}</ChromeText>
          <ChromeText style={[typeV2.meta, styles.center, { color: palette.secondary }]}>{t('surahSets.main.pickLoveSub')}</ChromeText>
          <PillButton title={t('surahSets.main.choose')} onPress={() => navigation.navigate('SurahSets', { choose: true })} style={styles.button} testID="collect-choose" />
        </View>
      ) : null}

      <Strand cells={cells} today={today} picked={keyOf(cell)} onPick={setPicked} />
      <Tap
        onPress={() => cell.kind === 'day' && onOpenDay?.(cell.day)}
        disabled={!opens}
        accessibilityRole={opens ? 'button' : 'text'}
        accessibilityHint={opens ? t('activity.insights.opensDay') : undefined}
        style={styles.line}
        testID="collect-line"
      >
        <ChromeText style={[typeV2.name, styles.center, styles.shrink, { color: palette.text }]} testID="collect-line-text">
          {line}
        </ChromeText>
        {opens ? <Ionicons name={forwardIcon()} size={16} color={palette.secondary} /> : null}
      </Tap>

      {/* The foot: the seals with ✎ at the end, and under them, on a line of their own, how much (a narrow phone wrapped it beside them). */}
      <View style={[styles.foot, { borderTopColor: palette.separator }]} testID="collect-foot">
        <Tap
          onPress={() => navigation.navigate('SurahSets', { view: 'seals' })}
          disabled={!surahSets.on}
          accessibilityRole="button"
          accessibilityLabel={[figure, share].filter(Boolean).join(', ')}
          style={styles.sealsTap}
          testID="collect-seals"
        >
          {sealed.length > 0 || next != null ? (
            <View style={styles.seals}>
              {sealed.slice(-(stacked ? 2 : SEALS)).map((j) => (
                <Seal key={j} juz={j} size={36} state="gold" />
              ))}
              {next != null && nextState ? <Seal juz={next} size={36} state="next" frac={nextState.pages > 0 ? nextState.memorized / nextState.pages : 0} testID="collect-next-seal" /> : null}
            </View>
          ) : null}
          <View style={styles.figure}>
            <ChromeText style={[typeV2.name, { color: palette.text }]} testID="collect-figure">
              {figure}
            </ChromeText>
            {share ? <ChromeText style={[typeV2.meta, { color: palette.secondary }]}>{capital(share)}</ChromeText> : null}
          </View>
        </Tap>
        <View style={styles.footEnd}>
          {surahSets.on ? <Ionicons name={forwardIcon()} size={16} color={palette.secondary} /> : null}
          {onEditMemorized ? <IconButton icon="create-outline" onPress={onEditMemorized} label={t('activity.insights.editMemorized')} testID="collect-edit" /> : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  shrink: { flexShrink: 1, minWidth: 0 },
  strong: { fontWeight: '600' },
  deck: { marginHorizontal: -16, overflow: 'hidden', justifyContent: 'center' },
  deckRow: { position: 'absolute', top: 4, bottom: 4, start: 16, end: 16 },
  deckCard: { position: 'absolute', top: 0 },
  buttonRow: { alignItems: 'center', marginTop: 14 },
  button: { minHeight: 46, paddingHorizontal: 28 },
  none: { alignItems: 'center', gap: 6, paddingVertical: 18 },
  strandBleed: { marginHorizontal: -16, marginTop: 22 },
  strand: { paddingHorizontal: 16 },
  mirrored: { transform: [{ scaleX: -1 }] },
  month: { height: 18, justifyContent: 'center' },
  monthText: { textAlign: 'center', textTransform: 'uppercase', letterSpacing: 0.6, fontSize: 11, lineHeight: 14 },
  marks: { height: MARKS, alignItems: 'center', justifyContent: 'center' },
  mark: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: RING, height: RING, borderRadius: RING / 2, borderWidth: 1.5 },
  coin: { width: COIN, height: COIN, borderRadius: COIN / 2, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  goldCard: { width: 30, height: COIN, borderRadius: 6, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  coinText: { fontSize: 15, lineHeight: 18, fontWeight: '700', fontVariant: ['tabular-nums'], textAlign: 'center' },
  todayRing: { width: COIN, height: COIN, borderRadius: COIN / 2, borderWidth: 1.5, borderStyle: 'dashed' },
  worked: { width: 14, height: 14, borderRadius: 7, borderWidth: 2 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  half: { position: 'absolute', top: MARKS / 2 - 1, height: 2, width: '50%' },
  halfStart: { start: 0 },
  halfEnd: { end: 0 },
  join: { top: MARKS / 2 - 1.5, height: 3 },
  gapDots: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', alignSelf: 'stretch' },
  gapDot: { width: 3, height: 3, borderRadius: 1.5 },
  label: { textAlign: 'center', marginTop: 2 },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, marginTop: 8 },
  foot: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 14, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth },
  sealsTap: { flex: 1, minWidth: 0, gap: 8 },
  footEnd: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36 },
  seals: { flexDirection: 'row', gap: 6 },
  figure: { gap: 1 },
});
