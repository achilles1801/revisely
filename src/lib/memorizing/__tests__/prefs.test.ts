import { beginsTomorrow, DISMISSED, hasGoal, heldOn, memorizingApplies, offeredOnHome, PAST_MAX, readMemorizing, sinceBack, withBreak, withGoal, withoutBreak, withoutGoal, type MemorizingPrefs } from '../prefs';
import { nextIsoDay } from '../../streak';
import type { Weekday } from '../goal';

const KEPT: MemorizingPrefs = {
  goal: { kind: 'pages', n: 0.5 },
  rest: [5],
  hidden: true,
  pausedOn: '2026-11-30',
  past: [{ to: '2026-10-31', rest: [5, 6], paused: false }, { to: '2026-11-09', rest: [5, 6], paused: true }],
};
const HALF = { kind: 'pages', n: 0.5 } as const;

describe('[MEM-17] what is kept', () => {
  it('reads back what the rules take', () => {
    expect(readMemorizing(KEPT)).toEqual(KEPT);
    expect(readMemorizing({ ...KEPT, hidden: false, pausedOn: null, rest: [], past: [] })).toEqual({ ...KEPT, hidden: false, pausedOn: null, rest: [], past: [] });
  });
  it('nothing there, or not a map, is nothing kept', () => {
    for (const v of [undefined, null, 'pages', 3, true, []]) expect(readMemorizing(v)).toBeNull();
  });
  it('a goal taken away, or one that is none, is no goal, and what went with it is kept', () => {
    for (const goal of [null, undefined, { kind: 'juz', n: 1 }]) {
      const kept = readMemorizing({ ...KEPT, goal });
      expect(kept).toEqual({ ...KEPT, goal: null });
      expect(hasGoal(kept)).toBe(false);
    }
    expect([hasGoal(null), hasGoal(readMemorizing(KEPT))]).toEqual([false, true]);
  });
  it('a key missing or wrong is its usual, never a crash', () => {
    const bare = { goal: KEPT.goal, rest: [], hidden: false, pausedOn: null, past: [] };
    expect(readMemorizing({ goal: KEPT.goal })).toEqual(bare);
    expect(readMemorizing({ ...KEPT, rest: 'x', hidden: 'yes', pausedOn: 'today', past: 'none' })).toEqual(bare);
    expect(readMemorizing({ ...KEPT, past: [null, 3, {}, { to: 'x' }, { to: '2026-11-09', rest: 'x', paused: 1 }] })?.past).toEqual([{ to: '2026-11-09', rest: [], paused: false }]);
  });
  it('what held before is read in order, one to a day, the newest sixty', () => {
    expect(readMemorizing({ ...KEPT, past: [KEPT.past[1], KEPT.past[0], KEPT.past[1]] })?.past).toEqual([KEPT.past[1]]);
    const many = Array.from({ length: 70 }, (_, i) => ({ to: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), rest: [], paused: false }));
    expect(readMemorizing({ ...KEPT, past: many })?.past).toEqual(many.slice(-PAST_MAX));
  });
  it('a beginner’s Home and the whole Qur’an have no goal', () => {
    expect(memorizingApplies({ beginnerHome: false, memorizedPages: 0 })).toBe(true);
    expect(memorizingApplies({ beginnerHome: false, memorizedPages: 603 })).toBe(true);
    expect(memorizingApplies({ beginnerHome: false, memorizedPages: 604 })).toBe(false);
    expect(memorizingApplies({ beginnerHome: true, memorizedPages: 10 })).toBe(false);
  });
});

describe('[HOME-12] Home’s line', () => {
  it('is there only while nothing was ever kept', () => {
    expect(offeredOnHome(null)).toBe(true);
    for (const kept of [KEPT, withoutGoal(KEPT), DISMISSED]) expect(offeredOnHome(kept)).toBe(false);
    expect(readMemorizing(DISMISSED)).toEqual(DISMISSED);
    expect(hasGoal(DISMISSED)).toBe(false);
  });
  it('dismissed, a goal set later is kept as a first one is, and shows on Home', () => {
    expect(withGoal(DISMISSED, HALF, [5], '2026-11-30')).toEqual(withGoal(null, HALF, [5], '2026-11-30'));
    // A goal that was taken away goes on from what went with it, as before.
    const away = withoutGoal({ ...KEPT, pausedOn: null });
    expect(withGoal(away, HALF, [5, 6], '2026-11-30').past).toEqual([...KEPT.past, { to: '2026-11-29', rest: [5], paused: false }]);
    expect(withGoal(withoutGoal({ ...DISMISSED, goal: HALF, hidden: false }), HALF, [5], '2026-11-30').past).toEqual([{ to: '2026-11-29', rest: [], paused: false }]);
  });
});

