// [REVO-44] What Revo is given is whole sentences, with every gap marked. Found Nov 30 2026: a piece that stopped at "he
// said:" was followed by the next piece chosen, so one person's words were given to another (al-Isra 1–7, below). Counted
// over the whole copy (scripts/tafsir/pieces-report.js; the copy isn't in the repository), pages of 604 where a piece
// stopped at a colon after a speaker and other words followed: al-Tabari 412, Ibn Kathir 264, al-Qurtubi 262, al-Sa'di 37
// before; none in any of the four now.
import { readFileSync } from 'fs';
import { join } from 'path';
import { TAFSIR_BOOKS, TafsirSourceBook } from './books';
import { asTafsirPage, TafsirPage, TafsirPassage } from './pages';
import { buildTafsirRequest, GAP, TafsirDocument } from './request';
import { parseTafsirReply } from './reply';
import { Piece, selectPieces } from './select';
import { plainArabic } from './text';
import { endsSentence, follows, PIECE_MAX, wholePieces } from './whole';

const PAGE_379 = asTafsirPage(JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'test-recordings', 'tafsir', 'p379.json'), 'utf8')), 379);

/** As scripts/tafsir/build-tafsir.js cuts a passage: after . ؟ ! : or a line end, once 250 characters long; 700 at most. */
function cut(text: string): [number, number][] {
  const out: [number, number][] = [];
  let start = 0;
  for (const m of text.matchAll(/[.؟!:](?=\s)|\n/g)) {
    const end = m.index + 1;
    if (end - start >= 250) {
      out.push([start, end]);
      start = end;
    }
  }
  if (start < text.length) out.push([start, text.length]);
  const split: [number, number][] = [];
  for (const [a0, b] of out) {
    let a = a0;
    while (b - a > PIECE_MAX) {
      let at = text.lastIndexOf(' ', a + PIECE_MAX);
      if (at <= a + 250) at = a + PIECE_MAX;
      split.push([a, at]);
      a = at;
    }
    split.push([a, b]);
  }
  return split
    .map(([a, b]): [number, number] => {
      let s = a;
      while (s < b && /\s/.test(text[s])) s++;
      return [s, b];
    })
    .filter(([a, b]) => b > a);
}
const passageOf = (text: string, book: TafsirSourceBook = 'tabari', from: [number, number] = [2, 1], to: [number, number] = from): TafsirPassage => ({ book, from, to, text, pieces: cut(text) });
const piecesOf = (passage: TafsirPassage): Piece[] => passage.pieces.map((range, index) => ({ passage, range, index }));

/** What is wrong with a document: a piece that stops at a colon (or starts after one) beside other words, or an unmarked gap. */
function faults(doc: TafsirDocument, text: string): string[] {
  const out: string[] = [];
  doc.segments.forEach((s, i) => {
    const { text: book } = s.passage;
    const piece = book.slice(s.offset, s.offset + s.length);
    const prev = doc.segments[i - 1];
    const goesOn = prev && prev.passage === s.passage && follows(book, prev.offset + prev.length, s.offset);
    const between = prev ? text.slice(prev.end, s.start) : '';
    if (prev && between.includes('[…]') === goesOn) out.push(`${goesOn ? 'a gap marked where there is none' : 'a gap not marked'} before «${piece.slice(0, 40)}»`);
    if (!goesOn && /:[\s*=–—-]*$/.test(book.slice(0, s.offset))) out.push(`starts after a colon: «${book.slice(Math.max(0, s.offset - 30), s.offset)}» «${piece.slice(0, 40)}»`);
    const next = doc.segments[i + 1];
    const on = next && next.passage === s.passage && follows(book, s.offset + s.length, next.offset);
    if (next && !on && /:[\s*=–—-]*$/.test(piece)) out.push(`stops at a colon: «${piece.slice(-40)}»`);
    if (s.length > PIECE_MAX) out.push(`a piece of ${s.length}`);
  });
  return out;
}
const faultsOf = (built: ReturnType<typeof buildTafsirRequest>) => {
  const texts = (built.request.messages[0].content as { type: string; source?: { data: string } }[]).filter((b) => b.type === 'document').map((b) => b.source!.data);
  return built.documents.flatMap((d, i) => faults(d, texts[i]));
};

