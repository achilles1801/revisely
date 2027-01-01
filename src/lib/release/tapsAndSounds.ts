// How the app feels and sounds under a finger (a user report, Dec 30 2026: "make the ui more satisfying to use", "when you
// click the recite button … your phone should have a lil tactile press", "add sounds for starting and stopping", "the
// error detection sound doesn't seem loud enough"). Tried in Revisely Dev first, then everyone's.
//
// One switch per piece, so each can be turned off on its own: its line to false, its rule in BEHAVIOUR.md Revisely Dev's
// again ("(Revisely Dev)" after the id of TAB-10 or RECITE-53, in the words of RECITE-15), and its line in Revo's guide back
// in the Dev guide (functions/src/revo/guide.ts). Off, the store app is as it was before, and Revisely Dev keeps the piece.
import { isDevVariant } from '../variant';

export type TapsPiece =
  /** Recite's start and stop, felt and heard (RECITE-53; lib/reciteLive/takeCue). */
  | 'takeCues'
  /** A fuller mistake sound, about twice as loud (RECITE-15; lib/reciteLive/mistakeCue). */
  | 'loudMistake'
  /** Light vibrations on a few taps (TAB-10; design/tapFeel). */
  | 'taps'
  /** Android's mistake sound kept out of what the checker hears (RECITE-15; lib/reciteLive/cueFilter). */
  | 'soundKeptOut';

export const TAPS_RELEASED: Readonly<Record<TapsPiece, boolean>> = {
  takeCues: true,
  loudMistake: true,
  taps: true,
  soundKeptOut: true,
};

let forTests: Partial<Record<TapsPiece, boolean>> = {};

/** For tests: run as if a piece's switch were on (or off); undefined: as the switch and the app say. */
export function setTapsForTests(piece: TapsPiece, on: boolean | undefined): void {
  forTests = { ...forTests, [piece]: on };
}

/** Everyone's once its piece is released, Revisely Dev's until then. */
export const tapsOn = (piece: TapsPiece): boolean => forTests[piece] ?? (TAPS_RELEASED[piece] || isDevVariant());
