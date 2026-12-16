// Which letter of its word a mark is on, and that letter as it was heard (RECITE-37; pure).
//
// The checker says a haraka's or a letter's slip ("a fatha heard as a kasra") and spells out the sounds it heard, but not
// which letter of the word that is. So the two spellings are lined up, letter by letter, and the slip's letter is the one
// place where the word has what was expected and the heard spelling has what was heard. It is found only when exactly one
// place fits: never a guess, so never a wrong letter. Measured over 62,927 slips on 600 ayat kept apart from the ones the
// rules were made on, against the phonetizer's own map (Nov 29 2026): harakat 99.7%, letters 99.2%, a shadda 88.9%, a vowel
// dropped 100% found, none on a wrong letter. Not found: the ayah's opening vowel on ٱ (not written), letters merged in
// speech, the opening letters, and a doubling two words make by joining (no shadda is written for it in either).
//
// The heard spelling isn't the word with one sign changed (it writes sounds: no hamzat wasl, no sukun, a tanween as a
// noon), so it is only lined up with, never shown as the word.

// Every sign is written as an escape: side by side in a source file, combining marks get reordered by whatever touches it.

/** Signs that belong to the letter before them (harakat, tanween, the dagger alif, pause and other small signs). */
const SIGN = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED]/;
/** A tatweel that carries a hamza (ـَٔ) is that hamza's letter, not a stretch of the one before it. */
const HAMZA_ON_STROKE = /^[\u064B-\u0653\u0655-\u0670]*\u0654/;
const TATWEEL = '\u0640';
const HAMZA_ABOVE = '\u0654';
const HAMZA_BELOW = '\u0655';
const FATHA = '\u064E';
const DAMMA = '\u064F';
const KASRA = '\u0650';
const SHADDA = '\u0651';
const SUKUN = '\u0652';
const HARAKAT = FATHA + DAMMA + KASRA;
const TANWEEN: Record<string, string> = { [FATHA]: '\u064B', [DAMMA]: '\u064C', [KASRA]: '\u064D' };

/**
 * A word as its letters, each with every sign on it. A hamza written as a sign on a letter that isn't its seat is a letter of
 * its own (2:72's one word).
 */
export function letterClusters(word: string): string[] {
  const out: string[] = [];
  const chars = [...word];
  chars.forEach((ch, i) => {
    const last = out[out.length - 1];
    if (ch === TATWEEL && HAMZA_ON_STROKE.test(chars.slice(i + 1).join(''))) out.push(ch);
    else if (ch === HAMZA_ABOVE && last != null && last[0] !== TATWEEL) out.push(ch);
    else if (last != null && (SIGN.test(ch) || ch === TATWEEL)) out[out.length - 1] += ch;
    else out.push(ch);
  });
  return out;
}

/** A hamza's seats are the hamza, a ta marbuta a ta, the dotless ya a ya; the hamzat wasl is said only where a reading starts. */
const SAME_AS: Record<string, string> = {
  '\u0623': '\u0621',
  '\u0625': '\u0621',
  '\u0624': '\u0621',
  '\u0626': '\u0621',
  '\u0622': '\u0621',
  '\u0629': '\u062A',
  '\u0649': '\u064A',
  '\u0671': '-',
};
const HAMZA = '\u0621';
const ALIF_MADDA = '\u0622';
const NOON = '\u0646';
const LONG = '\u0627\u0648\u064A';

/** A hamza with no letter under it: on a stroke (a tatweel), or a sign by itself. */
const bareHamza = (cluster: string) => cluster[0] === HAMZA_ABOVE || (cluster[0] === TATWEEL && cluster.includes(HAMZA_ABOVE));

/** The consonant a letter is, whatever it is written on (a hamza's seat, a ta marbuta, a dotless ya); '-' for the hamzat wasl. */
function base(cluster: string): string {
  if (bareHamza(cluster)) return HAMZA;
  return SAME_AS[cluster[0]] ?? cluster[0];
}

/** The short vowel a letter carries (a tanween is its vowel), or ''. */
function vowel(cluster: string): string {
  for (const v of HARAKAT) if (cluster.includes(v) || cluster.includes(TANWEEN[v])) return v;
  return '';
}

const isLong = (b: string) => LONG.includes(b);

