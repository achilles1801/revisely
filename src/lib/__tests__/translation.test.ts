// What phones kept of the Arabic the sheet showed until Nov 30 2026 (removeOldArabicText).
const mockFolders = new Set<string>();
jest.mock('expo-file-system', () => ({
  Paths: { document: 'documents', cache: 'caches' },
  Directory: class {
    private readonly path: string;
    constructor(...parts: string[]) {
      this.path = parts.join('/');
    }
    get exists() {
      return mockFolders.has(this.path);
    }
    delete() {
      mockFolders.delete(this.path);
    }
  },
}));
const mockClearQuranVerse = jest.fn();
const mockPeekClearQuran = jest.fn((_s: number, _a: number): string | undefined => undefined);
const mockPrefetchClearQuran = jest.fn();
const mockPrefetchAround = jest.fn();
jest.mock('../clearQuran', () => ({
  getClearQuranVerse: (...a: unknown[]) => mockClearQuranVerse(...a),
  peekClearQuranVerse: (s: number, a: number) => mockPeekClearQuran(s, a),
  prefetchClearQuran: (...a: unknown[]) => mockPrefetchClearQuran(...a),
  prefetchClearQuranAround: (...a: unknown[]) => mockPrefetchAround(...a),
}));
// Saheeh International (lib/saheeh, its own tests): a sura of seven verses kept once one loads.
const mockSaheehLoaded = new Map<string, { text: string; footnotes: string; version: string }>();
const mockSaheehVerse = jest.fn(async (s: number, a: number) => {
  for (let n = 1; n <= 7; n++) {
    mockSaheehLoaded.set(`${s}:${n}`, { text: `saheeh ${n}`, footnotes: n === 6 ? '[11] A note.' : '', version: '1.1.2' });
  }
  return mockSaheehLoaded.get(`${s}:${a}`)!;
});
const mockPrefetchSaheeh = jest.fn();
jest.mock('../saheeh', () => ({
  SAHEEH_PAGE_URL: 'https://quranenc.com/en/browse/english_saheeh',
  SAHEEH_KEY: 'english_saheeh',
  SAHEEH_BYTES: 1_093_165,
  getSaheehVerse: (s: number, a: number) => mockSaheehVerse(s, a),
  peekSaheehVerse: (s: number, a: number) => mockSaheehLoaded.get(`${s}:${a}`) ?? null,
  prefetchSaheeh: (...a: unknown[]) => mockPrefetchSaheeh(...a),
}));

import { quranWords, wordsData } from '../recite/__fixtures__/quranWords';
import { setQuranWordsForTests } from '../recite/quranWords';
import {
  ARABIC_CREDIT,
  CLEAR_QURAN_ID,
  creditLine,
  getVerseText,
  peekVerseText,
  prefetchVerseNeighbours,
  prefetchVerseText,
  isTranslationAvailable,
  pickerTitle,
  removeOldArabicText,
  resolveTranslation,
  TANZIL_NOTICE,
  TRANSLATIONS,
} from '../translation';

const words = quranWords();
/** 2:6 as the app's own words write it. */
const AYAH = Array.from({ length: words.verseRange(2, 6)[1] - words.verseRange(2, 6)[0] }, (_, k) => words.uthmani(words.verseRange(2, 6)[0] + k)).join(' ');
const asked = () => (global.fetch as jest.Mock).mock.calls.length;

beforeEach(() => {
  setQuranWordsForTests(wordsData());
  (global as any).fetch = jest.fn(async () => {
    throw new TypeError('Network request failed');
  });
});

describe('the Arabic (WORD-5)', () => {
  it('names its source with a link to tanzil.net, and keeps Tanzil’s notice', () => {
    expect(ARABIC_CREDIT).toEqual({ text: 'Arabic text: Tanzil Project', linkLabel: 'tanzil.net', url: 'https://tanzil.net' });
    expect(TANZIL_NOTICE).toContain('Copyright (C) 2007-2021 Tanzil Project');
  });

  it('Remove deletes what a phone kept of the old text, and nothing else', () => {
    for (const f of ['documents/quran-text', 'caches/translation/quran-uthmani', 'documents/translations', 'caches/translation/clear-quran']) mockFolders.add(f);
    removeOldArabicText();
    expect([...mockFolders]).toEqual(['documents/translations', 'caches/translation/clear-quran']);
    removeOldArabicText();
  });
});

describe('Saheeh International (QuranEnc.com)', () => {
  const saheeh = TRANSLATIONS.find((t) => t.id === 'en.sahih')!;

  beforeEach(() => {
    mockSaheehLoaded.clear();
    mockSaheehVerse.mockClear();
  });

  it('comes from QuranEnc, with its footnotes and the version shown', async () => {
    const text = await getVerseText(2, 6, 'en.sahih');
    expect(mockSaheehVerse).toHaveBeenCalledWith(2, 6);
    expect(text).toEqual({
      sura: 2,
      ayah: 6,
      arabic: AYAH,
      translation: 'saheeh 6',
      translationName: 'Saheeh International',
      footnotes: '[11] A note.',
      version: '1.1.2',
    });
    expect(asked()).toBe(0);
  });

  it('carries the credit QuranEnc requires: the publisher, the source and the version', () => {
    expect(saheeh.credit).toEqual({
      text: 'Saheeh International, issued by Noor International Center',
      linkLabel: 'QuranEnc.com',
      url: 'https://quranenc.com/en/browse/english_saheeh',
    });
    expect(creditLine(saheeh, '1.1.2')).toBe('Saheeh International, issued by Noor International Center · v1.1.2');
    expect(pickerTitle(saheeh)).toBe('Saheeh International — Noor International Center');
  });
});

