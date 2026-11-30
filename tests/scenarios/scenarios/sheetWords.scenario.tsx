// The verse sheet's Arabic (WORD-5), on a phone that kept the text the sheet had before (the whole of it downloaded with the
// mushaf, and the page read): what shows is the app's own words, with no connection and nothing asked of anyone.
import fs from 'fs';
import os from 'os';
import path from 'path';
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { setNow, setZone, ZONES } from '../harness/clock';
import { setPhoneFolder } from '../harness/fileSystem';
import { installQuranEnc, quranEnc, resetQuranEnc } from '../harness/quranenc';
import { setOnline } from '../harness/netinfo';
import { heldMarks } from '../../../src/components/home/feed/AyahArabic';
import { VerseSheet } from '../../../src/components/verse/VerseSheet';
import { ThemeProvider } from '../../../src/context/ThemeContext';
import { DesignProvider } from '../../../src/design/DesignContext';
import { __resetNetworkStateForTests, setNetworkState } from '../../../src/lib/networkState';
import { __resetQuranEncForTests } from '../../../src/lib/quranenc';
import { drawnArabic } from '../../../src/lib/recite/drawn';
import { quranWords, wordsData } from '../../../src/lib/recite/__fixtures__/quranWords';
import { setQuranWordsForTests } from '../../../src/lib/recite/quranWords';
import { pageOfVerse } from '../../../src/lib/verses';
import { verseShareText } from '../../../src/lib/verseShare';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
// The translation is on the phone (another rule's): the Arabic is what is looked at.
jest.mock('../../../src/lib/saheeh', () => ({
  ...jest.requireActual('../../../src/lib/saheeh'),
  getSaheehVerse: async () => ({ text: 'its meaning', footnotes: '', version: '1.1.2' }),
  peekSaheehVerse: () => ({ text: 'its meaning', footnotes: '', version: '1.1.2' }),
  prefetchSaheeh: () => undefined,
}));

const words = quranWords();
const own = (s: number, a: number) => {
  const [from, to] = words.verseRange(s, a);
  return Array.from({ length: to - from }, (_, k) => words.uthmani(from + k));
};
const OLD = 'النص القديم';

/** What a phone has of the old text: the download, and the page the sheet showed. Every ayah of both is wrong here. */
function keepOldText(s: number, a: number): void {
  const page = pageOfVerse({ sura: s, ayah: a });
  const ayah = { surahNumber: s, surahName: 'x', ayahNumber: a, text: OLD };
  const phone = fs.mkdtempSync(path.join(os.tmpdir(), 'revisely-phone-'));
  setPhoneFolder(phone);
  const write = (file: string, what: unknown) => {
    fs.mkdirSync(path.dirname(path.join(phone, file)), { recursive: true });
    fs.writeFileSync(path.join(phone, file), JSON.stringify(what));
  };
  write('Documents/quran-text/quran-uthmani.json', { notice: 'x', source: 'x', pages: { [page]: [ayah] } });
  write(`Caches/translation/quran-uthmani/${page}.json`, [ayah]);
}

async function openSheet(s: number, a: number): Promise<void> {
  render(
    <ThemeProvider>
      <DesignProvider>
        <VerseSheet
          verse={{ page: pageOfVerse({ sura: s, ayah: a }), sura: s, ayah: a }}
          translationId="en.sahih"
          everyTranslation
          accountId="account-a"
          onChangeTranslation={() => undefined}
          reciter={undefined}
          onChangeReciter={() => undefined}
          onNavigate={() => undefined}
          onClose={() => undefined}
        />
      </DesignProvider>
    </ThemeProvider>,
  );
  for (let i = 0; i < 500 && screen.queryByTestId('verse-arabic') == null; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  }
}

beforeAll(() => installQuranEnc());
beforeEach(() => {
  setZone(ZONES.london);
  setNow('2026-11-30 10:00');
  setQuranWordsForTests(wordsData());
  resetQuranEnc();
  __resetQuranEncForTests();
  __resetNetworkStateForTests();
  setOnline(false);
  setNetworkState({ connected: false, type: 'none' });
});
afterEach(() => {
  setOnline(true);
  __resetNetworkStateForTests();
});

const shown = () => screen.getByTestId('verse-arabic').props.children as string;

it.each([
  [12, 39, 'the word that had a ى the page doesn’t have', (w: string[]) => w.join(' ')],
  [12, 41, 'the word that had a ى the page doesn’t have', (w: string[]) => [...w.slice(0, 6), w.slice(6).join(' ')].join(' ')],
  [2, 2, 'the three dots twice', (w: string[]) => `${w.slice(0, 4).join(' ')} ۛ ${w[4]} ۛ ${w.slice(5).join(' ')}`],
  [18, 1, 'the saktah’s sign once', (w: string[]) => w.join(' ')],
  [2, 26, 'the quarter’s sign before it', (w: string[]) => `۞ ${w.join(' ')}`],
  [96, 19, 'the sajdah’s sign after it', (w: string[]) => `${w.join(' ')} ۩`],
])('[WORD-5] %s:%s on a phone that kept the old text, offline: the app’s own words, %s', async (s, a, _what, with_) => {
  keepOldText(s, a);
  await openSheet(s, a);
  const text = shown();
  expect(text).not.toContain(OLD);
  // As drawn: the marks held, no small meem the page hasn't. Its pause marks aside (WORD-4's), it is the ayah's words.
  const ordinary = (t: string) => t.replace(/ +[ۖ-ۜ]/g, '');
  expect(ordinary(text)).toBe(ordinary(drawnArabic(heldMarks(with_(own(s, a))))));
  if (s === 2 && a === 2) expect(text).toBe(drawnArabic(with_(own(s, a))));
  // The credit stays (Tanzil's terms).
  expect(screen.getByText('Arabic text: Tanzil Project · ')).toBeTruthy();
  expect(screen.getByText('tanzil.net')).toBeTruthy();
  // And Copy gives them too.
  const copied = await verseShareText(s, a);
  expect(copied).not.toContain(OLD);
  for (const w of own(s, a)) expect(copied).toContain(w);
  expect(quranEnc.requests).toEqual([]);
});

it('[WORD-5] 12:39’s first word is يَـٰصَـٰحِبَىِ in the sheet and in what Copy gives', async () => {
  keepOldText(12, 39);
  await openSheet(12, 39);
  const word = 'يَـٰصَـٰحِبَىِ';
  expect(shown().split(' ')[0]).toBe(word);
  expect((await verseShareText(12, 39)).startsWith(`‫${word} `)).toBe(true);
  fireEvent.press(screen.getByLabelText('Close'));
});
