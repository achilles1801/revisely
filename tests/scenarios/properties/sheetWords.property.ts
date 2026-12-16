// What the verse sheet shows and the reader's Copy and Share give (WORD-5), over every ayah: the app's own words, checked against
// the second text as WORD-1's are, with the mushaf's pause marks and signs where they go, and nothing asked of anyone.
import { createHash } from 'crypto';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';
import { heldMarks } from '../../../src/components/home/feed/AyahArabic';
import { getSurahDisplay } from '../../../src/lib/quranData';
import { ayahText, SAJDAHS } from '../../../src/lib/recite/ayahText';
import { quranWords, wordsData } from '../../../src/lib/recite/__fixtures__/quranWords';
import { setQuranWordsForTests } from '../../../src/lib/recite/quranWords';
import { getArabicVerse, getVerseText, peekVerseText } from '../../../src/lib/translation';
import { PDF, RLE, verseEndMark, verseReference, verseShareText } from '../../../src/lib/verseShare';

// The translation is another rule's: here it is there at once, and says nothing.
jest.mock('../../../src/lib/saheeh', () => ({
  ...jest.requireActual('../../../src/lib/saheeh'),
  getSaheehVerse: async () => ({ text: 'its meaning', footnotes: '', version: '1.1.2' }),
  peekSaheehVerse: () => ({ text: 'its meaning', footnotes: '', version: '1.1.2' }),
}));

const ROOT = join(__dirname, '../../..');
const data = wordsData();
const NBSP = ' ';
const refs: [number, number][] = [];
for (let s = 1; s <= 114; s++) for (let a = 1; a <= getSurahDisplay(s)!.ayahCount; a++) refs.push([s, a]);
const at = (s: number, a: number) => refs.findIndex(([x, y]) => x === s && y === a);

/** Word by word from the files themselves, not from the code that is checked. */
const list = JSON.parse(readFileSync(join(ROOT, 'src/data/quranWaqf.json'), 'utf8')) as { kinds: string; stops: number[]; quarters: number[] };
const marks = new Map<number, string[]>();
for (let i = 0; i + 1 < list.stops.length; i += 2) marks.set(list.stops[i], [...(marks.get(list.stops[i]) ?? []), list.kinds[list.stops[i + 1]]]);
/** The fifteen, as the pages have them: read off their images, written here again. */
const SAJDAH_AYAT = '7:206 13:15 16:50 17:109 19:58 22:18 22:77 25:60 27:26 32:15 38:24 41:38 53:62 84:21 96:19'.split(' ');
const expected: string[] = [];
let first = 0;
data.uthmani.forEach((text, v) => {
  const words = text.split(' ');
  const out = list.quarters.includes(first) ? ['۞'] : [];
  words.forEach((word, k) => {
    out.push(word.split(NBSP).join(' '));
    // 18:1's last word has its sign in it already.
    for (const mark of marks.get(first + k) ?? []) if (!word.endsWith(mark)) out.push(mark);
  });
  if (SAJDAH_AYAT.includes(refs[v].join(':'))) out.push('۩');
  expected.push(out.join(' '));
  first += words.length;
});

const fetched = jest.fn();
const realFetch = global.fetch;
beforeEach(() => {
  setQuranWordsForTests(data);
  fetched.mockReset();
  // No connection: anything asked of anyone fails, and is counted.
  global.fetch = (async (...a: unknown[]) => {
    fetched(...a);
    throw new TypeError('Network request failed');
  }) as typeof fetch;
});
afterEach(() => {
  global.fetch = realFetch;
});

it('[WORD-5] every ayah of the sheet, all 6,236, is the app’s words with their marks and signs, offline', async () => {
  expect(refs).toHaveLength(6236);
  const wrong: string[] = [];
  for (const [v, [s, a]] of refs.entries()) {
    const loaded = await getVerseText(s, a);
    if (loaded.arabic !== expected[v] || peekVerseText(s, a)?.arabic !== expected[v] || (await getArabicVerse(s, a)) !== expected[v]) wrong.push(`${s}:${a}`);
  }
  expect(wrong).toEqual([]);
  expect(fetched).not.toHaveBeenCalled();
});

it('[WORD-5] every ayah of Copy and Share is the sheet’s, its number and where it is, offline', async () => {
  const wrong: string[] = [];
  for (const [v, [s, a]] of refs.entries()) {
    const text = await verseShareText(s, a);
    if (text !== `${RLE}${expected[v]}${verseEndMark(a)}${PDF}\n\n${verseReference(s, a)}`) wrong.push(`${s}:${a}`);
  }
  expect(wrong).toEqual([]);
  expect(fetched).not.toHaveBeenCalled();
});

