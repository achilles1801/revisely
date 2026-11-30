// Every Activity row as it is drawn (BEHAVIOUR.md ACT-37; Majd, Nov 27 2026: "the consistency text on the right as u can see
// is too much and starts to break the formatting -- this should never happen for any of them"; "nothing ever clips"), in
// English and Arabic, at a 320 pt screen (a zoomed SE), an SE and a Pro Max, from the usual text size to the largest a row
// allows:
// - the rows themselves, rendered: the figure and its words one line each within FIGURE_MOST of the row, the grey line one line,
//   always (Majd, Nov 29 2026: "please make sure this can never happen"), the name free to wrap;
// - everything a row can show (lib/e2e/activityRowCases), measured with the system font's own widths (jest/textWidth,
//   jest/arabicWidth) in the room the row really has: the figure and its words fit on their line, the grey line's last phrase
//   fits beside any figure the row can have, so some whole phrase always does, and no word of the name is wider than its room.
// What a phone draws of the longest of them: flow 27 (an SE, its largest text, both languages).
import React from 'react';
import { execFileSync } from 'child_process';
import { writeFileSync } from 'fs';
import { join } from 'path';
import { Dimensions, StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { arabicWidth } from '../../../../jest/arabicWidth';
import { arabicRowPieces } from '../../../../jest/rowVocabulary';
import { textWidth, type ChromeStyle } from '../../../../jest/textWidth';
import {
  consistencyRow,
  FIGURE_GAP,
  FIGURE_MOST,
  gapsRow,
  pagesRow,
  fittingLine,
  paceLines,
  RAMADAN_BAND,
  ROW_CHEVRON,
  ROW_GAP,
  ROW_STACK_AT,
  rowInside,
} from '../../../lib/activityRowValues';
import { everyRowCase, longestRowCases, rowCuts, rowFit, type RowCase, type RowName } from '../../../lib/e2e/activityRowCases';
import { gapsRowLines, type GapsView } from '../../../lib/insightsGaps';
import { rangeSpan } from '../../../lib/insightsRange';
import { formatNumeral, i18n } from '../../../i18n';
import { RamadanRow, ramadanRowValue } from '../../ramadan/RamadanRow';
import { SectionRow } from '../SectionRow';
import { CHROME_MAX_SCALE } from '../ChromeText';
import { paletteV2, ramadanV2 } from '../../../theme/v2';

const mockPalette = paletteV2(false, 'indigo');
jest.mock('../../../context/ThemeContext', () => ({ useTheme: () => ({ palette: mockPalette, theme: mockPalette, isDark: false }) }));

/** A 320 pt screen (Display Zoom on an SE), an SE, a Pro, a Pro Max. */
const WIDTHS = [320, 375, 402, 440];
/** Every text size iOS offers from the usual up, as a row draws them: it stops at CHROME_MAX_SCALE. */
const SCALES = [1, 1.12, 1.24, 1.35, 1.65, 2, 2.4, 2.8, 3.12].map((s) => Math.min(s, CHROME_MAX_SCALE));
/** The system font is spaced a little wider at 28 pt than at 20 pt: a figure at the largest text, over 1.4× its 20 pt width. */
const FIGURE_AT_LARGEST = 1.02;

type Lang = 'en' | 'ar';
const measure = (lang: Lang) => (text: string, style: ChromeStyle, scale: number) =>
  (lang === 'ar' ? arabicWidth(text, style, scale) : textWidth(text, style, scale)) * (style === 'figure@20' && scale > 1 ? FIGURE_AT_LARGEST : 1);

const fit = (c: RowCase, lang: Lang, width: number, scale: number) => {
  const w = measure(lang);
  return rowFit(c, width, scale, (text, style) => w(text, style, scale));
};

async function inLanguage<T>(lang: Lang, run: () => T): Promise<T> {
  await i18n.changeLanguage(lang);
  try {
    return run();
  } finally {
    await i18n.changeLanguage('en');
  }
}

// Measuring again (a Mac): every run of letters and every other character the rows can write in Arabic, listed from their own
// strings (jest/rowVocabulary), not from the cases below.
const measuring = process.env.MEASURE_ARABIC === '1';
(measuring ? it : it.skip)('measures the Arabic (jest/sfArabic.json)', async () => {
  const pieces = await inLanguage('ar', () => arabicRowPieces());
  const root = join(__dirname, '../../../..');
  const out = execFileSync('swift', [join(root, 'scripts/measure-sf-arabic.swift')], { input: JSON.stringify([...pieces].sort()), maxBuffer: 1 << 26 });
  writeFileSync(join(root, 'jest/sfArabic.json'), `${JSON.stringify(JSON.parse(out.toString()), null, 1)}\n`);
});

(measuring ? describe.skip : describe)('[ACT-37] whatever a row shows, nothing of it is cut', () => {
  it.each<[Lang]>([['en'], ['ar']])('%s: the figure and its words fit their share, every word of the name the room left, and the line’s last phrase too', async (lang) => {
    await inLanguage(lang, () => {
      const cases = [...everyRowCase(), ...longestRowCases()];
      expect(cases.length).toBeGreaterThan(2000);
      const bad = new Set<string>();
      for (const c of cases)
        for (const width of WIDTHS)
          for (const scale of new Set(SCALES)) {
            const f = fit(c, lang, width, scale);
            for (const cut of rowCuts(c, f)) bad.add(`${c.row} at ${width} pt, text ×${scale}: ${cut}`);
          }
      expect([...bad].slice(0, 12)).toEqual([]);
    });
  });

  it.each<[Lang]>([['en'], ['ar']])('%s: on an SE and wider, every name is on one line, at any text size', async (lang) => {
    await inLanguage(lang, () => {
      const bad = new Set<string>();
      for (const c of everyRowCase())
        for (const width of WIDTHS.filter((w) => w >= 375))
          for (const scale of new Set(SCALES)) {
            const f = fit(c, lang, width, scale);
            if (f.whole > f.room) bad.add(`${width} pt ×${scale}: "${c.name}" beside "${c.figure}" "${c.unit ?? ''}"`);
          }
      expect([...bad].slice(0, 8)).toEqual([]);
    });
  });

  /** The tightest room a row ever leaves its line: beside the widest figure and words it can show. */
  const tightest = (every: RowCase[], lang: Lang, width: number, scale: number) => {
    const room = new Map<RowName, number>();
    for (const c of every) room.set(c.row, Math.min(room.get(c.row) ?? Infinity, fit(c, lang, width, scale).room));
    return room;
  };

  // Majd, Nov 29 2026, of Gaps and Memorization over All time: "theres sentences that get cut off to the new line ... please make
  // sure this can never happen". Any line beside any figure of its row, not only the pairs listed.
  it.each<[Lang]>([['en'], ['ar']])('%s: every row’s line has a whole phrase that fits on one line, beside any figure, at every width and text size', async (lang) => {
    await inLanguage(lang, () => {
      const every = everyRowCase();
      const bad = new Set<string>();
      for (const width of WIDTHS)
        for (const scale of new Set(SCALES)) {
          const rooms = tightest(every, lang, width, scale);
          const w = (line: string) => measure(lang)(line, 'meta@13', scale);
          for (const c of every) {
            if (c.lines.length === 0) continue;
            const room = rooms.get(c.row)!;
            const shown = fittingLine(c.lines, room, w)!;
            if (w(shown) > room) bad.add(`${c.row} at ${width} pt ×${scale}: "${shown}" ${w(shown).toFixed(1)} of ${room.toFixed(1)}`);
            // Whole, one of its phrases, longest first.
            if (!c.lines.includes(shown)) bad.add(`"${shown}" isn't one of the line's phrases`);
            for (let k = 1; k < c.lines.length; k++)
              if (scale === 1 && width === 375 && w(c.lines[k]) > w(c.lines[k - 1])) bad.add(`"${c.lines[k]}" is wider than "${c.lines[k - 1]}" before it`);
          }
        }
      expect([...bad].slice(0, 16)).toEqual([]);
    });
  });

  // Board 6 (Majd's pick, Nov 29 2026): on a Pro Max at the usual text, the words as drawn.
  it.each<[Lang]>([['en'], ['ar']])('%s: at the usual text Coverage’s line is whole from an SE up, and Gaps’ on a Pro Max for the week and the month', async (lang) => {
    await inLanguage(lang, () => {
      const w = (line: string) => measure(lang)(line, 'meta@13', 1);
      const bad = new Set<string>();
      const left = everyRowCase().filter((c) => c.row === 'coverage' && c.figure && /untouched|not revised yet|الأطول|لم يُراجَع/.test(c.lines[0] ?? ''));
      expect(left.length).toBeGreaterThan(30);
      for (const c of left) for (const width of WIDTHS.filter((x) => x >= 375)) if (w(c.lines[0]) > fit(c, lang, width, 1).room) bad.add(`${width} pt: "${c.lines[0]}" beside "${c.figure}"`);
      // A month of revising holds ten gaps at most; with none, they revise every day.
      const figures = [0, 1, 2, 3, 6, 10, 13, 14, 21, 41, 61, 100, 340, 730].map(gapsRow);
      const lines = [7, 30].flatMap((days) => {
        const { inWords } = rangeSpan(days as 7 | 30, '2026-11-30');
        const line = (n: number, usual: number | null) => gapsRowLines({ gaps: Array.from({ length: n }, () => ({ days: 2 })), usual, revisedDays: 5 } as unknown as GapsView, inWords)[0];
        return [line(0, 1), line(0, null), ...[1, 2, 3, 10].flatMap((n) => [null, 1, 1.5, 2, 2.5, 6, 13, 14, 21].map((usual) => line(n, usual)))];
      });
      for (const line of lines)
        for (const f of figures) {
          const room = fit({ row: 'gaps', name: '', figure: formatNumeral(f.figure), unit: f.unit, lines: [line] }, lang, 440, 1).room;
          if (w(line) > room) bad.add(`440 pt: "${line}" beside "${f.figure}" "${f.unit}" (${w(line).toFixed(1)} of ${room.toFixed(1)})`);
        }
      expect([...bad].slice(0, 12)).toEqual([]);
    });
  });

  it.each<[Lang]>([['en'], ['ar']])('%s: the board (flow 27) draws the longest figure, words and first phrase of each row', async (lang) => {
    await inLanguage(lang, () => {
      const w = measure(lang);
      const said_ = (c: RowCase, part: 'figure' | 'unit' | 'line' | 'name') => (part === 'line' ? c.lines[0] : c[part]);
      const longest = (cases: RowCase[], row: RowName, part: 'figure' | 'unit' | 'line' | 'name', style: ChromeStyle) =>
        Math.max(0, ...cases.filter((c) => c.row === row && said_(c, part)).map((c) => w(said_(c, part)!, style, 1)));
      const every = everyRowCase();
      const drawn = longestRowCases();
      for (const row of new Set(every.map((c) => c.row)))
        for (const [part, style] of [['name', 'title@17'], ['figure', 'figure@20'], ['unit', 'meta@13'], ['line', 'meta@13']] as const) {
          const most = longest(every, row, part, style);
          const said = `${row}'s ${part}`;
          expect({ said, drawn: longest(drawn, row, part, style) >= most - 0.5 }).toEqual({ said, drawn: true });
        }
    });
  });

  it('the old words are what broke it: Consistency’s and Gaps’ longer forms don’t fit', () => {
    const old = (figure: string, unit: string): RowCase => ({ row: 'consistency', name: 'Consistency', figure, unit, lines: [] });
    for (const c of [
      old('7', 'of the last 7 days · 8 of 9 since 19 November'),
      old('Today', 'you revised, after a 12-day gap'),
      old('Over 3 weeks', 'since your last revision, on 24 Oct'),
    ]) {
      const f = fit(c, 'en', 320, 1);
      expect(f.figure).toBeGreaterThan(f.share);
    }
  });

  it('the Ramadan row’s room is its band’s: 135 pt for the figure on a 320 pt screen, not a row’s 144', () => {
    expect(rowInside(320, true) * FIGURE_MOST).toBe(135);
    expect(rowInside(320, false) * FIGURE_MOST).toBe(144);
  });
});

(measuring ? describe.skip : describe)('[ACT-37] the rows as rendered: the room measured above is the room they have', () => {
  let dims: jest.SpyInstance | null = null;
  const at = (width: number, fontScale: number) => {
    dims?.mockRestore();
    dims = jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height: 667, scale: 2, fontScale });
  };
  afterEach(() => {
    dims?.mockRestore();
    dims = null;
  });
  const style = (id: string) => StyleSheet.flatten(screen.getByTestId(id, { includeHiddenElements: true }).props.style);

  it.each<[Lang]>([['en'], ['ar']])('%s: every longest row, at the usual text and the largest, on an SE: the figure’s parts and the line one line each, the name uncapped', async (lang) => {
    await i18n.changeLanguage(lang);
    try {
      for (const scale of [1, 3.12]) {
        at(375, scale);
        for (const c of longestRowCases()) {
          const id = c.row === 'ramadan' ? 'ramadan-row' : 'row';
          render(
            c.month ? (
              <RamadanRow month={c.month} onPress={jest.fn()} />
            ) : (
              <SectionRow title={c.name} lines={c.lines} figure={c.figure} unit={c.unit} red={c.red} onPress={jest.fn()} testID="row" />
            ),
          );
          expect(screen.getByTestId(`${id}-name`)).toHaveTextContent(c.name);
          expect(screen.getByTestId(`${id}-name`).props.numberOfLines).toBeUndefined();
          if (c.lines.length > 0) {
            expect(screen.getByTestId(`${id}-line`)).toHaveTextContent(c.lines[0]);
            expect(screen.getByTestId(`${id}-line`).props.numberOfLines).toBe(1);
            expect(screen.getByTestId(`${id}-line`).props.maxFontSizeMultiplier).toBe(CHROME_MAX_SCALE);
          }
          if (c.figure) {
            expect(screen.getByTestId(`${id}-number`)).toHaveTextContent(c.figure);
            expect(screen.getByTestId(`${id}-number`).props.numberOfLines).toBe(1);
            const f = style(`${id}-figure`);
            expect(f.maxWidth).toBe(`${FIGURE_MOST * 100}%`);
            expect(f.flexDirection).toBe(scale >= ROW_STACK_AT ? 'column' : 'row');
            if (scale < ROW_STACK_AT) expect(f.gap).toBe(FIGURE_GAP);
          }
          if (c.unit) {
            expect(screen.getByTestId(`${id}-unit`)).toHaveTextContent(c.unit);
            expect(screen.getByTestId(`${id}-unit`).props.numberOfLines).toBe(1);
          }
          screen.unmount();
        }
      }
    } finally {
      await i18n.changeLanguage('en');
    }
  });

  it.each(WIDTHS)('the month’s moons fit the band, at most 3 pt apart, at %i pt (they ran off an SE’s screen)', (width) => {
    at(width, 1);
    for (const length of [29, 30]) {
      const month = {
        phase: { kind: 'eid', day: 1 },
        stats: { revisedDays: [1, 2], covered: 40 },
        dates: { start: '2027-02-08', eid: length === 30 ? '2027-03-10' : '2027-03-09' },
      };
      render(<RamadanRow month={month as never} onPress={jest.fn()} />);
      const strip = style('ramadan-moons-row-0');
      expect(strip.justifyContent).toBe('space-between');
      expect(strip.gap).toBeUndefined();
      expect(strip.maxWidth).toBe(length * 9 + (length - 1) * 3);
      const moons = screen.getAllByTestId(/^ramadan-moons-\d+$/, { includeHiddenElements: true });
      expect(moons).toHaveLength(length);
      const wide = moons.reduce((sum, m) => sum + (StyleSheet.flatten(m.props.style).width as number), 0);
      expect(wide).toBeLessThanOrEqual(rowInside(width, true));
      screen.unmount();
    }
  });

  it('the name and the line start where the language does: an explicit start, which turns in Arabic (iOS left them at the left)', () => {
    at(375, 1);
    render(<SectionRow title="Gaps" lines={['No gaps yet']} figure="6" unit="days away" onPress={jest.fn()} testID="row" />);
    for (const id of ['row-name', 'row-line']) expect(style(id).textAlign).toBe('left');
    screen.unmount();
    render(<RamadanRow month={longestRowCases().find((c) => c.month)!.month!} onPress={jest.fn()} />);
    for (const id of ['ramadan-row-name', 'ramadan-row-line']) expect(style(id).textAlign).toBe('left');
  });

  it('a row’s and the band’s own margins, padding, gaps and › are the ones measured', () => {
    at(320, 1);
    const v = consistencyRow(7, 7);
    render(<SectionRow title="Consistency" lines={['Mostly 5–7 AM']} figure={v.figure} unit={v.unit} onPress={jest.fn()} testID="row" />);
    const row = style('row');
    expect(320 - row.marginStart - row.paddingEnd - (row.paddingStart ?? 0) - (row.marginEnd ?? 0)).toBe(rowInside(320, false));
    expect(row.gap).toBe(ROW_GAP);
    screen.unmount();
    const month = { phase: { kind: 'during', day: 12, lastTen: false }, stats: { revisedDays: ['2027-02-08', '2027-02-09'], covered: 40 }, dates: { start: '2027-02-08', eid: '2027-03-10' } };
    render(<RamadanRow month={month as never} onPress={jest.fn()} />);
    const band = style('ramadan-row');
    expect([band.marginHorizontal, band.paddingHorizontal, band.borderWidth]).toEqual([RAMADAN_BAND.margin, RAMADAN_BAND.padding, RAMADAN_BAND.edge]);
    expect(style('ramadan-row-figure').maxWidth).toBe(`${FIGURE_MOST * 100}%`);
    // The name may wrap beside the crescent.
    expect(style('ramadan-row-name').flexShrink).toBe(1);
    expect(ROW_CHEVRON).toBe(16);
    // The band itself: the theme's gold, edged (THEME-6).
    const tokens = ramadanV2(false, mockPalette.accent);
    expect([band.backgroundColor, band.borderColor]).toEqual([tokens.band, tokens.bandEdge]);
    expect(band.borderRadius).toBeGreaterThan(0);
    expect(screen.getByTestId('ramadan-row-figure')).toHaveTextContent('2of 12 days');
  });
});

