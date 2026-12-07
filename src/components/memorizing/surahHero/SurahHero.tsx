// Memorization, "Surah as hero" (Revisely Dev; a choice of Settings › Testing's Memorization page picker). Majd, Dec 4 2026: "i just
// want it to be clear what my active surah i'm memorizing is and it's easy to switch and track". The surah he is memorizing is the
// page: its own mushaf page, the ayahs memorized in gold and the next one marked, the pages memorized whole stacked as gilt edges;
// under it Continue, and Activity's week.
//
// Majd, Dec 7 2026: the days are Activity's week ("a weekly scrollable thing ... clearly labeled what today is and the previous days
// (essentially what we use on activity) and easy to toggle each one"). A day tapped turns the page to where that day's memorizing
// began and lights its portion up, page by page, ending on the last ayah he stopped at; with none tapped, the page is where he ended,
// that portion lit. The page turns as a mushaf's ("i wish the turning pages was a lot smoother and seamless"): the pages either side
// are drawn ahead, and a page moves 1:1 with the finger on the UI thread, off onto the read pile to the right for the next, or back
// from it for the one before; nothing renders in React while it moves, and a swipe takes over a turn in flight.
//
// What was marked since the page was last shown is written in, in gold, from where it starts, as he comes back to it (from the
// memorizing page, MEM-16, or an edit); the last ayah closes the surah into its gold card (Your surahs' own, SEAL-2). Reduce Motion:
// the same, still. At the foot, the foot every version shares (MemorizationFoot).

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
  type WithTimingConfig,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useApp } from '../../../context/AppContext';
import { useTheme } from '../../../context/ThemeContext';
import { useHaptics } from '../../../design/haptics';
import { useReduceMotion } from '../../../design/motion';
import { useSurahSets } from '../../../hooks/useSurahSets';
import { between, formatNumber, t } from '../../../i18n';
import { forwardIcon } from '../../../i18n/direction';
import { formatDayLong } from '../../../lib/activityFormat';
import { ayahCount, ayahOf, pageOfAyah, suraOf, type AyahKey } from '../../../lib/ayahKeys';
import { ayahRects } from '../../../lib/ayahBounds';
import { ladder } from '../../../lib/fittingLine';
import { memorizedAyahs, shareTenths } from '../../../lib/memorizedAyahs';
import { amountWords } from '../../../lib/memorizing/goal';
import {
  defaultDay,
  firstDayOf,
  gildPlan,
  giltPages,
  lastFinished,
  lightMs,
  memorizingDays,
  nextAyah,
  openingPage,
  pageWhole,
  portionEnd,
  portionSteps,
  portionUnits,
  surahAyahsOnPage,
  surahPages,
  sweepMs,
  type GildPlan,
  type MemorizingDay,
} from '../../../lib/memorizing/surahHero';
import { cachePage } from '../../../lib/pageCache';
import { describeAyahs, surahName } from '../../../lib/passages';
import { juzOfSurah } from '../../../lib/surahSets/juz';
import { surahLength, surahMemorizedPages } from '../../../lib/surahSets/model';
import { dateNames, landedDay, weekBack, weeksBack } from '../../../lib/weekPanel';
import type { HomeStackParamList } from '../../../navigation/MainNavigator';
import { pagerAt, snapPage, usePagerGesture } from '../../../navigation/PagerTabs';
import { SEAL_GOLD } from '../../../theme/seal';
import { layoutV2, typeV2 } from '../../../theme/v2';
import { FittingLine } from '../../activity/FittingLine';
import { MemorizationFoot } from '../../activity/MemorizationFoot';
import { surahsWords } from '../../activity/MemorizationWeeks';
import { DayCardFrame, WeekDays, type DayLook } from '../../activity/WeekPanel';
import { pagesProgress, SurahCardView } from '../../surahSets/SurahCard';
import { Tap } from '../../v2/Tap';
import { Text } from '../../v2/Text';
import { HeroPage, pageHeightFor, pageSize, PageEdges } from './HeroPage';

/** Chrome text grows this far with Dynamic Type (the page's own size is set by the screen). */
const MAX_SCALE = 1.6;
/**
 * A page turn by itself (a day tapped, the gold written in): 240 ms, easing out. It was 420 ms out with a fade, then 260 ms for the
 * next page to fade in (about 0.7 s), and the next page was drawn only then.
 */