// Tafsir al-Qurtubi on al-Isra 1 (its opening) and 2, as the copy has them.
const ISRA_1 =
  'هَذِهِ السُّورَةُ مَكِّيَّةٌ، إِلَّا ثَلَاثَ آيَاتٍ: قَوْلُهُ عَزَّ وَجَلَّ" وَإِنْ كادُوا لَيَسْتَفِزُّونَكَ "نزلت حِينَ جَاءَ رَسُولُ اللَّهِ ﷺ وَفْدُ ثَقِيفٍ، وَحِينَ قَالَتِ الْيَهُودُ: لَيْسَتْ هَذِهِ بِأَرْضِ الْأَنْبِيَاءِ. وَقَوْلُهُ عَزَّ وَجَلَّ:" وَقُلْ رَبِّ أَدْخِلْنِي مُدْخَلَ صِدْقٍ وَأَخْرِجْنِي مُخْرَجَ صِدْقٍ". وَقَوْلُهُ تَعَالَى "إِنَّ رَبَّكَ أَحاطَ بِالنَّاسِ" الْآيَةَ. وَقَالَ مُقَاتِلٌ: وَقَوْلُهُ عَزَّ وَجَلَّ "إِنَّ الَّذِينَ أُوتُوا الْعِلْمَ مِنْ قَبْلِهِ" الْآيَةَ. وَقَالَ ابْنُ مَسْعُودٍ رَضِيَ اللَّهُ عَنْهُ فِي بَنِي إِسْرَائِيلَ وَالْكَهْفِ [وَمَرْيَمَ]: إِنَّهُنَّ مِنَ الْعِتَاقِ الْأَوَّلِ، وَهُنَّ من تلادي، يريد من قديم كسبه.';
const ISRA_2 =
  'وَآتَيْنا مُوسَى الْكِتابَ وَجَعَلْناهُ هُدىً لِبَنِي إِسْرائِيلَ أَلاَّ تَتَّخِذُوا مِنْ دُونِي وَكِيلاً (٢) أَيْ كَرَّمْنَا مُحَمَّدًا ﷺ بِالْمِعْرَاجِ، وَأَكْرَمْنَا مُوسَى بِالْكِتَابِ وَهُوَ التَّوْرَاةُ. "وَجَعَلْناهُ" أَيْ ذَلِكَ الْكِتَابَ. وَقِيلَ مُوسَى.';

it('[REVO-44] al-Isra 1–7: al-Qurtubi’s words on Musa’s Book are never given to Ibn Mas‘ud', () => {
  const one: TafsirPassage = { book: 'qurtubi', from: [17, 1], to: [17, 1], text: ISRA_1, pieces: [[0, 330], [331, 593], [594, ISRA_1.length]] };
  const two: TafsirPassage = { book: 'qurtubi', from: [17, 2], to: [17, 2], text: ISRA_2, pieces: [[0, ISRA_2.length]] };
  // The pieces as they were chosen (the second passage's opening after the first's two), the second stopping at his name.
  expect(plainArabic(ISRA_1.slice(331, 593)).text.trim().endsWith('وقال ابن مسعود رضي الله عنه في بني إسرائيل والكهف [ومريم]:')).toBe(true);
  const chosen: Piece[] = [
    { passage: one, range: [0, 330], index: 0 },
    { passage: one, range: [331, 593], index: 1 },
    { passage: two, range: [0, ISRA_2.length], index: 0 },
  ];
  const built = buildTafsirRequest({ question: 'q', place: 'x', books: [{ book: 'qurtubi', pieces: wholePieces(chosen) }] });
  const data = (built.request.messages[0].content as { source?: { data: string } }[])[0].source!.data;
  expect(data).not.toContain('ابن مسعود');
  expect(data).toContain(`الآية.${GAP}وآتينا موسى الكتاب`);
  expect(faultsOf(built)).toEqual([]);

  // The page itself, chosen as Revo chooses: the same.
  const page: TafsirPage = { v: 1, page: 282, start: 17001, end: 17003, passages: [one, two] };
  const all = buildTafsirRequest({ question: 'What’s happening here?', place: 'x', books: selectPieces([page], { start: 17001, end: 17003 }, 'What’s happening here?', true, ['qurtubi']) });
  expect(faultsOf(all)).toEqual([]);
});

