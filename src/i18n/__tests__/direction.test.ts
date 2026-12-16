import { I18nManager } from 'react-native';
import { backChevron, backIcon, chevron, forwardIcon, rtlWordsStart, startInput, startOfDirection, wordsDirection, wordsStart } from '../direction';
import { HELP_INLINE_ICONS } from '../../lib/help/topics';

describe('chevrons', () => {
  it('point the way the text reads', () => {
    expect(I18nManager.isRTL).toBe(false);
    expect([chevron(), backChevron()]).toEqual(['›', '‹']);
  });

  it('turn round right to left', () => {
    const spy = jest.replaceProperty(I18nManager, 'isRTL', true);
    expect([chevron(), backChevron()]).toEqual(['‹', '›']);
    spy.restore();
  });
});

describe('chevron icons (an icon is a glyph: React Native mirrors rows in RTL, not icons)', () => {
  it('point the way the layout reads', () => {
    expect([forwardIcon(), backIcon()]).toEqual(['chevron-forward', 'chevron-back']);
    expect([HELP_INLINE_ICONS.next, HELP_INLINE_ICONS.back]).toEqual(['chevron-forward', 'chevron-back']);
  });

  it('turn round right to left: "next" points left, back points right, in the help’s icons too', () => {
    const spy = jest.replaceProperty(I18nManager, 'isRTL', true);
    expect([forwardIcon(), backIcon()]).toEqual(['chevron-back', 'chevron-forward']);
    expect([HELP_INLINE_ICONS.next, HELP_INLINE_ICONS.back]).toEqual(['chevron-back', 'chevron-forward']);
    spy.restore();
  });
});

describe('words that aren’t the app’s own (LANG-3)', () => {
  it('read the way their first letter that says does', () => {
    expect(wordsDirection('Revise Juz 30 first.')).toBe('ltr');
    expect(wordsDirection('راجع الجزء ٣٠ أولًا')).toBe('rtl');
    expect(wordsDirection('“٣٠” then English')).toBe('ltr'); // digits and quotes don't say
    expect(wordsDirection('30 — الملك')).toBe('rtl');
    expect(wordsDirection('שלום')).toBe('rtl');
    expect(wordsDirection('Привет')).toBe('ltr');
    expect(wordsDirection('हिन्दी')).toBe('ltr');
    expect(wordsDirection('中文')).toBe('ltr');
    expect(wordsDirection('ﷲ')).toBe('rtl'); // a presentation form
    expect(wordsDirection('12:30 · 🎉')).toBeUndefined();
    expect(wordsDirection('')).toBeUndefined();
  });

  it('right to left: Arabic starts at the right, English at the left (the value React Native turns round), none where the app does', () => {
    expect(wordsStart('راجع الجزء ٣٠', true)).toEqual({ textAlign: 'left' });
    expect(wordsStart('Revise Juz 30', true)).toEqual({ textAlign: 'right' });
    expect(wordsStart('12:30', true)).toEqual({ textAlign: 'left' });
    expect(wordsStart(undefined, true)).toEqual({ textAlign: 'left' });
    expect(startOfDirection('ltr', true)).toEqual({ textAlign: 'right' });
    expect(startOfDirection('rtl', true)).toEqual({ textAlign: 'left' });
  });

  it('[LANG-5] in English: Arabic words start at the right; English words, and words with no letters, as they always were', () => {
    expect(I18nManager.isRTL).toBe(false);
    for (const words of ['Revise Juz 30', '12:30', '', undefined]) {
      expect(wordsStart(words)).toBeNull();
      expect(wordsStart(words, false)).toBeNull();
    }
    expect(wordsStart('راجع الجزء ٣٠')).toEqual({ textAlign: 'right' });
    expect(wordsStart('٣٠ — راجع', false)).toEqual({ textAlign: 'right' });
    expect(startOfDirection('rtl')).toEqual({ textAlign: 'right' });
    expect(startOfDirection('ltr', false)).toBeNull();
    expect(startOfDirection(undefined, false)).toBeNull();
  });
});

describe('a line of Arabic script in a box of its own (LANG-3)', () => {
  it('is at the right in either app: told right in English, left right to left (React Native turns it round)', () => {
    expect(rtlWordsStart(false)).toEqual({ textAlign: 'right' });
    expect(rtlWordsStart()).toEqual({ textAlign: 'right' });
    expect(rtlWordsStart(true)).toEqual({ textAlign: 'left' });
  });
});

describe('startInput (LANG-3)', () => {
  it('right to left a text field is told right (its left and right are the screen’s own); in English nothing at all', () => {
    expect(startInput(true)).toEqual({ textAlign: 'right' });
    expect(startInput(false)).toBeNull();
    expect(startInput()).toBeNull();
  });
});
