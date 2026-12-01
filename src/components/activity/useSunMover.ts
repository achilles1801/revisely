// What is lit on the sun and how it turns (ACT-54, ACT-56). What a finger lights is a shared value, found and changed on the UI thread;
// React hears of it once it rests (the words), so nothing renders while a finger moves. What is lit stays lit when the finger lifts.
// A sideways drag anywhere turns the sun under its mark; a tap brings what is under it to the mark.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { cancelAnimation, Easing, runOnJS, useAnimatedReaction, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useHaptics } from '../../design/haptics';
import { cutStretches, type CutLayout, type SunAnchor } from '../../lib/sunCut';
import {
  atMark,
  BRING_MS,
  DRAG_FROM,
  FLICK_MS,
  flickUnits,
  HOME_MS,
  middles,
  SETTLE_MS,
  shortest,
  stepped,
  TICK_MS,
  TURN_PT,
  turnedTo,
} from '../../lib/sunMove';
import { stretchAt, sunTouch, type SunFrame } from '../../lib/sunView';
import { MIDDLE, NONE, REST_MS } from './sunParts';

/** A finger resting on the sun this long lights what is at the mark, without moving anything. */
export const PRESS_MS = 350;

/** What the words are about: a unit at the cut it was lit at, the middle, or nothing (the sentence). */
export type SunTold = SunAnchor | 'middle' | null;

export interface SunMover {
  /** A unit's place in the order and one more, MIDDLE or NONE. */
  lit: SharedValue<number>;
  /** How far the sun is turned, in turns. */
  turned: SharedValue<number>;
  /** The sun is turning: its views are textures on Android meanwhile. */
  moving: SharedValue<number>;
  told: SunTold;
  /** VoiceOver's way to a unit. */
  go: (index: number) => void;
  /** Nothing lit, and the sun turned home. */
  rest: () => void;
  onSun: ReturnType<typeof Gesture.Exclusive>;
  /** A sideways drag anywhere on the page but in `kept` (its controls). */
  onPage: ReturnType<typeof Gesture.Pan>;
  kept: SharedValue<{ from: number; to: number }[]>;
}

