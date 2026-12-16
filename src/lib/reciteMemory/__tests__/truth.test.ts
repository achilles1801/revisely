// RECITE-39: Majd's answers on the checker, kept with a take's record: one per mark and per word, taken back by tapping
// them again, and read back from the document whatever is in it.

import { fromStored, toStored, type TakeRecord } from '../record';
import { gradedCount, isEmptyTruth, MAX_MISSED, MAX_TRUTH_MARKS, missedAt, truthFromStored, verdictOf, withMissed, withVerdict } from '../truth';
import { withTruth } from '../pastTake';

const take: TakeRecord = {
  id: 'take1',
  kind: 'take',
  take: 'tk1',
  createdAt: 1_765_000_000_000,
  rev: 1_765_000_000_000,
  day: '2026-12-06',
  level: 'words',
  hidden: false,
  from: 31413,
  to: 31458,
  secs: 100,
  mistakes: 1,
  tajweed: 0,
  unclear: 0,
  accuracy: 0.99,
  marks: [{ id: 'm1', w: 31453, ayah: [12, 88], kind: 'word', sure: 'clear' }],
  passed: [],
  recordingId: null,
};

describe('a take’s answers on the checker (RECITE-39)', () => {
  it('one answer per mark: given, changed, taken back; nothing left is no truth at all', () => {
    let truth = withVerdict(undefined, 'm1', 'right', 1);
    expect(verdictOf(truth, 'm1')).toBe('right');
    truth = withVerdict(truth, 'm2', 'wrong', 2);
    truth = withVerdict(truth, 'm1', 'wrong', 3);
    expect(truth?.marks).toEqual([
      { id: 'm2', v: 'wrong', at: 2 },
      { id: 'm1', v: 'wrong', at: 3 },
    ]);
    expect(gradedCount(truth, ['m1', 'm2', 'm3'])).toBe(2);
    truth = withVerdict(truth, 'm1', null, 4);
    truth = withVerdict(truth, 'm2', null, 5);
    expect(truth).toBeUndefined();
    expect(isEmptyTruth(truth)).toBe(true);
  });

  it('one missed kind per word, in word order, taken back the same way', () => {
    let truth = withMissed(undefined, 30, 'harakat', 1);
    truth = withMissed(truth, 10, 'skipped', 2);
    truth = withMissed(truth, 30, 'letter', 3);
    expect(truth?.missed).toEqual([
      { w: 10, kind: 'skipped', at: 2 },
      { w: 30, kind: 'letter', at: 3 },
    ]);
    expect(missedAt(truth, 30)).toBe('letter');
    expect(missedAt(truth, 20)).toBeNull();
    expect(withMissed(withMissed(truth, 10, null, 4), 30, null, 5)).toBeUndefined();
  });

  it('stays under Firestore’s limits', () => {
    let truth = withVerdict(undefined, 'x', 'right', 0);
    for (let i = 0; i < MAX_TRUTH_MARKS + 20; i++) truth = withVerdict(truth, `m${i}`, 'wrong', i);
    expect(truth?.marks).toHaveLength(MAX_TRUTH_MARKS);
    for (let w = 1; w <= MAX_MISSED + 20; w++) truth = withMissed(truth, w, 'word', w);
    expect(truth?.missed).toHaveLength(MAX_MISSED);
  });

  it('goes to the document and back with the take; a take without answers has no field', () => {
    expect(toStored(take)).not.toHaveProperty('truth');
    const graded = withTruth(take, withMissed(withVerdict(undefined, 'm1', 'right', 7), 31450, 'harakat', 8), 9);
    expect(graded.rev).toBe(9);
    const doc = toStored(graded);
    expect(doc.truth).toEqual({ marks: [{ id: 'm1', v: 'right', at: 7 }], missed: [{ w: 31450, kind: 'harakat', at: 8 }] });
    expect(fromStored('take1', doc)).toMatchObject({ truth: graded.truth });
    // Taken back whole: the field goes.
    expect(withTruth(graded, undefined, 10)).not.toHaveProperty('truth');
  });

  it('reads what it can of a damaged field: bad entries dropped, the latest per mark and per word kept', () => {
    expect(truthFromStored(null)).toEqual({});
    expect(truthFromStored('right')).toEqual({});
    expect(truthFromStored({ marks: [], missed: [] })).toEqual({});
    expect(
      truthFromStored({
        marks: [{ id: 'a', v: 'right', at: 1 }, { id: 'a', v: 'wrong', at: 2 }, { id: '', v: 'right' }, { id: 'b', v: 'maybe' }, 'x', { id: 'c', v: 'right' }],
        missed: [{ w: 5, kind: 'word', at: 1 }, { w: 2.5, kind: 'word' }, { w: -1, kind: 'word' }, { w: 9, kind: 'unclear' }, { w: 3, kind: 'tajweed', at: 4 }],
      }),
    ).toEqual({
      truth: {
        marks: [
          { id: 'a', v: 'wrong', at: 2 },
          { id: 'c', v: 'right', at: 0 },
        ],
        missed: [
          { w: 3, kind: 'tajweed', at: 4 },
          { w: 5, kind: 'word', at: 1 },
        ],
      },
    });
  });
});