(measuring ? describe.skip : describe)('[ACT-37] the words', () => {
  it('in Arabic two of something is its one word, never the digit and the word («٢ أسبوعان»)', async () => {
    await inLanguage('ar', () => {
      expect(gapsRow(2)).toMatchObject({ figure: 'يومان', unit: 'دون مراجعة' });
      expect(gapsRow(14)).toMatchObject({ figure: 'أسبوعان', unit: 'دون مراجعة' });
      expect(gapsRow(61)).toMatchObject({ figure: 'شهران', unit: 'دون مراجعة' });
      expect(gapsRow(730)).toMatchObject({ figure: 'سنتان', unit: 'دون مراجعة' });
      expect(pagesRow(2)).toEqual({ figure: 'صفحتان', unit: null });
      const month = { phase: { kind: 'before', daysTo: 2 }, stats: { revisedDays: [], covered: 0 }, dates: { start: '2027-02-08', eid: '2027-03-10' } };
      expect(ramadanRowValue(month as never)).toMatchObject({ figure: 'يومان', unit: null });
    });
    expect(gapsRow(2)).toMatchObject({ figure: '2', unit: 'days away' });
    expect(pagesRow(2)).toEqual({ figure: '2', unit: 'pages' });
  });

  it('in Arabic every number is in Arabic-Indic digits, the percent sign too', async () => {
    await inLanguage('ar', () => {
      for (const c of longestRowCases()) for (const part of [c.name, c.figure, c.unit, ...c.lines]) expect(part ?? '').not.toMatch(/[0-9%]/);
    });
  });

  it('Pace’s line says the same as its page’s trend (ACT-40): "the same" when the two read the same, never down from itself', () => {
    const span = { before: 'the month before', lastWords: 'last 30 days' };
    expect(paceLines(1.84, 1.86, span)[0]).toBe('Down from 1.9 the month before');
    expect(paceLines(1.81, 1.84, span)[0]).toBe('The same as the month before');
    // Past 10 a pace is whole minutes: "Down from 10" under "10" said nothing.
    expect(paceLines(10.1, 10.4, span)[0]).toBe('The same as the month before');
    expect(paceLines(2.5, 2.1, span)[0]).toBe('Up from 2.1 the month before');
    expect(paceLines(2.1, null, span)[0]).toBe('Revising, last 30 days');
  });
});