it('[WORD-5] without its marks and signs every ayah is the second text’s (WORD-1’s prints), letter for letter', async () => {
  const prints = (JSON.parse(readFileSync(join(__dirname, '../fixtures/quranText/tanzilUthmani.json'), 'utf8')) as { ayat: string[][] }).ayat.flat();
  const wrong: string[] = [];
  for (const [v, [s, a]] of refs.entries()) {
    // A mark or a sign stands alone between spaces; 18:1's saktah is in its word, and Tanzil's copy is without pause marks.
    const bare = (await getArabicVerse(s, a))
      .split(' ')
      .filter((x) => !/^[ۖ-ۜ۞۩]$/.test(x))
      .join(' ')
      .replace(s === 18 && a === 1 ? /ۜ$/ : /$^/, '');
    if (createHash('sha256').update(bare.normalize('NFC')).digest('hex').slice(0, 16) !== prints[v]) wrong.push(`${s}:${a}`);
  }
  expect(wrong).toEqual([]);
});

/**
 * Where the text the sheet had until Nov 30 2026 (Tanzil's, which isn't in this repository) has each ۞ and ۩: a line for each,
 * "2:26 0 U+06DE" (the ayah, how many of its words are before it, the sign). SHA-256 of them all.
 */
const SIGNS = 'f9baeabe7d277db49bafbd73f0252009729e1887536280adc01f7ab88fb19cc6';

it('[WORD-5] the signs: 199 quarters and 15 sajdahs, each where Tanzil’s text has it, and no other', async () => {
  const lines: string[] = [];
  for (const [s, a] of refs) {
    let words = 0;
    for (const x of (await getArabicVerse(s, a)).split(' ')) {
      if (x === '۞' || x === '۩') lines.push(`${s}:${a} ${words} U+0${x.codePointAt(0)!.toString(16).toUpperCase()}`);
      else if (!/^[ۖ-ۜ]$/.test(x)) words++;
    }
  }
  expect(lines.filter((l) => l.endsWith('06DE'))).toHaveLength(199);
  expect(lines.filter((l) => l.endsWith('06E9')).map((l) => l.split(' ')[0])).toEqual(SAJDAH_AYAT);
  expect(SAJDAHS.map((x) => `${x.sura}:${x.ayah}`)).toEqual(SAJDAH_AYAT);
  expect(createHash('sha256').update(lines.join('\n')).digest('hex')).toBe(SIGNS);
});

it('[WORD-5] 12:39 and 12:41 as page 240 has them: no ى after the ص', async () => {
  for (const a of [39, 41]) {
    const word = (await getArabicVerse(12, a)).split(' ')[0];
    expect([...word].map((c) => c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')).join(' ')).toBe(
      '064A 064E 0640 0670 0635 064E 0640 0670 062D 0650 0628 064E 0649 0650',
    );
  }
});

it('[WORD-5] a change of one letter, mark or sign in any ayah would be seen', () => {
  const text = expected[at(2, 26)];
  const words = quranWords();
  expect(ayahText(words, 2, 26)).toBe(text);
  const other = { verseRange: words.verseRange.bind(words), uthmani: (w: number) => words.uthmani(w).replace('ٱ', 'ا') };
  expect(ayahText(other, 2, 26)).not.toBe(text);
  // Drawn, a line never begins with a mark, and nothing else of the text moves.
  for (const t of expected) {
    expect(heldMarks(t)).not.toMatch(/ [ۖ-ۜ]/);
    expect(heldMarks(t).replace(/ +/g, ' ')).toBe(t);
  }
});

// The guard: nothing in the app may take the Qur'an's text from anywhere else.
const code = (path: string) => readFileSync(join(ROOT, path), 'utf8');
/** The file without its comments (they may say where the text once came from). */
const uncommented = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
const sources: string[] = [];
const walk = (dir: string) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (!/^(__tests__|__fixtures__|__perf__)$/.test(name)) walk(path);
    } else if (/\.tsx?$/.test(name)) sources.push(relative(ROOT, path));
  }
};
walk(join(ROOT, 'src'));

/** Services and editions that serve the Qur'an's text. */
const ELSEWHERE = /alquran\.cloud|quran-uthmani|quran-simple|quran-text|text_uthmani|text_imlaei|text_indopak|qpc_uthmani|api\.quran\.com|apis\.quran\.foundation|tanzil\.net\/(pub|res)|quranapi\.pages\.dev|\/verses\/uthmani/i;
/** What names one for another reason. */
const ALLOWED: Record<string, RegExp[]> = {
  // Deleting what phones kept of it (Settings, Offline mushaf, Remove).
  'src/lib/translation.ts': [/new Directory\(Paths\.document, 'quran-text'\)/, /new Directory\(Paths\.cache, 'translation', 'quran-uthmani'\)/],
};

