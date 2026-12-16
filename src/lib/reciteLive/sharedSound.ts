// Two words that run together in one held sound, from their text (pure; RECITE-36). Where they do, no moment between them
// is a word's edge: a clip of a reciter that ended or began there would take part of the next word's opening with it, or
// miss part of this one's end. So Hear it doesn't end a phrase there when there's a better place within two words.
//
// Measured on the lab's 120 ayat of Al-Husary (the lab's own model aligned to the text; nobody has listened), on the half
// the margins weren't set on: cutting where words share a sound clipped a word's opening at 4 of 17 such edges, and at 0
// of 133 where they don't (36:11's ٱتَّبَعَ | ٱلذِّكْرَ, in the other half, was lost and isn't counted as sharing). The rule
// was written after the failures were seen, so it was fitted to them a little.

/** Combining marks of the Uthmani text, and the tatweel and the small letters that stand for nothing said. */
const MARK = /\p{M}/u;
const SILENT = new Set(['ـ', 'ۥ', 'ۦ']);
const TANWIN = new Set(['ً', 'ٌ', 'ٍ']);
const VOWEL = new Set(['َ', 'ُ', 'ِ']);
const SHADDA = 'ّ';
const MADDA = 'ٓ';
const HAMZA_MARKS = new Set(['ٓ', 'ٔ', 'ٕ']);

/** A word's letters, each with the marks on it (a letter with a hamza is an alif with a hamza mark, NFD). */
type Letters = [letter: string, marks: string[]][];

function letters(word: string): Letters {
  const out: Letters = [];
  for (const c of word.normalize('NFD')) {
    if (MARK.test(c)) out[out.length - 1]?.[1].push(c);
    else if (!SILENT.has(c)) out.push([c, []]);
  }
  return out;
}

/** Whether words `a` and `b`, said one after the other, share a held sound at the edge between them. */
export function sharesSound(a: string, b: string): boolean {
  const A = letters(a);
  let B = letters(b);
  if (A.length === 0) return false;
  while (B[0]?.[0] === 'ٱ') B = B.slice(1); // hamzat wasl: nothing is said for it, joined
  if (B.length === 0) return false;
  const [last, marks] = A[A.length - 1];
  const [next, onNext] = B[0];
  const tanwin = marks.some((m) => TANWIN.has(m)) || ((last === 'ا' || last === 'ى') && A.length > 1 && A[A.length - 2][1].some((m) => TANWIN.has(m)));
  const sukun = !marks.some((m) => VOWEL.has(m)) && !tanwin && !marks.includes('ٰ');
  // The next word begins doubled: its first letter is the end of the one before.
  if (onNext.includes(SHADDA)) return true;
  // A silent n or a tanwin before one of the letters it merges into.
  if ((tanwin || (last === 'ن' && sukun)) && 'يرلومن'.includes(next)) return true;
  // A silent m before m or b: one hum.
  if (last === 'م' && sukun && 'مب'.includes(next)) return true;
  // A long vowel before a hamza, held at the end of the word.
  const hamza = next === 'ء' || (next === 'ا' && onNext.some((m) => HAMZA_MARKS.has(m)));
  return marks.includes(MADDA) && hamza;
}
