// The bar with Takes by their mistakes on (RECITE-47): the take's mistakes in the score's place, never a percentage.

import { quranWords } from '../../recite/__fixtures__/quranWords';
import type { LiveEvent } from '../contract';
import { applyEvent, liveConnecting } from '../state';
import { scorePill } from '../view';

const words = quranWords();
const first = words.verseFirstWord(1, 1);
const take = (marks: number): LiveEvent[] => [
  { type: 'ready', take: 't1', protocol: 6 },
  { type: 'locked', w: first, s: 1, a: 1 },
  { type: 'at', w: first + 6 },
  ...Array.from({ length: marks }, (_, i): LiveEvent => ({ type: 'mark', mark: { id: `m${i}`, w: first + i, ayah: [1, 1], kind: 'word', sure: 'clear' } })),
];
const run = (events: LiveEvent[]) => events.reduce(applyEvent, liveConnecting());

describe('scorePill by its mistakes', () => {
  it('says the mistakes in ink, none in green, and VoiceOver what a tap shows', () => {
    // `short`: the count alone, where the bar has no room for a word beside the whole (RECITE-47, ReciteBar).
    expect(scorePill(run(take(0)), words, first, true)).toEqual({ text: 'No mistakes', level: 'good', spoken: 'No mistakes. Show your mistakes', short: '0' });
    expect(scorePill(run(take(2)), words, first, true)).toEqual({ text: '2 mistakes', level: 'ink', spoken: '2 mistakes. Show your mistakes', short: '2' });
  });

  it('off, the percentage as before; before the start is found, nothing', () => {
    expect(scorePill(run(take(2)), words, first)?.text).toMatch(/%$/);
    expect(scorePill(run(take(2)), words, null, true)).toBeNull();
  });
});
