import { quranWords } from '../../recite/__fixtures__/quranWords';
import type { FinalResult, Mark } from '../../reciteLive/contract';
import { dismissMark, LIVE_IDLE, LiveState } from '../../reciteLive/state';
import { recordFromTake, sameTake, TakeContext } from '../fromTake';
import { fromStored, memoryId, newer, toStored, type ClearRecord, type TakeRecord } from '../record';

const words = quranWords();

const lookalike: Mark = {
  id: '31453:word:lookalike',
  w: 31453,
  ayah: [12, 88],
  kind: 'word',
  detail: 'lookalike',
  heard: 'ٱلْمُحْسِنِينَ',
  heardExact: true,
  t: [41.2, 42],
  sure: 'clear',
};
const slip: Mark = {
  id: '31443:harakat:',
  w: 31443,
  ayah: [12, 88],
  kind: 'harakat',
  heard: 'بِبِضَـٰعَةٌ',
  heardExact: true,
  slip: { expected: 'ٍ', heard: 'ٌ' },
  at: [8, 9],
  sure: 'clear',
};
const madd: Mark = { id: '31449:tajweed:madd_munfasil', w: 31449, ayah: [12, 88], kind: 'tajweed', rule: 'madd_munfasil', got: 2, expected: 4, sure: 'clear' };

function doneState(marks: Mark[], over: Partial<LiveState> = {}): LiveState {
  const final: FinalResult = { v: 2, take: 'take-1', from: 31413, to: 31600, secs: 102, marks, score: null, start: 31413 };
  return {
    ...LIVE_IDLE,
    status: 'done',
    take: 'take-1',
    start: 31413,
    cursor: 31458,
    saidUpTo: 31458,
    marks: Object.fromEntries(marks.map((m) => [m.id, m])),
    score: { reached: 46, mistakes: 2, tajweed: 1, unclear: 0, accuracy: 0.95 },
    final,
    ...over,
  };
}

const ctx = (over: Partial<TakeContext> = {}): TakeContext => ({
  id: 'rec1',
  createdAt: 1_763_200_000_000,
  rev: 1_763_200_100_000,
  day: '2026-11-15',
  level: 'strict',
  hidden: true,
  secs: 102.4,
  recordingId: 'recording-1',
  timeOf: (w) => (w === 31440 ? 20.25 : null),
  openWords: () => [31440, 31490],
  ...over,
});