describe('translations', () => {
  it('falls back to Saheeh International for unknown or unavailable choices', () => {
    expect(resolveTranslation(undefined).id).toBe('en.sahih');
    expect(resolveTranslation('nope').id).toBe('en.sahih');
  });
});

describe('The Clear Quran', () => {
  const tcq = TRANSLATIONS.find((t) => t.id === CLEAR_QURAN_ID)!;

  beforeEach(() => {
    mockClearQuranVerse.mockReset();
  });

  it('carries the credit the publisher requires, and is listed with its author', () => {
    expect(tcq.credit).toEqual({
      text: 'The Clear Quran® by Dr. Mustafa Khattab',
      linkLabel: 'theclearquran.org',
      url: 'https://theclearquran.org',
    });
    expect(pickerTitle(tcq)).toBe('The Clear Quran® — Dr. Mustafa Khattab');
    // No version of its own: the credit stays as the publisher requires.
    expect(creditLine(tcq)).toBe('The Clear Quran® by Dr. Mustafa Khattab');
  });

  it('is a normal choice now: a saved choice keeps it', () => {
    expect(isTranslationAvailable(tcq)).toBe(true);
    expect(resolveTranslation(CLEAR_QURAN_ID).id).toBe(CLEAR_QURAN_ID);
  });

  it('shows its own text exactly as given, with the Arabic', async () => {
    const given = 'Indeed, those who persist in disbelief—it is the same whether you warn them or not—they will never believe.';
    mockClearQuranVerse.mockResolvedValue(given);
    const text = await getVerseText(2, 6, CLEAR_QURAN_ID);
    expect(mockClearQuranVerse).toHaveBeenCalledWith(2, 6);
    expect(text).toEqual({
      sura: 2,
      ayah: 6,
      arabic: AYAH,
      translation: given,
      translationName: 'The Clear Quran®',
    });
    expect(asked()).toBe(0);
  });

  it('when its text fails, the error stands: never another translation in its place', async () => {
    mockSaheehVerse.mockClear();
    mockClearQuranVerse.mockRejectedValue(new Error('RATE_LIMITED'));
    await expect(getVerseText(2, 6, CLEAR_QURAN_ID)).rejects.toThrow('RATE_LIMITED');
    expect(mockSaheehVerse).not.toHaveBeenCalled();
  });
});

describe('ready before it is asked for', () => {
  beforeEach(() => {
    mockClearQuranVerse.mockReset();
    mockPeekClearQuran.mockReset().mockReturnValue(undefined);
    mockPrefetchClearQuran.mockReset();
    mockPrefetchAround.mockReset();
    mockPrefetchSaheeh.mockReset();
    mockSaheehLoaded.clear();
  });

  it('peekVerseText gives exactly what getVerseText gave, without waiting; nothing it lacks', async () => {
    expect(peekVerseText(2, 6, 'en.sahih')).toBeNull();
    const loaded = await getVerseText(2, 6, 'en.sahih');
    expect(peekVerseText(2, 6, 'en.sahih')).toEqual(loaded);
    expect(peekVerseText(2, 7, 'en.sahih')).toEqual(await getVerseText(2, 7, 'en.sahih'));
    // Until the words have been read there is nothing to show.
    setQuranWordsForTests(null);
    expect(peekVerseText(2, 6, 'en.sahih')).toBeNull();
    setQuranWordsForTests(wordsData());

    // The Clear Quran: the Arabic is here; its text only once it has come.
    expect(peekVerseText(2, 6, CLEAR_QURAN_ID)).toBeNull();
    mockPeekClearQuran.mockImplementation((s, a) => (s === 2 && a === 6 ? 'its text' : undefined));
    expect(peekVerseText(2, 6, CLEAR_QURAN_ID)).toEqual({
      sura: 2,
      ayah: 6,
      arabic: AYAH,
      translation: 'its text',
      translationName: 'The Clear Quran®',
    });
  });

  it('a press and hold starts loading the verse, for the chosen translation only', async () => {
    prefetchVerseText(2, 6, CLEAR_QURAN_ID);
    expect(mockPrefetchClearQuran).toHaveBeenCalledWith(2, 6);
    await new Promise((r) => setTimeout(r, 0));
    expect(mockPrefetchSaheeh).not.toHaveBeenCalled();
    expect(asked()).toBe(0);
    prefetchVerseText(3, 6, 'en.sahih');
    expect(mockPrefetchSaheeh).toHaveBeenCalledWith(3);
  });

  it('neighbours: the Clear Quran two verses either side; others by page', async () => {
    prefetchVerseNeighbours({ sura: 2, ayah: 6 }, CLEAR_QURAN_ID);
    expect(mockPrefetchAround).toHaveBeenCalledWith({ sura: 2, ayah: 6 }, 2);
    expect(mockPrefetchClearQuran.mock.calls).toEqual([
      [2, 7],
      [2, 5],
    ]);
    mockPrefetchAround.mockReset();
    prefetchVerseNeighbours({ sura: 2, ayah: 6 }, 'en.sahih');
    expect(mockPrefetchAround).not.toHaveBeenCalled();
  });
});
