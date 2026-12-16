// How many words the take's bar shows, and how large (RECITE-35).
import { barLine, lineText, nextLine, PLACE_STEP, ShownLine, WORD_MIN_SIZE, wordSize } from '../barLine';

const FULL = 20;
// Widths at the bar's size (Amiri 20) as CoreText gives them: the widest words of the Qur'an, and ordinary ones.
const W: Record<string, number> = {
  'وَٱلْمُسْتَضْعَفِينَ': 82.92,
  'وَعَزَّرْتُمُوهُمْ': 70.1,
  'وَبِٱلْأَسْحَارِ': 60.3,
  'ٱلْمُؤْمِنُونَ': 52.1,
  'يَسْجُدُونَ': 53.76,
  'لِلشَّمْسِ': 49.78,
  'رَبَّكَ': 29.9,
  'إِنَّهُۥ': 20.6,
  'فِى': 14.3,
};
const SPACE = 5.84;
const width = (text: string) => (W[text] != null ? W[text] : text.split(' ').reduce((sum, w) => sum + W[w], 0) + SPACE * (text.split(' ').length - 1));
const unknown = () => undefined;
const line = (words: string[], place: number) => barLine(words, place, width, FULL);
const keyed = (...texts: string[]) => texts.map((text, i) => ({ key: `${i}:${text}`, text }));

// The room beside the clock: hidden and shown, before a score and with one.
const PLACES = { 'SE, hidden (the clock aside)': 56.5, 'Pixel 6, hidden': 50.5, 'Pixel 6, ten minutes in': 42.5, 'Pro Max, hidden': 69, 'SE, shown': 78.5, 'Pixel 6, shown': 126, 'Pro Max, shown': 145, 'Pro Max, shown, before a score': 218 };

describe('both, or the newest alone', () => {
  it('both when both fit', () => {
    expect(line(['يَسْجُدُونَ', 'لِلشَّمْسِ'], 126)).toEqual({ count: 2, size: 20 });
    expect(line(['فِى', 'رَبَّكَ'], 56.5)).toEqual({ count: 2, size: 20 });
    expect(line(['يَسْجُدُونَ', 'لِلشَّمْسِ'], 109.38)).toEqual({ count: 2, size: 20 });
  });

  it('else the newest, whole: Majd’s case (Pro Max, page hidden), and an SE', () => {
    expect(line(['يَسْجُدُونَ', 'لِلشَّمْسِ'], 69)).toEqual({ count: 1, size: 20 });
    expect(line(['يَسْجُدُونَ', 'لِلشَّمْسِ'], 56.5)).toEqual({ count: 1, size: 20 });
  });

  it('smaller only if it must be', () => {
    expect(line(['رَبَّكَ', 'وَٱلْمُسْتَضْعَفِينَ'], 69)).toEqual({ count: 1, size: 16.5 });
    expect(line(['وَٱلْمُسْتَضْعَفِينَ'], 145)).toEqual({ count: 1, size: 20 });
  });

  it.each(Object.entries(PLACES))('every pair of the widest words, %s (%d pt): whatever is shown fits', (_, place) => {
    const words = Object.keys(W);
    for (const a of words) {
      for (const b of words) {
        const got = line([a, b], place)!;
        const both = width(lineText([a, b]));
        expect(got.count).toBe(both <= place ? 2 : 1);
        const drawn = ((got.count === 2 ? both : W[b]) * got.size) / FULL;
        expect(drawn).toBeLessThanOrEqual(place);
        if (got.count === 1 && W[b] <= place) expect(got.size).toBe(FULL);
        expect(got.size).toBeGreaterThanOrEqual(WORD_MIN_SIZE);
      }
    }
  });

  it('one word alone, the take’s first', () => {
    expect(line(['رَبَّكَ'], 69)).toEqual({ count: 1, size: 20 });
  });

  it('nothing is chosen until the widths it needs are known; a place not laid out holds them all', () => {
    expect(barLine(['فِى', 'رَبَّكَ'], 69, unknown, FULL)).toBeNull();
    expect(barLine(['فِى', 'رَبَّكَ'], 69, (text) => (text.includes(' ') ? 200 : undefined), FULL)).toBeNull();
    expect(barLine(['فِى', 'رَبَّكَ'], 0, unknown, FULL)).toEqual({ count: 2, size: 20 });
    expect(nextLine(null, keyed('فِى', 'رَبَّكَ'), 69, unknown, FULL)).toBeNull();
    expect(nextLine(null, [], 69, width, FULL)).toBeNull();
  });

  it('a word’s size never goes under the least that can be read, nor over the bar’s', () => {
    expect(wordSize(69, 30, FULL)).toBe(20);
    expect(wordSize(10, 80, FULL)).toBe(WORD_MIN_SIZE);
    expect(wordSize(0, 80, FULL)).toBe(20);
    expect(wordSize(48.5, 82.92, FULL)).toBe(11.5);
  });
});

