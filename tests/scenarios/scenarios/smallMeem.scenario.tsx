// The small meem the page doesn't have (WORD-2), where a person reads the Qur'an's words: a search's card, Recite's chips and
// phrases, a page's first words, and the lines that name an ayah by its words. What Copy and Share give keeps its text.
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { SearchVerseCard, hitShareText } from '../../../src/components/search/SearchVerseCard';
import { FirstWords } from '../../../src/components/v2/FirstWords';
import { WordChip } from '../../../src/components/reciteLive/WordChip';
import { Phrase } from '../../../src/components/reciteLive/MarkParts';
import { TakeDayRow } from '../../../src/components/reciteMemory/TakeRows';
import { HomeAyah } from '../../../src/components/home/feed/HomeAyah';
import { BeginnerAyah } from '../../../src/components/beginner/BeginnerAyah';
import { ayahForDay, HOME_AYAHS } from '../../../src/lib/homeAyah';
import { quranWords, wordsData } from '../../../src/lib/recite/__fixtures__/quranWords';
import { drawnArabic } from '../../../src/lib/recite/drawn';
import { firstWordsOfAyah, setQuranWordsForTests } from '../../../src/lib/recite/quranWords';
import { searchText } from '../../../src/lib/search/quranSearch';

jest.mock('../../../src/context/ThemeContext', () => ({
  useTheme: () => ({ isDark: false, palette: new Proxy({}, { get: () => '#000000' }), theme: new Proxy({}, { get: () => '#000000' }) }),
}));
jest.mock('../../../src/lib/translation', () => ({
  ...jest.requireActual('../../../src/lib/translation'),
  getVerseTranslation: () => new Promise(() => undefined),
  peekVerseTranslation: () => null,
}));
// The beginner's Home asks for the ayah's meaning: none here, and nothing is fetched.
jest.mock('../../../src/lib/saheeh', () => ({
  ...jest.requireActual('../../../src/lib/saheeh'),
  getSaheehVerse: () => new Promise(() => undefined),
  peekSaheehVerse: () => null,
}));

const words = quranWords();
const DAMMATAN = 'ٌ';
const FATHATAN = 'ً';
const KASRATAN = 'ٍ';
const HIGH = 'ۢ';
const LOW = 'ۭ';
/** The pairs an open tanween is written with, none of which may be drawn; and iqlab's, which all are. */
const OPEN = [FATHATAN + LOW, DAMMATAN + LOW, KASRATAN + HIGH];
const IQLAB = [FATHATAN + HIGH, DAMMATAN + HIGH, KASRATAN + LOW];
/** Both meems, to compare the rest of a line. */
const OPEN_SIGN = new RegExp(`[${HIGH}${LOW}]`);
const count = (text: string, pairs: string[]) => pairs.reduce((n, p) => n + text.split(p).length - 1, 0);

const textOf = (n: unknown): string => {
  if (Array.isArray(n)) return n.map(textOf).join('');
  if (typeof n === 'string' || typeof n === 'number') return String(n);
  return n && typeof n === 'object' && 'props' in n ? textOf((n as { props: { children?: unknown } }).props.children) : '';
};
type Json = null | string | Json[] | { props?: { accessibilityLabel?: unknown }; children?: Json[] | null };
const flat = (n: Json): string => {
  if (n == null) return '';
  if (typeof n === 'string') return n;
  return (Array.isArray(n) ? n : (n.children ?? [])).map(flat).join('');
};
const labels = (n: Json): string => {
  if (n == null || typeof n === 'string') return '';
  if (Array.isArray(n)) return n.map(labels).join('\n');
  return [String(n.props?.accessibilityLabel ?? ''), ...(n.children ?? []).map(labels)].join('\n');
};
const drawn = () => flat(screen.toJSON() as Json);
/** Al-Baqarah 10: two open tanweens (a sickness, twice), and iqlab's (a painful punishment, for...). */
const [from, to] = words.verseRange(2, 10);
const ayah = Array.from({ length: to - from }, (_, i) => words.uthmani(from + i));

it('[WORD-2] a search’s card draws no small meem the page doesn’t have, keeps iqlab’s, and Copy and Share give the text as it was', () => {
  expect([count(ayah.join(' '), OPEN), count(ayah.join(' '), IQLAB)]).toEqual([2, 1]);
  const hit = searchText(words, 'في قلوبهم مرض فزادهم الله مرضا', 2000).hits.find((h) => h.sura === 2 && h.ayah === 10)!;
  render(<SearchVerseCard hit={hit} matched={new Set()} words={words} load={false} onOpen={() => undefined} onShare={() => undefined} onCopy={() => undefined} />);
  const shown = textOf(screen.getByTestId('search-verse-arabic'));
  expect([count(shown, OPEN), count(shown, IQLAB)]).toEqual([0, 1]);
  // Its pause marks aside (WORD-4), the text is the words as they are.
  expect(hitShareText(words, hit).replace(/ [\u06D6-\u06DC]/g, '')).toContain(ayah.join(' '));
});

