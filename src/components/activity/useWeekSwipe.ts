// The week's swipe (BEHAVIOUR.md ACT-46): the weeks stand side by side and move 1:1 with the finger on the UI thread, one week a
// swipe, the rubber band at either end, as the tabs do (navigation/PagerTabs, whose rules these are). Nothing renders in React
// while they move: the week shown changes once they are still, so a frame is never held back for a render (Android).
//
// Positions are in weeks: 0 is this week, -1 last week. The pages drawn are the one shown, the two before it and the one after,
// so a second swipe that takes over the first still has its page.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { I18nManager } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import { cancelAnimation, runOnJS, useDerivedValue, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { FLING_VELOCITY, pagerAt, snapPage, usePagerGesture } from '../../navigation/PagerTabs';

// Right to left, earlier weeks are to the right: the finger's travel and the row's shift are multiplied by this (PagerTabs).
const DIR = I18nManager.isRTL ? -1 : 1;
const SPRING = { damping: 32, stiffness: 320, mass: 1, overshootClamping: true } as const;
/** How long the card takes to come back with the day landed on. */
const SETTLE_MS = 160;

/** Weeks drawn before the one shown, so one more swipe is ready while the first still settles. */
export const WEEKS_AHEAD = 2;

/** The weeks drawn around the one shown, as weeks back from this one, the earliest first. */
export function weeksDrawn(back: number, most: number): number[] {
  const out: number[] = [];
  for (let b = Math.min(most, back + WEEKS_AHEAD); b >= Math.max(0, back - 1); b--) out.push(b);
  return out;
}

/** A week's place in the row: this week 0, last week -1 (and never -0). */
const placeOf = (back: number) => 0 - back;

export function useWeekSwipe({ back, most, width, onLand }: { back: number; most: number; width: number; onLand: (back: number) => void }) {
  const place = placeOf(back);
  const position = useSharedValue(place);
  const start = useSharedValue(place);
  const target = useSharedValue(place);
  /** The week React has drawn the card for. */
  const shown = useSharedValue(place);
  /** 0 as a week lands, 1 once its card is back. */
  const settled = useSharedValue(1);
  const lo = useSharedValue(placeOf(Math.min(most, back + WEEKS_AHEAD)));
  const pageWidth = useSharedValue(width);

  useEffect(() => {
    lo.value = placeOf(Math.min(most, back + WEEKS_AHEAD));
    pageWidth.value = width;
  }, [back, most, width, lo, pageWidth]);

  // Another week from outside the swipe (Today): its page slides in from where the finger would have brought it, one page away
  // however far it is. A swipe that landed is there already.
  const drawn = useRef(back);
  useLayoutEffect(() => {
    if (drawn.current !== back) {
      drawn.current = back;
      settled.value = 0;
      settled.value = withTiming(1, { duration: SETTLE_MS });
    }
    shown.value = place;
    if (target.value === place) return;
    target.value = place;
    cancelAnimation(position);
    if (Math.abs(position.value - place) > 1) position.value = place + Math.sign(position.value - place);
    position.value = withSpring(place, SPRING);
  }, [back, place, position, shown, target, settled]);

  const latest = useRef({ back, onLand });
  latest.current = { back, onLand };
  const land = useCallback((page: number) => {
    console.log(`[e2e] week-swipe land ${page} from back ${latest.current.back}`);
    if (page !== placeOf(latest.current.back)) latest.current.onLand(0 - page);
  }, []);

  const say = useCallback((what: string) => console.log(`[e2e] week-swipe ${what}`), []);
  useEffect(() => say(`drawn back ${back} most ${most} width ${width}`), [say, back, most, width]);
  const pager = usePagerGesture();
  useEffect(() => say(`pager ${pager ? 'yes' : 'none'} tag ${(pager as unknown as { handlerTag?: number } | null)?.handlerTag}`), [say, pager]);
  const pan = useMemo(() => {
    const g = Gesture.Pan()
      .activeOffsetX([-12, 12])
      .failOffsetY([-10, 10])
      .onBegin((e) => {
        runOnJS(say)(`begin x ${Math.round(e.x)} y ${Math.round(e.y)}`);
      })
      .onStart(() => {
        cancelAnimation(position);
        start.value = position.value;
        runOnJS(say)(`start position ${position.value} lo ${lo.value} width ${pageWidth.value}`);
      })
      .onFinalize((e, ok) => {
        runOnJS(say)(`finalize ok ${ok} state ${e.state} tx ${Math.round(e.translationX)} ty ${Math.round(e.translationY)}`);
      })
      .onUpdate((e) => {
        position.value = pagerAt(start.value - (DIR * e.translationX) / pageWidth.value, lo.value, 0);
      })
      .onEnd((e) => {
        const velocity = (-DIR * e.velocityX) / pageWidth.value;
        // Where the finger let go: on a busy frame Android hands the last moves over with the release.
        const released = pagerAt(start.value - (DIR * e.translationX) / pageWidth.value, lo.value, 0);
        const page = snapPage(start.value, released, velocity, FLING_VELOCITY / pageWidth.value, lo.value, 0);
        target.value = page;
        runOnJS(say)(`end tx ${Math.round(e.translationX)} vx ${Math.round(e.velocityX)} released ${released} page ${page}`);
        position.value = withSpring(page, { ...SPRING, velocity }, (finished) => {
          runOnJS(say)(`settled ${finished} page ${page} position ${position.value}`);
          if (finished) runOnJS(land)(page);
        });
      })
      .withTestId('week-swipe');
    // The tab pager has the rest of the page, and waits for this one on the days (TAB-2).
    return pager ? g.blocksExternalGesture(pager) : g;
  }, [pager, land, position, start, target, lo, pageWidth]);

  /** How far the days are from the week the card is drawn for, 0 to 1: the card lets go of its day with it. */
  const away = useDerivedValue(() => Math.min(1, Math.max(Math.abs(position.value - shown.value), 1 - settled.value)));
  return { pan, position, away, dir: DIR };
}