describe('[MEM-17] setting and changing a goal', () => {
  const first = withGoal(null, HALF, [5], '2026-11-30');
  it('a first goal shows on Home and has no past', () => {
    expect(first).toEqual({ goal: HALF, rest: [5], hidden: false, pausedOn: null, past: [] });
  });
  it('another amount keeps everything else, and no past is made of it', () => {
    expect(withGoal(KEPT, { kind: 'ayahs', n: 3 }, [5], '2026-12-05')).toEqual({ ...KEPT, goal: { kind: 'ayahs', n: 3 } });
  });
  it('other days off hold from today; the days before keep theirs', () => {
    const changed = withGoal(first, HALF, [0, 6], '2026-12-10');
    expect(changed.past).toEqual([{ to: '2026-12-09', rest: [5], paused: false }]);
    for (const day of ['2026-01-01', '2026-11-30', '2026-12-09']) expect(heldOn(changed, day)).toMatchObject({ rest: [5], paused: false });
    for (const day of ['2026-12-10', '2027-06-01']) expect(heldOn(changed, day)).toEqual({ rest: [0, 6], paused: false });
  });
  it('changed twice in a day, only the last holds: what was tried in between held for no day', () => {
    const tried = withGoal(withGoal(first, HALF, [0], '2026-12-10'), HALF, [1, 2], '2026-12-10');
    expect(tried.past).toEqual([{ to: '2026-12-09', rest: [5], paused: false }]);
    expect(tried.rest).toEqual([1, 2]);
  });
  it('the order of the days isn’t a change', () => {
    const two = withGoal(null, HALF, [5, 6], '2026-11-30');
    expect(withGoal(two, HALF, [6, 5], '2026-12-10').past).toEqual([]);
  });
  it('A to B to A in one day: every day, before it and after, still has A, and no entry says otherwise', () => {
    const there = withGoal(withGoal(first, HALF, [0], '2026-12-10'), HALF, [5], '2026-12-10');
    expect(there.past.every((h) => h.rest.join() === '5' && !h.paused)).toBe(true);
    for (const day of ['2026-11-30', '2026-12-09', '2026-12-10', '2026-12-11']) expect(heldOn(there, day)).toEqual({ ...(day <= '2026-12-09' ? { to: '2026-12-09' } : {}), rest: [5], paused: false });
    // The same on a day that already had a change the week before.
    const later = withGoal(withGoal(withGoal(first, HALF, [0], '2026-12-03'), HALF, [1], '2026-12-10'), HALF, [0], '2026-12-10');
    expect(later.past).toEqual([{ to: '2026-12-02', rest: [5], paused: false }, { to: '2026-12-09', rest: [0], paused: false }]);
  });
  it('taken away and set again, it goes on from what was kept: the days off, the past; the break they were on ends, and stays one', () => {
    const kept: MemorizingPrefs = { ...KEPT, hidden: false };
    const gone = withoutGoal(kept);
    expect(gone).toEqual({ ...kept, goal: null });
    const again = withGoal(gone, HALF, [5], '2026-12-20');
    expect(again).toMatchObject({ goal: HALF, rest: [5], hidden: false, pausedOn: null });
    expect(again.past).toEqual([...KEPT.past, { to: '2026-11-29', rest: [5], paused: false }, { to: '2026-12-19', rest: [5], paused: true }]);
    // Other days off as it is set again: the days without a goal keep the ones that held.
    expect(withGoal({ ...gone, pausedOn: null }, HALF, [1], '2026-12-20').past).toEqual([...KEPT.past, { to: '2026-12-19', rest: [5], paused: false }]);
  });
  it('hidden, taken away and set again, it shows on Home: a goal nobody can see is no goal set', () => {
    expect(withGoal(withoutGoal(KEPT), HALF, [5], '2026-12-20').hidden).toBe(false);
    expect(withGoal(KEPT, HALF, [5], '2026-12-20').hidden).toBe(true);
  });
  it('changed and put back, the same days off are one entry that grows', () => {
    const there = withGoal(withGoal(first, HALF, [0], '2026-12-10'), HALF, [5], '2026-12-10');
    expect(withGoal(there, HALF, [1], '2026-12-20').past).toEqual([{ to: '2026-12-19', rest: [5], paused: false }]);
  });
  it('on a break, days off since changed leave the days before a break', () => {
    const paused: MemorizingPrefs = { ...first, pausedOn: '2026-12-01', past: [{ to: '2026-11-30', rest: [5], paused: false }] };
    const changed = withGoal(paused, HALF, [], '2026-12-10');
    expect(changed.past).toEqual([{ to: '2026-11-30', rest: [5], paused: false }, { to: '2026-12-09', rest: [5], paused: true }]);
    expect(heldOn(changed, '2026-11-30').paused).toBe(false);
    expect(heldOn(changed, '2026-12-05')).toMatchObject({ rest: [5], paused: true });
    expect(heldOn(changed, '2026-12-10')).toEqual({ rest: [], paused: true });
  });
  it('at the sixty-first the oldest goes, and its days are read with the oldest left', () => {
    let prefs = first;
    let day = '2026-12-01';
    for (let i = 0; i < 61; i++) {
      prefs = withGoal(prefs, HALF, [(i % 7) as Weekday], day);
      day = nextIsoDay(day);
      if (i % 7 === 6) day = nextIsoDay(day);
    }
    expect(prefs.past).toHaveLength(PAST_MAX);
    expect(prefs.past[0].rest).not.toEqual([5]);
    expect(heldOn(prefs, '2026-11-30').rest).toEqual(prefs.past[0].rest);
    expect(readMemorizing(prefs)).toEqual(prefs);
  });
});