const TURN_MS = 240;
const TURN_EASE = Easing.out(Easing.cubic);
/** A swipe let go: the spring the week's swipe and the tabs have, so it lands about as fast, without bouncing. */
const SPRING = { damping: 32, stiffness: 320, mass: 1, overshootClamping: true } as const;
/**
 * A swipe turns the page once it has gone a quarter of the screen, or with a flick of 200 pt/s: a mushaf's page turns with little.
 * (Activity's week and the tabs want half the screen or 400 pt/s; on the page that felt heavy, and a slow swipe went back.)
 */
const TURN_AT = 0.25;
const FLICK = 200;
/** How far a page leans as it goes, and how long a turn waits for a page's image before it turns anyway. */
const LEAN = 3;
const PRELOAD_WAIT = 350;
/** Between one page of a day's portion lit and the turn to the next. */
const STEP_PAUSE = 110;

/** A page of a surah, as the book shows it. */
interface Spot {
  page: number;
  surah: number;
}
/** A page drawn, at its place in the book's run of turns. */
type Slot = Spot & { index: number };
/** The page shown and the ones drawn either side of it, ready to turn to. */
interface Book {
  at: number;
  cur: Slot;
  prev: Slot | null;
  next: Slot | null;
}

/** The book at a page: the page before and after it in its surah drawn either side. */
function around(index: number, spot: Spot): Book {
  const { first, last } = surahPages(spot.surah);
  return {
    at: index,
    cur: { ...spot, index },
    prev: spot.page > first ? { page: spot.page - 1, surah: spot.surah, index: index - 1 } : null,
    next: spot.page < last ? { page: spot.page + 1, surah: spot.surah, index: index + 1 } : null,
  };
}

const sameSpot = (a: Spot | null, b: Spot | null) => a != null && b != null && a.page === b.page && a.surah === b.surah;

/** What each surah's page last showed in gold, for this run of the app: what is new since is written in when it is shown again. */
const shownBefore = new Map<string, ReadonlySet<AyahKey>>();

/** E2E builds trace the gold written, the pages turned and how long each took (the flow's screenshots); every other build drops this. */
function trace(what: string): void {
  if (process.env.EXPO_PUBLIC_E2E === '1') console.log(`[e2e] hero ${what}`);
}

const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** A timing on the UI thread; true once it got there, false when something took over. */
function animate(value: SharedValue<number>, to: number, config: WithTimingConfig): Promise<boolean> {
  return new Promise((resolve) => {
    value.value = withTiming(to, config, (finished) => {
      runOnJS(resolve)(finished === true);
    });
  });
}

/** How much, in words: ayahs under a page's worth, else pages to a tenth (MEM-2). */
const amountOf = (d: MemorizingDay): string =>
  d.share < 1 ? amountWords({ kind: 'ayahs', n: d.ayahs.length }) : amountWords({ kind: 'pages', n: shareTenths(d.share) });

export interface SurahHeroProps {
  items: readonly { day: string; pages: readonly number[]; verses?: readonly number[] | null }[];
  sessions?: readonly { day: string }[];
  today: string;
  /** The pages memorized (a part of a page by its share) and their share of the Qur'an, for the foot. */
  pages: number;
  share: string | null;
  onEditMemorized?: () => void;
  onOpenDay?: (day: string) => void;
}

