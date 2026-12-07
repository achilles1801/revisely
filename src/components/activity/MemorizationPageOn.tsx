// Memorization, "The page you're on" (MEM-22; Revisely Dev, picked in Settings › Testing). A hafiz holds the Qur'an by the page in
// front of him, so the drawing is that page: the reader's own page image and verse boxes, what is memorized in full ink and the rest
// faint. A page nearly lit is the pull, and the nearest finish is what the words say ("2 ayahs left on it", not the pages still to
// go). The week is not beside the picture, it drives it: a swipe to another week turns to the page that week reached, a tapped day
// lights that day's ayahs. One flow, no cards but the page:
//
//   the surah's name (Your surahs), the page shown and what it still needs
//   a dash for each of the surah's pages, gold as it fills
//   the page; it swipes through the surah's pages in a printed mushaf's order, and gold in its margin is where Continue starts
//   one line that changes: the week, a tapped day, a break
//   the week's days (useWeekSwipe, as Activity's), a run of weeks with nothing one page (lib/memorizing/weeks)
//   Continue: the memorizing page at the surah's next ayah (MEM-16)

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, PixelRatio, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import { useReduceMotion } from '../../design/motion';
import { useSurahSets } from '../../hooks/useSurahSets';
import { between } from '../../i18n/between';
import { forwardIcon } from '../../i18n/direction';
import { formatNumber, t, weekdayLetters } from '../../i18n';
import { pageAspect } from '../../lib/ayahBounds';
import type { AyahKey } from '../../lib/ayahKeys';
import { durationWords, gapDates } from '../../lib/insightsGaps';
import { memorizedAyahs } from '../../lib/memorizedAyahs';
import { marginMark } from '../../lib/pageRoom';
import { ayahBoxes, nextInSurah, nextMark, pageFor, pageLines, pageState, subjectSurah, surahPages, veilBoxes, type Box } from '../../lib/memorizing/pageOn';
import { memorizingWeeks, type WeekDay } from '../../lib/memorizing/weeks';
import { fitPage, type PageSize } from '../../lib/pageFit';
import { placeOfAyah, spokenText, surahName } from '../../lib/passages';
import { REVO_BUTTON_SIZE } from '../../lib/revo/presence';
import { pageImageProps } from '../../lib/quranImages';
import { weekNames } from '../../lib/weekPanel';
import type { HomeStackParamList } from '../../navigation/MainNavigator';
import { getReadPalette } from '../../theme/readPalette';
import { SEAL_GOLD } from '../../theme/seal';
import { typeV2 } from '../../theme/v2';
import { ChooseSurahLink } from '../memorizing/HomeMemorizing';
import { IconButton } from '../v2/TopBar';
import { shrinkToFit } from '../v2/shrinkToFit';
import { Tap } from '../v2/Tap';
import { ChromeText } from './ChromeText';
import { usePageImageUri } from './MemorizedPageArt';
import { amountOf, dayLine, weekLine } from './MemorizationWeeks';
import { useWeekSwipe, weeksDrawn } from './useWeekSwipe';

/** How much of the page's own colour lies over what isn't memorized. */
const VEIL = 0.76;
/** The page's share of the screen's height, and the least and most it is drawn. */
const PAGE_SHARE = 0.46;
const PAGE_MIN = 250;
const PAGE_MAX = 560;
/** A day's disc. */
const DISC = 36;
/** The most dots under the weeks: past it they stand for where you are among them. */
const DOTS = 7;
/** A finished page keeps its gold this long before it turns. */
const FINISH_MS = 1300;

export interface MemorizationPageOnProps {
  items: readonly { day: string; pages: readonly number[]; verses?: readonly number[] | null }[];
  sessions?: readonly { day: string }[];
  today: string;
  onEditMemorized?: () => void;
  onOpenDay?: (day: string) => void;
}

