// "Learn new surahs" in Settings (BEHAVIOUR.md BEGIN-11) fits an SE at the largest text, in English and Arabic: no word of
// it is broken, and the whole row shows at once (uncapped, it was taller than the screen; run 46245308503).
import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { paletteV2, typeV2 } from '../../../theme/v2';
import { textWidth } from '../../../../jest/textWidth';
import { t } from '../../../i18n';
import { START_TEXT } from '../../../i18n/direction';
import { beginner as ar } from '../../../i18n/ar/beginner';
import { LearnSurahsRow, LEARN_SURAHS_MAX_SCALE, LEARN_SURAHS_SIDES } from '../LearnSurahsRow';

const mockPalette = paletteV2(false, 'indigo');
jest.mock('../../../context/ThemeContext', () => ({ useTheme: () => ({ palette: mockPalette, theme: mockPalette, isDark: false }) }));
jest.mock('@expo/vector-icons', () => {
  const { Text: T } = require('react-native');
  return { Ionicons: ({ name }: { name: string }) => <T>{name}</T> };
});

/** The narrowest iPhone the app runs on (SE, 1st generation) and the SE the E2E boards use, less the row's sides. */
const ROOMS = [320 - LEARN_SURAHS_SIDES, 375 - LEARN_SURAHS_SIDES];
/** What shows between its bars on that phone: 568 less the status bar (20), the top bar (48) and the tab bar (64, over). */
const SE_BETWEEN_BARS = 568 - 20 - 48 - 64;
const AR = ar.setting as Record<string, string>;
const size = (s: object) => (StyleSheet.flatten(s) as { fontSize: number; lineHeight?: number });

/** A run of words' width at the largest the row grows to: English measured (title@17 semibold is an upper bound for body). */
function width(lang: 'en' | 'ar', words: string, kind: 'body' | 'meta'): number {
  const pt = size(typeV2[kind]).fontSize;
  if (lang === 'ar') return [...words].length * pt * 0.6 * LEARN_SURAHS_MAX_SCALE;
  return kind === 'body' ? textWidth(words, 'title@17', LEARN_SURAHS_MAX_SCALE) * (pt / 17) : textWidth(words, 'meta@13', LEARN_SURAHS_MAX_SCALE) * (pt / 13);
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
  { lang: 'en', title: t('beginner.setting.title'), line: t('beginner.setting.line') },
  { lang: 'en', title: t('beginner.setting.title'), line: t('beginner.setting.lineDone') },
  { lang: 'en', title: t('beginner.setting.title'), line: t('beginner.setting.lineEnough') },
  { lang: 'ar', title: AR.title, line: AR.line },
  { lang: 'ar', title: AR.title, line: AR.lineDone },
  { lang: 'ar', title: AR.title, line: AR.lineEnough },
];

describe('[BEGIN-11] Learn new surahs says only what its language shows', () => {
  it('in Arabic, where Home and Learn show no meaning (BEGIN-4, BEGIN-7: English only), no line promises one', () => {
    for (const words of [AR.line, AR.lineDone, AR.lineEnough]) expect(words).not.toMatch(/معنى|معاني/);
    for (const key of ['beginner.setting.line', 'beginner.setting.lineDone', 'beginner.setting.lineEnough'] as const) expect(t(key)).toContain('meaning');
  });
});

describe('[BEGIN-11] Learn new surahs fits at the largest text', () => {
  it('its words grow only so far', () => {
    render(<LearnSurahsRow on done={false} enough={false} onChange={() => undefined} />);
    for (const id of ['learn-surahs-title', 'learn-surahs-line']) {
      expect(screen.getByTestId(id).props.maxFontSizeMultiplier).toBe(LEARN_SURAHS_MAX_SCALE);
      expect(screen.getByTestId(id).props.numberOfLines).toBeUndefined();
    }
  });

  it.each(TEXTS)('$lang: no word is broken, and the whole row shows at once between an SE’s bars (“$line”)', ({ lang, title, line }) => {
    for (const room of ROOMS) {
      for (const word of title.split(' ')) expect(width(lang, word, 'body')).toBeLessThanOrEqual(room);
      for (const word of line.split(' ')) expect(width(lang, word, 'meta')).toBeLessThanOrEqual(room);
    }
    const height = (kind: 'body' | 'meta', text: string) =>
      lines(lang, text, kind, ROOMS[0]) * (size(typeV2[kind]).lineHeight ?? size(typeV2[kind]).fontSize * 1.3) * LEARN_SURAHS_MAX_SCALE;
    expect(24 + height('body', title) + height('meta', line)).toBeLessThanOrEqual(SE_BETWEEN_BARS);
  });

  it('its words start beside its icon in Arabic too: iOS left them at the left of their column (run 46310853385)', () => {
    render(<LearnSurahsRow on done={false} enough={false} onChange={() => undefined} />);
    for (const id of ['learn-surahs-title', 'learn-surahs-line']) {
      expect(StyleSheet.flatten(screen.getByTestId(id).props.style)).toMatchObject(START_TEXT);
    }
  });

  it('says what it does, and with the path done what it still adds; the switch reports the choice', () => {
    const onChange = jest.fn();
    const { rerender } = render(<LearnSurahsRow on done={false} enough={false} onChange={onChange} />);
    expect(screen.getByTestId('learn-surahs-line').props.children).toBe('Home suggests the next short surah to learn, with each ayah’s meaning.');
    fireEvent(screen.getByTestId('learn-surahs-switch'), 'valueChange', false);
    expect(onChange).toHaveBeenCalledWith(false);
    rerender(<LearnSurahsRow on={false} done enough onChange={onChange} />);
    expect(screen.getByTestId('learn-surahs-line').props.children).toBe(
      'You’ve learned every surah on the path. Turned on, Home also shows how long today takes and the meaning of today’s ayah.',
    );
    expect(screen.getByTestId('learn-surahs-switch').props.value).toBe(false);
  });

  it('[BEGIN-10] off with as much memorized outside the path as it holds, it says why; turned on, what it does', () => {
    const line = () => screen.getByTestId('learn-surahs-line').props.children;
    const { rerender } = render(<LearnSurahsRow on={false} done={false} enough onChange={() => undefined} />);
    expect(line()).toBe('You already know as much as all the short surahs together. Turned on, Home suggests the next one to learn, with each ayah’s meaning.');
    rerender(<LearnSurahsRow on done={false} enough onChange={() => undefined} />);
    expect(line()).toBe('Home suggests the next short surah to learn, with each ayah’s meaning.');
    rerender(<LearnSurahsRow on={false} done={false} enough={false} onChange={() => undefined} />);
    expect(line()).toBe('Home suggests the next short surah to learn, with each ayah’s meaning.');
  });
});
