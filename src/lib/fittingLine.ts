// One line of text that is never cut and never wraps (ACT-37, ACT-45; Majd, Nov 29 2026: "please make sure this can never happen
// ... just make sure the text there doesnt exceed that limit and mess up the formatting"): a ladder of whole phrases, the longest
// first, of which the longest that fits is shown (components/activity/FittingLine).

/** A line as whole phrases, the longest first. */
export type Ladder = readonly string[];

/** The phrases in their order, each once; one longer than the one before it says no less, so it is left out ("50% of the Quran" after "half the Quran"). */
export const ladder = (...phrases: (string | null | undefined)[]): Ladder =>
  phrases.reduce<string[]>((out, p) => (p && !out.includes(p) && (out.length === 0 || p.length <= out[out.length - 1].length) ? [...out, p] : out), []);

/**
 * The longest of a line's phrases that fits `room` on one line, else its last. Null until the room and the widths it needs are
 * known. `width` is a phrase's width as the phone draws it.
 */
export function fittingLine(lines: Ladder, room: number | null, width: (line: string) => number | undefined): string | null {
  if (lines.length < 2) return lines[0] ?? null;
  if (room === null) return null;
  for (const line of lines) {
    const w = width(line);
    if (w === undefined) return null;
    if (w <= room) return line;
  }
  return lines[lines.length - 1];
}
