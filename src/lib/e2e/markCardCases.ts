// E2E builds only: the cards flow 30 draws (./MarkCardBoard): every kind of mark (RECITE-37), with and without what was heard,
// on words of every part of page 379 (An-Naml 23–35), the widest word of the Qur'an among what was heard.

import type { Mark } from '../reciteLive/contract';

export interface MarkCardCase {
  name: string;
  marks: Mark[];
  similar?: boolean;
}

const at = (w: number, m: Partial<Mark>): Mark => ({ id: `${w}:e2e:${m.kind ?? 'harakat'}`, w, ayah: [27, 23], kind: 'harakat', sure: 'clear', ...m });
const sounds = (heard: string) => ({ heard, heardExact: false });
const exact = (heard: string) => ({ heard, heardExact: true });

export const MARK_CARD_CASES: MarkCardCase[] = [
  { name: 'haraka', marks: [at(48720, { ayah: [27, 24], slip: { expected: '\u064F', heard: '\u064E' }, ...sounds('\u064A\u064E\u0633\u062C\u064E\u062F\u064F\u0648\u0646\u064E') })] },
  { name: 'tanween', marks: [at(48836, { ayah: [27, 35], slip: { expected: '\u0650', heard: '\u064E' }, ...sounds('\u0628\u0650\u0647\u064E\u062F\u0650\u064A\u064E\u0651\u062A\u064E\u0646') })] },
  { name: 'letter', marks: [at(48740, { ayah: [27, 25], kind: 'letter', slip: { expected: '\u062E', heard: '\u062D' }, ...sounds('\u0644\u062D\u064E\u0628\u0621\u064E') })] },
  { name: 'shadda', marks: [at(48725, { ayah: [27, 24], detail: 'shadda', slip: { expected: '\u064A\u0651', heard: '\u064A' }, ...sounds('\u0648\u064E\u0632\u064E\u064A\u064E\u0646\u064E') })] },
  { name: 'vowel dropped', marks: [at(48718, { ayah: [27, 24], kind: 'letter', ...sounds('\u0648\u064E\u062C\u062F\u062A\u064F\u0651\u0647\u064E\u0627') })] },
  { name: 'haraka not found', marks: [at(48764, { ayah: [27, 28], slip: { expected: '\u0650', heard: '\u064E' } })] },
  { name: 'letter not found', marks: [at(48769, { ayah: [27, 28], kind: 'letter', slip: { expected: '\u062B', heard: '\u062A' } })] },
  { name: 'shadda not found', marks: [at(48712, { detail: 'shadda', slip: { expected: '\u064A\u0651', heard: '\u064A' } })] },
  { name: 'nothing known', marks: [at(48750, { ayah: [27, 26], kind: 'letter' })] },
  { name: 'wrong word', marks: [at(48711, { kind: 'word', detail: 'lookalike', ...exact('\u0648\u064E\u0623\u064F\u0648\u0647\u0650\u064A\u064E\u062A\u0652') })], similar: true },
  { name: 'widest word', marks: [at(48742, { ayah: [27, 25], kind: 'word', detail: 'lookalike', ...exact('\u0648\u064E\u0671\u0644\u0652\u0645\u064F\u0633\u0652\u062A\u064E\u0636\u0652\u0639\u064E\u0641\u0650\u064A\u0646\u064E') })], similar: true },
  { name: 'by its sound', marks: [at(48744, { ayah: [27, 25], kind: 'word', detail: 'sound', sure: 'likely', ...sounds('\u0648\u064E\u064A\u064E\u0639\u0644\u064E\u0645\u064E') })] },
  { name: 'nothing heard', marks: [at(48755, { ayah: [27, 26], kind: 'word', detail: 'sound', sure: 'likely' })] },
  { name: 'out of order', marks: [at(48774, { ayah: [27, 28], kind: 'word', detail: 'order', ...exact('\u062A\u064E\u0648\u064E\u0644\u064E\u0651') })] },
  { name: 'skipped', marks: [at(48791, { ayah: [27, 31], kind: 'skipped' })] },
  { name: 'hesitated', marks: [at(48801, { ayah: [27, 32], id: '48800:added:', kind: 'added', sure: 'likely' })] },
  { name: 'after the end', marks: [at(48840, { ayah: [27, 35], id: '48840:added:trail', kind: 'added', detail: 'trail', ...sounds('\u0631\u064E\u0628\u064F\u0651') })] },
  { name: 'not clear', marks: [at(48815, { ayah: [27, 33], sure: 'likely', slip: { expected: '\u064F', heard: '\u064E' }, ...sounds('\u0648\u064E\u0644\u0621\u064E\u0645\u0631\u064E') })] },
  { name: 'corrected', marks: [at(48830, { ayah: [27, 34], kind: 'word', detail: 'lookalike', corrected: true, ...exact('\u0642\u064E\u0644\u0650\u064A\u0644\u064E\u0629\u064B\u06ED') })] },
  { name: 'corrected, nothing heard', marks: [at(48824, { ayah: [27, 34], kind: 'word', detail: 'lookalike', corrected: true })] },
  { name: 'madd', marks: [at(48776, { ayah: [27, 29], kind: 'tajweed', rule: 'madd_munfasil', got: 2, expected: 4 })] },
  { name: 'iqlab', marks: [at(48837, { ayah: [27, 35], kind: 'tajweed', rule: 'iqlab' })] },
  {
    name: 'two marks',
    marks: [
      at(48787, { ayah: [27, 30], kind: 'word', detail: 'lookalike', ...exact('\u0645\u0650\u0646') }),
      at(48787, { ayah: [27, 30], slip: { expected: '\u0650', heard: '\u064F' }, ...sounds('\u0628\u064F\u0633\u0645\u0650') }),
    ],
    similar: true,
  },
];

