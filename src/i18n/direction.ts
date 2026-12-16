// Which way the app lays out: the way its language reads, never the phone's.
//
// Android lays a React Native app out right to left on a phone set to Arabic, Persian, Urdu or
// Hebrew by itself: the manifest has supportsRtl and React Native allows RTL unless told not to.
// So until Nov 2026 the English app came out mirrored on those phones: rows, the tab swipe, the
// verse highlights and the mushaf's page order (BEHAVIOUR.md LANG-1). iOS only does it for an app
// that declares an RTL language, which Revisely doesn't yet.
//
// React Native reads the direction when the app starts, so a change applies from the next launch; a launch that
// started the wrong way restarts once, in the splash (restartForDirection, src/i18n/choice.ts).
import { I18nManager } from 'react-native';

/** Languages that read right to left. */
const RTL = new Set(['ar', 'fa', 'he', 'ur']);

export function isRTLLanguage(language: string): boolean {
  return RTL.has(language.toLowerCase().split(/[-_]/)[0]);
}

type DirectionManager = Pick<typeof I18nManager, 'allowRTL' | 'forceRTL' | 'isRTL'>;

/**
 * Sets the layout direction to the language's, from the next launch. Returns true when this
 * launch is laid out the other way (a phone set to Arabic, before its next start).
 */
export function syncLayoutDirection(language: string, manager: DirectionManager = I18nManager): boolean {
  const rtl = isRTLLanguage(language);
  manager.allowRTL(rtl);
  manager.forceRTL(rtl);
  return manager.isRTL !== rtl;
}

/**
 * LANG-1: whether a launch laid out the other way from its language restarts once, in the splash, so the first screen
 * reads the right way. That launch is the first on a phone whose language reads the other way (Android mirrors any
 * app on a phone set to Arabic; an iPhone in Arabic starts an Arabic app left to right), or the first after the phone's
 * language changed under "phone's language". Once per direction (`restartedFor`, the direction the last restart was
 * for): a restart that didn't take isn't tried again, so the app never loops. Never in tests or E2E builds (`pinned`).
 */
export function restartForDirection(
  wrongWay: boolean,
  wanted: 'rtl' | 'ltr',
  restartedFor: string | null,
  pinned: boolean,
): boolean {
  return wrongWay && !pinned && restartedFor !== wanted;
}

/**
 * Text that starts where its language does: right in Arabic. React Native turns 'left' to right in a right-to-left layout on
 * both platforms, so 'left' here is "start". A Text with no textAlign doesn't turn on iOS: it takes the app's declared
 * language's side, and Revisely declares no Arabic yet, so its Arabic stood at the left of its column (Nov 29 2026).
 */
export const START_TEXT = { textAlign: 'left' } as const;

/**
 * A text field that starts where its language does. Unlike a Text's, an input's left and right are the screen's own on both
 * platforms (React Native turns them only for a Text), so right to left it is told 'right', and in English nothing.
 */
export function startInput(rtl: boolean = I18nManager.isRTL): { textAlign: 'right' } | null {
  return rtl ? { textAlign: 'right' } : null;
}

/**
 * Letters of the scripts written right to left: Hebrew, Arabic (with its supplements), Syriac, Thaana, N'Ko, and Arabic's
 * presentation forms. Not Arabic's digits, its comma and number signs, or the harakat and the Qur'an's small marks: like
 * 0–9, they take the direction of what is around them.
 */
const RTL_LETTER = /[\u05D0-\u05FF\u0608\u060B\u060D\u061B-\u064A\u066D-\u066F\u0671-\u06D5\u06E5\u06E6\u06EE\u06EF\u06FA-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
/** Letters of the scripts written left to right: cased letters (Latin, Greek, Cyrillic, Armenian), then Indic to Tibetan, Georgian to Ethiopic, the Far East. */
const LTR_LETTER = /[\u0900-\u0FFF\u10A0-\u1FFF\u3040-\u9FFF\uAC00-\uD7AF]/;

/**
 * Which way some words read, by the first letter that says (Unicode's first strong character, as a phone decides a
 * paragraph's direction): right to left for Hebrew or Arabic script, left to right for any other letter, and undefined
 * when there is none (digits, punctuation, emoji).
 */
export function wordsDirection(words: string): 'rtl' | 'ltr' | undefined {
  for (const ch of words) {
    if (RTL_LETTER.test(ch)) return 'rtl';
    if (ch.toLowerCase() !== ch.toUpperCase() || LTR_LETTER.test(ch)) return 'ltr';
  }
  return undefined;
}

/**
 * Where words that aren't the app's own start: a note, a translation, Revo's answer, a tafsir. They start where their own
 * language does, Arabic at the right and English at the left, in either app (LANG-3, LANG-5). Right to left, React
 * Native turns 'left' and 'right' round, so 'right' there is the screen's left; words with no letters start where the
 * app's do. In English only Arabic words move: an iPhone put them at the left, as the app's language does, until
 * December 2026. English words, and words with no letters, are placed as they always were (null).
 */
export function startOfDirection(direction: 'rtl' | 'ltr' | undefined, rtl: boolean = I18nManager.isRTL): { textAlign: 'left' | 'right' } | null {
  if (!rtl) return direction === 'rtl' ? { textAlign: 'right' } : null;
  return direction === 'ltr' ? { textAlign: 'right' } : START_TEXT;
}

/**
 * A line of Arabic script in a box of its own (an ayah, a word of the Qur'an, a tafsir's text, a right-to-left
 * translation): at the right in either app. Told 'right', React Native drew it at the left in the Arabic app, which turns
 * left and right round (the verse sheet's ayah, Nov 30 2026), so right to left it is told 'left'.
 */
export function rtlWordsStart(rtl: boolean = I18nManager.isRTL): { textAlign: 'left' | 'right' } {
  return { textAlign: rtl ? 'left' : 'right' };
}

/** startOfDirection for the words themselves (wordsDirection). */
export function wordsStart(words: string | null | undefined, rtl: boolean = I18nManager.isRTL): { textAlign: 'left' | 'right' } | null {
  return startOfDirection(wordsDirection(words ?? ''), rtl);
}

/**
 * The › that ends a line leading somewhere ("Starts at Al-Mujadila ›"), pointing the way the
 * language reads: ‹ right to left. Text in src/i18n/en never holds one; the code adds it.
 */
export function chevron(): string {
  return I18nManager.isRTL ? '‹' : '›';
}

/** The ‹ that leads back (a previous month, a page back): › right to left. */
export function backChevron(): string {
  return I18nManager.isRTL ? '›' : '‹';
}

/**
 * A box placed `x` points from the screen's left edge whatever the direction: a menu or card positioned from a touch
 * or a verse's place on the page (window coordinates). React Native swaps left and right in RTL, so there it is `right`.
 */
export function fromLeftEdge(x: number, rtl: boolean = I18nManager.isRTL): { left: number } | { right: number } {
  return rtl ? { right: x } : { left: x };
}

/**
 * Ionicons' chevrons, pointing the way the layout reads: an icon is a glyph, so React Native doesn't mirror it in RTL
 * as it does a row. A "next" or "open" chevron points left right to left; a back one points right.
 */
export function forwardIcon(): 'chevron-forward' | 'chevron-back' {
  return I18nManager.isRTL ? 'chevron-back' : 'chevron-forward';
}

/** The back chevron's icon, pointing the way back: right in a right-to-left layout. */
export function backIcon(): 'chevron-forward' | 'chevron-back' {
  return I18nManager.isRTL ? 'chevron-forward' : 'chevron-back';
}
