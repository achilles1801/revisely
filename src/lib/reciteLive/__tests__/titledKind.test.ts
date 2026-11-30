// [RECITE-37] One name everywhere for a vowel heard as dropped: the card, the page's spoken label, the bar and the summary.
import { markTitle } from '../describe';
import { titledKind } from '../titledKind';
import { barWords } from '../view';
import { findingsLine } from '../../../components/reciteLive/TakeSummarySheet';
import { spokenBarWord } from '../../../components/reciteLive/ReciteBar';
import { setCorrectedMarksForTests } from '../../release/correctedMarks';
import { setMarkCardLineForTests } from '../../release/markCardLine';
import { setQuranWordsForTests } from '../../recite/quranWords';
import { fromStored, toStored, type TakeRecord } from '../../reciteMemory/record';
import { countMarks, takeMistakes } from '../../reciteInsights/insights';
import { takeAttachment } from '../../revo/recitation';
import type { Mark } from '../contract';
import { LIVE_IDLE, type LiveState } from '../state';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));

const { quranWords, wordsData } = require('../../recite/__fixtures__/quranWords');
const words = quranWords();
const text = (...points: number[]) => String.fromCodePoint(...points);
let GOLD = words.verseFirstWord(18, 31) as number;
while (!words.uthmani(GOLD).includes(text(0x630, 0x64e, 0x647, 0x64e))) GOLD++;
const letter = (m: Partial<Mark> = {}): Mark => ({ id: `${GOLD}:letter:`, w: GOLD, ayah: [18, 31], kind: 'letter', sure: 'clear', ...m });
const dropped = letter({ heard: text(0x630, 0x64e, 0x647, 0x628, 0x650, 0x646), heardExact: false });
const said = letter({ slip: { expected: text(0x630), heard: text(0x632) }, heard: text(0x632, 0x64e, 0x647, 0x64e, 0x628, 0x650, 0x646), heardExact: false });

beforeEach(() => {
  setMarkCardLineForTests(true);
  setQuranWordsForTests(wordsData());
});
afterEach(() => {
  setMarkCardLineForTests(undefined);
  setCorrectedMarksForTests(undefined);
  setQuranWordsForTests(null);
});

it('[RECITE-37] is a wrong haraka wherever it is named, and nothing else is', () => {
  expect(markTitle(dropped, words)).toBe('Wrong haraka');
  expect(markTitle(dropped)).toBe('Wrong haraka');
  expect(markTitle({ ...dropped, slip: { expected: text(0x64e), heard: '' } })).toBe('Wrong haraka');
  // Not found, a letter said as another, Not clear and Corrected keep theirs.
  expect(markTitle(letter())).toBe('Wrong letter');
  expect(markTitle(letter({ heard: text(0x643, 0x64e, 0x641, 0x64e), heardExact: false }))).toBe('Wrong letter');
  expect(markTitle(said)).toBe('Wrong letter');
  expect(markTitle({ ...dropped, sure: 'likely' })).toBe('Not clear');
  setCorrectedMarksForTests(true);
  expect(markTitle({ ...dropped, corrected: true })).toBe('Corrected');
});

it('[RECITE-37] the summary counts it as its rows name it', () => {
  expect(findingsLine([dropped])).toBe('1 wrong haraka');
  expect(findingsLine([dropped, { ...said, id: 'b' }])).toBe('1 wrong haraka, 1 wrong letter');
});

it('[RECITE-37] the bar says it the same, from the words said and from the checker’s word frames', () => {
  const visit = { w: GOLD, v: 0, s: 0, e: 16000, sub: false, settled: true, epoch: 0 } as unknown as NonNullable<LiveState['visits']>[number];
  const state = (m: Mark, more: Partial<LiveState>): LiveState => ({ ...LIVE_IDLE, status: 'listening', start: GOLD, cursor: GOLD, saidUpTo: GOLD, marks: { [m.id]: m }, ...more });
  for (const more of [{}, { wordFrames: true, visits: [visit] }]) {
    const bar = (m: Mark) => barWords(state(m, more), words, { check: true, startWord: GOLD }).map((w) => /wrong \w+/.exec(spokenBarWord(w))?.[0]);
    expect(bar(dropped)).toEqual(['wrong haraka']);
    expect(bar(said)).toEqual(['wrong letter']);
  }
});

const take = (marks: Mark[]): TakeRecord =>
  ({
    id: 't', kind: 'take', take: 't', createdAt: 1, rev: 1, day: '2026-11-29', level: 'words', hidden: false, from: GOLD - 4, to: GOLD + 4, secs: 30,
    mistakes: marks.length, tajweed: 0, unclear: 0, accuracy: 0.99, marks, passed: [], recordingId: null,
  }) as unknown as TakeRecord;

it('[RECITE-37] Insights counts it by its name, old takes’ too, and Revo is told the same', () => {
  // As a take kept on the account comes back.
  const old = fromStored('t', JSON.parse(JSON.stringify(toStored(take([dropped, { ...said, id: 'b', w: GOLD + 1 }]))))) as TakeRecord;
  for (const given of [words, null]) expect(countMarks([old], given).kinds).toMatchObject({ harakat: 1, letter: 1 });
  expect(countMarks([old], words).mistakes).toBe(2);
  const facts = (takeAttachment([old], old, words, '2026-11-30') as { facts: { marks: { kind: string }[]; mistakes: number; score: number } }).facts;
  expect(facts.marks.map((m) => m.kind)).toEqual(['harakat', 'letter']);
  expect([facts.mistakes, facts.score]).toEqual([2, 0.99]);
});

it('[RECITE-37] what is kept, and the score, are the checker’s: its kind never moves', () => {
  const was = JSON.stringify(dropped);
  const stored = toStored(take([dropped])) as { marks: { kind: string }[]; mistakes: number; accuracy: number };
  expect(stored.marks.map((m) => m.kind)).toEqual(['letter']);
  expect([stored.mistakes, stored.accuracy]).toEqual([1, 0.99]);
  const back = fromStored('t', JSON.parse(JSON.stringify(stored))) as TakeRecord;
  expect(back.marks[0].kind).toBe('letter');
  markTitle(back.marks[0]);
  countMarks([back], words);
  takeAttachment([back], back, words, '2026-11-30');
  expect([back.marks[0].kind, takeMistakes(back)]).toEqual(['letter', 1]);
  expect(JSON.stringify(dropped)).toBe(was);
});

it('[RECITE-37] its kind is the checker’s, and where the card isn’t released it keeps that card’s name', () => {
  expect(dropped.kind).toBe('letter');
  expect(titledKind(dropped, words)).toBe('harakat');
  // The word data not loaded yet.
  expect(titledKind(dropped, null)).toBe('letter');
  setMarkCardLineForTests(false);
  expect(titledKind(dropped)).toBe('letter');
  expect(markTitle(dropped)).toBe('Wrong letter');
  expect(findingsLine([dropped])).toBe('1 wrong letter');
  expect(countMarks([take([dropped])], words).kinds).toMatchObject({ harakat: 0, letter: 1 });
});
