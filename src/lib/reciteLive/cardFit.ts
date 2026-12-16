// Where a mark's card goes and how large it is drawn, so it never covers the word it is about (RECITE-37, pure): under the
// word's line when it fits there, else over it, else on the side with more room, made smaller to fit, and past the smallest
// it scrolls inside. Today's card (verse/menuPlacement) is put beside the finger when neither side holds it, over the word.

import { MENU_GAP, MENU_MARGIN, type Box } from '../../components/verse/menuPlacement';

export interface CardRoom {
  /** The height there is under the word's line and over it, and where each starts. */
  under: number;
  over: number;
  underTop: number;
  overBottom: number;
}

/** `top` and `bottom`: the screen's own (a notch, the take's bar), in points from its edges. */
export function cardRoom(anchor: Box, screen: { height: number }, insets: { top: number; bottom: number }): CardRoom {
  const minTop = insets.top + MENU_MARGIN;
  const maxBottom = screen.height - insets.bottom - MENU_GAP;
  const underTop = anchor.y + anchor.height + MENU_GAP;
  const overBottom = anchor.y - MENU_GAP;
  return { under: Math.max(0, maxBottom - underTop), over: Math.max(0, overBottom - minTop), underTop, overBottom };
}

export const roomiest = (room: CardRoom) => Math.max(room.under, room.over);

/** The card's top, and its height when it must be less than it wants (its inside scrolls). */
export function placeCard(height: number, room: CardRoom): { top: number; height: number; side: 'under' | 'over' } {
  if (height <= room.under) return { top: room.underTop, height, side: 'under' };
  if (height <= room.over) return { top: room.overBottom - height, height, side: 'over' };
  return room.under >= room.over
    ? { top: room.underTop, height: room.under, side: 'under' }
    : { top: room.overBottom - room.over, height: room.over, side: 'over' };
}

/** How large the card is drawn. `k`: 1 as on board B for a large phone, 0 as on an SE, anything between; `place`: its place's line. */
export interface CardFit {
  k: number;
  place: boolean;
}

export const FULL_FIT: CardFit = { k: 1, place: true };

/** The card at `k`: the strip's height and enlargement (points a unit of the page), one letter's size, a word's largest. */
export function cardSizes(k: number) {
  const mix = (small: number, large: number) => small + (large - small) * k;
  return { strip: mix(58, 100), zoom: mix(0.4865, 0.845), letter: Math.round(mix(23, 36)), word: Math.round(mix(23, 30)) };
}

/** What the strip and the letters give back between k = 1 and k = 0. */
const STRIP_GIVES = 42;
const LETTER_GIVES = 27;

/**
 * How large to draw a card that wants `height` at its fullest in `room`: whole if it fits, then without its place's line
 * (`placeHeight`), then with the strip and the letters as much smaller as it takes, down to an SE's.
 */
export function fitCard(height: number, room: number, placeHeight: number, boxes: boolean): CardFit {
  let over = height - room;
  if (over <= 0) return FULL_FIT;
  over -= placeHeight;
  if (over <= 0) return { k: 1, place: false };
  const gives = STRIP_GIVES + (boxes ? LETTER_GIVES : 0);
  return { k: Math.max(0, 1 - over / gives), place: false };
}
