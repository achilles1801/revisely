// The line under the beginner's list breaks only between its two phrases, never inside one (BEHAVIOUR.md BEGIN-1,
// BEGIN-9; Majd's rule: rows and lines never wrap or clip badly on real devices). At the largest text on an SE it read
// "4 surahs" / "chosen · Choose another" and "Know another" / "surah? Choose from all 114" (25-beginner-picker, run
// 46213385142). Each phrase is held whole and fits a line on an SE at the largest it grows to, in English and Arabic.
import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { paletteV2, layoutV2 } from '../../../theme/v2';
import { textWidth } from '../../../../jest/textWidth';
import { t } from '../../../i18n';
import { beginner as ar } from '../../../i18n/ar/beginner';
import { MoreLine } from '../MoreLine';
import { SURAH_ROW_MAX_SCALE } from '../ShortSurahList';

const mockPalette = paletteV2(false, 'indigo');
jest.mock('../../../context/ThemeContext', () => ({ useTheme: () => ({ palette: mockPalette, theme: mockPalette, isDark: false }) }));

/** The narrowest iPhone the app runs on (SE, 1st generation: 320pt) less the screen's gutters. */
const ROOM = 320 - 2 * layoutV2.gutter;
const NBSP = ' ';
const ar114 = '١١٤';
const fill = (s: string, values: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k) => values[k]);
// The Arabic strings are typed as optional (a missing key shows in English): these ones are there.
const AR = ar.surahs as Record<string, string>;

/** The line's pairs: nothing chosen, one, and the most; English, then Arabic (as the app shows it, Arabic digits). */
const PAIRS: { lang: 'en' | 'ar'; lead: string; action: string; strong: boolean }[] = [
  { lang: 'en', lead: t('beginner.surahs.moreLead'), action: t('beginner.surahs.more', { n: '114' }), strong: false },
  { lang: 'en', lead: t('beginner.surahs.chosen', { count: 1 }), action: t('beginner.surahs.another'), strong: true },
  { lang: 'en', lead: t('beginner.surahs.chosen', { count: 114 }), action: t('beginner.surahs.another'), strong: true },
  { lang: 'ar', lead: AR.moreLead, action: fill(AR.more, { n: ar114 }), strong: false },
  { lang: 'ar', lead: AR.chosen_one, action: AR.another, strong: true },
  { lang: 'ar', lead: fill(AR.chosen_many, { count: ar114 }), action: AR.another, strong: true },
];

/** A phrase's width at 15pt and the largest scale: English measured (13pt widths × 15/13, an upper bound); Arabic at a
 * generous 0.6em a letter (its letters join and run narrower). */
function width(lang: 'en' | 'ar', phrase: string): number {
  if (lang === 'en') return textWidth(phrase, 'meta@13', SURAH_ROW_MAX_SCALE) * (15 / 13);
  return [...phrase].length * 15 * 0.6 * SURAH_ROW_MAX_SCALE;
}

const kids = (el: { props: { children?: unknown } }): string => {
  const c = el.props.children;
  return (Array.isArray(c) ? c : [c]).filter((x) => typeof x === 'string').join('');
};

describe('[BEGIN-1] [BEGIN-9] the line under the list breaks between its phrases, never inside one', () => {
  it.each(PAIRS)('$lang: “$lead” and “$action” each stay whole', ({ lead, action, strong }) => {
    render(<MoreLine lead={lead} action={action} strong={strong} onPress={() => undefined} />);
    const summary = kids(screen.getByTestId('beginner-surahs-summary'));
    const link = kids(screen.getByTestId('beginner-more-action'));
    // No breakable space inside either phrase: each of its spaces is a no-break one.
    expect(summary).toBe(lead.split(' ').join(NBSP));
    expect(link).toBe(action.split(' ').join(NBSP));
    expect(summary.includes(' ') || link.includes(' ')).toBe(false);
    // The one break between them: after the dot when something's chosen (the dot kept with the count), else after the question.
    const line = screen.getByTestId('beginner-more-line');
    const between = (line.props.children as unknown[]).filter((x) => typeof x === 'string').join('');
    expect(between).toBe(strong ? `${NBSP}· ` : ' ');
    // Not held to a number of lines: the second phrase takes the next line.
    expect(line.props.numberOfLines).toBeUndefined();
    expect(StyleSheet.flatten(line.props.style).textAlign).toBe('center');
  });

  it.each(PAIRS)('$lang: each phrase fits a line on an SE at the largest it grows to (“$lead”)', ({ lang, lead, action, strong }) => {
    expect(width(lang, strong ? `${lead} ·` : lead)).toBeLessThanOrEqual(ROOM);
    expect(width(lang, action)).toBeLessThanOrEqual(ROOM);
  });
});