describe('calm', () => {
  const pair = keyed('يَسْجُدُونَ', 'لِلشَّمْسِ');

  it('the score’s digits give the room back within a word, and the line doesn’t follow', () => {
    const first = nextLine(null, pair, 106, width, FULL)!;
    expect(first.count).toBe(1);
    expect(nextLine(first, pair, 111, width, FULL)!.count).toBe(1);
  });

  it('what no longer fits goes down to one word, once', () => {
    const first = nextLine(null, pair, 111, width, FULL)!;
    expect(first.count).toBe(2);
    const then = nextLine(first, pair, 106, width, FULL)!;
    expect(then.count).toBe(1);
    expect(nextLine(then, pair, 111, width, FULL)!.count).toBe(1);
  });

  it('the next word is judged on its own', () => {
    const first = nextLine(null, pair, 106, width, FULL)!;
    const next = [pair[1], { key: '2:فِى', text: 'فِى' }];
    expect(nextLine(first, next, 106, width, FULL)!.count).toBe(2);
  });

  it('the page hidden or shown is the bar laid out anew', () => {
    const hidden = nextLine(null, pair, 69, width, FULL)!;
    expect(hidden.count).toBe(1);
    expect(nextLine(hidden, pair, 145, width, FULL)!.count).toBe(2);
    expect(PLACE_STEP).toBeLessThan(76);
  });

  it('a place creeping wider within a word is still the same word’s line until it has grown by a step', () => {
    let shown: ShownLine = nextLine(null, pair, 100, width, FULL)!;
    for (const place of [104, 108, 111.9]) {
      shown = nextLine(shown, pair, place, width, FULL)!;
      expect(shown.count).toBe(1);
    }
    expect(nextLine(shown, pair, 100 + PLACE_STEP, width, FULL)!.count).toBe(2);
  });

  it('a word’s size doesn’t go up and down with the score either', () => {
    const wide = keyed('رَبَّكَ', 'وَٱلْمُسْتَضْعَفِينَ');
    const first = nextLine(null, wide, 64, width, FULL)!;
    expect(first).toMatchObject({ count: 1, size: 15 });
    const back = nextLine(first, wide, 69, width, FULL)!;
    expect(back.size).toBe(15);
    expect(nextLine(back, wide, 60, width, FULL)!.size).toBe(14);
  });

  // A take of every one of these words after another, the score's and the clock's digits changing under it.
  it.each([
    ['on a Pixel 6', 126, 50.5],
    ['on a Pro Max', 145, 69],
    ['on an SE', 78.5, 56.5],
  ])('through a whole take %s, a word is never drawn one way and then larger, and always fits', (_, shownPlace, hiddenPlace) => {
    const words = Object.keys(W);
    for (const base of [shownPlace, hiddenPlace]) {
      let shown: ShownLine | null = null;
      for (let n = 1; n < 200; n++) {
        const now = [n - 1, n].map((k) => ({ key: `${k}`, text: words[(k * 7) % words.length] }));
        let lastCount = 3;
        let lastSize = FULL + 1;
        for (const wobble of [0, 5, 0, -3, 5, -8, 0]) {
          const place = base + wobble;
          shown = nextLine(shown, now, place, width, FULL)!;
          expect(shown.count).toBeLessThanOrEqual(lastCount);
          if (shown.count === lastCount) expect(shown.size).toBeLessThanOrEqual(lastSize);
          const drawn = ((shown.count === 2 ? width(lineText(now.map((w) => w.text))) : W[now[1].text]) * shown.size) / FULL;
          expect(drawn).toBeLessThanOrEqual(place);
          lastCount = shown.count;
          lastSize = shown.size;
        }
      }
    }
  });
});