describe('a take’s record', () => {
  it('keeps the marks, where it ran, the score by the page and when it passed words already marked', () => {
    const r = recordFromTake(doneState([lookalike, slip, madd]), words, ctx()) as TakeRecord;
    expect(r).toMatchObject({
      id: 'rec1',
      kind: 'take',
      take: 'take-1',
      day: '2026-11-15',
      level: 'strict',
      hidden: true,
      from: 31413,
      to: 31458,
      secs: 102,
      mistakes: 2,
      tajweed: 1,
      unclear: 0,
      recordingId: 'recording-1',
      passed: [{ w: 31440, t: 20.25 }],
    });
    expect(r.marks.map((m) => m.id)).toEqual([slip.id, madd.id, lookalike.id]);
    // Two mistakes on page 246's 124 words.
    expect(r.accuracy).toBeCloseTo(1 - 2 / 124, 5);
  });

  it('leaves out a mark called Not a mistake, and [RMEM-8] lists it apart so its summary can put it back later', () => {
    const state = dismissMark(doneState([lookalike, slip]), lookalike.id);
    const r = recordFromTake(state, words, ctx()) as TakeRecord;
    expect(r.marks.map((m) => m.id)).toEqual([slip.id]);
    expect(r.mistakes).toBe(1);
    expect(r.removed).toEqual([lookalike]);
  });

  it('[RECITE-8] a spot test keeps its length and how it ended, there and back; an ordinary take has no such field', () => {
    const r = recordFromTake(doneState([lookalike]), words, ctx({ spotTest: { pages: 0.5, finished: false } })) as TakeRecord;
    expect(r.spotTest).toEqual({ pages: 0.5, finished: false });
    expect(toStored(r).spotTest).toEqual({ pages: 0.5, finished: false });
    expect((fromStored(r.id, toStored(r)) as TakeRecord).spotTest).toEqual({ pages: 0.5, finished: false });
    const plain = recordFromTake(doneState([lookalike]), words, ctx({})) as TakeRecord;
    expect('spotTest' in plain).toBe(false);
    expect('spotTest' in toStored(plain)).toBe(false);
    // Damaged: the take stays, an ordinary one.
    expect('spotTest' in (fromStored(r.id, { ...toStored(r), spotTest: { pages: 'x', finished: true } }) as TakeRecord)).toBe(false);
  });

  it('[RECITE-50] keeps what the reciter saw in its first seconds, there and back; none leaves the field out', () => {
    const starts = { mic: 180, listening: 420, cursor: 2900, word: 3400, locked: 3100 };
    const r = recordFromTake(doneState([lookalike]), words, ctx({ starts })) as TakeRecord;
    expect(r.starts).toEqual(starts);
    expect(toStored(r).starts).toEqual(starts);
    expect((fromStored(r.id, toStored(r)) as TakeRecord).starts).toEqual(starts);
    for (const none of [null, {}]) expect('starts' in (recordFromTake(doneState([lookalike]), words, ctx({ starts: none })) as TakeRecord)).toBe(false);
    // Damaged moments are dropped, the rest kept; nothing but numbers ever goes in.
    const read = fromStored(r.id, { ...toStored(r), starts: { mic: 'x', listening: -5, cursor: 2.5, word: 3400, extra: 'بِسْمِ' } }) as TakeRecord;
    expect(read.starts).toEqual({ word: 3400 });
  });

  it('[RECITE-50] keeps how well the screen kept up, there and back; none leaves the field out', () => {
    const screen = { applyAvg: 141, applyMax: 1891, stallMax: 612, stalls: 7, events: 1090, lagMax: 310 };
    const r = recordFromTake(doneState([lookalike]), words, ctx({ screen })) as TakeRecord;
    expect(r.screen).toEqual(screen);
    expect(toStored(r).screen).toEqual(screen);
    expect((fromStored(r.id, toStored(r)) as TakeRecord).screen).toEqual(screen);
    for (const none of [null, {}]) expect('screen' in (recordFromTake(doneState([lookalike]), words, ctx({ screen: none })) as TakeRecord)).toBe(false);
    const read = fromStored(r.id, { ...toStored(r), screen: { applyAvg: 'x', applyMax: -5, stalls: 2.5, events: 1090, words: 'بِسْمِ' } }) as TakeRecord;
    expect(read.screen).toEqual({ events: 1090 });
  });

  it('[RMEM-8] keeps the words peeked, in order; none, and nothing removed, leave the fields out', () => {
    const r = recordFromTake(doneState([lookalike]), words, ctx({ peeked: new Set([31421, 31420]) })) as TakeRecord;
    expect(r.peeked).toEqual([31420, 31421]);
    const plain = recordFromTake(doneState([lookalike]), words, ctx({ peeked: new Set() })) as TakeRecord;
    expect('peeked' in plain).toBe(false);
    expect('removed' in plain).toBe(false);
  });

  it('is nothing before the final answer, or when the checker never found where the reciter started', () => {
    expect(recordFromTake({ ...doneState([lookalike]), status: 'checking' }, words, ctx())).toBeNull();
    const lost = doneState([], { start: null, anywhere: true, final: { v: 2, take: 't', from: 1, to: 2, secs: 3, marks: [], score: null, start: null } });
    expect(recordFromTake(lost, words, ctx())).toBeNull();
  });

  it('reaches as far as its furthest mark when the cursor stopped short', () => {
    const r = recordFromTake(doneState([lookalike], { cursor: 31440, saidUpTo: 31440 }), words, ctx()) as TakeRecord;
    expect(r.to).toBe(31453);
  });

  it('two versions that differ only by when they were made are the same take', () => {
    const a = recordFromTake(doneState([lookalike]), words, ctx()) as TakeRecord;
    const b = recordFromTake(doneState([lookalike]), words, ctx({ rev: a.rev + 5000 })) as TakeRecord;
    expect(sameTake(a, b)).toBe(true);
    expect(sameTake(a, { ...b, recordingId: null })).toBe(false);
  });
});

