// How many of the last words said the take's bar shows, and how large (pure; RECITE-35).

/** What the bar shows of its words (at most two, newest last): both, or the newest alone, at this size. */
export interface BarLine {
  count: number;
  size: number;
}

/** What was shown, and for what: the newest word and the room it had. */
export interface ShownLine extends BarLine {
  newest: string;
  place: number;
}

/** The smallest a word is drawn at to be whole: the widest word of the Qur'an (83 pt at 20) in a Pixel 6's 42 past ten minutes. */
export const WORD_MIN_SIZE = 10;
/**
 * The place changing this much is the bar laid out anew (the page hidden or shown, the score's first showing). Less is the
 * score's or the clock's own digits ("98.5%" and "100%" are 5 pt apart, "9:59" and "10:00" 8).
 */
export const PLACE_STEP = 12;

/**
 * The size a word is drawn at to be read whole in `room`: the bar's, or as much smaller as it takes. Worked out from the
 * word's own width, never React Native's adjustsFontSizeToFit: on Android that draws Amiri's words at their smallest, room
 * or no room (E2E run 46315044263).
 */
export function wordSize(room: number, width: number, full: number): number {
  if (room <= 0 || width <= 0 || width <= room) return full;
  return Math.max(WORD_MIN_SIZE, Math.floor(2 * full * (room / width)) / 2);
}

/** The line's text as it is drawn: the words with a space between. */
export const lineText = (words: readonly string[]) => words.join(' ');

/**
 * Both words when both fit in `place`, else the newest alone, whole, made smaller only if it must be. Null: a width it
 * needs isn't known yet (`widthOf` the line's text, or the newest word's). A place not laid out yet (0) holds them all.
 */
export function barLine(words: readonly string[], place: number, widthOf: (text: string) => number | undefined, full: number): BarLine | null {
  if (words.length === 0 || place <= 0) return { count: words.length, size: full };
  if (words.length > 1) {
    const both = widthOf(lineText(words));
    if (both == null) return null;
    if (both <= place) return { count: words.length, size: full };
  }
  const newest = widthOf(words[words.length - 1]);
  if (newest == null) return null;
  return { count: 1, size: wordSize(place, newest, full) };
}

/**
 * What to show next, calmly. While a word stays the newest, what it is shown with never grows: the score's digits or the
 * clock's can take a little room or give it back within one word, and the line doesn't follow them back and forth. It
 * still goes down to one word, or smaller, when what is shown no longer fits. The bar laid out anew starts over.
 */
export function nextLine(
  last: ShownLine | null,
  words: readonly { key: string; text: string }[],
  place: number,
  widthOf: (text: string) => number | undefined,
  full: number,
): ShownLine | null {
  const texts = words.map((w) => w.text);
  const choice = barLine(texts, place, widthOf, full);
  if (!choice || words.length === 0) return null;
  const newest = words[words.length - 1].key;
  const same = last != null && last.newest === newest && last.place > 0 && Math.abs(last.place - place) < PLACE_STEP;
  const count = same ? Math.min(last.count, choice.count) : choice.count;
  // Held to one word where both would fit again: the newest fits too, so its size is the one it had.
  const size = same && last.count === 1 && count === 1 ? Math.min(last.size, choice.size) : choice.size;
  // The place it was shown in, not the latest: small steps don't add up to a large one unseen.
  return { count, size, newest, place: same ? last.place : place };
}
