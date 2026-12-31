// The few taps that are felt under the finger (TAB-10, Revisely Dev; a user report, Dec 30 2026: "make the ui more
// satisfying to use ... even clicking certain things throughout the menu"). Only taps that take you somewhere big or
// switch something, never rows, links or fields: a phone that buzzes at everything says nothing. The whole list, so a new
// one is added here and in TAB-10 first:
//
//   a tab in the tab bar (not the one already shown)   → selection, as a swipe that lands on it
//   Home's main button (Start or Continue revision …)  → light impact
//   the eye that hides and shows the page              → light impact
//   play and pause in the reader's player              → light impact
//
// Recite's mic is stronger and has its own (lib/reciteLive/takeCue). What comes of a tap keeps its own haptic (saved, day
// complete, a value picked: design/haptics), so a button whose outcome is felt isn't on this list: it would buzz twice.
import { tapsOn } from '../lib/release/tapsAndSounds';
import { hapticOf } from './haptics';

export function feelTap(kind: 'selection' | 'light'): void {
  if (tapsOn('taps')) void hapticOf(kind).catch(() => undefined);
}
