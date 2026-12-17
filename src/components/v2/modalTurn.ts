// One sheet at a time. iOS presents one modal at a time: a sheet asked to open while another is up
// (or still going) is refused, and React Native then keeps the refused sheet's host over the screen,
// invisible, taking every touch until the app restarts. On Nov 9 2026 Home froze that way after
// Jump to: "A new update is ready" opened by itself while the Today menu was up. Revo's "Open Jump
// to" did the same, opening Home's sheet while Revo's was still closing.
//
// So a sheet takes a turn before it shows (useModalTurn): it waits while another one holds it, and
// holds it from the moment it shows until it has gone (`release`, once the modal is dismissed). A
// sheet opened from inside another modal's content (ModalNest) shows over it at once: it is
// presented by that modal, which iOS allows. Modals that don't wait (useModalHold) still hold a turn
// while visible, so sheets wait for them; one that can hold sheets wraps its content in ModalNest.
//
// A modal that holds one isn't dismissed until that one has gone (useNestHolding). Asked to dismiss a
// modal that is presenting another, iOS dismisses only the other, and the first stays over the screen,
// invisible, taking every touch: Voice closed a prayer's sheet and the prayer sheet holding it in one
// render, React Native dismissed the outer one first, and the Voice screen froze (Majd, Dec 17 2026).

import { createContext, createElement, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';

const holders = new Set<object>();

/** The modals up inside one modal's content, and who to tell when that changes. */
export interface ModalNestHandle {
  up: Set<object>;
  listeners: Set<() => void>;
}

export function createModalNest(): ModalNestHandle {
  return { up: new Set(), listeners: new Set() };
}

/** Set inside a modal's content: a sheet opened there is presented by that modal, over it. */
const ModalNestContext = createContext<ModalNestHandle | null>(null);

/**
 * Wraps a modal's content, so sheets opened inside it show over it at once. Pass the modal's own `nest` to know
 * when one is up in it (useNestHolding).
 */
export function ModalNest({ nest, children }: { nest?: ModalNestHandle; children?: ReactNode }) {
  const own = useRef<ModalNestHandle | null>(null);
  if (!nest && !own.current) own.current = createModalNest();
  return createElement(ModalNestContext.Provider, { value: nest ?? own.current }, children);
}

/** Whether this is inside a modal's content (ModalNest). */
export function useInsideModal(): boolean {
  return useContext(ModalNestContext) != null;
}

/** While `up` (from presenting until it has gone), this modal is up inside the modal whose content it is in. */
export function useUpInModal(up: boolean): void {
  const nest = useContext(ModalNestContext);
  const token = useRef<object>({}).current;
  useEffect(() => {
    if (!nest || !up) return;
    nest.up.add(token);
    nest.listeners.forEach((l) => l());
    return () => {
      nest.up.delete(token);
      nest.listeners.forEach((l) => l());
    };
  }, [nest, up, token]);
}

/** Whether a modal is up inside this nest: the modal whose content it is stays presented until none is. */
export function useNestHolding(nest: ModalNestHandle): boolean {
  const subscribeNest = useCallback(
    (listener: () => void) => {
      nest.listeners.add(listener);
      return () => {
        nest.listeners.delete(listener);
      };
    },
    [nest],
  );
  const holding = () => nest.up.size > 0;
  return useSyncExternalStore(subscribeNest, holding, holding);
}

const listeners = new Set<() => void>();
const notify = () => [...listeners].forEach((l) => l());

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Whether any sheet holds a turn now. */
export function modalShowing(): boolean {
  return holders.size > 0;
}

/** Whether any sheet holds a turn, as state: for what opens by itself and should wait. */
export function useModalShowing(): boolean {
  return useSyncExternalStore(subscribe, modalShowing, modalShowing);
}

function take(token: object, nested: boolean): boolean {
  if (holders.has(token)) return true;
  if (!nested && holders.size > 0) return false;
  holders.add(token);
  notify();
  return true;
}

function give(token: object): void {
  if (holders.delete(token)) notify();
}

/**
 * Whether a sheet that wants to show (`wanted`) may show now. It takes its turn as soon as no other
 * sheet holds one (at once when `nested`), and holds it until `release()`, which the sheet calls
 * once it has gone (iOS: the modal's onDismiss). Released on unmount too.
 */
export function useModalTurn(wanted: boolean, nested = false): { turn: boolean; release: () => void } {
  const token = useRef<object>({}).current;
  const [turn, setTurn] = useState(false);

  useEffect(() => {
    if (!wanted) {
      setTurn(false);
      return;
    }
    if (take(token, nested)) {
      setTurn(true);
      return;
    }
    // Another sheet is up or still going: this one shows once it has gone.
    const off = subscribe(() => {
      if (take(token, nested)) {
        off();
        setTurn(true);
      }
    });
    return off;
  }, [wanted, nested, token]);

  const release = useCallback(() => give(token), [token]);
  useEffect(() => () => give(token), [token]);

  return { turn: wanted && turn, release };
}

/**
 * For a modal that shows at once (not a v2 Sheet): holds a turn while `visible`, so sheets wait for it. It doesn't wait
 * itself: a modal that can open while a sheet is still closing (from a sheet's button) takes a turn instead
 * (useModalTurn, released on its onDismiss), or iOS refuses it (reciteLive/CheckIntroPage, Nov 15 2026).
 */
export function useModalHold(visible: boolean): void {
  const token = useRef<object>({}).current;
  useEffect(() => {
    if (!visible) return;
    holders.add(token);
    notify();
    return () => give(token);
  }, [visible, token]);
}

/** For tests. */
export function resetModalTurnsForTests(): void {
  holders.clear();
  notify();
}
