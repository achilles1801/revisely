// What is lit on the sun and how it moves (ACT-54, ACT-55, ACT-56). What a finger lights is a shared value, found and changed on the
// UI thread; React hears of it once it rests (the words), so nothing renders while a finger moves. What is lit stays lit when the
// finger lifts.
//
//   step   a tap on the sun lights what is at that angle; a drag on it is a wheel; ‹ and › step
//   turn   a sideways drag anywhere turns the sun under its mark; a tap brings what is under it to the mark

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
  wheelTurn,
  wheelUnits,
} from '../../lib/sunMove';
import { stretchAt, sunTouch, type SunFrame } from '../../lib/sunView';
import { HOLD_MS, MIDDLE, NONE, REST_MS } from './QuranSun';

/** The light goes from one unit to the next over this long. */
export const LIGHT_MS = 90;
/** A finger resting on the sun this long lights what is at the mark, without moving anything (turn). */
export const PRESS_MS = 350;

/** What the words are about: a unit at the cut it was lit at, the middle, or nothing (the sentence). */
export type SunTold = SunAnchor | 'middle' | null;

export interface LightSlot {
  /** A unit's place in the order, and one more; 0 for none. */
  at: SharedValue<number>;
  opacity: SharedValue<number>;
}

export interface SunMover {
  /** A unit's place in the order and one more, MIDDLE or NONE. */
  lit: SharedValue<number>;
  /** How far the sun is turned, in turns. */
  turned: SharedValue<number>;
  /** The sun is turning: its views are textures on Android meanwhile. */
  moving: SharedValue<number>;
  slots: readonly [LightSlot, LightSlot];
  told: SunTold;
  step: (by: number) => void;
  /** VoiceOver's way to a unit. */
  go: (index: number) => void;
  /** Nothing lit, and the sun turned home. */
  rest: () => void;
  onSun: ReturnType<typeof Gesture.Pan> | ReturnType<typeof Gesture.Exclusive>;
  /** Turn: a sideways drag anywhere on the page but in `kept` (its controls). */
  onPage: ReturnType<typeof Gesture.Pan> | null;
  kept: SharedValue<{ from: number; to: number }[]>;
}

