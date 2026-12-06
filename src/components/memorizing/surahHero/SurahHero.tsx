// Memorization, "Surah as hero" (Revisely Dev; a choice of Settings › Testing's Memorization page picker). Majd, Dec 4 2026: "i just
// want it to be clear what my active surah i'm memorizing is and it's easy to switch and track". The surah he is memorizing is the
// page: its own mushaf page, the ayahs memorized in gold and the next one marked, the pages memorized whole stacked as gilt edges;
// under it Continue, and the days, quiet.
//
// What was marked since the page was last shown is written in, in gold, from where it starts, as he comes back to it (from the
// memorizing page, MEM-16, or an edit); a page finished turns onto the gilt pile, and the last ayah closes the surah into its gold card
// (Your surahs' own, SEAL-2). The page swipes like a mushaf's (right: the next page). Reduce Motion: the same, still.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue, type WithTimingConfig } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useApp } from '../../../context/AppContext';
import { useTheme } from '../../../context/ThemeContext';
import { useHaptics } from '../../../design/haptics';
import { useReduceMotion } from '../../../design/motion';
import { useSurahSets } from '../../../hooks/useSurahSets';
import { formatNumber, t } from '../../../i18n';
import { ayahCount, ayahOf, pageOfAyah, suraOf, type AyahKey } from '../../../lib/ayahKeys';
import { ayahRects } from '../../../lib/ayahBounds';
import { memorizedAyahs } from '../../../lib/memorizedAyahs';
import {
  dayPageIn,
  gildPlan,
  giltPages,
  lastFinished,
  latestActive,
  nextAyah,
  openingPage,
  pageWhole,
  stripDays,
  surahAyahsOnPage,
  surahPages,
  sweepMs,
  type GildPlan,
} from '../../../lib/memorizing/surahHero';
import { surahName } from '../../../lib/passages';
import { juzOfSurah } from '../../../lib/surahSets/juz';
import { surahLength, surahMemorizedPages } from '../../../lib/surahSets/model';
import type { HomeStackParamList } from '../../../navigation/MainNavigator';
import { SEAL_GOLD } from '../../../theme/seal';
import { typeV2 } from '../../../theme/v2';
import { pagesProgress, SurahCardView } from '../../surahSets/SurahCard';
import { ActionSheet } from '../../v2/ActionSheet';
import { Tap } from '../../v2/Tap';
import { Text } from '../../v2/Text';
import { IconButton } from '../../v2/TopBar';
import { DayStrip, SHOWN_WEEKS } from './DayStrip';
import { HeroPage, pageHeightFor, pageSize, PageEdges } from './HeroPage';

/** Chrome text grows this far with Dynamic Type (the page's own size is set by the screen). */
const MAX_SCALE = 1.6;
/** A page turn: out, then the new one in. */
const TURN_OUT = 420;
const TURN_IN = 260;
const TURN_EASE = Easing.bezier(0.5, 0, 0.3, 1);
/** How far a page travels as it turns, and the swipe that turns it. */
const TURN_X = 150;
const SWIPE = 50;

/** What each surah's page last showed in gold, for this run of the app: what is new since is written in when it is shown again. */
const shownBefore = new Map<string, ReadonlySet<AyahKey>>();

/** E2E builds trace the gold written and the pages turned (the flow's screenshots); every other build drops this. */
function trace(what: string): void {
  if (process.env.EXPO_PUBLIC_E2E === '1') console.log(`[e2e] hero ${what}`);
}

const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function animate(value: SharedValue<number>, to: number, config: WithTimingConfig): Promise<void> {
  return new Promise((resolve) => {
    value.value = withTiming(to, config, () => {
      runOnJS(resolve)();
    });
  });
}

export interface SurahHeroProps {
  items: readonly { day: string; pages: readonly number[]; verses?: readonly number[] | null }[];
  sessions?: readonly { day: string }[];
  today: string;
  onEditMemorized?: () => void;
  onOpenDay?: (day: string) => void;
}