function swapCost(u: string, h: string): number {
  if (base(u) === base(h)) return vowel(u) === vowel(h) ? 0 : 0.4;
  if (isLong(base(u)) && isLong(base(h))) return 1.2;
  return 1.05 + (vowel(u) === vowel(h) ? 0 : 0.4);
}

/** Written but not heard: an unvoweled alif, waw or ya is cheap (a long vowel's letter), one with a vowel is a consonant. */
function silentCost(u: string): number {
  if (base(u) === '-' || (isLong(base(u)) && !vowel(u))) return 0.3;
  return vowel(u) ? 1 : 0.7;
}

/** Heard but not written: a long vowel's letter, or the noon of a tanween. */
const extraCost = (h: string) => (isLong(base(h)) || base(h) === NOON ? 0.5 : 1);

/** The word's letters and the heard spelling's, lined up at the least cost: the pairs that face each other. */
function lineUp(word: string[], heard: string[]): [number, number][] {
  const n = word.length;
  const k = heard.length;
  const cost = Array.from({ length: n + 1 }, () => new Array<number>(k + 1).fill(Infinity));
  const from = Array.from({ length: n + 1 }, () => new Array<0 | 1 | 2 | 3>(k + 1).fill(0));
  cost[0][0] = 0;
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= k; j++) {
      const ways: [0 | 1 | 2 | 3, number][] = [
        [1, i && j ? cost[i - 1][j - 1] + swapCost(word[i - 1], heard[j - 1]) : Infinity],
        [2, i ? cost[i - 1][j] + silentCost(word[i - 1]) : Infinity],
        [3, j ? cost[i][j - 1] + extraCost(heard[j - 1]) : Infinity],
      ];
      for (const [way, c] of ways) {
        if (c < cost[i][j] - 1e-9) {
          cost[i][j] = c;
          from[i][j] = way;
        }
      }
    }
  }
  const pairs: [number, number][] = [];
  let i = n;
  let j = k;
  while (i > 0 || j > 0) {
    const way = from[i][j];
    if (way === 0) return [];
    if (way === 1) pairs.push([i - 1, j - 1]);
    if (way !== 3) i--;
    if (way !== 2) j--;
  }
  return pairs.reverse();
}

/** What the checker says a mark's slip is. A vowel dropped comes with no slip: only what was heard. */
export interface LetterSlip {
  expected: string;
  heard: string;
}

const isHaraka = (s: string) => s.length === 1 && HARAKAT.includes(s);
const isShadda = (s: string) => s.length === 2 && s[1] === SHADDA;

/** Every letter of `word` the slip can be on, given what was heard (none, one or several). */
export function slipLetters(word: string, heard: string, slip: LetterSlip | null): number[] {
  const w = letterClusters(word);
  const h = letterClusters(heard);
  const out: number[] = [];
  for (const [u, k] of lineUp(w, h)) {
    const a = w[u];
    const b = h[k];
    let fits: boolean;
    if (!slip || slip.heard === '') {
      // A vowel dropped: the letter has one, the heard spelling's hasn't, and it isn't the last heard (a stop drops that).
      fits = vowel(a) !== '' && vowel(b) === '' && base(a) === base(b) && k + 1 < h.length && (!slip || slip.expected === vowel(a));
    } else if (isHaraka(slip.expected)) {
      fits = vowel(a) === slip.expected && vowel(b) === slip.heard;
    } else if (isShadda(slip.expected)) {
      fits = a.includes(SHADDA) && base(a) === base(slip.expected) && !b.includes(SHADDA) && base(b) === base(slip.expected);
    } else {
      fits = slip.expected !== slip.heard && base(a) === base(slip.expected) && base(b) === base(slip.heard);
    }
    if (fits) out.push(u);
  }
  return out;
}

/** The letter of `word` the slip is on (its place among letterClusters), or null when it isn't the only one it could be. */
export function slipLetter(word: string, heard: string | undefined, slip: LetterSlip | null): number | null {
  if (!heard) return null;
  const found = slipLetters(word, heard, slip);
  return found.length === 1 ? found[0] : null;
}

/** The small signs a letter standing alone is shown without: they are about the letters around it, or how long it is held. */
const AROUND = /[\u0653\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED]/g;

/**
 * A letter standing alone: itself with its haraka, tanween, shadda and sukun, and a hamza's seat. A hamza with no seat is
 * written as the letter it is: on its stroke Apple's text engine and Android's set its vowel differently.
 */