export function useSunMover({
  layout,
  frame,
  way,
  start,
  shown,
  hasMiddle,
  still,
  onMove,
  testID,
}: {
  layout: CutLayout;
  frame: SunFrame;
  way: 'step' | 'turn';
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
  const turns = way === 'turn' && !still;
  const mids = useMemo(() => middles(units), [units]);
  const stretches = useMemo(() => cutStretches(layout), [layout]);
  const { ends, index } = stretches;

  const lit = useSharedValue(NONE);
  const turned = useSharedValue(0);
  const moving = useSharedValue(0);
  const kept = useSharedValue<{ from: number; to: number }[]>([]);
  const front = useSharedValue(0);
  const at0 = useSharedValue(0);
  const at1 = useSharedValue(0);
  const op0 = useSharedValue(0);
  const op1 = useSharedValue(0);
  /** A unit that isn't memorized, told by the words alone; 0 for none. */
  const named = useSharedValue(0);
  const fade = still || way === 'turn' ? 0 : LIGHT_MS;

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
      const place = Math.max(0, n);
      if (fade === 0) {
        front.value = 0;
        at0.value = place;
        op0.value = place > 0 ? 1 : 0;
        op1.value = 0;
        return true;
      }
      const next = front.value === 0 ? 1 : 0;
      front.value = next;
      const [at, on, off] = next === 0 ? [at0, op0, op1] : [at1, op1, op0];
      at.value = place;
      on.value = 0;
      on.value = withTiming(place > 0 ? 1 : 0, { duration: fade });
      off.value = withTiming(0, { duration: fade });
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
  }, [at0, at1, fade, front, lit, mids, moved, moving, named, op0, op1, turned, turns]);

  // ── From React: the arrows, VoiceOver, back to rest, and another cut ──
  const step = useCallback(
    (by: number) => {
      const { layout: here, start: first } = latest.current;
      const { now, unit } = js.current;
      if (here.units.length === 0) return;
      latest.current.onMove();
      let next: number;
      if (now > 0) next = stepped(now - 1, by, here.units.length);
      else if (unit != null) {
        // From a unit that isn't memorized (a tap): the memorized one after it, or before.
        const after = here.units.findIndex((u) => u.unit > unit);
        const from = after < 0 ? here.units.length : after;
        next = stepped(from, by > 0 ? by - 1 : by, here.units.length);
      } else next = first;
      at(next + 1, null);
      bring(next + 1);
    },
    [at, bring],
  );
  const go = useCallback(
    (i: number) => {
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
    front.value = 0;
    at0.value = i + 1;
    op0.value = i >= 0 ? 1 : 0;
    op1.value = 0;
    named.value = i < 0 && unit != null ? unit : 0;
    cancelAnimation(turned);
    moving.value = 0;
    turned.value = i >= 0 && turns ? turnedTo(i, mids) : 0;
    // A new layout is a new order: everything above reads it.
  }, [units, mids, turns, lit, front, at0, named, op0, op1, turned, moving, tell]);

  // ── A finger ──
  const started = useSharedValue({ x: 0, y: 0, at: 0 });
  const last = useSharedValue({ x: 0, y: 0 });
  const wound = useSharedValue(0);
  const ours = useSharedValue(false);

  // ── Turn: a sideways drag anywhere on the page ──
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
    if (way !== 'turn') return null;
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
        pos.value = p;
        off.value *= Math.max(0, 1 - Math.abs(p - base.value));
        runs.value = true;
        off.value = withTiming(0, timing);
        pos.value = withTiming(Math.round(p) + more, timing, (done) => {
          'worklet';
          if (!done) return;
          runs.value = false;
          moving.value = 0;
        });
      })
      .withTestId(`${testID}-page`);
  }, [base, began, count, cut, follow, kept, lit, mids, mirrored, moving, off, ours, pos, runs, show, start, started, testID, turned, turns, way]);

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
        if (named.value === names[k]) runOnJS(rest)();
        else bare(names[k]);
        return;
      }
      if (lit.value === index[k] + 1) runOnJS(rest)();
      else bring(index[k] + 1);
    };
    if (way === 'turn') {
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
      if (onPage) press.simultaneousWithExternalGesture(onPage);
      return Gesture.Exclusive(touch, press);
    }
    return Gesture.Pan()
      .manualActivation(true)
      .onTouchesDown((e, state) => {
        const touch = e.changedTouches[0];
        if (e.numberOfTouches > 1 || touch == null) {
          state.fail();
          return;
        }
        started.value = { x: touch.x, y: touch.y, at: Date.now() };
        ours.value = false;
        wound.value = 0;
      })
      .onTouchesMove((e, state) => {
        const touch = e.changedTouches[0];
        if (touch == null) return;
        if (!ours.value) {
          const dx = Math.abs(touch.x - started.value.x);
          const dy = Math.abs(touch.y - started.value.y);
          const held = Date.now() - started.value.at >= HOLD_MS;
          // A quick move up or down is the page's.
          if (!held && dy > 10 && dy > dx) {
            state.fail();
            return;
          }
          if (held ? Math.max(dx, dy) < DRAG_FROM : dx < DRAG_FROM) return;
          ours.value = true;
          last.value = { x: touch.x, y: touch.y };
          state.activate();
          runOnJS(began)();
          return;
        }
        const turn = wound.value + wheelTurn(last.value, touch, size, mirrored);
        last.value = { x: touch.x, y: touch.y };
        const { by, left } = wheelUnits(turn, cut);
        wound.value = left;
        if (by === 0 || count === 0) return;
        show((lit.value > 0 ? stepped(lit.value - 1, by, count) : stepped(start, by > 0 ? by - 1 : by + 1, count)) + 1);
      })
      .onTouchesUp((e, state) => {
        const touch = e.changedTouches[0];
        const tapped =
          !ours.value && touch != null && Math.abs(touch.x - started.value.x) < DRAG_FROM && Math.abs(touch.y - started.value.y) < DRAG_FROM;
        if (tapped) {
          runOnJS(began)();
          tap(touch.x, touch.y);
        }
        state.end();
      })
      .onTouchesCancelled((_e, state) => state.fail())
      .withTestId(`${testID}-finger`);
  }, [
    bare,
    began,
    bring,
    count,
    cut,
    ends,
    hasMiddle,
    index,
    inner,
    last,
    lit,
    mids,
    mirrored,
    named,
    onPage,
    ours,
    rest,
    show,
    size,
    start,
    started,
    stretches,
    testID,
    turned,
    way,
    wound,
  ]);

  const slots = useMemo(
    () =>
      [
        { at: at0, opacity: op0 },
        { at: at1, opacity: op1 },
      ] as const,
    [at0, at1, op0, op1],
  );
  return { lit, turned, moving, slots, told, step, go, rest, onSun, onPage, kept };
}