export function SurahHero({ items, sessions, today, pages: inAll, share, onEditMemorized, onOpenDay }: SurahHeroProps) {
  const { palette, isDark } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const focused = useIsFocused();
  const reduce = useReduceMotion();
  const haptics = useHaptics();
  const { user, pages } = useApp();
  const sets = useSurahSets();
  const { width: window, height: screen } = useWindowDimensions();
  const [measured, setMeasured] = useState<number | null>(null);
  const avail = measured ?? window - 2 * layoutV2.gutter;

  const memorized = useMemo(() => new Set(memorizedAyahs(pages)), [pages]);
  // The surah he is memorizing; with none chosen, the one he just finished, closed into its card (SEAL-3).
  const finishedOne = useMemo(() => lastFinished(items, memorized), [items, memorized]);
  const surah = sets.on ? (sets.active ?? finishedOne) : null;
  const key = `${user?.id ?? ''}:${surah ?? 0}`;
  const mine = useMemo((): ReadonlySet<AyahKey> => (surah ? new Set([...memorized].filter((k) => suraOf(k) === surah)) : new Set()), [memorized, surah]);
  const days = useMemo(() => memorizingDays(items, today, sessions), [items, today, sessions]);

  // Where the page lands with no day picked: the last page of the latest day's portion of the surah, that portion lit (Majd, Dec 7
  // 2026: "the default ... should be that it lands on where the user ended at with that portion highlighted"); with none, the page
  // holding the next ayah.
  const homeDay = surah ? defaultDay(days, surah) : null;
  const home = useMemo((): Spot | null => {
    if (!surah) return null;
    const end = homeDay ? portionEnd(days.get(homeDay)?.ayahs ?? [], surah) : null;
    return end ? { page: end.page, surah: end.surah } : { page: openingPage(surah, mine), surah };
  }, [surah, homeDay, days, mine]);

  // What the page shows: the gold, the pages drawn, the surah closed. Something written in since it was last shown starts from its
  // first page.
  const initial = (k: string) => {
    const shown = shownBefore.get(k) ?? mine;
    const pending = surah && shownBefore.has(k) ? gildPlan(new Set([...shown].filter((a) => mine.has(a))), mine, surah).steps[0] : undefined;
    const spot = surah ? (pending ? { page: pending.page, surah } : home) : null;
    return { key: k, shown, closed: false, book: around(0, spot ?? { page: 1, surah: 1 }) };
  };
  const [state, setState] = useState(() => initial(key));
  const [fresh, setFresh] = useState<readonly AyahKey[]>([]);
  const [busy, setBusy] = useState(false);
  // The day picked (null: where he ended), and the week shown (null: the picked day's).
  const [pick, setPick] = useState<string | null>(null);
  const [backChosen, setBack] = useState<number | null>(null);

  const gild = useSharedValue(0);
  // The page whose portion is lighting up (none: -1, every page lit) and how far along: on the UI thread, so a page lit and the next
  // to light change in the same frame, with nothing rendered.
  const light = useSharedValue(0);
  const lightPage = useSharedValue(-1);
  const position = useSharedValue(state.book.at);
  const swipeFrom = useSharedValue(0);
  const lo = useSharedValue(0);
  const hi = useSharedValue(0);
  const locked = useSharedValue(0);
  const travel = useSharedValue(window);
  const closing = useSharedValue(0);
  const cardIn = useSharedValue(1);

  const live = useRef(true);
  const run = useRef(0);
  const writing = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;
  const mineRef = useRef(mine);
  mineRef.current = mine;
  const homeRef = useRef(home);
  homeRef.current = home;
  /**
   * Where the page last landed by itself (where he ended), and whether it has moved before his eyes since it opened: he turned it or
   * picked a day, or gold was written in.
   */
  const landed = useRef<Spot | null>(null);
  const touched = useRef(false);
  useEffect(
    () => () => {
      live.current = false;
    },
    [],
  );

  // Another surah chosen: its page, as it is, with nothing to write in.
  if (state.key !== key) {
    const next = initial(key);
    setState(next);
    stateRef.current = next;
    setPick(null);
    setBack(null);
    lightPage.value = -1;
  }
  useLayoutEffect(() => {
    position.value = stateRef.current.book.at;
    closing.value = 0;
    cardIn.value = 1;
  }, [key, position, closing, cardIn]);

  const book = state.book;
  useLayoutEffect(() => {
    lo.value = book.prev ? book.at - 1 : book.at;
    hi.value = book.next ? book.at + 1 : book.at;
    travel.value = window;
  }, [book, window, lo, hi, travel]);
  useEffect(() => {
    if (surah) shownBefore.set(key, state.shown);
  }, [key, surah, state.shown]);

  const setBook = useCallback((next: Book) => {
    stateRef.current = { ...stateRef.current, book: next };
    setState((s) => ({ ...s, book: next }));
  }, []);
  /** The page at `index` (shown, or one either side) becomes the one shown. */
  const commit = useCallback(
    (index: number) => {
      const b = stateRef.current.book;
      const spot = index === b.at ? null : index === b.at - 1 ? b.prev : index === b.at + 1 ? b.next : null;
      if (spot) setBook(around(index, spot));
    },
    [setBook],
  );

  /** Anything playing stops where it is: what was being written is all in, and the portion being lit is lit. */
  const interrupt = useCallback(() => {
    run.current += 1;
    lightPage.value = -1;
    if (writing.current) {
      const shown = mineRef.current;
      stateRef.current = { ...stateRef.current, shown };
      setState((s) => ({ ...s, shown }));
      setFresh([]);
    }
  }, [lightPage]);

  /** The page turns to another: off onto the pile to the right for a later one, back from it for an earlier. True once it has. */
  const turnTo = useCallback(
    async (spot: Spot, of: number): Promise<boolean> => {
      const b = stateRef.current.book;
      if (sameSpot(b.cur, spot)) return true;
      // The same page in another surah (a page two share), or Reduce Motion: there at once.
      if (b.cur.page === spot.page || reduce) {
        setBook(around(b.at, spot));
        await frame();
        return of === run.current;
      }
      const dir = spot.page > b.cur.page ? 1 : -1;
      const side = dir > 0 ? b.next : b.prev;
      if (!sameSpot(side, spot)) {
        // Further than the page beside: it is drawn there first, out of sight, its image in if it comes quickly.
        setBook({ ...b, [dir > 0 ? 'next' : 'prev']: { ...spot, index: b.at + dir } });
        await Promise.race([cachePage(spot.page), pause(PRELOAD_WAIT)]);
        await frame();
        await frame();
        if (of !== run.current) return false;
      }
      const began = Date.now();
      if (!(await animate(position, b.at + dir, { duration: TURN_MS, easing: TURN_EASE }))) return false;
      commit(b.at + dir);
      trace(`turned ${spot.page} in ${Date.now() - began} ms`);
      await frame();
      return of === run.current;
    },
    [reduce, setBook, commit, position],
  );

  /** What was marked since, written in: a page at a time, the surah closed when it is whole, else the page where he ended. */
  const play = useCallback(
    async (plan: GildPlan, s: number, of: number) => {
      writing.current = true;
      touched.current = true;
      setBusy(true);
      const cur = new Set(stateRef.current.shown);
      try {
        for (const step of plan.steps) {
          if (!live.current || of !== run.current) return;
          if (!(await turnTo({ page: step.page, surah: s }, of))) return;
          gild.value = 0;
          setFresh(step.ayahs);
          await frame();
          await frame();
          const units = step.ayahs.reduce((n, k) => n + ayahRects(step.page, suraOf(k), ayahOf(k)).reduce((m, r) => m + Math.max(1, r.x1 - r.x0), 0), 0);
          trace(`write ${step.ayahs.length} on ${step.page}`);
          await animate(gild, units, { duration: sweepMs(units), easing: Easing.inOut(Easing.quad) });
          if (!live.current || of !== run.current) return;
          for (const k of step.ayahs) cur.add(k);
          const shown = new Set(cur);
          stateRef.current = { ...stateRef.current, shown };
          setState((st) => ({ ...st, shown }));
          setFresh([]);
          if (pageWhole(step.page, s, cur)) haptics.light();
          await pause(180);
        }
        if (plan.finished) {
          trace('finished');
          locked.value = 1;
          haptics.success();
          await pause(250);
          await animate(closing, 1, { duration: 600, easing: Easing.bezier(0.5, 0, 0.3, 1) });
          if (!live.current) return;
          cardIn.value = 0;
          setState((st) => ({ ...st, closed: true }));
          await frame();
          await animate(cardIn, 1, { duration: 520, easing: Easing.out(Easing.back(1.4)) });
          return;
        }
        const end = homeRef.current;
        if (end && of === run.current) {
          landed.current = end;
          await pause(200);
          await turnTo(end, of);
        }
      } finally {
        writing.current = false;
        locked.value = 0;
        if (live.current) {
          setBusy(false);
          setFresh([]);
        }
        trace('settled');
      }
    },
    [turnTo, gild, haptics, closing, cardIn, locked],
  );

  // Back on the page with something new: write it in, with the page where he ended picked. Something taken away goes at once.
  useEffect(() => {
    if (!surah || !focused || busy) return;
    const shown = state.shown;
    const added = [...mine].some((k) => !shown.has(k));
    const removed = [...shown].some((k) => !mine.has(k));
    if (!added) {
      if (removed) setState((st) => ({ ...st, shown: mine, closed: false }));
      return;
    }
    const before = new Set([...shown].filter((k) => mine.has(k)));
    setPick(null);
    setBack(null);
    interrupt();
    if (reduce) {
      landed.current = home;
      setState((st) => ({ ...st, shown: mine, book: home ? around(st.book.at, home) : st.book }));
      return;
    }
    void play(gildPlan(before, mine, surah), surah, run.current);
  }, [surah, focused, busy, mine, state.shown, reduce, play, interrupt, home]);

  // Where he ended moved with nothing picked (his days came in after the page was first drawn, or marks came from elsewhere): the
  // page goes there, at once before he has touched it, else turning.
  useEffect(() => {
    if (!surah || !home || pick != null || busy || writing.current || stateRef.current.closed) return;
    if (landed.current == null && sameSpot(stateRef.current.book.cur, home)) landed.current = home;
    if (sameSpot(landed.current, home)) return;
    landed.current = home;
    if (sameSpot(stateRef.current.book.cur, home)) return;
    if (!touched.current) setBook(around(stateRef.current.book.at, home));
    else void turnTo(home, run.current);
  }, [surah, home, pick, busy, turnTo, setBook]);

  /** He turned the page or picked a day: anything playing stops. */
  const grab = useCallback(() => {
    touched.current = true;
    interrupt();
  }, [interrupt]);

  /**
   * A day picked: the page turns to where its memorizing began, and its portion lights up page by page, ending on the last ayah he
   * stopped at. A day with nothing says so, and the page is where he ended, that portion lit (Majd: "the default (if someone does
   * something weird ig) should be that it lands on where the user ended"): it turns only if it had gone elsewhere.
   */
  const playDay = useCallback(
    async (day: string) => {
      grab();
      const of = run.current;
      setPick(day);
      const d = days.get(day);
      if (!surah) return;
      if (!d || d.ayahs.length === 0) {
        const end = homeRef.current;
        if (end && !stateRef.current.closed) await turnTo(end, of);
        return;
      }
      const steps = portionSteps(d.ayahs, surah);
      for (const s of steps) void cachePage(s.page);
      if (stateRef.current.closed) setState((st) => ({ ...st, closed: false }));
      trace(`day ${day}: ${steps.map((s) => s.page).join(' ')}`);
      if (reduce) {
        await turnTo(steps[steps.length - 1], of);
        return;
      }
      // The new portion drawn before anything turns.
      await frame();
      await frame();
      try {
        for (let i = 0; i < steps.length; i++) {
          const step = steps[i];
          if (of !== run.current) return;
          // The page to light, unlit, while it is still out of sight (under the page shown, or off to the side); the one lit before
          // stays lit.
          light.value = 0;
          lightPage.value = step.page;
          if (!(await turnTo(step, of))) return;
          const units = portionUnits(step);
          await animate(light, units, { duration: lightMs(units, steps.length), easing: Easing.inOut(Easing.quad) });
          if (!live.current || of !== run.current) return;
          if (i < steps.length - 1) await pause(STEP_PAUSE);
        }
        trace(`day ${day} lit`);
      } finally {
        if (of === run.current) lightPage.value = -1;
      }
    },
    [grab, days, surah, reduce, turnTo, light, lightPage],
  );

  // The page's swipe, as a mushaf's: to the right for the next page (the one shown goes onto the pile), to the left for the one
  // before (it comes back off the pile); 1:1 with the finger, a rubber band at the surah's ends, a fling goes on.
  const pager = usePagerGesture();
  const pan = useMemo(() => {
    const g = Gesture.Pan()
      .activeOffsetX([-12, 12])
      .failOffsetY([-10, 10])
      .onStart(() => {
        if (locked.value) return;
        cancelAnimation(position);
        swipeFrom.value = position.value;
        runOnJS(grab)();
      })
      .onUpdate((e) => {
        if (locked.value) return;
        position.value = pagerAt(swipeFrom.value + e.translationX / travel.value, lo.value, hi.value);
      })
      .onEnd((e) => {
        if (locked.value) return;
        const velocity = e.velocityX / travel.value;
        // Where the finger let go: on a busy frame Android hands the last moves over with the release.
        const released = pagerAt(swipeFrom.value + e.translationX / travel.value, lo.value, hi.value);
        // Past a quarter of the screen it goes on to the page that way; a flick does too.
        const moved = released - swipeFrom.value;
        const nudged = Math.abs(moved) > TURN_AT ? released + Math.sign(moved) * 0.5 : released;
        const target = snapPage(swipeFrom.value, nudged, velocity, FLICK / travel.value, lo.value, hi.value);
        position.value = withSpring(target, { ...SPRING, velocity }, (finished) => {
          if (finished) runOnJS(commit)(target);
        });
      })
      .withTestId('hero-page-swipe');
    // The tab pager has the rest of the screen, and waits for this one on the page (TAB-2).
    return pager ? g.blocksExternalGesture(pager) : g;
  }, [pager, grab, commit, position, swipeFrom, lo, hi, locked, travel]);

  const bookStyle = useAnimatedStyle(() => ({ opacity: 1 - closing.value, transform: [{ scale: 1 - 0.45 * closing.value }] }));
  const cardStyle = useAnimatedStyle(() => ({ opacity: cardIn.value, transform: [{ scale: 0.85 + 0.15 * cardIn.value }] }));

  // Sizes: the page as tall as the screen allows with Continue, the week and its day's card in view (about 590 pt of the screen is
  // the rest: the bars, the section's title, the name, Continue, the week; Majd's Pro Max leaves the page 366 pt), and the edges'
  // room either side. An SE scrolls to the week.
  const most = Math.max(220, Math.min(440, Math.round(screen - 590)));
  const size = pageSize(pageHeightFor(avail, most));
  const pageX = Math.round((avail - size.width) / 2);

  const whole = surah != null && state.shown.size >= ayahCount(surah) && ayahCount(surah) > 0;
  // A surah memorized whole is its gold card, until a day is picked to see.
  const showCard = surah != null && (state.closed || (whole && !busy)) && pick == null;
  const cur = book.cur;
  const curBounds = surahPages(cur.surah);
  // The gold: the surah's as last shown, and every other surah's as it is (a day's portion in another surah).
  const gold = useMemo(() => (surah ? new Set([...memorized].filter((k) => suraOf(k) !== surah).concat([...state.shown])) : memorized), [memorized, surah, state.shown]);
  const gilt = useMemo(() => giltPages(cur.surah, gold), [cur.surah, gold]);
  const progress = surah ? pagesProgress(surahMemorizedPages(surah, state.shown), surahLength(surah)) : null;
  const next = surah ? nextAyah(surah, memorized) : null;

  // The days: the one picked (none: where he ended, else today), its week unless another is chosen, back to the first.
  const stripDay = pick ?? homeDay ?? today;
  const first = firstDayOf(days);
  const mostBack = first ? weeksBack(first, today) : 0;
  const back = Math.min(mostBack, backChosen ?? weeksBack(stripDay, today));
  const glowDay = pick != null && (days.get(pick)?.ayahs.length ?? 0) > 0 ? pick : homeDay;
  const glow = useMemo(() => {
    const d = glowDay ? days.get(glowDay) : undefined;
    return d && d.ayahs.length > 0 ? new Set(d.ayahs) : null;
  }, [glowDay, days]);
  const week = weekBack(today, back);
  const marked = week.filter((d) => (days.get(d)?.ayahs.length ?? 0) > 0);
  const weekSurahs = [...new Set(marked.flatMap((d) => days.get(d)!.ayahs.map(suraOf)))].sort((a, b) => a - b);
  const count =
    marked.length === 0
      ? [back === 0 ? t('activity.memorizing.weeks.nothingYet') : t('activity.memorizing.weeks.nothingWeek')]
      : ladder(
          [surahsWords(weekSurahs), t('activity.memorizing.weeks.days', { count: marked.length, n: formatNumber(marked.length) })].join(between()),
          t('activity.memorizing.weeks.days', { count: marked.length, n: formatNumber(marked.length) }),
        );
  const look = (day: string): DayLook => {
    const d = days.get(day);
    const amount = d && d.ayahs.length > 0 ? amountOf(d) : null;
    return {
      gold: amount != null,
      worked: amount == null && d?.worked === true,
      ring: amount == null && day === today ? 0 : null,
      label: amount
        ? t('activity.memorizing.dayMarkedHow', { day: formatDayLong(day), amount })
        : d?.worked
          ? t('activity.memorizing.dayWorked', { day: formatDayLong(day) })
          : t('activity.memorizing.dayEmpty', { day: formatDayLong(day) }),
    };
  };
  const landWeek = (b: number) => {
    setBack(b);
    // The latest day with something memorized in that week, else the same weekday (Activity's).
    const inWeek = weekBack(today, b).filter((d) => d <= today && (days.get(d)?.ayahs.length ?? 0) > 0);
    void playDay(inWeek[inWeek.length - 1] ?? landedDay(stripDay, today, b));
  };

  const onContinue = () => {
    if (surah && next != null) navigation.navigate('QuranReader', { pageNumber: pageOfAyah(next), memorizing: true });
    else navigation.navigate('SurahSets', { choose: true });
  };
  const continueLabel = !surah ? t('home.memorizing.chooseSurah') : whole ? t('surahSets.main.nextSurah') : t('surahSets.continueShort');
  const pageAyahs = surahAyahsOnPage(cur.page, cur.surah);

  return (
    <View onLayout={(e) => setMeasured(e.nativeEvent.layout.width)} testID="surah-hero">
      {/* The surah: its name opens Your surahs (where Switch is), how far along under it. */}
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
        ) : surah ? (
          <Animated.View style={[StyleSheet.absoluteFill, bookStyle]}>
            <PageEdges gilt={gilt} at={cur.page - curBounds.first} x={pageX} y={4} width={size.width} height={size.height} />
            <GestureDetector gesture={pan}>
              <View
                style={[styles.pages, { start: pageX, width: size.width, height: size.height }]}
                accessible
                accessibilityRole="adjustable"
                accessibilityLabel={t('activity.memorizing.hero.pageA11y', {
                  surah: surahName(cur.surah),
                  n: formatNumber(cur.page - curBounds.first + 1),
                  of: formatNumber(curBounds.last - curBounds.first + 1),
                  done: formatNumber(pageAyahs.filter((k) => gold.has(k)).length),
                  count: pageAyahs.length,
                  total: formatNumber(pageAyahs.length),
                })}
                accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
                onAccessibilityAction={(e) => {
                  const side = e.nativeEvent.actionName === 'increment' ? book.next : book.prev;
                  if (!side) return;
                  grab();
                  void turnTo(side, run.current);
                }}
                testID="hero-page-turner"
              >
                {/* Later pages under earlier ones: the one after lies under the one shown, the one before is off on the pile. */}
                {[book.next, book.cur, book.prev].map((slot) =>
                  slot ? (
                    <PageSlot key={`p${slot.index}`} index={slot.index} at={book.at} position={position} travel={travel} testID={slot.index === book.at ? 'hero-page-shown' : `hero-page-${slot.page}`}>
                      <HeroPage
                        page={slot.page}
                        surah={slot.surah}
                        width={size.width}
                        height={size.height}
                        gold={gold}
                        fresh={slot.index === book.at ? fresh : []}
                        gild={gild}
                        glow={glow}
                        light={light}
                        lightPage={lightPage}
                        cursor={busy || slot.surah !== surah ? null : next}
                      />
                    </PageSlot>
                  ) : null,
                )}
              </View>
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

      {/* Activity's week, the width of the screen as there: tap a day to see what was memorized on it. */}
      <View style={styles.week} testID="hero-week">
        <WeekDays
          today={today}
          day={stripDay}
          back={back}
          most={mostBack}
          onBack={landWeek}
          onToday={() => {
            setBack(0);
            void playDay(today);
          }}
          onPick={(day) => void playDay(day)}
          count={count}
          look={look}
          todayWord
          card={({ column, away }) => <HeroDayCard day={stripDay} today={today} d={days.get(stripDay)} column={column} away={away} onOpenDay={onOpenDay} />}
        />
      </View>

      {/* The foot every version shares: the pages memorized and their share, the seals (Your seals) and ✎. */}
      <MemorizationFoot pages={inAll} share={share} onEditMemorized={onEditMemorized} />
    </View>
  );
}

