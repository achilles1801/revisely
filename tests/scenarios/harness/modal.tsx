// react-native's Modal for scenarios, presented as iOS presents it: its children while presented,
// onShow when it appears, and onDismiss once it has gone. React Native's own jest mock never calls
// onDismiss, and v2/Sheet runs a menu's action from it.
//
// One at a time, as on iOS: a modal asked to present while another is up is refused, unless it is
// presented from inside that one (rendered in its children).
// React Native then keeps the refused modal's host over the screen, invisible, taking every touch,
// and never reports it dismissed (the dismissal of a modal that never showed doesn't complete).
// That froze Home on Nov 9 2026 (SHEET-1). A refused modal here shows nothing and is listed by
// refusedModals() for as long as it stays mounted; the harness's taps fail while one is
// (harness/screens.tsx, assertTouchable).
//
// A modal dismissed while a modal it presented is still up stays, as on iOS: React Native's host calls
// dismissViewControllerAnimated: on its own controller, and UIKit, asked that of a controller presenting
// another, dismisses only the one it presented. Its completion still runs (onDismiss), React Native then
// unmounts the host and forgets the controller, and the outer modal is left over the screen, invisible,
// taking every touch until the app restarts. Native mutations go parent first, so closing both in one
// render does it too (Dec 17 2026: the prayer sheet and a prayer's sheet, closed together by Voice).
// strandedModals() lists them, unmounted or not; the harness's taps fail while there is one.
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

interface Props {
  visible?: boolean;
  onShow?: () => void;
  onDismiss?: () => void;
  children?: React.ReactNode;
  testID?: string;
}

/** A presented modal, as the modals in its children see it. */
interface Presenter {
  /** Its visible prop as last rendered: false from the render that closes it. */
  visible: { current: boolean };
  /** The modals it presented that are up now. */
  presenting: Set<object>;
  /** Asked to go while presenting one: left over the screen. */
  strand: () => void;
}

/** Inside a presented modal's children: a modal there is presented by it, over it. */
const Inside = createContext<Presenter | null>(null);
/** Top-level modals presented. */
const presented = new Set<object>();
/** Modals iOS refused, by what they are called, while they stay mounted. */
const refused = new Map<object, string>();

/** Modals left over the screen (dismissed while presenting another), by what they are called. Never unlisted. */
const stranded = new Map<object, string>();

/** The modals iOS would have refused that are still mounted: each covers the screen, taking every touch. */
export function refusedModals(): string[] {
  return [...refused.values()];
}

/** The modals iOS left over the screen, dismissed while presenting another: each takes every touch. */
export function strandedModals(): string[] {
  return [...stranded.values()];
}

/** Between tests (harness/afterEnv): nothing presented, refused or left over the screen. */
export function resetModalsForTests(): void {
  presented.clear();
  refused.clear();
  stranded.clear();
}

type State = 'hidden' | 'shown' | 'refused';

function Modal({ visible = true, onShow, onDismiss, children, testID }: Props) {
  const parent = useContext(Inside);
  const nested = parent != null;
  const token = useRef({}).current;
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const me = useRef<Presenter>({
    visible: visibleRef,
    presenting: new Set(),
    strand: () => stranded.set(token, testID ?? 'a modal'),
  }).current;
  const [state, setState] = useState<State>('hidden');
  const stateRef = useRef<State>('hidden');
  const show = useRef(onShow);
  show.current = onShow;
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;
  const set = (s: State) => {
    stateRef.current = s;
    setState(s);
  };

  useEffect(() => {
    const now = stateRef.current;
    if (visible) {
      if (now === 'shown') return;
      const other = [...presented].some((t) => t !== token);
      if (!nested && other) {
        refused.set(token, testID ?? 'a modal');
        set('refused');
        return;
      }
      refused.delete(token);
      if (!nested) presented.add(token);
      parent?.presenting.add(token);
      set('shown');
      show.current?.();
      return;
    }
    // Hidden: onDismiss a moment later. A refused one stays (no dismissal completes).
    if (now === 'shown') {
      // Its presenter goes in this render too (or went before it): the presenter's dismissal, first, took this one.
      if (parent && !parent.visible.current) parent.strand();
      // Still presenting one: only that one goes.
      if (me.presenting.size > 0) me.strand();
      parent?.presenting.delete(token);
      set('hidden');
      presented.delete(token);
      setTimeout(() => dismiss.current?.(), 0);
    }
  }, [visible, nested, parent, me, token, testID]);

  useEffect(
    () => () => {
      presented.delete(token);
      refused.delete(token);
      parent?.presenting.delete(token);
    },
    [token, parent],
  );

  if (state !== 'shown') return null;
  return (
    <Inside.Provider value={me}>
      <View testID={testID}>{children}</View>
    </Inside.Provider>
  );
}

module.exports = { __esModule: true, default: Modal, refusedModals, strandedModals, resetModalsForTests };