/** One mushaf page: the memorized ayahs in full ink, the rest faint, a day's ayahs washed, and where Continue starts in gold. */
function LitPage({
  page,
  size,
  memorized,
  day,
  next,
  whole,
  glow,
}: {
  page: number;
  size: PageSize;
  memorized: ReadonlySet<AyahKey>;
  /** A tapped day's ayahs. */
  day: ReadonlySet<AyahKey> | null;
  next: AyahKey | null;
  /** Every ayah of the surah on it is memorized: its frame is gold. */
  whole: boolean;
  /** The page just finished: gold comes over it and goes. */
  glow: SharedValue<number> | null;
}) {
  const { palette, isDark } = useTheme();
  const read = getReadPalette(isDark);
  const [missing, setMissing] = useState(false);
  const onMissing = useCallback(() => setMissing(true), []);
  const uri = usePageImageUri(page, onMissing);
  const veil = useMemo(() => veilBoxes(page, memorized), [page, memorized]);
  const washed = useMemo(() => (day && day.size > 0 ? ayahBoxes(page, day) : []), [page, day]);
  const mark = useMemo(() => (next != null ? nextMark(page, next) : null), [page, next]);
  const lines = useMemo(() => (missing || !uri ? pageLines(page) : []), [missing, uri, page]);
  const gold = isDark ? SEAL_GOLD.mid : SEAL_GOLD.lo;
  // Edges land on whole pixels, so two boxes that meet share one edge: no hairline of ink between them.
  const px = (v: number) => PixelRatio.roundToNearestPixel(v * size.scale);
  const box = (b: Box) => ({ left: px(b.x0), top: px(b.y0), width: px(b.x1) - px(b.x0), height: px(b.y1) - px(b.y0) });
  const shine = useAnimatedStyle(() => ({ opacity: glow ? glow.value * 0.22 : 0 }));

  return (
    <View style={[styles.page, { width: size.width, height: size.height, backgroundColor: palette.fill }]} pointerEvents="none" testID={`pageon-page-${page}`}>
      {washed.map((b, i) => (
        <View key={`d${i}`} style={[styles.abs, box(b), { backgroundColor: palette.primary, opacity: 0.3 }]} testID="pageon-day-box" />
      ))}
      {/* The next ayah underlined, behind the ink as a highlight is, so the line never crosses a letter (READ-6). */}
      {mark?.under ? (
        <View style={[styles.abs, styles.bar, { left: px(mark.under.x0), top: px(mark.under.y1) - 3, width: px(mark.under.x1) - px(mark.under.x0), height: 2, backgroundColor: gold }]} testID="pageon-next-under" />
      ) : null}
      {uri && !missing ? (
        <Image
          source={{ uri }}
          {...pageImageProps()}
          fadeDuration={0}
          onError={onMissing}
          style={[{ width: size.width, height: size.height }, read.pageTint != null && { tintColor: read.pageTint, opacity: 0.92 }]}
          testID="pageon-image"
        />
      ) : (
        // No image yet, or none to be had (not on the phone and no connection): each ayah's place on its line, drawn as a bar.
        lines.map((l) =>
          l.parts.map((p) => {
            const h = (l.y1 - l.y0) * 0.34;
            const mid = (l.y0 + l.y1) / 2;
            return <View key={`${l.y0}-${p.x0}`} style={[styles.abs, styles.bar, box({ x0: p.x0 + 4, y0: mid - h / 2, x1: p.x1 - 4, y1: mid + h / 2 }), { backgroundColor: palette.text }]} />;
          }),
        )
      )}
      {veil.map((b, i) => (
        <View key={`v${i}`} style={[styles.abs, box(b), { backgroundColor: palette.fill, opacity: VEIL }]} testID="pageon-veil" />
      ))}
      {mark
        ? mark.margin.map((m) => {
            // Placed by lib/pageRoom: in the margin, inside the page and clear of every word (READ-6).
            const at = marginMark(page, m, size.scale, { width: 3, ofLine: 0.88 });
            return at ? <View key={m.y0} style={[styles.abs, styles.bar, box(at), { backgroundColor: gold }]} testID="pageon-next-margin" /> : null;
          })
        : null}
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: SEAL_GOLD.mid }, shine]} />
      {whole ? <View style={[StyleSheet.absoluteFill, styles.frame, { borderColor: SEAL_GOLD.frame }]} testID="pageon-whole" /> : null}
    </View>
  );
}

