/**
 * Revo's answer from the tafsir, from the model's cited reply: the answer (its whole text) and up to three
 * sources, each the book's own words (its text from the place the citation points to, harakat and all), a stretch of
 * the passage either side for the passage view, and Revo's sentence for it. A citation can only point into the
 * documents sent (the API guarantees it), and here it is mapped back through the pieces it covers.
 */
import { TafsirSourceBook } from './books';
import { Ayah, TafsirPassage } from './pages';
import { TafsirDocument } from './request';
import { originalRange } from './text';
import { endsSentence } from './whole';

export const MAX_SOURCES = 3;
/** The longest quote, as a piece's (PIECE_MAX in scripts/tafsir/build-tafsir.js): a longer citation shows its main part. */
export const QUOTE_MAX = 700;
/** Characters of the passage kept either side of a quote, for the passage view. */
export const AROUND = 600;
/** An answer with no citation is shown only when it is this short: it can only say the books don't answer it. */
export const UNCITED_MAX_WORDS = 60;

export interface TafsirSource {
  book: TafsirSourceBook;
  /** The ayat the cited passage is about. */
  from: Ayah;
  to: Ayah;
  /** The book's words, as the book has them. */
  quote: string;
  /** Up to AROUND characters of the passage before and after the quote. */
  before: string;
  after: string;
  /** Revo's sentence for it: its English for the Arabic, or the book's English words. */
  said: string;
  /** The words cited go on before or after the quote (or its sentence does): the app shows "…" there. */
  cutStart?: true;
  cutEnd?: true;
}

export interface TafsirAnswer {
  text: string;
  sources: TafsirSource[];
}

interface Citation {
  type?: string;
  document_index?: number;
  start_char_index?: number;
  end_char_index?: number;
}
interface Block {
  type?: string;
  text?: string;
  citations?: Citation[] | null;
}

/** Words of one passage cited together: the passage's [start, end), how many of the cited characters they hold, which pieces. */
interface Stretch {
  passage: TafsirPassage;
  start: number;
  end: number;
  cited: number;
  /** Cited words stand before it, or after it, in another place. */
  more: [boolean, boolean];
}

/** Pieces that follow on in the book, with nothing but space (and the books' "* *") between them. */
const followsOn = (a: Stretch, b: Stretch) => a.passage === b.passage && a.end <= b.start && /^[\s*]*$/.test(a.passage.text.slice(a.end, b.start));

/**
 * The words a citation is shown by: whole, or the part of it that holds the most of it when it is longer than a quote
 * (QUOTE_MAX) or in more than one place. The API cites whole sentences of the document, and a piece often ends
 * mid-sentence ("أي:"), so a citation can start with the last words of one piece and hold the next, which may be another
 * passage's. Until Nov 29 2026 the first piece's part was shown: often a word or two of another sentence or ayah.
 */
function quoteOf(doc: TafsirDocument, start: number, end: number): Stretch | null {
  const parts: Stretch[] = doc.segments
    .filter((seg) => start < seg.end && end > seg.start)
    .map((seg) => {
      const a = Math.max(start, seg.start) - seg.start;
      const b = Math.min(end, seg.end) - seg.start;
      const [s, e] = originalRange(seg.plain, a, b, seg.length);
      return { passage: seg.passage, start: seg.offset + s, end: seg.offset + e, cited: b - a, more: [false, false] };
    });
  let best: Stretch | null = null;
  parts.forEach((first, i) => {
    let run: Stretch = { ...first, more: [i > 0, i < parts.length - 1] };
    if (!best || run.cited > best.cited) best = run;
    for (let j = i + 1; j < parts.length && followsOn(run, parts[j]) && parts[j].end - first.start <= QUOTE_MAX; j++) {
      run = { ...run, end: parts[j].end, cited: run.cited + parts[j].cited, more: [i > 0, j < parts.length - 1] };
      if (run.cited > best!.cited) best = run;
    }
  });
  return best;
}

function sourceOf(c: Citation, documents: readonly TafsirDocument[], said: string): TafsirSource | null {
  if (c.type !== 'char_location' || typeof c.document_index !== 'number') return null;
  const doc = documents[c.document_index];
  const start = c.start_char_index ?? -1;
  const end = c.end_char_index ?? -1;
  if (!doc || start < 0 || end <= start) return null;
  const held = quoteOf(doc, start, end);
  if (!held) return null;
  const text = held.passage.text;
  let { start: qs, end: qe } = held;
  // Not the space nor the books' "* *" around it.
  while (qs < qe && /[\s*]/.test(text[qs])) qs++;
  while (qe > qs && /[\s*]/.test(text[qe - 1])) qe--;
  const quote = text.slice(qs, qe);
  if (!quote) return null;
  return {
    book: doc.book,
    from: held.passage.from,
    to: held.passage.to,
    quote,
    before: text.slice(Math.max(0, qs - AROUND), qs),
    after: text.slice(qe, qe + AROUND),
    said: said.trim(),
    ...(held.more[0] || !endsSentence(text, qs) ? { cutStart: true as const } : {}),
    ...(held.more[1] || !endsSentence(text, qe) ? { cutEnd: true as const } : {}),
  };
}

const wordCount = (s: string) => (s.trim().match(/\S+/g) ?? []).length;

/** The answer, or null when there is nothing to show (no text, or a long answer with no source). */
export function parseTafsirReply(content: unknown, documents: readonly TafsirDocument[]): TafsirAnswer | null {
  const blocks = (Array.isArray(content) ? content : []) as Block[];
  let text = '';
  const sources: TafsirSource[] = [];
  const books = new Set<string>();
  for (const block of blocks) {
    if (block.type !== 'text' || typeof block.text !== 'string') continue;
    const cited = (block.citations ?? []).map((c) => sourceOf(c, documents, block.text as string)).filter((s): s is TafsirSource => s !== null);
    // The answer is the whole text as written: the model weaves each book's words into its sentences ("Ibn Kathir
    // says " then the cited clause), so the cited blocks are part of it; the sources list them under it.
    text += block.text;
    for (const s of cited) {
      // One quote a book, the first; at most three.
      if (books.has(s.book) || sources.length >= MAX_SOURCES) continue;
      books.add(s.book);
      sources.push(s);
    }
  }
  text = text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!text && sources.length) text = sources[0].said;
  if (!text) return null;
  if (sources.length === 0 && wordCount(text) > UNCITED_MAX_WORDS) return null;
  return { text, sources };
}
