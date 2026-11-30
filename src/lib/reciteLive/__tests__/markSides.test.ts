// [RECITE-37] What a mark's card says under the page's line: every kind of mark, with and without what was heard.
import { cardBody, cardTitle, spokenSide, type CardBody } from '../markSides';
import { markTitle } from '../describe';
import { placeMark } from '../markPlace';
import { setCorrectedMarksForTests } from '../../release/correctedMarks';
import { drawnArabic } from '../../recite/drawn';
import type { Mark } from '../contract';

const words = require('../../recite/__fixtures__/quranWords').quranWords();
const text = (...points: number[]) => String.fromCodePoint(...points);
const points = (x: string | null) => (x ? [...x].map((c) => c.codePointAt(0)!.toString(16)).join(' ') : null);
const wordOf = (sura: number, ayah: number, has: string) => {
  let w = words.verseFirstWord(sura, ayah);
  while (!words.uthmani(w).includes(has)) w++;
  return w as number;
};

// The garden's two, 18:33 (Majd's mark of Nov 29): a kasra heard for its ta's fatha.
const GARDENS = wordOf(18, 33, text(0x62c, 0x64e, 0x646));
const HEARD = text(0x644, 0x62c, 0x64e, 0x646, 0x651, 0x64e, 0x62a, 0x650, 0x64a, 0x646, 0x650);
const mark = (m: Partial<Mark>): Mark => ({ id: 'm', w: GARDENS, ayah: [18, 33], kind: 'harakat', sure: 'clear', ...m });
const said = (b: CardBody) =>
  b.kind === 'pair'
    ? { heard: [b.heard.label, b.heard.name, points(b.heard.arabic)], should: [b.should.label, b.should.name, points(b.should.arabic)], note: b.note }
    : b.kind === 'one'
      ? { one: [b.side.label, b.side.name, points(b.side.arabic)], sub: b.sub, empty: b.empty, note: b.note }
      : { note: b.note };

afterEach(() => setCorrectedMarksForTests(undefined));