/** A page drawn in the book: still while it is the one shown or a later one, off to the right as far as the book has gone past it. */
function PageSlot({
  index,
  at,
  position,
  travel,
  testID,
  children,
}: {
  index: number;
  at: number;
  position: SharedValue<number>;
  travel: SharedValue<number>;
  testID: string;
  children: React.ReactNode;
}) {
  const { palette } = useTheme();
  const style = useAnimatedStyle(() => {
    const gone = Math.min(1, Math.max(0, position.value - index));
    return {
      opacity: gone >= 0.999 ? 0 : 1,
      transform: [{ translateX: gone * travel.value }, { rotate: `${gone * LEAN}deg` }],
      // A shadow on the page while it moves over the one under it (iOS; Android's elevation would redraw the page each frame).
      ...(Platform.OS === 'ios' ? { shadowOpacity: gone > 0 && gone < 1 ? 0.22 : 0 } : null),
    };
  }, [index]);
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.slot, { zIndex: 10 - (index - at), backgroundColor: palette.fill, shadowColor: palette.shadow }, style]}
      pointerEvents={index === at ? 'auto' : 'none'}
      testID={testID}
    >
      {children}
    </Animated.View>
  );
}

/** The picked day's card, under the week: the day, what was memorized and where; the whole of it opens the day. */
function HeroDayCard({
  day,
  today,
  d,
  column,
  away,
  onOpenDay,
}: {
  day: string;
  today: string;
  d: MemorizingDay | undefined;
  column: number;
  away: SharedValue<number>;
  onOpenDay?: (day: string) => void;
}) {
  const { palette } = useTheme();
  const amount = d && d.ayahs.length > 0 ? amountOf(d) : null;
  const said = amount ? (day === today ? t('activity.memorizing.soFar', { amount }) : amount) : null;
  const where = d && amount ? describeAyahs(d.ayahs, { max: 2 }) : null;
  const detail = said ? ladder([said, where].filter(Boolean).join(between()), said) : [d?.worked ? t('activity.memorizing.workedOn') : t('activity.memorizing.weeks.nothingDay')];
  const opens = onOpenDay != null && d != null && (d.ayahs.length > 0 || d.worked);
  return (
    <DayCardFrame column={column} away={away} onPress={() => onOpenDay?.(day)} label={`${formatDayLong(day)}. ${detail[0]}`} disabled={!opens}>
      <View style={styles.dayRow}>
        <FittingLine lines={day === today ? [t('common.today')] : dateNames(day)} color={palette.text} style={styles.date} containerStyle={styles.grow} testID="hero-day-date" />
        {opens ? <Ionicons name={forwardIcon()} size={18} color={palette.secondary} /> : null}
      </View>
      <View style={styles.dayRow}>
        {amount ? <View style={[styles.goldDot, { backgroundColor: SEAL_GOLD.mid }]} /> : null}
        <FittingLine lines={detail} color={palette.secondary} style={typeV2.body} containerStyle={styles.grow} testID="hero-day-detail" />
      </View>
    </DayCardFrame>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  center: { textAlign: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  book: { marginTop: 14 },
  pages: { position: 'absolute', top: 4 },
  slot: { borderRadius: 6, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
  cardWrap: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', opacity: 0.12 },
  empty: { position: 'absolute', top: 4, borderRadius: 6, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  continue: { marginTop: 16, minHeight: 48, borderRadius: 24, paddingHorizontal: 20, paddingVertical: 10, justifyContent: 'center', alignItems: 'center' },
  week: { marginTop: 6, marginHorizontal: -layoutV2.gutter },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 22 },
  date: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  goldDot: { width: 7, height: 7, borderRadius: 3.5 },
});
