/**
 * The pieces Revo is given are whole sentences. The copy cuts each passage into pieces of about a sentence (pages.ts), at a
 * full stop, a colon or a line's end, so a piece could stop at "Ibn Abbas said:" and be followed, in the document, by the
 * next piece chosen: another place's words, read as his (found Nov 30 2026: on al-Isra 1–7, al-Qurtubi's own comment was
 * given to Ibn Mas'ud). And one could start after "Ibn Abbas said:", his words read as the book's. Here a piece is moved
 * to the ends of its sentences: never stopping before what "he said:" or a source's name introduces, never starting after.
 */
import { TafsirPassage } from './pages';
import { plainArabic } from './text';
import type { Piece } from './select';

/** How far a piece may grow, at either end, to reach its sentence's. */
export const REACH = 500;
/** The longest piece, as the copy's own (PIECE_MAX in scripts/tafsir/build-tafsir.js): one that grew past it is two. */
export const PIECE_MAX = 700;
/** A piece is cut back to a sentence's end only when this share of it is left. */
export const KEEP_SHARE = 0.4;

/**
 * What can close a sentence after its full stop: brackets, quotation marks, the books' "* *" between parts, marks for
 * direction, and the dash or equals sign the editors of al-Tabari write after a colon ("كما:-").
 */
const CLOSER = /[\s*)\]}»”"'’﴾\u200E\u200F=–—-]/;
const FULL_STOP = /[.؟!?]/;

