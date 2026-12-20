// A read that came back the same keeps the copy the screen already has (BEHAVIOUR.md TAB-6).
//
// Home and Activity read their data again each time they come into view (ACT-15, ACT-27). Each answer was a new
// object, so every return rendered the whole screen again, built its rows again and wrote the saved copy again, though
// nothing had changed. On Android that work is what a tab tap waits behind (Dec 18 2026).
import { useEffect, useRef } from 'react';

/** Two answers hold the same data: plain values as read from the server or the phone (no functions, no cycles). */
export function sameData(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a == null || b == null) return false;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

/** `next`, or `prev` itself when it holds the same data: for `setState((had) => keepSame(had, answer))`. */
export function keepSame<T>(prev: T, next: T): T {
  return sameData(prev, next) ? prev : next;
}

/**
 * `value`, or the one the last render had when it holds the same data: for something a screen makes again from another
 * copy of the same answer (the server's, after the phone's kept one), so nothing that reads it is built or drawn again.
 */
export function useKeptSame<T>(value: T): T {
  const had = useRef(value);
  const now = keepSame(had.current, value);
  useEffect(() => {
    had.current = now;
  });
  return now;
}