/** A day in the week: how many ayahs in a disc; a ring with a dot for a session with nothing marked; a small dot for nothing. */
function Day({ d, letter, today, picked, onPress }: { d: WeekDay; letter: string; today: string; picked: boolean; onPress: () => void }) {
  const { palette } = useTheme();
  const ahead = d.day > today;
  const n = d.ayahs.length;
  return (
    <Tap
      onPress={onPress}
      disabled={ahead}
      accessibilityRole="button"
      accessibilityLabel={spokenText(dayLine(d, today))}
      accessibilityState={{ selected: picked, disabled: ahead }}
      style={styles.day}
      testID={`pageon-day-${d.day}`}
    >
      <ChromeText style={[typeV2.meta, styles.centre, { color: d.day === today ? palette.text : palette.secondary }, d.day === today && styles.bold]}>{letter}</ChromeText>
      <View style={[styles.disc, n > 0 && { backgroundColor: picked ? palette.text : palette.fill }, n === 0 && picked && { backgroundColor: palette.fill }]}>
        {n > 0 ? (
          <Text
            {...shrinkToFit([styles.count, { color: picked ? palette.bg : palette.text }])}
            numberOfLines={1}
            minimumFontScale={0.6}
            maxFontSizeMultiplier={1.2}
            testID={`pageon-day-count-${d.day}`}
          >
            {formatNumber(n)}
          </Text>
        ) : d.worked ? (
          <View style={[styles.ring, { borderColor: palette.track }]} testID={`pageon-day-worked-${d.day}`}>
            <View style={[styles.dot, { backgroundColor: palette.secondary }]} />
          </View>
        ) : (
          <View style={[styles.dot, { backgroundColor: palette.track }, ahead && styles.ahead]} />
        )}
      </View>
    </Tap>
  );
}