export function SurahHero({ items, sessions, today, onEditMemorized, onOpenDay }: SurahHeroProps) {
  const { palette, isDark } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const focused = useIsFocused();
  const reduce = useReduceMotion();
  const haptics = useHaptics();
  const { user, pages } = useApp();
  const sets = useSurahSets();
  const { width: window, height: screen } = useWindowDimensions();
  const [measured, setMeasured] = useState<number | null>(null);
  const avail = measured ?? window - 32;

  const memorized = useMemo(() => new Set(memorizedAyahs(pages)), [pages]);
  // The surah he is memorizing; with none chosen, the one he just finished, closed into its card (SEAL-3).
  const finishedOne = useMemo(() => lastFinished(items, memorized), [items, memorized]);
  const surah = sets.on ? (sets.active ?? finishedOne) : null;
  const key = `${user?.id ?? ''}:${surah ?? 0}`;
  const mine = useMemo((): ReadonlySet<AyahKey> => (surah ? new Set([...memorized].filter((k) => suraOf(k) === surah)) : new Set()), [memorized, surah]);

  // What the page shows: the gold, the page, the ayahs being written now.
  const [state, setState] = useState(() => {
    const shown = shownBefore.get(key) ?? mine;
    return { key, shown, page: surah ? openingPage(surah, shown) : 0, closed: false };
  });
  const [fresh, setFresh] = useState<readonly AyahKey[]>([]);
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(false);
  const gild = useSharedValue(0);
  const turnX = useSharedValue(0);
  const turnFade = useSharedValue(1);
  const closing = useSharedValue(0);
  const cardIn = useSharedValue(1);
  const busyS = useSharedValue(0);
  const pageS = useSharedValue(state.page);
  const edgeS = useSharedValue<[number, number]>([0, 0]);
  const live = useRef(true);
  const playing = useRef(false);
  const now = useRef(state);
  now.current = state;
  useEffect(
    () => () => {
      live.current = false;
    },
    [],
  );

  // Another surah chosen: its page, as it is, with nothing to write in.
  if (state.key !== key) {
    const shown = shownBefore.get(key) ?? mine;
    const next = { key, shown, page: surah ? openingPage(surah, shown) : 0, closed: false };
    setState(next);
    now.current = next;
  }
  useEffect(() => {
    turnX.value = 0;
    turnFade.value = 1;
    closing.value = 0;
    cardIn.value = 1;
  }, [key, turnX, turnFade, closing, cardIn]);

  const bounds = surah ? surahPages(surah) : { first: 0, last: 0 };
  useEffect(() => {
    pageS.value = state.page;
    edgeS.value = [bounds.first, bounds.last];
    busyS.value = busy ? 1 : 0;
  }, [state.page, bounds.first, bounds.last, busy, pageS, edgeS, busyS]);
  useEffect(() => {
    if (surah) shownBefore.set(key, state.shown);
  }, [key, surah, state.shown]);

  const setPage = useCallback((page: number) => {
    setState((s) => (s.page === page ? s : { ...s, page }));
    now.current = { ...now.current, page };
  }, []);

  /** The page turns to another: out the way it goes (onto the pile to the right for the next), the other in. */
  const turnTo = useCallback(
    async (page: number) => {
      const from = now.current.page;
      if (page === from) return;
      trace(`turn ${page}`);
      if (reduce) {
        setPage(page);
        return;
      }
      const dir = page > from ? 1 : -1;
      await Promise.all([animate(turnX, dir * TURN_X, { duration: TURN_OUT, easing: TURN_EASE }), animate(turnFade, 0, { duration: TURN_OUT })]);
      if (!live.current) return;
      setPage(page);
      await frame();
      turnX.value = 0;
      await animate(turnFade, 1, { duration: TURN_IN });
    },
    [reduce, setPage, turnX, turnFade],
  );

  /** What was marked since, written in: a page at a time, each finished page turned, the surah closed when it is whole. */
  const play = useCallback(
    async (plan: GildPlan, s: number) => {
      playing.current = true;
      setBusy(true);
      const cur = new Set(now.current.shown);
      try {
        for (const step of plan.steps) {
          if (!live.current) return;
          if (step.page !== now.current.page) await turnTo(step.page);
          gild.value = 0;
          setFresh(step.ayahs);
          await frame();
          await frame();
          const units = step.ayahs.reduce((n, k) => n + ayahRects(step.page, suraOf(k), ayahOf(k)).reduce((m, r) => m + Math.max(1, r.x1 - r.x0), 0), 0);
          trace(`write ${step.ayahs.length} on ${step.page}`);
          await animate(gild, units, { duration: sweepMs(units), easing: Easing.inOut(Easing.quad) });
          if (!live.current) return;
          for (const k of step.ayahs) cur.add(k);
          const shown = new Set(cur);
          setState((st) => ({ ...st, shown }));
          now.current = { ...now.current, shown };
          setFresh([]);
          if (pageWhole(step.page, s, cur)) haptics.light();
          await pause(180);
        }
        if (plan.finished) {
          trace('finished');
          haptics.success();
          await pause(250);
          await animate(closing, 1, { duration: 600, easing: TURN_EASE });
          if (!live.current) return;
          cardIn.value = 0;
          setState((st) => ({ ...st, closed: true }));
          await frame();
          await animate(cardIn, 1, { duration: 520, easing: Easing.out(Easing.back(1.4)) });
          return;
        }
        const target = openingPage(s, cur);
        if (target !== now.current.page) {
          await pause(250);
          await turnTo(target);
        }
      } finally {
        playing.current = false;
        if (live.current) setBusy(false);
        trace('settled');
      }
    },
    [turnTo, gild, haptics, closing, cardIn],
  );

  // Back on the page with something new: write it in. Something taken away goes at once.
  useEffect(() => {
    if (!surah || !focused || playing.current || busy) return;
    const shown = state.shown;
    const added = [...mine].some((k) => !shown.has(k));
    const removed = [...shown].some((k) => !mine.has(k));
    if (!added) {
      if (removed) setState((st) => ({ ...st, shown: mine, page: openingPage(surah, mine), closed: false }));
      return;
    }
    const before = new Set([...shown].filter((k) => mine.has(k)));
    if (reduce) {
      setState((st) => ({ ...st, shown: mine, page: openingPage(surah, mine) }));
      return;
    }
    void play(gildPlan(before, mine, surah), surah);
  }, [surah, focused, busy, mine, state.shown, reduce, play]);

  // The days, and the one picked: the latest with something, until he picks one.
  const days = useMemo(() => stripDays(items, today, sessions, SHOWN_WEEKS), [items, today, sessions]);
  const [back, setBack] = useState(0);
  const [pick, setPick] = useState<{ index: number | null; byHand: boolean } | null>(null);
  const picked = pick ? pick.index : latestActive(days, 0, days.length - 1, today);
  const pickedDay = picked != null ? days[picked] : null;
  const glow = useMemo(() => {
    if (!pick?.byHand || !pickedDay || !surah) return null;
    const own = pickedDay.ayahs.filter((k) => suraOf(k) === surah);
    return own.length > 0 ? new Set(own) : null;
  }, [pick, pickedDay, surah]);
  const choose = (index: number | null) => {
    setPick({ index, byHand: true });
    const d = index != null ? days[index] : null;
    const page = d && surah ? dayPageIn(d, surah) : null;
    if (page != null && !busy && !now.current.closed) void turnTo(page);
  };

  // The page swipes as a mushaf's: to the right for the next page, the left for the one before; a rubber band at the surah's ends.
  const swipeTo = (page: number) => void turnTo(page);
  const settleBack = () => {
    turnX.value = withSpring(0, { damping: 26, stiffness: 260 });
  };
  const pan = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-10, 10])
    .onUpdate((e) => {
      if (busyS.value) return;
      const [first, last] = edgeS.value;
      const atEnd = (e.translationX > 0 && pageS.value >= last) || (e.translationX < 0 && pageS.value <= first);
      turnX.value = atEnd ? e.translationX * 0.25 : e.translationX;
    })
    .onEnd((e) => {
      if (busyS.value) return;
      const [first, last] = edgeS.value;
      const dir = e.translationX > SWIPE ? 1 : e.translationX < -SWIPE ? -1 : 0;
      const page = pageS.value + dir;
      if (dir !== 0 && page >= first && page <= last) runOnJS(swipeTo)(page);
      else runOnJS(settleBack)();
    });

  const pageStyle = useAnimatedStyle(() => ({
    opacity: turnFade.value,
    transform: [{ translateX: turnX.value }, { rotate: `${(turnX.value / TURN_X) * 4}deg` }],
  }));
  const bookStyle = useAnimatedStyle(() => ({ opacity: 1 - closing.value, transform: [{ scale: 1 - 0.45 * closing.value }] }));
  const cardStyle = useAnimatedStyle(() => ({ opacity: cardIn.value, transform: [{ scale: 0.85 + 0.15 * cardIn.value }] }));

  // Sizes: the page as tall as the screen allows with Continue and the days in view, and the edges' room either side.
  const most = Math.max(220, Math.min(440, Math.round(screen * 0.46)));
  const size = pageSize(pageHeightFor(avail, most));
  const pageX = Math.round((avail - size.width) / 2);

  const whole = surah != null && state.shown.size >= ayahCount(surah) && ayahCount(surah) > 0;
  const showCard = surah != null && (state.closed || (whole && !busy));
  const gilt = useMemo(() => (surah ? giltPages(surah, state.shown) : []), [surah, state.shown]);
  const progress = surah ? pagesProgress(surahMemorizedPages(surah, state.shown), surahLength(surah)) : null;
  const next = surah ? nextAyah(surah, memorized) : null;
  const pageAyahs = surah && state.page ? surahAyahsOnPage(state.page, surah) : [];

  const onContinue = () => {
    if (surah && next != null && !showCard) navigation.navigate('QuranReader', { pageNumber: pageOfAyah(next), memorizing: true });
    else navigation.navigate('SurahSets', { choose: true });
  };
  const continueLabel = !surah ? t('home.memorizing.chooseSurah') : showCard ? t('surahSets.main.nextSurah') : t('surahSets.continueShort');

  return (
    <View onLayout={(e) => setMeasured(e.nativeEvent.layout.width)} testID="surah-hero">
      {/* The surah: its name opens Your surahs (where Switch is), how far along under it, and ⋯. */}
      {surah ? (
        <View style={styles.head}>
          <Tap
            onPress={() => navigation.navigate('SurahSets')}
            accessibilityRole="button"
            accessibilityLabel={progress ? `${surahName(surah)}, ${t('surahSets.card.ofPages', { count: progress.count, done: progress.done, total: progress.total })}` : surahName(surah)}
            style={styles.grow}
            testID="hero-name"
          >
            <View style={styles.nameRow}>
              <Text style={[typeV2.title, styles.shrink, { color: palette.text }]} maxFontSizeMultiplier={MAX_SCALE} numberOfLines={1} testID="hero-name-text">
                {surahName(surah)}
              </Text>
              <Ionicons name="chevron-down" size={16} color={palette.secondary} />
            </View>
            {progress ? (
              <Text style={[typeV2.meta, { color: whole ? (isDark ? SEAL_GOLD.mid : SEAL_GOLD.lo) : palette.accentText, fontWeight: '600' }]} maxFontSizeMultiplier={MAX_SCALE} testID="hero-progress">
                {t('surahSets.card.ofPages', { count: progress.count, done: progress.done, total: progress.total })}
              </Text>
            ) : null}
          </Tap>
          <IconButton icon="ellipsis-horizontal" onPress={() => setMenu(true)} label={t('common.more')} testID="hero-more" />
        </View>
      ) : null}

      {/* The page, or the surah closed into its gold card. */}
      <View style={[styles.book, { height: size.height + 8 }]} testID="hero-book">
        {surah && showCard ? (
          <Animated.View style={[styles.cardWrap, cardStyle]} testID="hero-card">
            <View style={[styles.halo, { width: size.width * 0.9, height: size.width * 0.9, borderRadius: size.width * 0.45, backgroundColor: SEAL_GOLD.mid }]} pointerEvents="none" />
            <SurahCardView
              card={{ surah, juz: juzOfSurah(surah), ayahs: ayahCount(surah), memorizedAyahs: ayahCount(surah), pages: surahLength(surah), memorized: surahLength(surah), done: true, started: true, no: null }}
              width={Math.min(190, Math.round(size.height * 0.5))}
              onPress={() => navigation.navigate('SurahSets')}
              testID="hero-gold-card"
            />
          </Animated.View>
        ) : surah && state.page ? (
          <Animated.View style={[StyleSheet.absoluteFill, bookStyle]}>
            <PageEdges gilt={gilt} at={state.page - bounds.first} x={pageX} y={4} width={size.width} height={size.height} />
            <GestureDetector gesture={pan}>
              <Animated.View
                style={[styles.page, { start: pageX }, pageStyle]}
                accessible
                accessibilityRole="adjustable"
                accessibilityLabel={t('activity.memorizing.hero.pageA11y', {
                  surah: surahName(surah),
                  n: formatNumber(state.page - bounds.first + 1),
                  of: formatNumber(bounds.last - bounds.first + 1),
                  done: formatNumber(pageAyahs.filter((k) => state.shown.has(k)).length),
                  count: pageAyahs.length,
                  total: formatNumber(pageAyahs.length),
                })}
                accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
                onAccessibilityAction={(e) => {
                  const page = state.page + (e.nativeEvent.actionName === 'increment' ? 1 : -1);
                  if (!busy && page >= bounds.first && page <= bounds.last) void turnTo(page);
                }}
                testID="hero-page-turner"
              >
                <HeroPage
                  page={state.page}
                  surah={surah}
                  width={size.width}
                  height={size.height}
                  gold={state.shown}
                  fresh={fresh}
                  gild={gild}
                  glow={glow}
                  cursor={busy ? null : next}
                />
              </Animated.View>
            </GestureDetector>
          </Animated.View>
        ) : (
          // None chosen: the page's place, waiting.
          <View style={[styles.empty, { start: pageX, width: size.width, height: size.height, borderColor: palette.outline }]} testID="hero-empty">
            <Ionicons name="book-outline" size={28} color={palette.secondary} />
          </View>
        )}
      </View>

      <Tap onPress={onContinue} accessibilityRole="button" style={[styles.continue, { backgroundColor: palette.primary }]} testID="hero-continue">
        <Text style={[typeV2.barTitle, styles.center, { color: palette.onPrimary }]} maxFontSizeMultiplier={MAX_SCALE} numberOfLines={2}>
          {continueLabel}
        </Text>
      </Tap>

      <View style={styles.strip}>
        <DayStrip
          days={days}
          today={today}
          width={avail}
          back={back}
          picked={picked}
          onLand={(b, index) => {
            setBack(b);
            choose(index);
          }}
          onPick={choose}
          onOpenDay={onOpenDay}
        />
      </View>

      <ActionSheet
        visible={menu}
        onClose={() => setMenu(false)}
        title={surah ? surahName(surah) : undefined}
        actions={[
          { key: 'switch', label: t('surahSets.main.switchSurah'), icon: 'swap-horizontal-outline', onPress: () => navigation.navigate('SurahSets', { choose: true }) },
          { key: 'seals', label: t('surahSets.seals.title'), icon: 'ribbon-outline', onPress: () => navigation.navigate('SurahSets', { view: 'seals' }) },
          ...(onEditMemorized ? [{ key: 'edit', label: t('activity.insights.editMemorized'), icon: 'create-outline' as const, onPress: onEditMemorized }] : []),
        ]}
        testID="hero-menu"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  center: { textAlign: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  book: { marginTop: 14 },
  page: { position: 'absolute', top: 4 },
  cardWrap: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', opacity: 0.12 },
  empty: { position: 'absolute', top: 4, borderRadius: 6, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  continue: { marginTop: 16, minHeight: 48, borderRadius: 24, paddingHorizontal: 20, paddingVertical: 10, justifyContent: 'center', alignItems: 'center' },
  strip: { marginTop: 14 },
});