it('[WORD-5] no file of the app names a service or an edition of the Qur’an’s text, but to delete what it left', () => {
  const found = sources.filter((path) => {
    let text = uncommented(code(path));
    for (const allowed of ALLOWED[path] ?? []) {
      expect([path, allowed.source, allowed.test(text)]).toEqual([path, allowed.source, true]);
      text = text.replace(allowed, '');
    }
    return ELSEWHERE.test(text);
  });
  expect(found).toEqual([]);
});

/**
 * Every file that draws an ayah (the ayah's own Text, or its room and marks), and the file its text comes from, which takes it from the
 * app's words. A new one is added here with where its text is from: the words (recite/quranWords), or a list a test holds to them.
 */
const AYAH_DRAWN_BY: Record<string, { from: string; has: RegExp }> = {
  'src/components/verse/VerseSheet.tsx': { from: 'src/lib/translation.ts', has: /ayahText\(await loadQuranWords\(\), sura, ayah\)/ },
  'src/components/search/SearchVerseCard.tsx': { from: 'src/components/search/SearchVerseCard.tsx', has: /markedWord\(words, w\)/ },
  'src/screens/main/LearnSurahScreen.tsx': { from: 'src/lib/beginner/learn.ts', has: /markedWord\(words, start \+ k\)/ },
  // homeAyah's thirty are written in the code, and HOME-7's tests hold each to the app's words.
  'src/components/home/feed/HomeAyah.tsx': { from: 'src/lib/homeAyah.ts', has: /export const HOME_AYAHS/ },
  'src/components/beginner/BeginnerAyah.tsx': { from: 'src/lib/homeAyah.ts', has: /export const HOME_AYAHS/ },
  // Not the Qur'an: a hadith's words, drawn in the ayah's font and room (HOME-14).
  'src/components/memorizing/HomeMemorizing.tsx': { from: 'src/components/memorizing/HomeMemorizing.tsx', has: /t\('home\.memorizing\.hadith'\)/ },
};

it('[WORD-5] every screen that draws an ayah is known, and its text comes from the app’s words', () => {
  const drawers = sources.filter((path) => path !== 'src/components/home/feed/AyahArabic.tsx' && /<AyahArabic\b|\bayahRoom\(|\bheldMarks\(/.test(uncommented(code(path))));
  // The E2E boards draw what a flow asks them to: no one's phone has them.
  expect(drawers.filter((path) => !path.startsWith('src/lib/e2e/')).sort()).toEqual(Object.keys(AYAH_DRAWN_BY).sort());
  for (const [path, { from, has }] of Object.entries(AYAH_DRAWN_BY)) expect([path, from, has.test(uncommented(code(from)))]).toEqual([path, from, true]);
  // And what Copy and Share give is one function's.
  expect(uncommented(code('src/lib/verseShare.ts'))).toMatch(/formatVerseForSharing\(await getArabicVerse\(sura, ayah\), sura, ayah\)/);
});

const HARAKAT = /[ً-ْٰ]/;

it('[WORD-5] an ayah written in the code is spelled as the app’s words are', () => {
  // Written with the mushaf's own letters (the alef wasla): Qur'an, not the app's Arabic. Two words or more.
  const drawn = (t: string) => t.replace(/([\u064B\u064C][\u0651\u0653-\u0655]*)\u06ED|(\u064D[\u0651\u0653-\u0655]*)\u06E2/g, '$1$2');
  // Without the pause marks and signs (other tests'), and with a shadda and its vowel in one order.
  const plain = (t: string) => ` ${t.replace(/(^|[ \u00a0]+)[\u06D6-\u06DC\u06DE\u06E9](?=[ \u00a0]|$)/g, '').replace(/[ \u00a0]+/g, ' ').trim().normalize('NFC')} `;
  const all = plain(expected.join(' '));
  const allDrawn = plain(drawn(expected.join(' ')));
  const wrong: string[] = [];
  let seen = 0;
  for (const path of sources.filter((p) => !p.startsWith('src/i18n/') && !p.startsWith('src/lib/help/'))) {
    for (const [run] of uncommented(code(path)).matchAll(/[\u0600-\u06FF][\u0600-\u06FF \u00a0]*[\u0600-\u06FF]/g)) {
      if (!run.includes('\u0671') || !HARAKAT.test(run) || run.split(' ').length < 2) continue;
      seen++;
      if (!all.includes(plain(run)) && !allDrawn.includes(plain(run))) wrong.push(`${path}: ${run}`);
    }
  }
  expect(wrong).toEqual([]);
  expect(seen).toBeGreaterThan(20);
});
