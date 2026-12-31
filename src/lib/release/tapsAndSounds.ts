// How the app feels and sounds under a finger (a user report, Dec 30 2026: "make the ui more satisfying to use", "when you
// click the recite button … your phone should have a lil tactile press", "add sounds for starting and stopping", "the
// error detection sound doesn't seem loud enough"). Revisely Dev only until Majd has felt and heard it on his phone.
//
// One switch per piece, so each can reach App Store users on its own: set its line to true, with its rule in
// BEHAVIOUR.md losing "(Revisely Dev)". Off, the piece is as the store app has it.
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
  takeCues: false,
  loudMistake: false,
  taps: false,
  soundKeptOut: false,
};

let forTests: Partial<Record<TapsPiece, boolean>> = {};

/** For tests: run as if a piece's switch were on (or off); undefined: as the switch and the app say. */
export function setTapsForTests(piece: TapsPiece, on: boolean | undefined): void {
  forTests = { ...forTests, [piece]: on };
}

/** Everyone's once its piece is released, Revisely Dev's until then. */
export const tapsOn = (piece: TapsPiece): boolean => forTests[piece] ?? (TAPS_RELEASED[piece] || isDevVariant());
