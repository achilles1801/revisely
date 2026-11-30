// Recitation's line on long and short takes says what it counts (BEHAVIOUR.md RECITE-24, ACT-44). A take counts as long by the
// pages it touches, so one from the middle of a page to the end of the next is 1½ pages long and is one of them. "Longest: 1½
// pages on Wednesday. 1.2 mistakes a page when you recite 2 pages or more" contradicted itself (the capture of Nov 29 2026).
import { plainText } from '../../../src/lib/passages';
import { quranWords } from '../../../src/lib/recite/__fixtures__/quranWords';
import type { Mark } from '../../../src/lib/reciteLive/contract';
import { pagesReached, perPageLabel } from '../../../src/lib/reciteLive/score';
import type { TakeRecord } from '../../../src/lib/reciteMemory/record';
import { takeLengths, takePages } from '../../../src/lib/reciteInsights/trend';
import { pagesWords, takesLine } from '../../../src/lib/reciteInsights/trendWords';
import { recitationForRevo } from '../../../src/lib/revo/recitation';
import { recitationText } from '../../../functions/src/revo/recitation';

const words = quranWords();
const TODAY = '2026-11-16'; // a Monday
const WEDNESDAY = '2026-11-11';

const mark = (w: number): Mark => {
  const r = words.ref(w);
  return { id: `${w}:word:`, w, ayah: [r.sura, r.ayah], kind: 'word', sure: 'clear' };
};
const take = (id: string, day: string, from: number, to: number, marks: Mark[]): TakeRecord => ({
  id, kind: 'take', take: null, createdAt: Date.parse(`${day}T19:00:00Z`), rev: 1, day, level: 'words', hidden: false, from, to, secs: 120,
  mistakes: marks.length, tajweed: 0, unclear: 0, accuracy: 0.98, marks, passed: [], recordingId: null,
});

// From the middle of page 582 to the end of 583 (An-Naba and the start of An-Naziat): 1½ pages, across two.
const [a582, b582] = words.pageRange(582);
const [, b583] = words.pageRange(583);
const ACROSS: [number, number] = [a582 + Math.round((b582 - a582) / 2), b583 - 1];
// Within page 604.
const [a604, b604] = words.pageRange(604);
const ON_ONE: [number, number] = [a604, Math.round((a604 + b604) / 2)];

const records = [
  take('across', WEDNESDAY, ...ACROSS, [mark(ACROSS[0] + 3), mark(ACROSS[0] + 9), mark(ACROSS[1] - 4)]),
  take('one', '2026-11-13', ...ON_ONE, [mark(ON_ONE[0] + 1)]),
];

it('[RECITE-24] [ACT-44] a take of 1½ pages that crosses a page turn is “across 2 or more pages”, beside “Longest: 1½ pages”', () => {
  // The take is what it was in the capture: 1½ pages, touching two.
  expect(pagesWords(takePages(records[0], words))).toBe('1½ pages');
  expect(pagesReached(words, ...ACROSS)).toBe(2);
  const l = takeLengths(records, TODAY, 30, words)!;
  expect([l.long?.takes, l.short?.takes]).toEqual([1, 1]);
  const line = plainText(takesLine(l, TODAY));
  expect(line).toMatch(/^Longest: 1½ pages on Wednesday\. [\d.]+ mistakes? a page when you recite across 2 or more pages, [\d.]+ when you stay on one\.$/);
  expect(line).not.toMatch(/2 pages or more|recite less/);
  // Its summary says the mistakes a page too, and no number of pages for it to contradict.
  expect(perPageLabel(3, { from: ACROSS[0], to: ACROSS[1] }, words)).toMatch(/^[\d.]+ a page$/);
});

it('[RECITE-24] [ACT-44] three mistakes on 1½ pages are 2 a page everywhere: its summary, Recitation’s line and Revo', () => {
  const across = records[0];
  expect(takePages(across, words)).toBeCloseTo(1.5, 1);
  expect(perPageLabel(3, across, words)).toBe('2 a page');
  expect(plainText(takesLine(takeLengths(records, TODAY, 30, words)!, TODAY))).toMatch(/\. 2 mistakes a page when you recite across 2 or more pages, /);
  const told = recitationForRevo(records, TODAY, words)!;
  expect(told.perPage!.pages).toBeCloseTo(1.5, 1);
  expect(recitationText(told as never)).toContain('In their takes across 2 or more pages (1 take, 1.5 pages recited): 2 mistakes a page.');
  // A few words across a page turn say no figure: one slip there would read "15 a page".
  expect(perPageLabel(1, { from: b582 - 3, to: b582 + 3 }, words)).toBeNull();
});

it('[RECITE-24] before the word data has loaded, which pages a take touches isn’t known: the line compares nothing', () => {
  const l = takeLengths(records, TODAY, 30, null)!;
  expect([l.long, l.short]).toEqual([null, null]);
  expect(takesLine(l, TODAY)).toMatch(/^Longest: \S+ \S+ on Wednesday\.$/);
});
