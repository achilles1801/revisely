// "Learn new surahs" in Settings (BEHAVIOUR.md BEGIN-11) is one of Settings' rows (SET-6), and fits an SE at the largest
// text, in English and Arabic: no word of it is broken, and the whole row shows at once (uncapped, it was taller than the
// screen; run 46245308503).
import React from 'react';
import { Dimensions, StyleSheet, Text } from 'react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { paletteV2, typeV2 } from '../../../theme/v2';
import { textWidth } from '../../../../jest/textWidth';
import { t } from '../../../i18n';
import { START_TEXT } from '../../../i18n/direction';
import { beginner as ar } from '../../../i18n/ar/beginner';
import { LearnSurahsRow } from '../LearnSurahsRow';
import { SETTINGS_NAME_SCALE, SETTINGS_TEXT_SCALE } from '../SettingsRow';

const mockPalette = paletteV2(false, 'indigo');
jest.mock('../../../context/ThemeContext', () => ({ useTheme: () => ({ palette: mockPalette, theme: mockPalette, isDark: false }) }));
jest.mock('@expo/vector-icons', () => {
  const { Text: T } = require('react-native');
  return { Ionicons: ({ name }: { name: string }) => <T>{name}</T> };
});

// useWindowDimensions reads Dimensions.get (Jest's own is 750 pt wide at text ×2).
let dims: jest.SpyInstance | null = null;
function at(width: number, fontScale: number) {
  dims?.mockRestore();
  dims = jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height: 667, scale: 2, fontScale });
}
beforeEach(() => at(375, 1));
afterEach(() => {
  dims?.mockRestore();
  dims = null;
});

const AX5 = 3.1;
/** The narrowest iPhone the app runs on (SE, 1st generation) and the SE the E2E boards use. */
const WIDTHS = [320, 375];
/** Beside its name at the largest text: the gutters, the icon, two gaps and the switch; beside its line: the gutters, the
 *  icon's room and the switch's (SettingsRow). */
const NAME_SIDES = 2 * 16 + 24 + 2 * 16 + 63;
const LINE_SIDES = 2 * 16 + 40 + 80;
/** What shows between its bars on that phone: 568 less the status bar (20), the top bar (48) and the tab bar (64, over). */
const SE_BETWEEN_BARS = 568 - 20 - 48 - 64;
const AR = ar.setting as Record<string, string>;
const size = (s: object) => StyleSheet.flatten(s) as { fontSize: number; lineHeight?: number };

/** A run of words' width at the largest they grow to: English measured (title@17 semibold is an upper bound for body). */
function width(lang: 'en' | 'ar', words: string, kind: 'body' | 'meta'): number {
  const pt = size(typeV2[kind]).fontSize;
  const scale = kind === 'body' ? SETTINGS_NAME_SCALE : SETTINGS_TEXT_SCALE;
  if (lang === 'ar') return [...words].length * pt * 0.6 * scale;
  return kind === 'body' ? textWidth(words, 'title@17', scale) * (pt / 17) : textWidth(words, 'meta@13', scale) * (pt / 13);
}

/** How many lines the words take, broken only between words. */
function lines(lang: 'en' | 'ar', text: string, kind: 'body' | 'meta', room: number): number {
  let n = 1;
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && width(lang, next, kind) > room) {
      n += 1;
      line = word;
    } else line = next;
  }
  return n;
}

const TEXTS: { lang: 'en' | 'ar'; title: string; line: string }[] = [
  ...(['line', 'lineDone', 'lineEnough'] as const).map((k) => ({ lang: 'en' as const, title: t('beginner.setting.title'), line: t(`beginner.setting.${k}`) })),
  ...['line', 'lineDone', 'lineEnough'].map((k) => ({ lang: 'ar' as const, title: AR.title, line: AR[k] })),
];
const row = (props: Partial<React.ComponentProps<typeof LearnSurahsRow>> = {}) => <LearnSurahsRow on done={false} enough={false} onChange={() => undefined} {...props} />;
const texts = () => within(screen.getByTestId('learn-surahs-row')).UNSAFE_getAllByType(Text);
const title = () => texts().find((el) => el.props.children === t('beginner.setting.title'))!;