describe('[RECITE-37] a wrong haraka, letter or shadda', () => {
  it('is the one letter, as heard and as it should be, each sign named', () => {
    expect(said(cardBody(words, mark({ slip: { expected: text(0x64e), heard: text(0x650) }, heard: HEARD, heardExact: false })))).toEqual({
      heard: ['Heard', 'Kasra', '62a 650'],
      should: ['Should be', 'Fatha', '62a 64e'],
      note: null,
    });
  });

  it('names a tanween as it is written, and a shadda or vowel left out by what is missing', () => {
    const mighty = wordOf(2, 7, text(0x638, 0x650));
    const noon = said(cardBody(words, mark({ w: mighty, ayah: [2, 7], slip: { expected: text(0x64f), heard: text(0x64e) }, heard: text(0x639, 0x64e, 0x638, 0x650, 0x64a, 0x645, 0x64e, 0x646), heardExact: false })));
    expect(noon).toMatchObject({ heard: ['Heard', 'Fathatan', '645 64b 200d'], should: ['Should be', 'Dammatan', '645 64c 200d'] });
    const no = said(cardBody(words, mark({ detail: 'shadda', slip: { expected: text(0x646, 0x651), heard: text(0x646) }, heard: text(0x644, 0x62c, 0x64e, 0x646, 0x64e, 0x62a, 0x64e, 0x64a, 0x646, 0x650), heardExact: false })));
    expect(no).toMatchObject({ heard: ['Heard', 'No shadda', '646 64e'], should: ['Should be', 'Shadda', '646 651 64e'] });
    const gold = wordOf(18, 31, text(0x630, 0x64e, 0x647, 0x64e));
    const dropped = said(cardBody(words, mark({ kind: 'letter', w: gold, ayah: [18, 31], heard: text(0x630, 0x64e, 0x647, 0x628, 0x650, 0x646), heardExact: false })));
    expect(dropped).toMatchObject({ heard: ['Heard', 'No fatha', '647 652'], should: ['Should be', 'Fatha', '647 64e'] });
  });

  it('a vowel heard as dropped is titled a wrong haraka, on the card alone; nothing else is', () => {
    const gold = wordOf(18, 31, text(0x630, 0x64e, 0x647, 0x64e));
    const dropped = mark({ kind: 'letter', w: gold, ayah: [18, 31], heard: text(0x630, 0x64e, 0x647, 0x628, 0x650, 0x646), heardExact: false });
    expect(cardTitle(words, dropped)).toBe('Wrong haraka');
    expect(markTitle(dropped)).toBe('Wrong letter');
    expect(dropped.kind).toBe('letter');
    expect(cardTitle(words, { ...dropped, slip: { expected: text(0x64e), heard: '' } })).toBe('Wrong haraka');
    // Not found, a letter said as another, Not clear and Corrected keep theirs.
    expect(cardTitle(words, mark({ kind: 'letter' }))).toBe('Wrong letter');
    expect(cardTitle(words, mark({ kind: 'letter', heard: text(0x643, 0x64e, 0x630, 0x627), heardExact: false }))).toBe('Wrong letter');
    expect(cardTitle(words, mark({ kind: 'letter', slip: { expected: text(0x636), heard: text(0x638) }, heard: HEARD, heardExact: false }))).toBe('Wrong letter');
    expect(cardTitle(words, { ...dropped, sure: 'likely' })).toBe('Not clear');
    expect(cardTitle(words, mark({}))).toBe('Wrong haraka');
    setCorrectedMarksForTests(true);
    expect(cardTitle(words, { ...dropped, corrected: true })).toBe('Corrected');
  });

  it('a wrong letter has no name, only the letter', () => {
    const strike = wordOf(18, 32, text(0x636));
    const b = said(cardBody(words, mark({ kind: 'letter', w: strike, ayah: [18, 32], slip: { expected: text(0x636), heard: text(0x638) }, heard: text(0x648, 0x64e, 0x636, 0x631, 0x650, 0x628).replace(text(0x636), text(0x638)), heardExact: false })));
    expect(b).toMatchObject({ heard: ['Heard', null, '638 652'], should: ['Should be', null, '636 652'] });
  });

  it('whose letter isn’t found is the sign alone, or the letter alone, never a letter guessed', () => {
    expect(said(cardBody(words, mark({ slip: { expected: text(0x64e), heard: text(0x650) } })))).toMatchObject({ heard: ['Heard', 'Kasra', '25cc 650'], should: ['Should be', 'Fatha', '25cc 64e'] });
    expect(said(cardBody(words, mark({ kind: 'letter', slip: { expected: text(0x646), heard: text(0x645) } })))).toMatchObject({ heard: ['Heard', null, '645 200d'], should: ['Should be', null, '646'] });
    // An older checker's slip of two signs at once (the E2E take's).
    expect(said(cardBody(words, mark({ slip: { expected: text(0x64d), heard: text(0x64c, 0x651) } })))).toMatchObject({ heard: ['Heard', 'Dammatan and shadda', '25cc 64c 651'], should: ['Should be', 'Kasratan', '25cc 64d'] });
    expect(said(cardBody(words, mark({ slip: { expected: text(0x651), heard: '' } })))).toMatchObject({ heard: ['Heard', 'No shadda', null], should: ['Should be', 'Shadda', '25cc 651'] });
    expect(said(cardBody(words, mark({ slip: { expected: '', heard: text(0x651) } })))).toMatchObject({ heard: ['Heard', 'Shadda', '25cc 651'], should: ['Should be', 'Nothing', null] });
  });

  it('a letter the word doesn’t have is never shown: a doubling two words make by joining is its sign alone', () => {
    const from = wordOf(27, 23, text(0x645, 0x650, 0x646));
    const joined = mark({ w: from, ayah: [27, 23], detail: 'shadda', slip: { expected: text(0x64a, 0x651), heard: text(0x64a) } });
    expect(said(cardBody(words, joined))).toMatchObject({ heard: ['Heard', 'No shadda', '25cc'], should: ['Should be', 'Shadda', '25cc 651'] });
    const said1 = (slip: Mark['slip'], m: Partial<Mark> = {}) => said(cardBody(words, mark({ kind: 'letter', w: from, ayah: [27, 23], slip, ...m })));
    const unknown = { one: ['Heard', 'Not known which', null] };
    expect(said1({ expected: text(0x64a), heard: text(0x646) })).toMatchObject(unknown);
    // Its own letter, but not doubled on the page; and the hamza of the opening letters' names.
    expect(said1({ expected: text(0x646, 0x651), heard: text(0x645, 0x651) })).toMatchObject(unknown);
    expect(said1({ expected: text(0x621), heard: text(0x639) }, { w: words.verseFirstWord(2, 1), ayah: [2, 1] })).toMatchObject(unknown);
    // Written as the word writes it: a ta marbuta, not a ta.
    const gift = wordOf(27, 35, text(0x647, 0x64e, 0x62f));
    expect(said1({ expected: text(0x62a), heard: text(0x637) }, { w: gift, ayah: [27, 35] })).toMatchObject({ should: ['Should be', null, '629'] });
  });

  it('so it is on every slip the checker can say, found or not', () => {
    const slips = (require('../__fixtures__/slips.json') as { slips: [number, number, number, string, string, string, string, number | null][] }).slips;
    const one = (c: string) => ({ [text(0x625)]: text(0x623), [text(0x624)]: text(0x623), [text(0x626)]: text(0x623), [text(0x621)]: text(0x623), [text(0x654)]: text(0x623), [text(0x622)]: text(0x623) })[c] ?? c;
    let shown = 0;
    for (const [s, a, w, kind, expected, heard, spelled] of slips) {
      for (const h of [spelled, undefined]) {
        const at = words.verseFirstWord(s, a) + w;
        const b = cardBody(words, mark({ w: at, ayah: [s, a], kind: kind === 'haraka' ? 'harakat' : 'letter', slip: kind === 'dropped' ? undefined : { expected, heard }, heard: h, heardExact: false }));
        const letter = b.kind === 'pair' && b.should.arabic ? [...b.should.arabic][0] : text(0x25cc);
        if (letter === text(0x25cc)) continue;
        shown++;
        expect([s, a, w, letter, [...words.uthmani(at)].map(one).includes(one(letter))]).toEqual([s, a, w, letter, true]);
      }
    }
    expect(shown).toBeGreaterThan(slips.length / 2);
  });

  it('a checker that says nothing but that it is wrong: that it isn’t known, never its sounds written as a word', () => {
    const unknown = { one: ['Heard', 'Not known which', null], sub: null, empty: true, note: null };
    for (const kind of ['letter', 'harakat'] as const) {
      expect(said(cardBody(words, mark({ kind, heard: text(0x643, 0x64e, 0x630, 0x627), heardExact: false })))).toEqual(unknown);
      expect(said(cardBody(words, mark({ kind })))).toEqual(unknown);
    }
  });
});