export function MemorizationPageOn({ items, sessions, today, onEditMemorized, onOpenDay }: MemorizationPageOnProps) {
  const { palette, isDark } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const { width: window, height: windowHeight } = useWindowDimensions();
  const reduce = useReduceMotion();
  const { pages: userPages } = useApp();
  const surahSets = useSurahSets();
  const memorized = useMemo(() => new Set(memorizedAyahs(userPages)), [userPages]);
  const cur = surahSets.on ? surahSets.model.current : null;
  const surah = useMemo(() => subjectSurah(cur?.surah ?? null, items), [cur?.surah, items]);
  const pagesOf = useMemo(() => (surah != null ? surahPages(surah) : []), [surah]);
  const next = useMemo(() => (surah != null ? nextInSurah(surah, memorized) : null), [surah, memorized]);
  // Where the page rests: the page Continue starts on; a surah memorized whole, its last.
  const rest = next ? Math.max(0, pagesOf.indexOf(next.page)) : Math.max(0, pagesOf.length - 1);

  const weeks = useMemo(() => memorizingWeeks(items, today, sessions), [items, today, sessions]);
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  /** The page turned to, among the surah's; null: where it rests. */
  const [turned, setTurned] = useState<number | null>(null);
  const [finished, setFinished] = useState<number | null>(null);
  const [measured, setMeasured] = useState<number | null>(null);
  const width = measured ?? window - 32;
  const back = Math.min(at, weeks.length - 1);
  const most = weeks.length - 1;
  const index = Math.min(Math.max(0, turned ?? rest), Math.max(0, pagesOf.length - 1));
  const page = pagesOf[index] ?? null;

  // Another surah: its own resting page.
  useEffect(() => {
    setTurned(null);
    setPicked(null);
  }, [surah]);

  const indexOf = useCallback((p: number | null) => (p == null ? -1 : pagesOf.indexOf(p)), [pagesOf]);
  const landWeek = (b: number) => {
    setAt(b);
    setPicked(null);
    const w = weeks[b];
    if (!w || w.kind !== 'week' || surah == null) return;
    // This week is where memorizing goes on; an earlier week, the page it reached.
    const i = w.back === 0 ? -1 : indexOf(pageFor(w.days.flatMap((d) => d.ayahs), surah, 'last'));
    if (w.back === 0) setTurned(null);
    else if (i >= 0) setTurned(i);
  };
  const pickDay = (d: WeekDay) => {
    if (d.day > today) return;
    if (picked === d.day) return setPicked(null);
    setPicked(d.day);
    const i = surah != null ? indexOf(pageFor(d.ayahs, surah, 'first')) : -1;
    if (i >= 0) setTurned(i);
  };

  const weekSwipe = useWeekSwipe({ back, most, width, onLand: landWeek, testId: 'pageon-week-swipe' });
  const pageSwipe = useWeekSwipe({ back: index, most: Math.max(0, pagesOf.length - 1), width, onLand: setTurned, printed: true, testId: 'pageon-page-swipe' });
  const weekRow = useAnimatedStyle(() => ({ transform: [{ translateX: -weekSwipe.dir * weekSwipe.position.value * width }] }));
  const pageRow = useAnimatedStyle(() => ({ transform: [{ translateX: -pageSwipe.position.value * width }] }));

  // The finishing moment: memorizing moved on from a page now whole (he is back from Continue). That page shows, gold comes over
  // it, and it turns to where memorizing goes on.
  const glow = useSharedValue(0);
  const was = useRef<{ surah: number | null; page: number | null }>({ surah, page: next?.page ?? null });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const nextPage = next?.page ?? null;
  useEffect(() => {
    const before = was.current;
    was.current = { surah, page: nextPage };
    if (surah == null || before.surah !== surah || before.page == null || before.page === nextPage) return;
    if (nextPage != null && nextPage < before.page) return;
    if (!pageState(before.page, surah, memorized).whole) return;
    const i = pagesOf.indexOf(before.page);
    if (i < 0) return;
    setTurned(i);
    setFinished(before.page);
    if (!reduce) glow.value = withSequence(withTiming(1, { duration: 350 }), withDelay(450, withTiming(0, { duration: 450 })));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setFinished(null);
      setTurned(null);
    }, FINISH_MS);
    // Only as memorizing moves on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [surah, nextPage]);

  const week = weeks[back];
  const pickedDay = week.kind === 'week' && picked ? week.days.find((d) => d.day === picked) ?? null : null;
  const dayAyahs = useMemo(() => (pickedDay ? new Set(pickedDay.ayahs) : null), [pickedDay]);
  const opens = !!pickedDay && (pickedDay.ayahs.length > 0 || pickedDay.worked) && !!onOpenDay;
  const line = (() => {
    if (week.kind === 'break')
      return [t('activity.memorizing.pageOn.off', { time: durationWords(week.days) }), gapDates({ first: week.first, last: week.last, open: false, atLeast: false })].join(between());
    if (pickedDay) return dayLine(pickedDay, today);
    if (week.ayahs === 0 && week.back === 0) return weekLine(week);
    const names = weekNames(today, week.back);
    // The week's short name ("29 Nov – 5 Dec"), so how much stays on its line.
    const name = names[Math.min(1, names.length - 1)];
    return [name, week.ayahs > 0 ? amountOf(week.ayahs, week.share) : week.days.some((d) => d.worked) ? t('activity.memorizing.workedOn') : t('activity.memorizing.weeks.nothingDay')].join(between());
  })();

  const state = surah != null && page != null ? pageState(page, surah, memorized) : null;
  const sub =
    state && surah != null
      ? [
          t('activity.memorizing.pageOn.pageOf', { n: formatNumber(index + 1), of: formatNumber(pagesOf.length) }),
          state.whole ? t('activity.memorizing.pageOn.whole') : t('activity.memorizing.pageOn.left', { count: state.left, n: formatNumber(state.left) }),
        ].join(between())
      : null;
  const size = fitPage(width, Math.min(PAGE_MAX, Math.max(PAGE_MIN, windowHeight * PAGE_SHARE)), pageAspect());
  const gold = isDark ? SEAL_GOLD.mid : SEAL_GOLD.lo;
  const letters = weekdayLetters();
  const drawnWeeks = weeksDrawn(back, most);
  const firstWeek = drawnWeeks[0];
  const drawnPages = weeksDrawn(index, Math.max(0, pagesOf.length - 1));
  const firstPage = drawnPages[0];
  const dots = weeks.length > 1 ? Math.min(DOTS, weeks.length) : 0;
  const lit = weeks.length <= DOTS ? back : back === 0 ? 0 : back === most ? DOTS - 1 : Math.max(1, Math.min(DOTS - 2, Math.round((back / most) * (DOTS - 1))));
  const openSurahs = () => navigation.navigate('SurahSets', cur ? undefined : { choose: true });

  return (
    <View testID="memorization-page-on" onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}>
      {surah != null ? (
        <View style={styles.head}>
          <Tap
            onPress={openSurahs}
            disabled={!surahSets.on}
            accessibilityRole="button"
            accessibilityLabel={surahName(surah)}
            accessibilityHint={t('activity.memorizing.pageOn.opens')}
            style={styles.name}
            testID="pageon-surah"
          >
            <ChromeText style={[styles.title, styles.shrink, { color: palette.text }]} numberOfLines={2}>
              {surahName(surah)}
            </ChromeText>
            {surahSets.on ? <Ionicons name="chevron-down" size={18} color={palette.secondary} /> : null}
          </Tap>
          {onEditMemorized ? <IconButton icon="create-outline" onPress={onEditMemorized} label={t('activity.insights.editMemorized')} testID="pageon-edit" /> : null}
        </View>
      ) : surahSets.on ? (
        <ChooseSurahLink onPress={() => navigation.navigate('SurahSets', { choose: true })} />
      ) : null}
      {sub ? (
        <ChromeText style={[typeV2.meta, { color: palette.secondary }]} testID="pageon-sub">
          {sub}
        </ChromeText>
      ) : null}

      {surah != null && pagesOf.length > 0 ? (
        <>
          {/* A dash for each of the surah's pages, gold as it fills; the page shown stands taller. */}
          <View style={[styles.dashes, { gap: pagesOf.length > 24 ? 2 : 3 }]} accessible={false} importantForAccessibility="no-hide-descendants" testID="pageon-dashes">
            {pagesOf.map((p, i) => {
              const s = pageState(p, surah, memorized);
              return (
                <View key={p} style={[styles.dash, { backgroundColor: palette.track }, i === index && styles.dashOn]} testID={i === index ? 'pageon-dash-on' : undefined}>
                  <View style={[styles.dashFill, { width: `${Math.round(s.fraction * 100)}%`, backgroundColor: gold }]} />
                </View>
              );
            })}
          </View>

          <GestureDetector gesture={pageSwipe.pan}>
            <View
              style={[styles.window, styles.ltr]}
              accessible
              accessibilityLabel={[surahName(surah), sub].filter(Boolean).join(', ')}
              accessibilityActions={[
                ...(index < pagesOf.length - 1 ? [{ name: 'increment', label: t('activity.memorizing.pageOn.nextPage') }] : []),
                ...(index > 0 ? [{ name: 'decrement', label: t('activity.memorizing.pageOn.previousPage') }] : []),
              ]}
              onAccessibilityAction={(e) => setTurned(e.nativeEvent.actionName === 'increment' ? Math.min(pagesOf.length - 1, index + 1) : Math.max(0, index - 1))}
              testID="pageon-window"
            >
              {/* A printed mushaf's order in either language: the next page is to the left (LANG-2). */}
              <Animated.View style={[styles.printed, { width: drawnPages.length * width, marginLeft: -firstPage * width }, pageRow]}>
                {drawnPages.map((i) => {
                  const p = pagesOf[i];
                  const shown = i === index;
                  return (
                    <View key={p} style={[styles.slot, { width }, shown ? { marginLeft: (firstPage - i) * width } : [styles.beside, { left: (firstPage - i) * width }]]}>
                      <LitPage
                        page={p}
                        size={size}
                        memorized={memorized}
                        day={dayAyahs}
                        next={next && next.page === p ? next.ayah : null}
                        whole={pageState(p, surah, memorized).whole}
                        glow={finished === p ? glow : null}
                      />
                    </View>
                  );
                })}
              </Animated.View>
            </View>
          </GestureDetector>
        </>
      ) : null}

      <Tap
        // Never disabled: VoiceOver moves the weeks from it. Until a day that opens is tapped, a press does nothing and shows nothing.
        onPress={() => opens && pickedDay && onOpenDay?.(pickedDay.day)}
        pressedOpacity={opens ? undefined : 1}
        accessibilityRole={opens ? 'button' : 'text'}
        accessibilityHint={opens ? t('activity.insights.opensDay') : undefined}
        accessibilityActions={[
          ...(back < most ? [{ name: 'decrement', label: t('activity.calendar.previousWeek') }] : []),
          ...(back > 0 ? [{ name: 'increment', label: t('activity.calendar.nextWeek') }] : []),
        ]}
        onAccessibilityAction={(e) => landWeek(e.nativeEvent.actionName === 'decrement' ? Math.min(most, back + 1) : Math.max(0, back - 1))}
        style={styles.line}
        testID="pageon-line"
      >
        <ChromeText style={[typeV2.name, styles.grow, { color: palette.text }]} testID="pageon-line-text">
          {line}
        </ChromeText>
        {opens ? <Ionicons name={forwardIcon()} size={16} color={palette.secondary} /> : null}
      </Tap>

      <GestureDetector gesture={weekSwipe.pan}>
        <View style={styles.window} testID="pageon-weeks">
          <Animated.View style={[{ width: drawnWeeks.length * width, marginStart: -firstWeek * width }, weekRow]}>
            {drawnWeeks.map((i) => {
              const w = weeks[i];
              const shown = i === back;
              return (
                <View
                  key={w.kind === 'week' ? `w${w.back}` : `b${w.first}`}
                  style={[{ width }, shown ? { marginStart: (firstWeek - i) * width } : [styles.beside, { start: (firstWeek - i) * width }]]}
                  accessibilityElementsHidden={!shown}
                  importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
                >
                  {w.kind === 'week' ? (
                    <View style={styles.week} testID={shown ? 'pageon-week' : undefined}>
                      {w.days.map((d, j) => (
                        <Day key={d.day} d={d} letter={letters[j]} today={today} picked={shown && picked === d.day} onPress={() => pickDay(d)} />
                      ))}
                    </View>
                  ) : (
                    <View style={[styles.week, styles.break]} accessible testID={`pageon-break-${w.first}`}>
                      <ChromeText style={[typeV2.meta, styles.centre, { color: palette.secondary }]}>{t('activity.memorizing.weeks.none')}</ChromeText>
                    </View>
                  )}
                </View>
              );
            })}
          </Animated.View>
        </View>
      </GestureDetector>
      {dots > 0 ? (
        <View style={styles.dots} accessible={false} testID="pageon-dots">
          {Array.from({ length: dots }, (_, i) => (
            <View key={i} style={[styles.weekDot, i === lit ? [styles.weekDotOn, { backgroundColor: palette.text }] : { backgroundColor: palette.track }]} />
          ))}
        </View>
      ) : null}

      {cur && next ? (
        <Tap
          onPress={() => navigation.navigate('QuranReader', { pageNumber: next.page, memorizing: true })}
          accessibilityRole="button"
          accessibilityLabel={t('activity.memorizing.pageOn.continueFrom', { place: spokenText(placeOfAyah(next.ayah, { form: 'ayahsCompact' })) })}
          style={[styles.go, { backgroundColor: palette.primary }]}
          testID="pageon-continue"
        >
          <ChromeText style={[typeV2.name, styles.centre, { color: palette.onPrimary }]}>{t('surahSets.continueShort')}</ChromeText>
        </Tap>
      ) : surah != null && surahSets.on && !cur ? (
        <ChooseSurahLink onPress={() => navigation.navigate('SurahSets', { choose: true })} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1, minWidth: 0 },
  centre: { textAlign: 'center' },
  bold: { fontWeight: '700' },
  abs: { position: 'absolute' },
  bar: { borderRadius: 2 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  name: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '700', letterSpacing: -0.5 },
  dashes: { flexDirection: 'row', alignItems: 'center', height: 8, marginTop: 12 },
  dash: { flex: 1, height: 3, borderRadius: 2, overflow: 'hidden' },
  dashOn: { height: 7, borderRadius: 3.5 },
  dashFill: { height: '100%' },
  window: { overflow: 'hidden' },
  // Boxes are measured from the image's left edge, and the pages keep a printed mushaf's order, in either language.
  ltr: { direction: 'ltr' },
  printed: { direction: 'ltr', marginTop: 12 },
  slot: { alignItems: 'center' },
  beside: { position: 'absolute', top: 0, bottom: 0 },
  page: { direction: 'ltr', overflow: 'hidden', borderRadius: 12 },
  frame: { borderWidth: 1.5, borderRadius: 12 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, marginTop: 10 },
  week: { flexDirection: 'row', alignItems: 'flex-start', minHeight: DISC + 26 },
  break: { alignItems: 'center', justifyContent: 'center' },
  day: { flex: 1, alignItems: 'center', gap: 4, minHeight: 44 },
  disc: { width: DISC, height: DISC, borderRadius: DISC / 2, alignItems: 'center', justifyContent: 'center' },
  count: { fontSize: 15, lineHeight: 20, fontWeight: '600', fontVariant: ['tabular-nums'], textAlign: 'center', paddingHorizontal: 3 },
  ring: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
  ahead: { opacity: 0.45 },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, paddingTop: 8 },
  weekDot: { width: 6, height: 6, borderRadius: 3 },
  weekDotOn: { width: 16 },
  // It ends short of Revo's button, which rests over this corner of the page (a Pro Max shows the whole page without scrolling).
  go: { minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 12, marginTop: 16, marginEnd: REVO_BUTTON_SIZE + 10 },
});
