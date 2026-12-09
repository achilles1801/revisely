// A new mistake's bloom (RECITE-42): which marks bloom.

import type { Mark } from '../contract';
import { newMistakes } from '../bloom';

const mark = (id: string, extra: Partial<Mark> = {}): Mark => ({ id, w: 5, ayah: [1, 1], kind: 'word', sure: 'clear', ...extra });

describe('newMistakes', () => {
  it('a new mistake blooms once: never when it is sent again', () => {
    const seen = new Set<string>();
    expect(newMistakes(seen, [mark('a'), mark('b', { kind: 'letter' })]).map((m) => m.id)).toEqual(['a', 'b']);
    expect(newMistakes(seen, [mark('a'), mark('b', { kind: 'letter' })])).toEqual([]);
  });

  it('only what sounds: never Not clear, a corrected word or a tajweed note', () => {
    const seen = new Set<string>();
    const quiet = [mark('u', { kind: 'harakat', sure: 'likely' }), mark('c', { corrected: true }), mark('t', { kind: 'tajweed' })];
    expect(newMistakes(seen, quiet)).toEqual([]);
    // A word marked wrong, then sent again corrected: it bloomed as a mistake, and never again.
    expect(newMistakes(seen, [mark('w')]).map((m) => m.id)).toEqual(['w']);
    expect(newMistakes(seen, [mark('w', { corrected: true })])).toEqual([]);
  });
});