describe('[RECITE-37] words, notes and the rest', () => {
  it('a wrong word and one out of order are both words; heard by its sounds says so', () => {
    const other = text(0x62a, 0x64e, 0x62d, 0x652, 0x62a, 0x650, 0x647, 0x64e, 0x627);
    const b = cardBody(words, mark({ kind: 'word', detail: 'lookalike', heard: other, heardExact: true }));
    expect(said(b)).toEqual({ heard: ['Heard', null, points(other)], should: ['Should be', null, points(drawnArabic(words.uthmani(GARDENS)))], note: null });
    expect(said(cardBody(words, mark({ kind: 'word', detail: 'order', heard: other, heardExact: true })))).toMatchObject({ heard: ['Heard', null, points(other)] });
    expect(said(cardBody(words, mark({ kind: 'word', detail: 'sound', heard: other, heardExact: false })))).toMatchObject({ heard: ['By its sound', null, points(other)] });
    expect(said(cardBody(words, mark({ kind: 'word', detail: 'sound' })))).toEqual({ one: ['Heard', 'Another word', null], sub: null, empty: true, note: null });
  });

  it('a small meem the page doesn’t have isn’t drawn, in what was heard or what should be', () => {
    const soul = wordOf(18, 34, text(0x646, 0x64e, 0x641, 0x64e, 0x631));
    expect(words.uthmani(soul)).toContain(text(0x64b, 0x6ed));
    const b = cardBody(words, mark({ kind: 'word', w: soul, ayah: [18, 34], heard: text(0x648, 0x64e, 0x644, 0x64e, 0x62f, 0x64b, 0x6ed, 0x627), heardExact: true }));
    expect(JSON.stringify(b)).not.toContain(text(0x6ed));
  });

  it('a skipped word, and something else said before a word or after the end', () => {
    expect(said(cardBody(words, mark({ kind: 'skipped' })))).toEqual({ one: ['Heard', 'Left out', null], sub: null, empty: true, note: null });
    const added = placeMark(mark({ id: `${GARDENS - 1}:added:`, w: GARDENS - 1, kind: 'added', sure: 'likely' }), words);
    expect(added.w).toBe(GARDENS);
    expect(said(cardBody(words, added))).toEqual({ one: ['Before this word', 'Something else said', null], sub: null, empty: true, note: null });
    const trail = mark({ id: `${GARDENS}:added:trail`, kind: 'added', detail: 'trail' });
    expect(said(cardBody(words, trail))).toEqual({ one: ['After this word', 'Something else said', null], sub: null, empty: true, note: null });
    const heard = mark({ id: `${GARDENS}:added:trail`, kind: 'added', detail: 'trail', heard: text(0x643, 0x64e, 0x630, 0x627) });
    expect(said(cardBody(words, heard))).toMatchObject({ one: ['After this word', null, '643 64e 630 627'], empty: false });
  });

  it('Not clear says only that: never what was heard (RECITE-3)', () => {
    const b = said(cardBody(words, mark({ sure: 'likely', slip: { expected: text(0x64e), heard: text(0x650) }, heard: HEARD, heardExact: false })));
    expect(b).toEqual({ note: 'Say it more clearly. Not counted in the score.' });
  });

  it('[RECITE-33] Corrected is as its kind, with its line', () => {
    setCorrectedMarksForTests(true);
    const other = text(0x648, 0x64e, 0x644, 0x64e, 0x62f, 0x64b, 0x627);
    expect(said(cardBody(words, mark({ kind: 'word', heard: other, heardExact: true, corrected: true })))).toMatchObject({ note: 'You corrected it. Not counted in the score.', heard: ['Heard', null, points(other)] });
    expect(said(cardBody(words, mark({ kind: 'word', corrected: true })))).toMatchObject({ one: ['Heard', 'Another word', null], note: 'You corrected it. Not counted in the score.' });
    // A haraka it heard well enough only once corrected isn't "Not clear".
    expect(said(cardBody(words, mark({ sure: 'likely', slip: { expected: text(0x64e), heard: text(0x650) }, heard: HEARD, heardExact: false, corrected: true })))).toMatchObject({
      heard: ['Heard', 'Kasra', '62a 650'],
      note: 'You corrected it. Not counted in the score.',
    });
  });

  it('a tajweed note: a madd’s counts, another’s line', () => {
    const note = (m: Partial<Mark>) => said(cardBody(words, mark({ kind: 'tajweed', ...m })));
    expect(note({ rule: 'madd_munfasil', got: 2.1, expected: 4 })).toEqual({ heard: ['Heard', 'About 2 counts', null], should: ['Should be', '4 counts', null], note: null });
    expect(note({ rule: 'madd_lazim', got: 3 })).toMatchObject({ heard: ['Heard', 'About 3 counts', null], should: ['Should be', '6 counts', null] });
    expect(note({ rule: 'madd_munfasil', expected: 4 })).toMatchObject({ one: ['Heard', 'Not the length set', null], sub: 'Your setting: 4 counts', empty: false });
    for (const rule of ['madd_dropped', 'qalqalah', 'ghunnah', 'ikhfa', 'idgham', 'idgham_no_ghunnah'] as const) {
      const b = cardBody(words, mark({ kind: 'tajweed', rule }));
      expect(b.kind === 'one' && b.side.name).toBeTruthy();
    }
    expect(note({ rule: 'iqlab' })).toMatchObject({ one: ['Heard', 'The noon was said clearly', null], sub: 'It turns into a meem here' });
  });

  it('VoiceOver reads a box as one: its label, the sign and the letter', () => {
    const b = cardBody(words, mark({ slip: { expected: text(0x64e), heard: text(0x650) }, heard: HEARD, heardExact: false }));
    expect(b.kind === 'pair' && spokenSide(b.heard)).toBe(`Heard: Kasra, ${text(0x62a, 0x650)}`);
  });
});