export function useSunMover({
  layout,
  frame,
  start,
  shown,
  hasMiddle,
  still,
  onMove,
  testID,
}: {
  layout: CutLayout;
  frame: SunFrame;
  /** Where the first step from nothing lit goes. */
  start: number;
  /** What was lit before this cut, as this cut has it (lib/sunCut unitAt); null for nothing. */
  shown: (told: SunTold) => number | null;
  hasMiddle: boolean;
  /** Reduce Motion: nothing turns and the light doesn't fade. */
  still: boolean;
  /** A finger has begun to move it. */
  onMove: () => void;
  testID: string;
}): SunMover {
  const { units, cut } = layout;
  const count = units.length;
  const { size, inner, mirrored } = frame;
  const turns = !still;
  const mids = useMemo(() => middles(units), [units]);
  const stretches = useMemo(() => cutStretches(layout), [layout]);
  const { ends, index } = stretches;

  const lit = useSharedValue(NONE);
  const turned = useSharedValue(0);
  const moving = useSharedValue(0);
  const kept = useSharedValue<{ from: number; to: number }[]>([]);
  /** A unit that isn't memorized, told by the words alone; 0 for none. */
  const named = useSharedValue(0);

  // ── On the JS side: the words once it rests, a tick a unit, and what the arrows step from ──
  const [told, setTold] = useState<SunTold>(null);
  const haptics = useHaptics();
  // `told` before the words say it: what is lit, at the cut it was lit at (so another cut and back lights the same unit).
  const js = useRef({
    now: NONE,
    unit: null as number | null,
    told: null as SunTold,
    ticked: 0,
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
  });
  const latest = useRef({ layout, start, shown, onMove, tick: haptics.selection });
  latest.current = { layout, start, shown, onMove, tick: haptics.selection };

  const tell = useCallback((wait: number) => {
    clearTimeout(js.current.timer);
    const say = () => setTold(js.current.told);
    if (wait === 0) say();
    else js.current.timer = setTimeout(say, wait);
  }, []);
  useEffect(() => () => clearTimeout(js.current.timer), []);
  /** The light has gone to `n`; `bare`: a unit that isn't memorized, so only the words say it. */
  const at = useCallback((n: number, bare: number | null) => {
    const { layout: here } = latest.current;
    const unit = n > 0 ? (here.units[n - 1]?.unit ?? null) : bare;
    js.current.now = n;
    js.current.unit = unit;
    js.current.told = n === MIDDLE ? 'middle' : unit == null ? null : { cut: here.cut, unit };
  }, []);
  const moved = useCallback(
    (n: number, bare: number | null) => {
      at(n, bare);
      const now = Date.now();
      if ((n !== NONE || bare != null) && now - js.current.ticked >= TICK_MS) {
        js.current.ticked = now;
        latest.current.tick();
      }
      tell(REST_MS);
    },
    [at, tell],
  );
  const began = useCallback(() => latest.current.onMove(), []);

  const { show, bring, home, bare } = useMemo(() => {
    const light = (n: number) => {
      'worklet';
      named.value = 0;
      if (n === lit.value) return false;
      lit.value = n;
      return true;
    };
    const stop = () => {
      'worklet';
      moving.value = 0;
    };
    const to = (turn: number, duration: number) => {
      'worklet';
      if (!turns) return;
      moving.value = 1;
      turned.value = withTiming(turned.value + shortest(turn - turned.value), { duration, easing: Easing.out(Easing.cubic) }, () => {
        'worklet';
        stop();
      });
    };
    return {
      show: (n: number) => {
        'worklet';
        if (light(n)) runOnJS(moved)(n, null);
      },
      /** A unit lit, and brought to the mark the short way round. */
      bring: (n: number) => {
        'worklet';
        light(n);
        if (n > 0) to(turnedTo(n - 1, mids), BRING_MS);
        runOnJS(moved)(n, null);
      },
      home: () => {
        'worklet';
        light(NONE);
        to(0, HOME_MS);
        runOnJS(moved)(NONE, null);
      },
      bare: (unit: number) => {
        'worklet';
        light(NONE);
        named.value = unit;
        runOnJS(moved)(NONE, unit);
      },
    };
  }, [lit, mids, moved, moving, named, turned, turns]);

  // ── From React: VoiceOver, back to rest, and another cut ──
  const go = useCallback(
    (i: number) => {
      latest.current.onMove();
      at(i + 1, null);
      bring(i + 1);
      tell(0);
    },
    [at, bring, tell],
  );
  const rest = useCallback(() => {
    at(NONE, null);
    home();
    tell(0);
  }, [at, home, tell]);

  // Another cut, or the account's pages changed: what is lit carries over.
  useEffect(() => {
    tell(0);
    const unit = latest.current.shown(js.current.told);
    const i = unit == null ? -1 : units.findIndex((u) => u.unit === unit);
    js.current.now = js.current.told === 'middle' ? MIDDLE : i + 1;
    js.current.unit = unit;
    lit.value = js.current.now;
    named.value = i < 0 && unit != null ? unit : 0;
    cancelAnimation(turned);
    moving.value = 0;
    turned.value = i >= 0 && turns ? turnedTo(i, mids) : 0;
    // A new layout is a new order: everything above reads it.
  }, [units, mids, turns, lit, named, turned, moving, tell]);

  // ── A finger ──
  const started = useSharedValue({ x: 0, y: 0, at: 0 });
  const ours = useSharedValue(false);

  // ── A sideways drag anywhere on the page ──
  const pos = useSharedValue(0);
  /** Off the middle of the unit it was taken hold of at, taken up over the first step (or as it comes to rest). */
  const off = useSharedValue(0);
  const runs = useSharedValue(false);
  const base = useSharedValue(0);
  /** Between two units' middles by the share of the step done, so a thin unit and a wide one take the same thumb. */
  const follow = useMemo(
    () => (p: number, by: number) => {
      'worklet';
      if (turns) turned.value = turnedTo(p, mids) + by;
      show(stepped(Math.round(p), 0, mids.length) + 1);
    },
    [mids, show, turned, turns],
  );
  useAnimatedReaction(
    () => ({ p: pos.value, by: off.value }),
    ({ p, by }) => {
      if (runs.value) follow(p, by);
    },
    [follow],
  );
  const onPage = useMemo(() => {
    const on = mirrored ? -1 : 1;
    return Gesture.Pan()
      .manualActivation(true)
      .onTouchesDown((e, state) => {
        const touch = e.changedTouches[0];
        // One finger, and not on a control.
        if (e.numberOfTouches > 1 || touch == null || kept.value.some((k) => touch.y >= k.from && touch.y <= k.to)) {
          state.fail();
          return;
        }
        started.value = { x: touch.x, y: touch.y, at: Date.now() };
        ours.value = false;
      })
      .onTouchesMove((e, state) => {
        const touch = e.changedTouches[0];
        if (touch == null || ours.value) return;
        const dx = Math.abs(touch.x - started.value.x);
        const dy = Math.abs(touch.y - started.value.y);
        if (dy > 10 && dy > dx) {
          state.fail();
          return;
        }
        if (dx < DRAG_FROM || count === 0) return;
        ours.value = true;
        state.activate();
        started.value = { x: touch.x, y: touch.y, at: Date.now() };
        runs.value = false;
        cancelAnimation(pos);
        cancelAnimation(turned);
        // Off the mark by what it is off now, taken up over the first unit.
        const i = !turns && lit.value > 0 ? lit.value - 1 : turns ? atMark(turned.value, mids) : start;
        base.value = i;
        off.value = turns ? shortest(turned.value - turnedTo(i, mids)) : 0;
        moving.value = 1;
        runOnJS(began)();
        show(i + 1);
      })
      .onUpdate((e) => {
        if (!ours.value || mids.length < 2) return;
        // `e.x` is where the finger is; from where it took hold.
        const p = base.value + (on * (e.x - started.value.x)) / TURN_PT[cut];
        follow(p, off.value * Math.max(0, 1 - Math.abs(p - base.value)));
      })
      .onEnd((e) => {
        if (!ours.value) return;
        const p = base.value + (mids.length < 2 ? 0 : (on * (e.x - started.value.x)) / TURN_PT[cut]);
        const more = mids.length < 2 ? 0 : flickUnits(on * e.velocityX, cut);
        const timing = { duration: more === 0 ? SETTLE_MS : FLICK_MS, easing: Easing.out(Easing.cubic) };
        const last = Math.round(p) + more;
        pos.value = p;
        off.value *= Math.max(0, 1 - Math.abs(p - base.value));
        runs.value = true;
        off.value = withTiming(0, timing);
        pos.value = withTiming(last, timing, (done) => {
          'worklet';
          if (!done) return;
          // The last frame itself: this is told before the reaction sees it, and on a slow phone that frame is a wide one.
          follow(last, 0);
          runs.value = false;
          moving.value = 0;
        });
      })
      .withTestId(`${testID}-page`);
  }, [base, began, count, cut, follow, kept, lit, mids, mirrored, moving, off, ours, pos, runs, show, start, started, testID, turned, turns]);

  // ── On the sun ──
  const onSun = useMemo(() => {
    const { units: names } = stretches;
    /** A tap: what is at that angle, at any distance; the middle; what is lit already goes out. */
    const tap = (x: number, y: number) => {
      'worklet';
      const { turn, radius } = sunTouch({ size, mirrored }, x, y);
      if (radius < inner - 4) {
        if (lit.value !== NONE || named.value > 0 || !hasMiddle) runOnJS(rest)();
        else show(MIDDLE);
        return;
      }
      const here = turn - turned.value;
      const k = stretchAt(ends, here - Math.floor(here));
      if (index[k] < 0) {
        // Below 0, it is nobody's ground (the time tab's, ACT-59).
        if (named.value === names[k] || names[k] < 0) runOnJS(rest)();
        else bare(names[k]);
        return;
      }
      if (lit.value === index[k] + 1) runOnJS(rest)();
      else bring(index[k] + 1);
    };
    const touch = Gesture.Tap()
      .maxDuration(PRESS_MS)
      .maxDistance(DRAG_FROM)
      .onEnd((e, ok) => {
        if (!ok) return;
        runOnJS(began)();
        tap(e.x, e.y);
      })
      .withTestId(`${testID}-tap`);
    const press = Gesture.LongPress()
      .minDuration(PRESS_MS)
      .maxDistance(DRAG_FROM)
      .onStart(() => {
        runOnJS(began)();
        if (count > 0 && lit.value <= 0) show(atMark(turned.value, mids) + 1);
      })
      .withTestId(`${testID}-press`);
    // It goes on into a drag: the press doesn't take the touch from it.
    press.simultaneousWithExternalGesture(onPage);
    return Gesture.Exclusive(touch, press);
  }, [bare, began, bring, count, ends, hasMiddle, index, inner, lit, mids, mirrored, named, onPage, rest, show, size, stretches, testID, turned]);

  return { lit, turned, moving, told, go, rest, onSun, onPage, kept };
}