/** A line that stops at a word that leads on. */
const LEADS_ON = /(?:^|[\s(])(?:said|says|saying|that|and|or|by|Ayah|قال|يقول|قوله|أن|عن)$/i;

/** Whether the line that ends at `i` is an ayah in Arabic inside an English book: what it says comes on the next line. */
function arabicInEnglish(text: string, i: number): boolean {
  const start = text.lastIndexOf('\n', i) + 1;
  const line = text.slice(start, i + 1);
  return /[ء-ي]/.test(line) && !/[A-Za-z]/.test(line) && /[A-Za-z]{3}/.test(text.slice(Math.max(0, start - 200), start));
}

/** Whether the text before `at` is whole sentences: it stops at a full stop, or at a line's end that doesn't lead on. */
export function endsSentence(text: string, at: number): boolean {
  let i = at - 1;
  let line = false;
  while (i >= 0 && CLOSER.test(text[i])) {
    if (text[i] === '\n') line = true;
    i--;
  }
  // The stop in a list's number ("(1. By the sun") ends nothing.
  if (i >= 0 && text[i] === '.' && /\([0-9٠-٩]+$/.test(text.slice(Math.max(0, i - 5), i))) return false;
  if (i < 0 || FULL_STOP.test(text[i])) return true;
  if (!line && at < text.length) return false;
  return !/[:،؛,;]/.test(text[i]) && !LEADS_ON.test(plainArabic(text.slice(Math.max(0, i - 24), i + 1)).text) && !arabicInEnglish(text, i);
}

/** Words that name who is speaking: a clause that ends with one, or with a name after one, introduces what follows. */
const SPEAKER =
  /(?:^|[\s،؛:(])(?:و|ف)?(?:قال|قالت|قالوا|يقول|قول|قوله|قيل|روى|رواه|روي|ذكر|ذكره|حدثنا|حدثني|ثنا|ثني|أخبرنا|أخبرني|أنبأنا|سمعت|عن|said|says|saying|narrated|reported|recorded|from|that)(?:[\s](?:[^\s،؛.:]+)){0,6}\s*[،؛,;]?\s*$/i;

/** Whether the text before `at` stops at a comma that doesn't introduce anyone's words. */
function endsClause(text: string, at: number): boolean {
  const before = text.slice(Math.max(0, at - 120), at).trimEnd();
  return /[،؛,;]$/.test(before) && !SPEAKER.test(plainArabic(before).text);
}

interface Ends {
  sentences: number[];
  clauses: number[];
}
const known = new WeakMap<TafsirPassage, Ends>();

/** Where a passage's sentences end (its start and its end too), and its other clauses. */
function endsOf(passage: TafsirPassage): Ends {
  const hit = known.get(passage);
  if (hit) return hit;
  const { text } = passage;
  const sentences = [0];
  const clauses: number[] = [];
  for (const m of text.matchAll(/[.؟!?][)\]}»”"'’﴾\u200E\u200F]*(?=\s|$)|[\s*]*\n[\s*]*|[،؛,;](?=\s)/g)) {
    const at = m.index + m[0].length;
    if (endsSentence(text, at)) sentences.push(at);
    else if (endsClause(text, at)) clauses.push(at);
  }
  if (sentences[sentences.length - 1] !== text.length && endsSentence(text, text.length)) sentences.push(text.length);
  const ends = { sentences, clauses };
  known.set(passage, ends);
  return ends;
}

const last = (xs: readonly number[], from: number, to: number) => xs.filter((x) => x >= from && x <= to).pop();
const first = (xs: readonly number[], from: number, to: number) => xs.find((x) => x >= from && x <= to);

/** A piece moved to the ends of its sentences, or null when there is no whole sentence to take. */
export function wholeRange(passage: TafsirPassage, [a, b]: readonly [number, number]): [number, number] | null {
  const { sentences, clauses } = endsOf(passage);
  const { text } = passage;
  const keep = Math.ceil((b - a) * KEEP_SHARE);
  const start = endsSentence(text, a) ? a : (last(sentences, a - REACH, a) ?? first(sentences, a + 1, b - keep) ?? last(clauses, a - REACH, a) ?? first(clauses, a + 1, b - keep));
  if (start === undefined) return null;
  const end = endsSentence(text, b) ? b : (last(sentences, Math.max(start + 1, a + keep), b) ?? first(sentences, b + 1, b + REACH) ?? last(clauses, Math.max(start + 1, a + keep), b));
  if (end === undefined) return null;
  let [s, e] = [start, end];
  while (s < e && /[\s*]/.test(text[s])) s++;
  while (e > s && /[\s*]/.test(text[e - 1])) e--;
  return e > s ? [s, e] : null;
}

/** Whether nothing but space (and the books' "* *") stands between two places of one passage. */
export const follows = (text: string, end: number, start: number): boolean => end <= start && /^[\s*]*$/.test(text.slice(end, start));

/** Where to cut a long piece in two, at or before `to`: a sentence's end, a clause's, or a space. Nothing is left out there. */
function cutAt(passage: TafsirPassage, from: number, to: number): number {
  const { sentences, clauses } = endsOf(passage);
  const space = passage.text.lastIndexOf(' ', to);
  return last(sentences, from + 1, to) ?? last(clauses, from + 1, to) ?? (space > from ? space : to);
}

/**
 * Pieces in reading order, each moved to the ends of its sentences. Pieces that follow on in the book are one run, moved
 * only at its two ends (a first or last piece with no sentence of its own is left out, and the next one is the end). Where
 * two runs then overlap, the later one starts where the earlier stops.
 */
export function wholePieces(pieces: readonly Piece[]): Piece[] {
  const out: Piece[] = [];
  for (let i = 0, j; i < pieces.length; i = j + 1) {
    const { passage } = pieces[i];
    for (j = i; j + 1 < pieces.length && pieces[j + 1].passage === passage && follows(passage.text, pieces[j].range[1], pieces[j + 1].range[0]); ) j++;
    let run: Piece[] = pieces.slice(i, j + 1);
    // Its start: the first piece that has a sentence's start within reach.
    for (; run.length > 0; run = run.slice(1)) {
      const w = wholeRange(passage, run[0].range);
      if (!w) continue;
      run = [{ ...run[0], range: run.length === 1 ? w : [w[0], run[0].range[1]] }, ...run.slice(1)];
      break;
    }
    // Its end: the last piece that has a sentence's end within reach.
    for (; run.length > 1; run = run.slice(0, -1)) {
      const { range } = run[run.length - 1];
      const w = wholeRange(passage, range);
      if (!w || w[1] <= range[0]) continue;
      run = [...run.slice(0, -1), { ...run[run.length - 1], range: [range[0], w[1]] }];
      break;
    }
    // One piece left of several: its end wasn't moved above.
    if (run.length === 1) {
      const w = wholeRange(passage, run[0].range);
      run = w ? [{ ...run[0], range: w }] : [];
    }
    for (const piece of run) {
      const before = out[out.length - 1];
      let at = before && before.passage === passage ? Math.max(piece.range[0], before.range[1]) : piece.range[0];
      while (at < piece.range[1] && /\s/.test(passage.text[at])) at++;
      while (at < piece.range[1]) {
        const to = piece.range[1] - at > PIECE_MAX ? cutAt(passage, at, at + PIECE_MAX) : piece.range[1];
        out.push({ ...piece, range: [at, to] });
        at = to;
        while (at < piece.range[1] && /\s/.test(passage.text[at])) at++;
      }
    }
  }
  return out;
}
