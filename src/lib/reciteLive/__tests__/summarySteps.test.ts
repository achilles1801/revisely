// [RECITE-44] The summary on one page: its findings, the marks taken off and the words peeked are one list of steps, in
// the take's order.
import { peekedStepId, summarySteps } from '../summarySteps';
import type { Mark } from '../contract';

const mark = (id: string, w: number, kind: Mark['kind'] = 'word'): Mark => ({ id, w, ayah: [12, 88], kind, sure: 'clear' });

describe('[RECITE-44] summarySteps', () => {
  it('word by word: findings, marks taken off and peeks together', () => {
    const steps = summarySteps([mark('a', 30), mark('b', 10)], [mark('r', 20, 'harakat')], [{ ayah: [12, 87], words: [5, 6] }]);
    expect(steps.map((s) => [s.type, s.id, s.w])).toEqual([
      ['peeked', 'peeked-12:87', 5],
      ['finding', 'b', 10],
      ['removed', 'r', 20],
      ['finding', 'a', 30],
    ]);
  });

  it('on one word: the finding, then the mark taken off, then the peek', () => {
    const steps = summarySteps([mark('a', 7)], [mark('r', 7, 'harakat')], [{ ayah: [12, 88], words: [7] }]);
    expect(steps.map((s) => s.type)).toEqual(['finding', 'removed', 'peeked']);
  });

  it('a mark put back is a finding under its id, never listed twice', () => {
    const back = mark('r', 20, 'harakat');
    const steps = summarySteps([back], [back]);
    expect(steps).toEqual([{ type: 'finding', id: 'r', w: 20, mark: back }]);
  });

  it('a peek is placed at its first word, and one with no words is no step', () => {
    const steps = summarySteps([], [], [
      { ayah: [12, 88], words: [9, 4, 6] },
      { ayah: [12, 89], words: [] },
    ]);
    expect(steps).toEqual([{ type: 'peeked', id: peekedStepId([12, 88]), w: 4, ayah: [12, 88], words: [9, 4, 6] }]);
  });

  it('nothing: no steps', () => {
    expect(summarySteps([])).toEqual([]);
  });
});