function alone(cluster: string): string {
  const own = cluster.replace(AROUND, '').split(TATWEEL).join('');
  return bareHamza(cluster) ? HAMZA + own.split(HAMZA_ABOVE).join('') : own;
}

/**
 * An alone ع or ج holds its kasra inside its bowl, and an alone meem's tail touches one, so those take the shape they have
 * at a word's start: a zero-width joiner after them keeps it.
 */
const BOWLS = '\u0639\u063A\u062C\u062D\u062E\u0645';
const JOINER = '\u200D';
export const shaped = (letter: string) => (BOWLS.includes(letter[0]) ? letter + JOINER : letter);

/** One side of a found letter: the letter as drawn, and the sign that is the point (a haraka, a tanween, a sukun), if one is. */
export interface LetterSide {
  letter: string;
  sign: string | null;
}

/**
 * The found letter as it should be and as it was heard, in the page's own spelling: the same letter with only the slip
 * changed. What the slip names isn't always the character the word writes (a hamza has its seat, a ta marbuta is a ta, a
 * tanween is a vowel and a noon), so the heard letter is made from the written one, never by replacing the slip's
 * character: that showed the same letter on both sides for 24% of letter slips. Null when the two would look the same.
 */
export function letterSides(word: string, at: number, slip: LetterSlip | null): { should: LetterSide; heard: LetterSide } | null {
  const written = letterClusters(word)[at];
  if (written == null) return null;
  const should = alone(written);
  let sign: string | null = null;
  let heardSign: string | null = null;
  let heard: string;
  if (!slip || slip.heard === '') {
    const v = vowel(should);
    if (!v) return null;
    sign = should.includes(v) ? v : TANWEEN[v];
    heardSign = SUKUN;
    heard = should.replace(sign, SUKUN);
  } else if (isHaraka(slip.expected) && isHaraka(slip.heard)) {
    const plain = should.includes(slip.expected);
    sign = plain ? slip.expected : TANWEEN[slip.expected];
    heardSign = plain ? slip.heard : TANWEEN[slip.heard];
    heard = should.replace(sign, heardSign);
  } else if (isShadda(slip.expected)) {
    sign = SHADDA;
    heard = should.replace(SHADDA, '');
  } else {
    const other = SOUND_LETTER[slip.heard] ?? slip.heard;
    if ([...other].length !== 1 || SIGN.test(other)) return null;
    // The hamza's own sign goes with the hamza; آ is a hamza and its long vowel, so what was heard keeps the fatha.
    const signs = [...should].slice(1).filter((c) => c !== HAMZA_BELOW);
    heard = other + (written[0] === ALIF_MADDA && !vowel(should) ? FATHA : '') + signs.join('');
  }
  if (heard === should) return null;
  return { should: { letter: shaped(should), sign }, heard: { letter: shaped(heard), sign: heardSign } };
}

/** The model's own letters for a sound, as the letter a reader knows: an assimilated noon, a long vowel's. */
const SOUND_LETTER: Record<string, string> = { '\u06BA': '\u0646', '\u0672': '\u0627', '\u06E5': '\u0648', '\u06E6': '\u064A' };
const DOTTED_CIRCLE = '\u25CC';

/**
 * The letter a slip names as the word writes it (its shadda too, when the slip has one), or null: what the checker names is a
 * sound, and a word can have one it doesn't write (the ya a noon becomes before the next word's ya, the hamza of the opening
 * letters' names), or writes two ways (a hamza on two seats). Only a letter the word has is ever shown as what it should be.
 */
export function writtenAs(word: string, sound: string): string | null {
  const [letter] = [...sound].map((c) => SOUND_LETTER[c] ?? c);
  if (!letter) return null;
  const doubled = sound.includes(SHADDA);
  const same = letterClusters(word).filter((c) => base(c) === base(letter) && (!doubled || c.includes(SHADDA)));
  const written = [...new Set(same.map((c) => (bareHamza(c) ? HAMZA : c[0])))];
  return written.length === 1 ? shaped(written[0] + (doubled ? SHADDA : '')) : null;
}

/** What a slip names with no letter to put it on: a sign on a dotted circle, a letter by itself. */
export function signAlone(text: string): string | null {
  const known = [...text].map((c) => SOUND_LETTER[c] ?? c).join('');
  if (!known) return null;
  return SIGN.test([...known][0]) ? DOTTED_CIRCLE + known : shaped(known);
}
