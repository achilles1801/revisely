// Every Activity row as it is drawn (BEHAVIOUR.md ACT-37; Majd, Nov 27 2026: "the consistency text on the right as u can see
// is too much and starts to break the formatting -- this should never happen for any of them"; "nothing ever clips"), in
// English and Arabic, at a 320 pt screen (a zoomed SE), an SE, a Pro and a Pro Max, from the usual text size to the largest a row
// allows: the name, the figure and its words are one line each, side by side wherever there is room, and nothing is cut. Measured
// with the system font's own widths (jest/textWidth, jest/arabicWidth) over everything a row can show (lib/e2e/activityRowCases).
// What a phone draws of the longest of them: flow 27 (an SE, its largest text, both languages).
import React from 'react';
import { execFileSync } from 'child_process';
import { writeFileSync } from 'fs';
import { join } from 'path';
import { Dimensions, StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { arabicWidth } from '../../../../jest/arabicWidth';
import { arabicRowPieces } from '../../../../jest/rowVocabulary';
import { textWidth } from '../../../../jest/textWidth';
import {
  consistencyRow,
  FIGURE_GAP,
  pagesRow,
  RAMADAN_CRESCENT,
  RAMADAN_FIGURE,
  ROW_CHEVRON,
  ROW_CHEVRON_GAP,
  ROW_GAP,
  rowInside,
  rowStacks,
  awayRow,
} from '../../../lib/activityRowValues';
import { everyRowCase, figureStyle, longestRowCases, nameStyle, rowCuts, rowFit, type RowCase, type RowName, type RowStyle } from '../../../lib/e2e/activityRowCases';
import { i18n } from '../../../i18n';
import { RamadanRow, ramadanRowValue } from '../../ramadan/RamadanRow';
import { ROW_MIN_HEIGHT, SectionRow } from '../SectionRow';
import { CHROME_MAX_SCALE } from '../ChromeText';
import { paletteV2, ramadanV2 } from '../../../theme/v2';

const mockPalette = paletteV2(false, 'indigo');
jest.mock('../../../context/ThemeContext', () => ({ useTheme: () => ({ palette: mockPalette, theme: mockPalette, isDark: false }) }));

/** A 320 pt screen (Display Zoom on an SE), an SE, the Pros, a Plus, a Pro Max. */
const WIDTHS = [320, 375, 390, 393, 402, 430, 440];
/** Every text size iOS offers from the usual up, as a row draws them: it stops at CHROME_MAX_SCALE. */
const SCALES = [1, 1.12, 1.24, 1.35, 1.65, 2, 2.4, 2.8, 3.12].map((s) => Math.min(s, CHROME_MAX_SCALE));
/** A figure at the largest text is spaced a little wider than 1.4× its usual width (SF Pro's Display sizes). */
const FIGURE_AT_LARGEST = 1.02;

type Lang = 'en' | 'ar';
const measure = (lang: Lang) => (text: string, style: RowStyle, scale: number) =>
  (lang === 'ar' ? arabicWidth(text, style, scale) : textWidth(text, style, scale)) * (style.startsWith('figure') && scale > 1 ? FIGURE_AT_LARGEST : 1);
const fit = (c: RowCase, lang: Lang, width: number, scale: number) => rowFit(c, width, scale, (text, style) => measure(lang)(text, style, scale));

async function inLanguage<T>(lang: Lang, run: () => T): Promise<T> {
  await i18n.changeLanguage(lang);
  try {
    return run();
  } finally {
    await i18n.changeLanguage('en');
  }
}

// Measuring again (a Mac): every run of letters and every other character the rows and the panel can write in Arabic, listed
// from their own strings (jest/rowVocabulary), not from the cases below.
const measuring = process.env.MEASURE_ARABIC === '1';
(measuring ? it : it.skip)('measures the Arabic (jest/sfArabic.json)', async () => {
  const pieces = await inLanguage('ar', () => arabicRowPieces());
  const root = join(__dirname, '../../../..');
  const out = execFileSync('swift', [join(root, 'scripts/measure-sf-arabic.swift')], { input: JSON.stringify([...pieces].sort()), maxBuffer: 1 << 26 });
  writeFileSync(join(root, 'jest/sfArabic.json'), `${JSON.stringify(JSON.parse(out.toString()), null, 1)}\n`);
});

(measuring ? describe.skip : describe)('[ACT-37] whatever a row shows, nothing of it is cut or wraps', () => {
  it.each<[Lang]>([['en'], ['ar']])('%s: the whole name on one line beside the figure and its words, for every row, width and text size', async (lang) => {
    await inLanguage(lang, () => {
      const cases = [...everyRowCase(), ...longestRowCases()];
      expect(cases.length).toBeGreaterThan(250);
      const bad = new Set<string>();
      for (const c of cases)
        for (const width of WIDTHS)
          for (const scale of new Set(SCALES)) for (const cut of rowCuts(c, fit(c, lang, width, scale), width)) bad.add(`${c.row} at ${width} pt, text ×${scale}: ${cut}`);
      expect([...bad].slice(0, 12)).toEqual([]);
    });
  });

  it('side by side at the usual text on every phone, and at any text on a Pro Max; under the figure on an SE at its largest', () => {
    for (const width of WIDTHS) expect(rowStacks(width, 1)).toBe(false);
    for (const scale of SCALES) expect(rowStacks(440, scale)).toBe(false);
    expect(rowStacks(375, 3.12)).toBe(true);
    expect(rowStacks(320, 1.12)).toBe(true);
  });

  it('every row at once: the choice reads the screen and the text size alone, never a row’s own words', () => {
    expect(rowStacks.length).toBe(2);
  });

  it.each<[Lang]>([['en'], ['ar']])('%s: the board (flow 27) draws the longest figure and words of each row', async (lang) => {
    await inLanguage(lang, () => {
      const w = measure(lang);
      const longest = (cases: RowCase[], row: RowName, part: 'figure' | 'unit' | 'name', style: (c: RowCase) => RowStyle) =>
        Math.max(0, ...cases.filter((c) => c.row === row && c[part]).map((c) => w(c[part]!, style(c), 1)));
      const every = everyRowCase();
      const drawn = longestRowCases();
      for (const row of new Set(every.map((c) => c.row)))
        for (const [part, style] of [['name', nameStyle], ['figure', figureStyle], ['unit', () => 'meta@13' as const]] as const) {
          const said = `${row}'s ${part}`;
          expect({ said, drawn: longest(drawn, row, part, style) >= longest(every, row, part, style) - 0.5 }).toEqual({ said, drawn: true });
        }
    });
  });

  it('the old words are what broke it: Consistency’s and Gaps’ longer forms don’t fit', () => {
    const old = (figure: string, unit: string): RowCase => ({ row: 'consistency', name: 'Consistency', figure, unit });
    for (const c of [
      old('7', 'of the last 7 days · 8 of 9 since 19 November'),
      old('Today', 'you revised, after a 12-day gap'),
      old('Over 3 weeks', 'since your last revision, on 24 Oct'),
    ])
      expect(rowCuts(c, fit(c, 'en', 320, 1), 320)).toHaveLength(1);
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

  it.each<[Lang]>([['en'], ['ar']])('%s: every longest row, at the usual text and the largest, on an SE and a Pro Max: each part one line, the name whole', async (lang) => {
    await i18n.changeLanguage(lang);
    try {
      for (const [width, scale] of [[375, 1], [375, 3.12], [440, 1], [440, 3.12]]) {
        at(width, scale);
        for (const c of longestRowCases()) {
          const id = c.row === 'ramadan' ? 'ramadan-row' : 'row';
          render(c.month ? <RamadanRow month={c.month} onPress={jest.fn()} /> : <SectionRow title={c.name} figure={c.figure} unit={c.unit} red={c.red} onPress={jest.fn()} testID="row" />);
          for (const [part, said] of [['name', c.name], ['number', c.figure], ['unit', c.unit]] as const) {
            const el = screen.queryByTestId(`${id}-${part}`);
            if (!said) {
              expect(el).toBeNull();
              continue;
            }
            expect(el).toHaveTextContent(said);
            expect(el!.props.numberOfLines).toBe(1);
            expect(el!.props.maxFontSizeMultiplier).toBe(CHROME_MAX_SCALE);
          }
          // No grey line under the name (ACT-45).
          expect(screen.queryByTestId(`${id}-line`)).toBeNull();
          const f = style(`${id}-figure`);
          expect(f.flexDirection).toBe(rowStacks(width, scale) ? 'column' : 'row');
          if (!rowStacks(width, scale)) expect(f.gap).toBe(FIGURE_GAP);
          screen.unmount();
        }
      }
    } finally {
      await i18n.changeLanguage('en');
    }
  });

  it.each(WIDTHS)('the month’s moons fit the row, at most 3.2 pt apart, at %i pt (they ran off an SE’s screen)', (width) => {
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
      expect(strip.maxWidth).toBeCloseTo(length * 9 + (length - 1) * 3.2);
      const moons = screen.getAllByTestId(/^ramadan-moons-\d+$/, { includeHiddenElements: true });
      expect(moons).toHaveLength(length);
      const wide = moons.reduce((sum, m) => sum + (StyleSheet.flatten(m.props.style).width as number), 0);
      expect(wide).toBeLessThanOrEqual(rowInside(width));
      screen.unmount();
    }
  });

  it('the name starts where the language does: an explicit start, which turns in Arabic (iOS left it at the left)', () => {
    at(375, 1);
    render(<SectionRow title="Gaps" figure="6" unit="days away" onPress={jest.fn()} testID="row" />);
    expect(style('row-name').textAlign).toBe('left');
    screen.unmount();
    render(<RamadanRow month={longestRowCases().find((c) => c.month)!.month!} onPress={jest.fn()} />);
    expect(style('ramadan-row-name').textAlign).toBe('left');
  });

  it('a row’s margins, gaps and › are the ones measured, and the Ramadan row’s are a row’s (THEME-6): its edges, its hairline, no band', () => {
    at(320, 1);
    const v = consistencyRow(7, 7);
    render(<SectionRow title="Consistency" figure={v.figure} unit={v.unit} onPress={jest.fn()} testID="row" />);
    const row = style('row');
    const inside = (s: { marginStart: number; paddingEnd: number; paddingStart?: number; marginEnd?: number }) => 320 - s.marginStart - s.paddingEnd - (s.paddingStart ?? 0) - (s.marginEnd ?? 0);
    expect(inside(row)).toBe(rowInside(320));
    expect(row.gap).toBe(ROW_GAP);
    expect(row.minHeight).toBe(ROW_MIN_HEIGHT);
    // A row is a tap among six others: no smaller than this (Apple's 44 would put Pace under Revo's button on a Pro Max).
    expect(ROW_MIN_HEIGHT).toBeGreaterThanOrEqual(40);
    screen.unmount();
    const month = { phase: { kind: 'during', day: 12, lastTen: false }, stats: { revisedDays: ['2027-02-08', '2027-02-09'], covered: 40 }, dates: { start: '2027-02-08', eid: '2027-03-10' } };
    render(<RamadanRow month={month as never} onPress={jest.fn()} />);
    const ramadan = style('ramadan-row');
    expect(inside(ramadan)).toBe(rowInside(320));
    expect(ramadan.backgroundColor).toBeUndefined();
    expect(ramadan.borderWidth ?? ramadan.borderRadius).toBeUndefined();
    expect([ramadan.borderBottomWidth, ramadan.borderBottomColor]).toEqual([row.borderBottomWidth, row.borderBottomColor]);
    // Its name in gold (Majd, Nov 29 2026: "name in gold too"), its figure in ink like the rest.
    expect(style('ramadan-row-name').color).toBe(ramadanV2(false, mockPalette.accent).goldText);
    expect(style('ramadan-row-number').color).toBe(mockPalette.text);
    expect(style('ramadan-row-number').fontSize).toBe(RAMADAN_FIGURE);
    expect(screen.getByTestId('ramadan-row-figure')).toHaveTextContent('2of 12 days');
    expect(screen.getByTestId('ramadan-row').props.accessibilityLabel).toBe('Ramadan, 2 of 12 days');
    expect([ROW_CHEVRON, ROW_CHEVRON_GAP, RAMADAN_CRESCENT.size, RAMADAN_CRESCENT.gap]).toEqual([15, 8, 15, 7]);
  });

  it('a range with no take: Recitation’s row says so at its end', () => {
    at(375, 1);
    render(<SectionRow title="Recitation" unit="No takes" onPress={jest.fn()} testID="row" />);
    expect(screen.queryByTestId('row-number')).toBeNull();
    expect(screen.getByTestId('row-unit')).toHaveTextContent('No takes');
    expect(screen.getByTestId('row').props.accessibilityLabel).toBe('Recitation, No takes');
  });
});

(measuring ? describe.skip : describe)('[ACT-37] the words', () => {
  it('in Arabic two of something is its one word, never the digit and the word («٢ أسبوعان»)', async () => {
    await inLanguage('ar', () => {
      expect(awayRow(2)).toMatchObject({ figure: 'يومان', unit: 'دون مراجعة' });
      expect(awayRow(14)).toMatchObject({ figure: 'أسبوعان', unit: 'دون مراجعة' });
      expect(awayRow(61)).toMatchObject({ figure: 'شهران', unit: 'دون مراجعة' });
      expect(awayRow(730)).toMatchObject({ figure: 'سنتان', unit: 'دون مراجعة' });
      expect(pagesRow(2)).toEqual({ figure: 'صفحتان', unit: null });
      const month = { phase: { kind: 'before', daysTo: 2 }, stats: { revisedDays: [], covered: 0 }, dates: { start: '2027-02-08', eid: '2027-03-10' } };
      expect(ramadanRowValue(month as never)).toMatchObject({ figure: 'يومان', unit: null });
    });
    expect(awayRow(2)).toMatchObject({ figure: '2', unit: 'days away' });
    expect(pagesRow(2)).toEqual({ figure: '2', unit: 'pages' });
  });

  it('in Arabic every number is in Arabic-Indic digits, the percent sign too', async () => {
    await inLanguage('ar', () => {
      for (const c of longestRowCases()) for (const part of [c.name, c.figure, c.unit]) expect(part ?? '').not.toMatch(/[0-9%]/);
    });
  });
});
