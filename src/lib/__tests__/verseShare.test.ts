jest.mock('expo-file-system', () => ({}));
jest.mock('../clearQuran', () => ({
  getClearQuranVerse: jest.fn(),
  peekClearQuranVerse: jest.fn(),
  prefetchClearQuran: jest.fn(),
  prefetchClearQuranAround: jest.fn(),
}));

import { quranWords, wordsData } from '../recite/__fixtures__/quranWords';
import { setQuranWordsForTests } from '../recite/quranWords';
import {
  arabicDigits,
  formatVerseForSharing,
  PDF,
  RLE,
  verseEndMark,
  verseReference,
  verseShareText,
} from '../verseShare';

// The user's example (Āl ʿImrān 3:5), as the Quran.com app copies it.
const AL_IMRAN_5 = 'إِنَّ ٱللَّهَ لَا یَخۡفَىٰ عَلَیۡهِ شَیۡءࣱ فِی ٱلۡأَرۡضِ وَلَا فِی ٱلسَّمَاۤءِ';

describe('the verse number', () => {
  it('in Arabic-Indic digits, most significant first', () => {
    expect(arabicDigits(5)).toBe('٥');
    expect(arabicDigits(10)).toBe('١٠');
    expect(arabicDigits(255)).toBe('٢٥٥');
    expect(arabicDigits(286)).toBe('٢٨٦');
  });

  it('inside the ornate parentheses, spaced: ﴿ ٥ ﴾', () => {
    expect(verseEndMark(5)).toBe('﴿ ٥ ﴾');
    expect([...verseEndMark(5)].map((c) => c.codePointAt(0)!.toString(16))).toEqual([
      'fd3f',
      '20',
      '665',
      '20',
      'fd3e',
    ]);
    expect(verseEndMark(286)).toBe('﴿ ٢٨٦ ﴾');
  });
});

describe('the copied text', () => {
  it('is the verse, its number, then a blank line and the reference: the user’s example', () => {
    expect(formatVerseForSharing(AL_IMRAN_5, 3, 5)).toBe(
      `\u202B${AL_IMRAN_5}﴿ ٥ ﴾\u202C\n\nĀli-'Imrān, Ayah 5`,
    );
  });

  it('the Arabic line alone sits between one right-to-left embedding and its pop', () => {
    const text = formatVerseForSharing(AL_IMRAN_5, 3, 5);
    const [arabicLine, blank, reference] = text.split('\n');
    expect(arabicLine.startsWith(RLE)).toBe(true);
    expect(arabicLine.endsWith(PDF)).toBe(true);
    expect(text.split(RLE)).toHaveLength(2);
    expect(text.split(PDF)).toHaveLength(2);
    expect(blank).toBe('');
    expect(reference).not.toMatch(/[\u202A-\u202E\u2066-\u2069]/);
  });

  it('multi-digit verse numbers', () => {
    expect(formatVerseForSharing('ٱللَّهُ لَآ إِلَٰهَ إِلَّا هُوَ', 2, 255)).toBe(
      '\u202Bٱللَّهُ لَآ إِلَٰهَ إِلَّا هُوَ﴿ ٢٥٥ ﴾\u202C\n\nAl-Baqarah, Ayah 255',
    );
    expect(formatVerseForSharing('نٓ', 68, 1)).toMatch(/﴿ ١ ﴾\u202C\n\nAl-Qalam, Ayah 1$/);
  });

  it('trims space around the Arabic, so the number follows the last word', () => {
    expect(formatVerseForSharing(`  ${AL_IMRAN_5} \n`, 3, 5).startsWith(`${RLE}${AL_IMRAN_5}﴿`)).toBe(true);
  });
});

describe('the reference', () => {
  it('is the app’s surah name, with its diacritics, and the ayah', () => {
    expect(verseReference(1, 1)).toBe('Al-Fātiḥah, Ayah 1');
    expect(verseReference(3, 5)).toBe("Āli-'Imrān, Ayah 5");
    expect(verseReference(20, 14)).toBe('Ṭāhā, Ayah 14');
    expect(verseReference(86, 1)).toBe('Aṭ-Ṭāriq, Ayah 1');
    expect(verseReference(26, 227)).toBe("Ash-Shu'arā', Ayah 227");
  });

  it('in composed characters, so it pastes and searches the same everywhere', () => {
    for (const sura of [1, 3, 20, 58, 86, 114]) {
      const ref = verseReference(sura, 1);
      expect(ref).toBe(ref.normalize('NFC'));
    }
  });
});

describe('verseShareText: the verse sheet’s Arabic, the app’s own words (WORD-5)', () => {
  const words = quranWords();
  const ayah = (sura: number, n: number) => words.verseRange(sura, n);
  const word = (sura: number, n: number, k: number) => words.uthmani(ayah(sura, n)[0] + k - 1);
  let fetchMock: jest.Mock;

  beforeEach(() => {
    setQuranWordsForTests(wordsData());
    fetchMock = jest.fn(async () => {
      throw new TypeError('Network request failed');
    });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  it('offline: the ayah, its number and its reference, with nothing asked of anyone', async () => {
    const text = Array.from({ length: ayah(3, 5)[1] - ayah(3, 5)[0] }, (_, k) => word(3, 5, k + 1)).join(' ');
    await expect(verseShareText(3, 5)).resolves.toBe(`${RLE}${text}﴿ ٥ ﴾${PDF}\n\nĀli-'Imrān, Ayah 5`);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('the pause marks, each after an ordinary space: 2:2’s three dots', async () => {
    const at = (k: number) => word(2, 2, k);
    await expect(verseShareText(2, 2)).resolves.toBe(
      `${RLE}${at(1)} ${at(2)} ${at(3)} ${at(4)} \u06DB ${at(5)} \u06DB ${at(6)} ${at(7)}﴿ ٢ ﴾${PDF}\n\nAl-Baqarah, Ayah 2`,
    );
  });

  it('12:39 and 12:41 have no ى after their ص, as the page', async () => {
    for (const n of [39, 41]) expect(await verseShareText(12, n)).not.toMatch(/\u0635\u0649/);
  });

  it('the whole verse, however long: 2:282', async () => {
    const text = (await verseShareText(2, 282)).replace(/ [\u06D6-\u06DC](?= |\uFD3F)/g, '');
    expect(text.split('\n')[0].slice(1).replace(/\uFD3F.*$/, '').split(' ')).toHaveLength(ayah(2, 282)[1] - ayah(2, 282)[0]);
  });

  it('a surah’s first verse is its own words: the basmala is Al-Fātiḥah’s first', async () => {
    await expect(verseShareText(2, 1)).resolves.toBe(`${RLE}${word(2, 1, 1)}﴿ ١ ﴾${PDF}\n\nAl-Baqarah, Ayah 1`);
    expect(await verseShareText(1, 1)).toContain([1, 2, 3, 4].map((k) => word(1, 1, k)).join(' '));
  });

  it('the quarter’s sign before its ayah and the sajdah’s after its, as the mushaf prints them', async () => {
    expect(await verseShareText(2, 26)).toContain(`${RLE}\u06DE ${word(2, 26, 1)} `);
    expect(await verseShareText(96, 19)).toContain(`${word(96, 19, 5)} \u06E9﴿ ١٩ ﴾`);
  });
});
