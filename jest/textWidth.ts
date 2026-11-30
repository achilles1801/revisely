// How wide a line of chrome text is drawn, in points, from the system font's own advance widths (SF Pro, measured by
// scripts/measure-sf-advances.swift into jest/sfAdvances.json). Kerning is left out, so it errs a little wide: a line it
// says fits, fits. A character it has no width for (Arabic, an emoji) counts as an "M", which is wide but not the widest ("%" and "W" are wider): don't measure Arabic with it.

const ADVANCES: Record<string, Record<string, number>> = require('./sfAdvances.json');

/**
 * The styles measured: an Activity row's words (13 pt), its name (15 pt medium; the Ramadan row's 16 pt semibold) and its figure
 * (16 pt bold; 17), the panel's place (15 pt), its date (17 pt semibold) and the week's name (20 pt bold).
 */
export type ChromeStyle = 'meta@13' | 'body@15' | 'row@15' | 'gold@16' | 'figure@16' | 'figure@17' | 'figure@20' | 'title@17';

export function textWidth(text: string, style: ChromeStyle, scale = 1): number {
  const table = ADVANCES[style];
  if (!table) throw new Error(`No widths for ${style}: run scripts/measure-sf-advances.swift`);
  let width = 0;
  for (const ch of text) width += table[ch] ?? table.M;
  return width * scale;
}