it('[WORD-2] so do Recite’s chips and phrases, and a page’s first words', () => {
  render(
    <>
      <WordChip text={ayah.join(' ')} fill="#000000" />
      <Phrase parts={ayah.map((text) => ({ text, role: 'context' }))} fill="#000000" />
      <FirstWords words={ayah.join(' ')} />
    </>,
  );
  const shown = drawn();
  expect([count(shown, OPEN), count(shown, IQLAB)]).toEqual([0, 3]);
});

it('[WORD-2] a line that names an ayah by its words is drawn so, and VoiceOver and TalkBack are given it as it was', () => {
  // Al-Baqarah 10's first four words: "in their hearts is sickness". A take that slipped into it, as Activity shows it.
  const first = firstWordsOfAyah(2, 10, words)!;
  expect(first).toBe(ayah.slice(0, 4).join(' '));
  expect(count(first, OPEN)).toBe(1);
  setQuranWordsForTests(wordsData());
  const from = words.verseFirstWord(2, 7);
  const mark = { id: 'm1', w: from + 1, kind: 'word', ayah: [2, 7], heard: 'x', into: { ayah: [2, 10], at: 0 } };
  const take = { id: 't1', kind: 'take', createdAt: 0, rev: 1, day: '2026-11-25', from, to: from + 20, secs: 60, marks: [mark], passed: [] };
  render(<TakeDayRow take={take as never} words={words} cleared={0} playable={false} onShow={() => undefined} onPlay={() => undefined} />);
  expect(drawn()).toContain(drawnArabic(first));
  expect(count(drawn(), OPEN)).toBe(0);
  expect(labels(screen.toJSON() as Json)).toContain(first);
});

it('[WORD-2] today’s ayah on both Homes, every one of the thirty: seven words of five ayahs lose the meem, nothing else does, the pause marks included', () => {
  const changed: string[] = [];
  for (const { sura, ayah: n, arabic } of HOME_AYAHS) {
    const day = [...Array(HOME_AYAHS.length).keys()]
      .map((i) => new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10))
      .find((d) => ayahForDay(d).arabic === arabic)!;
    for (const Ayah of [HomeAyah, BeginnerAyah]) {
      render(<Ayah day={day} onOpen={() => undefined} />);
      const shown = textOf(screen.getByTestId('home-ayah-arabic'));
      expect([sura, n, count(shown, OPEN)]).toEqual([sura, n, 0]);
      // Word by word the list's own, apart from the sign.
      expect(shown.split(OPEN_SIGN).join('')).toBe(arabic.split(OPEN_SIGN).join(''));
      expect(count(shown, IQLAB)).toBe(count(arabic, IQLAB));
      if (Ayah === HomeAyah) arabic.split(' ').forEach((w, i) => w !== shown.split(' ')[i] && changed.push(`${sura}:${n}`));
      screen.unmount();
    }
  }
  expect(changed.sort()).toEqual(['2:201', '2:201', '33:41', '33:41', '38:29', '54:17', '94:6']);
});

// Every other place that draws the Qur'an's words does it through drawnArabic. A file that uses the Qur'an's text style without
// it is either listed here, with why, or it draws the meem.
const NOT_THE_QURANS_WORDS: Record<string, string> = {
  'src/components/reciteCheck/ReciteCheckNotice.tsx': 'a notice in Arabic, not the Qur’an’s text',
  'src/components/reciteLive/HasbukNote.tsx': 'one fixed word, with no tanween',
  'src/screens/auth/AuthScreen.tsx': 'the basmala',
  'src/screens/auth/b/SignInWelcomeScreen.tsx': 'the basmala',
  'src/screens/read/QuranSearchScreen.tsx': 'what was heard or typed, not the Qur’an’s text',
  'src/screens/read/ReadIndexScreen.tsx': 'the surahs’ names',
  'src/components/reciteLive/MarkCard.tsx': 'the mark’s card is being rebuilt without it (RECITE-37)',
  'src/theme/v2.ts': 'the style itself',
};
// A file that draws the Qur'an's words with AyahArabic (which uses drawnArabic) may still have the style for a surah's name: that one
// use is named here, and any other in the file still fails.
const A_SURAHS_NAME: Record<string, RegExp> = {
  'src/components/verse/VerseSheet.tsx': /^ *surahArabic: \{ \.\.\.arabicFullV2\(.*$/m,
};
it('[WORD-2] every screen that writes the Qur’an’s words draws them through the one helper', () => {
  const root = join(__dirname, '../../..');
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) {
        if (name !== '__tests__' && name !== '__fixtures__' && name !== '__perf__') walk(path);
      } else if (/\.tsx?$/.test(name)) files.push(path);
    }
  };
  walk(join(root, 'src'));
  const missing = files.flatMap((path) => {
    const ref = relative(root, path);
    const name = A_SURAHS_NAME[ref];
    const whole = readFileSync(path, 'utf8');
    const text = name ? whole.replace(name, '') : whole;
    // The exception goes when what it names does.
    if (name) expect([ref, text !== whole, /<AyahArabic\b/.test(text)]).toEqual([ref, true, true]);
    return /\barabicFullV2\(/.test(text) && !/\bdrawnArabic\(/.test(text) && !NOT_THE_QURANS_WORDS[ref] ? [ref] : [];
  });
  expect(missing).toEqual([]);
});