describe('[MEM-18] a break', () => {
  const on: MemorizingPrefs = { goal: HALF, rest: [5], hidden: false, pausedOn: null, past: [] };
  const paused = (prefs: MemorizingPrefs, ...days: string[]) => days.map((d) => heldOn(prefs, d).paused);
  it('holds from the day it’s taken, and the days before it are none of it', () => {
    const b = withBreak(on, '2026-12-01', false);
    expect(b).toEqual({ ...on, pausedOn: '2026-12-01', past: [{ to: '2026-11-30', rest: [5], paused: false }] });
    expect(paused(b, '2026-11-30', '2026-12-01', '2027-03-01')).toEqual([false, true, true]);
    expect(withBreak(b, '2026-12-05', false)).toBe(b);
  });
  it('“I’m back” ends it yesterday; the same day, it never was one', () => {
    const b = withBreak(on, '2026-12-01', false);
    const back = withoutBreak(b, '2026-12-10');
    expect(back.pausedOn).toBeNull();
    expect(paused(back, '2026-11-30', '2026-12-01', '2026-12-09', '2026-12-10')).toEqual([false, true, true, false]);
    expect(paused(withoutBreak(b, '2026-12-01'), '2026-11-30', '2026-12-01')).toEqual([false, false]);
    expect(withoutBreak(on, '2026-12-10')).toBe(on);
    // A second break, the first kept.
    expect(paused(withBreak(back, '2026-12-20', false), '2026-12-05', '2026-12-15', '2026-12-20')).toEqual([true, false, true]);
  });
  it('the first day marked since ends it from that day, with nothing written; taken back, it goes on', () => {
    const b = withBreak(on, '2026-12-01', false);
    const back = sinceBack(b, ['2026-11-20', '2026-12-08', '2026-12-04']);
    expect(back.pausedOn).toBeNull();
    expect(paused(back, '2026-11-30', '2026-12-01', '2026-12-03', '2026-12-04', '2026-12-05')).toEqual([false, true, true, false, false]);
    expect(sinceBack(b, ['2026-11-20'])).toBe(b);
    expect(sinceBack(on, ['2026-12-08'])).toBe(on);
    // Marked the day it was taken: no day of it was a break.
    expect(paused(sinceBack(b, ['2026-12-01']), '2026-11-30', '2026-12-01', '2026-12-02')).toEqual([false, false, false]);
  });
  it('days off changed during it, before and after they came back, keep their own days', () => {
    const before = withGoal(withBreak(on, '2026-12-01', false), HALF, [0], '2026-12-05');
    const a = sinceBack(before, ['2026-12-08']);
    expect(['2026-11-30', '2026-12-03', '2026-12-06', '2026-12-08'].map((d) => heldOn(a, d))).toEqual([
      { to: '2026-11-30', rest: [5], paused: false },
      { to: '2026-12-04', rest: [5], paused: true },
      { to: '2026-12-07', rest: [0], paused: true },
      { rest: [0], paused: false },
    ]);
    // Changed after they came back, by a phone that didn't know it: written as a break, read as none.
    const after = withGoal(withBreak(on, '2026-12-01', false), HALF, [0], '2026-12-12');
    const c = sinceBack(after, ['2026-12-08']);
    expect(paused(c, '2026-12-07', '2026-12-08', '2026-12-11', '2026-12-12')).toEqual([true, false, false, false]);
    expect(heldOn(c, '2026-12-11').rest).toEqual([5]);
  });
  it('written without the days before it said, it never reaches back over them', () => {
    const bare: MemorizingPrefs = { ...on, pausedOn: '2026-12-01' };
    expect(paused(withoutBreak(bare, '2026-12-10'), '2026-10-01', '2026-11-30', '2026-12-01', '2026-12-09')).toEqual([false, false, true, true]);
    expect(paused(sinceBack(bare, ['2026-12-05']), '2026-10-01', '2026-11-30', '2026-12-01', '2026-12-05')).toEqual([false, false, true, false]);
  });
  it('taken on a day already marked it begins tomorrow, so the day’s own mark never ends it, and is on from now', () => {
    const b = withBreak(on, '2026-12-01', true);
    expect(b).toEqual({ ...on, pausedOn: '2026-12-02' });
    expect([beginsTomorrow(b, '2026-12-01'), beginsTomorrow(b, '2026-12-02'), beginsTomorrow(on, '2026-12-01')]).toEqual([true, false, false]);
    expect(sinceBack(b, ['2026-12-01'])).toBe(b);
    expect(paused(b, '2026-12-01', '2026-12-02', '2027-01-01')).toEqual([false, true, true]);
    // A mark on a day of it ends it, from that day.
    expect(paused(sinceBack(b, ['2026-12-01', '2026-12-05']), '2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05')).toEqual([false, true, true, false]);
    // Back on a day of it.
    expect(paused(withoutBreak(b, '2026-12-05'), '2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05')).toEqual([false, true, true, false]);
  });
  it('“I’m back” the same day: it never was, and nothing of it is left', () => {
    expect(withoutBreak(withBreak(on, '2026-12-01', true), '2026-12-01')).toEqual(on);
  });
  it('the days off changed while it begins tomorrow hold from today, as ever', () => {
    const changed = withGoal(withBreak(on, '2026-12-01', true), HALF, [0], '2026-12-01');
    expect(changed).toMatchObject({ pausedOn: '2026-12-02', past: [{ to: '2026-11-30', rest: [5], paused: false }] });
    expect(heldOn(changed, '2026-12-01')).toEqual({ rest: [0], paused: false });
    expect(heldOn(changed, '2026-12-02')).toEqual({ rest: [0], paused: true });
    // And back from it later, the days of it are those.
    expect(heldOn(withoutBreak(changed, '2026-12-10'), '2026-12-05')).toMatchObject({ rest: [0], paused: true });
  });
  it('the day’s marks all taken back, it begins that day (useBreakEnds)', () => {
    const b = withBreak({ ...withBreak(on, '2026-12-01', true), pausedOn: null }, '2026-12-01', false);
    expect(b).toEqual(withBreak(on, '2026-12-01', false));
  });
  it('sixty breaks on, the list is still what the rules take, and in order', () => {
    let p = on;
    for (let m = 0; m < 80; m++) {
      const day = (d: number) => new Date(Date.UTC(2026, m, d)).toISOString().slice(0, 10);
      p = withoutBreak(withBreak(p, day(3), false), day(10));
    }
    expect(p.past).toHaveLength(PAST_MAX);
    expect(p.past.every((h, i) => i === 0 || h.to > p.past[i - 1].to)).toBe(true);
    expect(readMemorizing(p)).toEqual(p);
  });
});