describe('[BEGIN-11] Learn new surahs says only what its language shows', () => {
  it('in Arabic, where Home and Learn show no meaning (BEGIN-4, BEGIN-7: English only), no line promises one', () => {
    for (const words of [AR.line, AR.lineDone, AR.lineEnough]) expect(words).not.toMatch(/معنى|معاني/);
    for (const key of ['beginner.setting.line', 'beginner.setting.lineDone', 'beginner.setting.lineEnough'] as const) expect(t(key)).toContain('meaning');
  });
});

describe('[BEGIN-11] [SET-6] Learn new surahs is one of Settings’ rows, whole at the largest text', () => {
  it.each(WIDTHS)('%s wide: its words grow only as far as Settings’ do, on as many lines as they need', (w) => {
    at(w, AX5);
    render(row());
    expect([title().props.maxFontSizeMultiplier, title().props.numberOfLines]).toEqual([SETTINGS_NAME_SCALE, undefined]);
    const line = screen.getByTestId('learn-surahs-line').props;
    expect([line.maxFontSizeMultiplier, line.numberOfLines]).toEqual([SETTINGS_TEXT_SCALE, undefined]);
  });

  it.each(TEXTS)('$lang: no word is broken, and the whole row shows at once between an SE’s bars (“$line”)', ({ lang, title: name, line }) => {
    for (const w of WIDTHS) {
      for (const word of name.split(' ')) expect(width(lang, word, 'body')).toBeLessThanOrEqual(w - NAME_SIDES);
      for (const word of line.split(' ')) expect(width(lang, word, 'meta')).toBeLessThanOrEqual(w - LINE_SIDES);
    }
    const height = (kind: 'body' | 'meta', text: string, room: number) =>
      lines(lang, text, kind, room) * (size(typeV2[kind]).lineHeight ?? size(typeV2[kind]).fontSize * 1.3) * (kind === 'body' ? SETTINGS_NAME_SCALE : SETTINGS_TEXT_SCALE);
    expect(16 + height('body', name, WIDTHS[0] - NAME_SIDES) + height('meta', line, WIDTHS[0] - LINE_SIDES)).toBeLessThanOrEqual(SE_BETWEEN_BARS);
  });

  it.each([1, AX5])('at ×%s its words start beside its icon in Arabic too: iOS left them at the left of their column (run 46310853385)', (scale) => {
    at(375, scale);
    render(row());
    for (const el of [title(), screen.getByTestId('learn-surahs-line')]) expect(StyleSheet.flatten(el.props.style)).toMatchObject(START_TEXT);
  });

  it('says what it does, and with the path done what it still adds; the switch reports the choice', () => {
    const onChange = jest.fn();
    const { rerender } = render(row({ onChange }));
    expect(screen.getByTestId('learn-surahs-line').props.children).toBe('Home suggests the next short surah to learn, with each ayah’s meaning.');
    fireEvent(screen.getByTestId('learn-surahs-switch'), 'valueChange', false);
    expect(onChange).toHaveBeenCalledWith(false);
    rerender(row({ on: false, done: true, enough: true, onChange }));
    expect(screen.getByTestId('learn-surahs-line').props.children).toBe(
      'You’ve learned every surah on the path. Turned on, Home also shows how long today takes, and the meaning of today’s ayah when it’s on this phone.',
    );
    expect(screen.getByTestId('learn-surahs-switch').props.value).toBe(false);
  });

  it('[BEGIN-10] off with as much memorized outside the path as it holds, it says why; turned on, what it does', () => {
    const line = () => screen.getByTestId('learn-surahs-line').props.children;
    const { rerender } = render(row({ on: false, enough: true }));
    expect(line()).toBe('You already know as much as all the short surahs together. Turned on, Home suggests the next one to learn, with each ayah’s meaning.');
    rerender(row({ enough: true }));
    expect(line()).toBe('Home suggests the next short surah to learn, with each ayah’s meaning.');
    rerender(row({ on: false }));
    expect(line()).toBe('Home suggests the next short surah to learn, with each ayah’s meaning.');
  });
});