/** A word still marked from earlier takes (RMEM-3): `takes` from the oldest, wrong or right and how many days ago. */
export interface PastCardCase {
  name: string;
  mark: Mark;
  takes: { daysAgo: number; right?: boolean }[];
  /** Cleared by hand after them. */
  cleared?: boolean;
  similar?: boolean;
  /** That mistake's take is on the phone. */
  playable?: boolean;
  /** No See all. */
  alone?: boolean;
  /** Hear it in another voice than the account's (RECITE-36). */
  voice?: string;
}

const byName = (name: string): Mark => MARK_CARD_CASES.find((c) => c.name === name)!.marks[0];
const wrongThen = (...right: number[]) => [{ daysAgo: 55 }, ...right.map((daysAgo) => ({ daysAgo, right: true }))];
export const PAST_CARD_CASES: PastCardCase[] = [
  { name: 'haraka, right once', mark: byName('haraka'), takes: wrongThen(2), playable: true },
  { name: 'word, right today', mark: byName('wrong word'), takes: wrongThen(0), similar: true, playable: true, voice: 'Al-Husary' },
  { name: 'one take', mark: byName('letter'), takes: wrongThen() },
  { name: 'many takes', mark: byName('shadda'), takes: [...Array.from({ length: 30 }, (_, i) => ({ daysAgo: 60 - i })), { daysAgo: 1, right: true }], playable: true },
  { name: 'cleared by two days', mark: byName('tanween'), takes: wrongThen(4, 2) },
  { name: 'cleared by hand', mark: byName('vowel dropped'), takes: wrongThen(), cleared: true },
  { name: 'madd, right today', mark: byName('madd'), takes: wrongThen(0) },
  { name: 'iqlab', mark: byName('iqlab'), takes: wrongThen() },
  { name: 'not clear', mark: byName('not clear'), takes: wrongThen(2) },
  { name: 'skipped', mark: byName('skipped'), takes: wrongThen(), similar: true },
  { name: 'widest word', mark: byName('widest word'), takes: wrongThen(2), similar: true, playable: true },
  { name: 'nothing known, by itself', mark: byName('nothing known'), takes: wrongThen(), alone: true },
];

/** Every letter a card can draw by itself, each with every sign (letterPlace): the board of their ink. */
const LETTERS = '\u0621\u0623\u0625\u0624\u0626\u0627\u0628\u0629\u062A\u062B\u062C\u062D\u062E\u062F\u0630\u0631\u0632\u0633\u0634\u0635\u0636\u0637\u0638\u0639\u063A\u0641\u0642\u0643\u0644\u0645\u0646\u0647\u0648\u0649\u064A';
const SHADDA = '\u0651';
const HARAKAT = ['\u064E', '\u064F', '\u0650', '\u064B', '\u064C', '\u064D'];
/** Never doubled in the Qur'an's words, nor said for a doubled letter: an alif, and a hamza on its seat. */
const NEVER_DOUBLED = '\u0623\u0625\u0624\u0626\u0627';
export const CARD_LETTERS: readonly string[] = [...LETTERS].flatMap((l) =>
  [...HARAKAT, '\u0652', ...(NEVER_DOUBLED.includes(l) ? [] : HARAKAT.map((h) => SHADDA + h))].map((s) => l + s),
);
