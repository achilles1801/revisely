// Two words that share a held sound at the edge between them (RECITE-36), from their text alone.
import { quranWords } from '../../recite/__fixtures__/quranWords';
import { sharesSound } from '../sharedSound';

const words = quranWords();
const at = (s: number, a: number, p: number) => words.verseFirstWord(s, a) + p - 1;
const edge = (s: number, a: number, p: number) => sharesSound(words.uthmani(at(s, a, p)), words.uthmani(at(s, a, p + 1)));

describe('[RECITE-36] words that run together', () => {
  it.each([
    ['a silent m before m (لَهُم مَّثَلًا)', 36, 13, 2, true],
    ['a silent n before a y (مَن يُجَـٰدِلُ)', 22, 8, 3, true],
    ['a tanwin before m (بَشَرٌۭ مِّثْلُنَا)', 36, 15, 5, true],
    ['the next word begins doubled (رَبِحَت تِّجَـٰرَتُهُمْ)', 2, 16, 7, true],
    ['a long vowel held before a hamza (كَمَآ ءَامَنَ)', 2, 13, 5, true],
    ['a tanwin before a letter it doesn’t merge into', 2, 255, 40, false],
    ['two words with nothing in common', 1, 2, 1, false],
    ['merged noon: n before r (مِّن رَّبِّهِمْ)', 2, 5, 4, true],
    ['merged noon: n before y (مَن يَقُولُ)', 2, 8, 3, true],
    ['merged noon: n before w (مِن وَلِىٍّۢ)', 2, 107, 14, true],
    ['merged noon: n before m (مِّن مِّثْلِهِۦ)', 2, 23, 11, true],
    ['merged noon: n before n (عَن نَّفْسٍۢ)', 2, 48, 6, true],
    ['merged noon: n before l (وَلَـٰكِن لَّا)', 2, 12, 5, true],
    ['merged meem: m before m (قُلُوبِهِم مَّرَضٌۭ)', 2, 10, 2, true],
    ['merged meem: m before b (هُم بِمُؤْمِنِينَ)', 2, 8, 10, true],
    ['merged lam: l before l (أَقُل لَّكُمْ)', 2, 33, 10, true],
    ['merged lam: l before r (بَل رَّفَعَهُ)', 4, 158, 1, true],
    ['tanwin before l (هُدًۭى لِّلْمُتَّقِينَ)', 2, 2, 6, true],
    ['tanwin before m (هُدًۭى مِّن)', 2, 5, 3, true],
    ['tanwin before r (ثَمَرَةٍۢ رِّزْقًۭا)', 2, 25, 17, true],
    ['tanwin before w (غِشَـٰوَةٌۭ وَلَهُمْ)', 2, 7, 9, true],
    ['tanwin before y (وَبَرْقٌۭ يَجْعَلُونَ)', 2, 19, 8, true],
    ['tanwin before n (حِطَّةٌۭ نَّغْفِرْ)', 2, 58, 15, true],
    // Not looked past the article's silent lam to the doubled letter after it (36:11, an edge that was lost in measuring).
    ['the article before a sun letter isn’t counted (ٱتَّبَعَ ٱلذِّكْرَ)', 36, 11, 4, false],
    ['a silent n before q, hidden but not merged (مِن قَبْلِكَ)', 2, 4, 8, false],
  ])('%s', (_, s, a, p, shared) => expect(edge(s, a, p)).toBe(shared));

  it('two ayat: the text may share a sound across the edge (لِّلْمُتَّقِينَ | ٱلَّذِينَ, 2:2–2:3), which is a place he stops', () => {
    expect(sharesSound(words.uthmani(at(2, 2, 7)), words.uthmani(at(2, 3, 1)))).toBe(true);
    // Across every ayah's end: 1,243 of them (80:25's hamza, WORD-1, made one). `hearWords` reads none of it (an ayah's end is a pause): its test below.
    let across = 0;
    for (let w = 0; w + 1 < words.count; w++) {
      const r = words.ref(w);
      const next = words.ref(w + 1);
      if (r.sura === next.sura && r.ayah !== next.ayah && sharesSound(words.uthmani(w), words.uthmani(w + 1))) across += 1;
    }
    expect(across).toBe(1243);
  });

  it('it is one thing for every pair of neighbours in the mushaf: 10,185 of 71,193 (the measured rule)', () => {
    let shared = 0;
    let n = 0;
    for (let w = 0; w + 1 < words.count; w++) {
      const r = words.ref(w);
      const next = words.ref(w + 1);
      if (next.sura !== r.sura || next.ayah !== r.ayah) continue;
      n += 1;
      if (sharesSound(words.uthmani(w), words.uthmani(w + 1))) shared += 1;
    }
    expect([n, shared]).toEqual([71193, 10185]);
  });
});
