// [REVO-44] The app's own questions ask about all of what is on screen, so they search for nothing (Nov 30 2026: "here", then
// "these", "ayat", "ayah", "mean" and "teach", chose the ayat, and a page's answer was written from two thirds of it; one said
// Ibn Kathir "says nothing on the rest of An-Nisa 80 to 86", which he does). All 604 pages: scripts/tafsir/starter-coverage.js.
import { readFileSync } from 'fs';
import { join } from 'path';
import { asTafsirPage, ayahKey, type TafsirPage, type TafsirPassage } from './pages';
import { isOwnQuestion, searchWords, selectPieces, words } from './select';

const file = (name: string) => JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'test-recordings', 'tafsir', name), 'utf8'));
const PAGES = [asTafsirPage(file('p113.json'), 113), asTafsirPage(file('p379.json'), 379)];
const OWN = [
  'What’s happening here?', 'What do these ayat teach?', 'Who is this about?', 'What does this ayah mean?', 'What does it teach?', 'What happened here?', 'What does the tafsir say?',
  'What does Al-Tabari say?', 'What does al-Tabari say?', 'What does Ibn Kathir say?', 'What does al-Qurtubi say?', 'What does Al-Sa’di say?',
  'ماذا يحدث هنا؟', 'ماذا تعلمنا هذه الآيات؟', 'عمن تتحدث؟', 'ما معنى هذه الآية؟', 'ماذا تعلمنا؟', 'ماذا حدث هنا؟', 'ماذا يقول التفسير؟', 'ماذا يقول ابن كثير؟', 'ماذا يقول السعدي؟',
];
// The same asked by hand.
const TYPED = ["what's happening here", 'What do these verses teach', 'what does this verse mean?', 'What is the meaning of these ayat?', 'what do they teach?', 'What does this page say?', 'Explain this ayah', 'explain these ayahs to me', 'What does this passage say?', 'what did happen here?'];
const BOOKS = [['ibnKathir'], ['tabari'], ['qurtubi'], ['saadi'], ['tabari', 'ibnKathir', 'qurtubi', 'saadi']] as const;
const passage = (book: TafsirPassage['book'], ayah: number, text: string): TafsirPassage => ({ book, from: [3, ayah], to: [3, ayah], text, pieces: [[0, text.length]] }) as TafsirPassage;
// Every word of the app's questions in one ayah's English: none may make the others' passages go.
const TRAP: TafsirPage = {
  v: 1, page: 50, start: 3001, end: 3005,
  passages: [1, 2, 3, 4].flatMap((n) => [
    passage('tabari', n, `تفسير الآية ${n} كلها.`), passage('ibnKathir', n, `قال في الآية ${n} كلاما.`), passage('qurtubi', n, `في الآية ${n} مسائل.`), passage('saadi', n, `أي: في الآية ${n}.`),
    passage('ibnKathirEn', n, n === 3 ? 'Allah says here that these ayat teach what the ayah and its verses mean, what happened and is happening, about whom, and what the tafsir of Ibn Kathir, al-Tabari, al-Qurtubi and al-Sa’di say.' : `The ayah numbered ${n}.`),
  ]),
};
const key = (pages: readonly TafsirPage[], start: number, end: number, q: string, english: boolean, books: readonly string[]) =>
  JSON.stringify(selectPieces(pages, { start, end }, q, english, books as never).map((b) => [b.book, b.pieces.map((x) => [ayahKey(x.passage.from), x.range])]));

it('[REVO-44] none of the app’s own questions searches, nor the same asked by hand', () => {
  for (const q of OWN) expect([q, isOwnQuestion(q), searchWords(q)]).toEqual([q, true, []]);
  for (const q of TYPED) expect([q, searchWords(q)]).toEqual([q, []]);
  // A question about something does, with every word it had.
  expect(searchWords('What do these ayat teach about small deeds?')).toEqual(words('What do these ayat teach about small deeds?'));
  for (const q of ['Why did she send a gift?', 'Who is this about, Haman?', 'What does this ayah mean about the orphans?', 'What does Ibn Kathir say about the queen?']) expect([q, searchWords(q).length > 0]).toEqual([q, true]);
});

it.each(BOOKS.map((b) => [b.join(', '), b] as const))('[REVO-44] from %s: every one of them sends what “What’s happening here?” does, the whole page', (_name, books) => {
  for (const page of [...PAGES, TRAP]) {
    for (const english of [true, false]) {
      const all = key([page], page.start, page.end, 'What’s happening here?', english, books);
      for (const q of [...OWN, ...TYPED]) expect([q, key([page], page.start, page.end, q, english, books)]).toEqual([q, all]);
    }
  }
});

it.each(BOOKS.map((b) => [b.join(', '), b] as const))('[REVO-44] from %s, on a held ayah too', (_name, books) => {
  for (const page of [...PAGES, TRAP]) {
    for (let a = page.start; a < page.end; a++) {
      const all = key([page], a, a + 1, 'What’s happening here?', true, books);
      for (const q of [...OWN, ...TYPED]) expect([a, q, key([page], a, a + 1, q, true, books)]).toEqual([a, q, all]);
    }
  }
});

it('[REVO-44] the trap works: a word of its own does choose the ayah', () => {
  expect(key([TRAP], 3001, 3005, 'Of whom?', true, ['tabari'])).not.toBe(key([TRAP], 3001, 3005, 'What’s happening here?', true, ['tabari']));
});