describe('a record on the account', () => {
  it('a take reads back exactly as written (marks flattened: Firestore keeps no arrays in arrays)', () => {
    const r = recordFromTake(doneState([lookalike, slip, madd]), words, ctx()) as TakeRecord;
    const stored = toStored(r);
    expect(JSON.stringify(stored)).not.toMatch(/"t":\[/);
    expect(fromStored(r.id, JSON.parse(JSON.stringify(stored)))).toEqual({ ...r, deleted: undefined });
  });

  it('[RECITE-36] a mark keeps the phrase its take played (seconds, first and last word), and reads it back', () => {
    const phraseOf = (m: Mark) => (m.id === lookalike.id ? { from: 40.1234, to: 44.987, first: 31450, last: 31453 } : null);
    const r = recordFromTake(doneState([lookalike, slip]), words, ctx({ phraseOf })) as TakeRecord;
    const [with_, without] = [r.marks.find((m) => m.id === lookalike.id)!, r.marks.find((m) => m.id === slip.id)!];
    expect(with_.said).toEqual({ t: [40.12, 44.99], w: [31450, 31453] });
    expect(without.said).toBeUndefined();
    const stored = JSON.parse(JSON.stringify(toStored(r)));
    expect(stored.marks[r.marks.indexOf(with_)]).toMatchObject({ said0: 40.12, said1: 44.99, saidW0: 31450, saidW1: 31453 });
    expect(stored.marks[r.marks.indexOf(without)]).not.toHaveProperty('said0');
    expect(fromStored(r.id, stored)).toEqual({ ...r, deleted: undefined });
  });

  it('[RECITE-36] a take without it (kept before, or outside Revisely Dev) is written and read as it was; half of it is none', () => {
    const r = recordFromTake(doneState([lookalike]), words, ctx()) as TakeRecord;
    const stored = JSON.parse(JSON.stringify(toStored(r)));
    expect(Object.keys(stored.marks[0]).filter((k) => k.startsWith('said'))).toEqual([]);
    expect((fromStored(r.id, stored) as TakeRecord).marks[0]).not.toHaveProperty('said');
    for (const broken of [{ said0: 4 }, { said0: 4, said1: 3, saidW0: 1, saidW1: 2 }, { said0: 4, said1: 5, saidW0: 3, saidW1: 2 }, { said0: '4', said1: 5, saidW0: 1, saidW1: 2 }]) {
      const back = fromStored(r.id, { ...stored, marks: [{ ...stored.marks[0], ...broken }] }) as TakeRecord;
      expect(back.marks[0]).not.toHaveProperty('said');
      expect(back.marks[0].id).toBe(lookalike.id);
    }
  });

  it('a slip into a similar ayah keeps where it went, its ending and the other ayat (Recite insights)', () => {
    const into: Mark = { ...lookalike, id: '480:word:', w: 480, ayah: [2, 48], into: { w: 1900, ayah: [2, 123], also: [[3, 1], [4, 2]] } };
    const ending: Mark = { ...lookalike, id: '9000:word:', w: 9000, ayah: [113, 3], into: { w: 9020, ayah: [113, 5], ending: true } };
    const r = { ...(recordFromTake(doneState([lookalike]), words, ctx()) as TakeRecord), marks: [into, ending] };
    const stored = toStored(r);
    // Flat fields only: Firestore keeps no arrays in arrays.
    expect(JSON.stringify(stored)).not.toMatch(/\[\[/);
    const back = fromStored(r.id, JSON.parse(JSON.stringify(stored))) as TakeRecord;
    expect(back.marks).toEqual([into, ending]);
    // A record from before keeps its marks without one.
    expect((fromStored(r.id, toStored({ ...r, marks: [lookalike] })) as TakeRecord).marks[0].into).toBeUndefined();
  });

  it('says where a take ran and why; a take nothing routed has neither field (ONDEV-4)', () => {
    const r = recordFromTake(doneState([lookalike]), words, ctx()) as TakeRecord;
    expect('ranOn' in r).toBe(false);
    expect('ranOn' in toStored(r)).toBe(false);
    const p = recordFromTake(doneState([lookalike]), words, { ...ctx(), ranWhere: { on: 'phone', why: 'forced' } }) as TakeRecord;
    expect(toStored(p).ranOn).toBe('phone');
    expect(toStored(p).ranWhy).toBe('forced');
    const back = fromStored(p.id, JSON.parse(JSON.stringify(toStored(p)))) as TakeRecord;
    expect([back.ranOn, back.ranWhy]).toEqual(['phone', 'forced']);
    const s = recordFromTake(doneState([lookalike]), words, { ...ctx(), ranWhere: { on: 'server', why: 'no-pack', detail: 'x' } }) as TakeRecord;
    expect([toStored(s).ranOn, toStored(s).ranWhy]).toEqual(['server', 'no-pack']);
    const odd = fromStored(r.id, { ...toStored(r), ranOn: 'mars', ranWhy: 'because' }) as TakeRecord;
    expect('ranOn' in odd || 'ranWhy' in odd).toBe(false);
  });

  it('[RECITE-11] an unfinished take reads back unfinished; a finished one’s document has no such field', () => {
    const r = recordFromTake(doneState([lookalike]), words, ctx()) as TakeRecord;
    expect('unfinished' in toStored(r)).toBe(false);
    const u = { ...r, unfinished: true };
    expect(toStored(u).unfinished).toBe(true);
    expect((fromStored(u.id, JSON.parse(JSON.stringify(toStored(u)))) as TakeRecord).unfinished).toBe(true);
  });

  it('[RMEM-8] the words peeked and the marks called Not a mistake read back; a take without them is written as before', () => {
    const r = recordFromTake(dismissMark(doneState([lookalike, slip]), lookalike.id), words, ctx({ peeked: new Set([31420]) })) as TakeRecord;
    const stored = toStored(r);
    expect(stored.peeked).toEqual([31420]);
    expect(JSON.stringify(stored.removed)).not.toMatch(/"t":\[/);
    const back = fromStored(r.id, JSON.parse(JSON.stringify(stored))) as TakeRecord;
    expect(back.peeked).toEqual([31420]);
    expect(back.removed).toEqual([lookalike]);
    expect(back.marks).toEqual([slip]);
    const plain = toStored({ ...r, peeked: undefined, removed: undefined });
    expect('peeked' in plain || 'removed' in plain).toBe(false);
    // Damaged lists drop what isn't a word or a mark, never the take.
    const damaged = fromStored(r.id, { ...JSON.parse(JSON.stringify(stored)), peeked: ['x', 31420.5, 31422], removed: [{ id: 'm' }] }) as TakeRecord;
    expect(damaged.peeked).toEqual([31422]);
    expect('removed' in damaged).toBe(false);
  });

  it('a word cleared by hand, and a forgotten take, read back', () => {
    const c: ClearRecord = { id: 'c1', kind: 'clear', createdAt: 5, rev: 6, day: '2026-11-15', w: 31453, group: 'word' };
    expect(fromStored('c1', toStored(c))).toEqual(c);
    const t = recordFromTake(doneState([]), words, ctx()) as TakeRecord;
    expect(fromStored(t.id, toStored({ ...t, deleted: true }))).toMatchObject({ deleted: true });
  });

  it('a document this app can’t read is left out', () => {
    expect(fromStored('x', null)).toBeNull();
    expect(fromStored('x', { kind: 'take', createdAt: 1, rev: 1, day: '2026-11-15' })).toBeNull();
    expect(fromStored('x', { kind: 'note', createdAt: 1, rev: 1, day: '2026-11-15' })).toBeNull();
  });

  it('the newer copy wins; a tie keeps the one held', () => {
    const c: ClearRecord = { id: 'c1', kind: 'clear', createdAt: 5, rev: 6, day: '2026-11-15', w: 1, group: 'word' };
    expect(newer(c, { ...c, rev: 7, deleted: true })).toMatchObject({ deleted: true });
    expect(newer(c, { ...c, rev: 5, deleted: true })).toBe(c);
    expect(newer(c, { ...c, deleted: true })).toBe(c);
    expect(newer(undefined, c)).toBe(c);
  });

  it('ids are 20 letters and digits', () => {
    expect(memoryId()).toMatch(/^[A-Za-z0-9]{20}$/);
  });
});