describe('[REVO-44] whole sentences', () => {
  it('stop at a full stop, ؟, ! or a line’s end, never at a colon or a comma', () => {
    const t = 'قال. نعم؟ لا! سطر\nثم قال:\nكذا، ﴿آية﴾. ';
    const at = (w: string) => t.indexOf(w) + w.length;
    expect([at('قال.'), at('نعم؟'), at('لا!'), at('سطر\n'), at('﴿آية﴾.')].map((i) => endsSentence(t, i))).toEqual([true, true, true, true, true]);
    expect([at('ثم قال:'), at('ثم قال:\n'), at('كذا،'), at('ثم')].map((i) => endsSentence(t, i))).toEqual([false, false, false, false]);
    expect(endsSentence('قال:', 4)).toBe(false); // a passage that stops at "said:" is no sentence's end either
    // As al-Tabari's editors write it, and as the English edition quotes an ayah before its English.
    expect(['كما:-\n', 'في ذلك:=\n', 'Allah, the Exalted, has said\n', 'Ibn Abbas said that,\n\nوَالْجَارِ ذِي الْقُرْبَى\n'].map((x) => endsSentence(x, x.length))).toEqual([false, false, false, false]);
    expect(endsSentence('هذا كلام‏.‏ ثم', 11)).toBe(true);
    // A list's number, as the English edition numbers the ayat.
    expect(['(1. By the sun.)', '(9. He', 'In 91:10.)'].map((x) => endsSentence(x, x.indexOf('.') + 1))).toEqual([false, false, true]);
  });

  it('a piece that stops at "he said:" grows to what he said, or is cut back to the sentence before', () => {
    const long = 'كلمة '.repeat(48);
    const grown = passageOf(`وقال ابن عباس ${long}: هو النهار كله. وقال غيره شيئا آخر.`);
    const [first] = wholePieces([{ passage: grown, range: [0, grown.text.indexOf(':') + 1], index: 0 }]);
    expect(grown.text.slice(...first.range).endsWith('هو النهار كله.')).toBe(true);
    const back = passageOf(`هذا كلام المصنف ${long}. وقال ابن عباس: ${'بعيد '.repeat(150)}.`);
    const [kept] = wholePieces([{ passage: back, range: [0, back.text.indexOf('عباس:') + 5], index: 0 }]);
    expect(back.text.slice(...kept.range).endsWith('.')).toBe(true);
    expect(back.text.slice(...kept.range)).not.toContain('عباس');
  });

  it('a piece that starts after "he said:" starts with who said it', () => {
    const text = `مقدمة طويلة ${'كلمة '.repeat(45)}. وقال مجاهد في ذلك: ${'قوله '.repeat(50)}هو. ثم كلام المصنف.`;
    const p = passageOf(text);
    const start = text.indexOf('ذلك:') + 5;
    const [w] = wholePieces([{ passage: p, range: [start, text.indexOf('هو.') + 3], index: 1 }]);
    expect(text.slice(...w.range).startsWith('وقال مجاهد في ذلك:')).toBe(true);
  });

  it('a passage that itself ends at "he said:" is cut back, and pieces that follow on stay joined', () => {
    const text = `${'كلمة '.repeat(55)}. ${'جملة '.repeat(52)}. ولهذا قال:`;
    const p = passageOf(text);
    const out = wholePieces(piecesOf(p));
    expect(text.slice(...out[out.length - 1].range)).not.toContain('ولهذا');
    const built = buildTafsirRequest({ question: 'q', place: 'x', books: [{ book: 'saadi', pieces: out }, { book: 'tabari', pieces: wholePieces(piecesOf(passageOf('جملة قصيرة.'))) }] });
    expect((built.request.messages[0].content as { source?: { data: string } }[])[0].source!.data).not.toContain('[…]');
  });

  it('two pieces that grow into the same sentence give its words once', () => {
    const text = 'مقدمة ثم قال: وسط ثم قال: نهاية الكلام. تتمة الكلام كله.';
    const p = passageOf(text);
    const [a, b] = [text.indexOf('قال:') + 4, text.lastIndexOf('قال:') + 5];
    const out = wholePieces([{ passage: p, range: [0, a], index: 0 }, { passage: p, range: [b, text.length], index: 1 }]);
    expect(out.map((x) => text.slice(...x.range)).join('')).toBe('مقدمة ثم قال: وسط ثم قال: نهاية الكلام. تتمة الكلام كله.'.replace('. ت', '.ت'));
  });

  it('hold for any text and any choice of its pieces', () => {
    let seed = 20261130;
    const rnd = (n: number) => Math.floor(((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * n);
    const word = () => ['قال', 'ابن', 'عباس', 'يقول', 'تعالى', 'ذكره', 'المعنى', 'وهذا', 'قول', 'حدثنا', 'عن', 'مجاهد', 'أي', 'كلام', 'الله', 'said', 'means'][rnd(17)];
    const stop = () => ['.', '.', '؟', '!', ':', ':', '،', '،', '\n', '.\n\n', ':\n\n', '\n\n* *\n\n', ' ﴿آية﴾ .', ' كما:-\n\n', ''][rnd(15)];
    let gaps = 0;
    for (let k = 0; k < 400; k++) {
      const passages = Array.from({ length: 1 + rnd(4) }, (_, n) => {
        let text = '';
        for (let s = 0, many = 3 + rnd(40); s < many; s++) text += `${Array.from({ length: 1 + rnd(30) }, word).join(' ')}${stop()} `;
        return passageOf(text.trim(), 'tabari', [2, n + 1]);
      });
      const pieces = passages.flatMap(piecesOf).filter(() => rnd(10) < 6);
      const out = wholePieces(pieces);
      for (const x of out) expect(x.range[0] >= 0 && x.range[1] <= x.passage.text.length && x.range[1] > x.range[0]).toBe(true);
      out.forEach((x, i) => i > 0 && out[i - 1].passage === x.passage && expect(out[i - 1].range[1]).toBeLessThanOrEqual(x.range[0]));
      const built = buildTafsirRequest({ question: 'q', place: 'x', books: [{ book: 'tabari', pieces: out }] });
      expect(faultsOf(built)).toEqual([]);
      gaps += built.documents[0]?.segments.length ?? 0;
    }
    expect(gaps).toBeGreaterThan(1000); // it looked at something
  });

  it('hold on the real page 379, for each book and several questions', () => {
    for (const book of TAFSIR_BOOKS) for (const q of ['What’s happening here?', 'Why did she send a gift?', 'Who was the hoopoe?', 'What did Sulayman say?', '']) {
      const books = selectPieces([PAGE_379], { start: PAGE_379.start, end: PAGE_379.end }, q, true, [book]);
      expect(books.length).toBeGreaterThan(0);
      expect(faultsOf(buildTafsirRequest({ question: q, place: 'x', books }))).toEqual([]);
    }
  });
});

it('[REVO-44] "here" and "happening" don’t choose the ayat: the whole page is sent', () => {
  // "Allah says here" is in Ibn Kathir's English on 483 of 604 pages, and those ayat became the focus.
  const ayah = (n: number, en: string): TafsirPassage[] => [passageOf(`تفسير الآية ${n} كلها.`, 'tabari', [3, n]), passageOf(en, 'ibnKathirEn', [3, n])];
  const page: TafsirPage = { v: 1, page: 50, start: 3001, end: 3005, passages: [...ayah(1, 'Allah says here that He is One.'), ...ayah(2, 'The Book was sent down.'), ...ayah(3, 'This is what is happening.'), ...ayah(4, 'A warning.')] };
  const sent = (q: string) => selectPieces([page], { start: 3001, end: 3005 }, q, true, ['tabari'])[0].pieces.map((x) => x.passage.from[1]);
  expect(sent('What’s happening here?')).toEqual([1, 2, 3, 4]);
  expect(sent('Which warning?')).toEqual([4]);
});

it('[REVO-44] a quote that goes on says so, at either end', () => {
  const text = 'جملة أولى كاملة. جملة ثانية كاملة. جملة ثالثة كاملة.';
  const a = passageOf(text, 'qurtubi', [27, 1]);
  const b = passageOf('كلام آخر في آية أخرى.', 'qurtubi', [27, 9]);
  const built = buildTafsirRequest({ question: 'q', place: 'x', books: [{ book: 'qurtubi', pieces: wholePieces([...piecesOf(a), ...piecesOf(b)]) }] });
  const doc = (built.request.messages[0].content as { source?: { data: string } }[])[0].source!.data;
  const quoted = (from: string, to: string) => {
    const cite = { type: 'char_location', document_index: 0, start_char_index: doc.indexOf(from), end_char_index: doc.indexOf(to) + to.length };
    const { quote, cutStart, cutEnd } = parseTafsirReply([{ type: 'text', text: 'So.', citations: [cite] }], built.documents)!.sources[0];
    return { quote, cutStart, cutEnd };
  };
  expect(quoted('جملة ثانية', 'ثانية كاملة.')).toEqual({ quote: 'جملة ثانية كاملة.', cutStart: undefined, cutEnd: undefined });
  expect(quoted('ثانية كاملة', 'ثانية')).toEqual({ quote: 'ثانية', cutStart: true, cutEnd: true });
  // The books' "* *" between parts is no part of a quote.
  const starred = passageOf('* *\n\nوقوله: كذا وكذا.\n\n* *', 'qurtubi', [27, 2]);
  const one = buildTafsirRequest({ question: 'q', place: 'x', books: [{ book: 'qurtubi', pieces: [{ passage: starred, range: [0, starred.text.length], index: 0 }] }] });
  const all = { type: 'char_location', document_index: 0, start_char_index: 0, end_char_index: starred.text.length };
  expect(parseTafsirReply([{ type: 'text', text: 'So.', citations: [all] }], one.documents)!.sources[0].quote).toBe('وقوله: كذا وكذا.');
  // Cited across the gap: the main part, and what was cited before it is marked.
  expect(quoted('كاملة. جملة ثالثة', 'آية أخرى.')).toMatchObject({ cutEnd: true, quote: expect.stringContaining('جملة ثالثة') });
});
