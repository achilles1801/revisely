import { listenedTo, pauseDraft, resumeDraft, seePage, sessionOf, startDraft, type SessionDraft } from '../session';

const T = 1_800_000_000_000;
const MIN = 60_000;
const draft = () => startDraft('s1', '2026-11-30', 21, T);
const end = (d: SessionDraft, at: number, over: Partial<Parameters<typeof sessionOf>[1]> = {}) => sessionOf(d, { now: at, timedSecs: 0, ayahs: [], recordings: [], takes: [], ...over });

describe('[MEM-19] what is kept, and what is nothing', () => {
  it('under a minute with nothing done is nothing; a minute on a page is worked on', () => {
    expect(end(draft(), T + MIN - 1)).toBeNull();
    expect(end(draft(), T + MIN)).toEqual({ v: 1, id: 's1', day: '2026-11-30', startedAt: T, endedAt: T + MIN, timedSecs: 0, heldSecs: 60, pages: [21], ayahs: [], recordings: [], takes: [], listened: null });
  });
  it.each([['timed', { timedSecs: 5 }], ['recorded', { recordings: ['r'] }], ['recited', { takes: ['t'] }], ['marked', { ayahs: [2142] }]] as const)('%s, however short, is kept', (_, over) => {
    expect(end(draft(), T + 5_000, over as never)).not.toBeNull();
  });
  it('listening counts from five seconds: less is a tap on play', () => {
    expect(end(listenedTo(draft(), 4_999, 'husary:murattal', T), T + 6_000)).toBeNull();
    expect(end(listenedTo(draft(), 5_000, 'husary:murattal', T), T + 6_000)?.listened).toEqual({ secs: 5, reciter: 'husary:murattal' });
  });
  it('only a page on screen its whole minute: turned past, it isn’t worked on', () => {
    const d = seePage(seePage(draft(), 22, T + 30_000), 23, T + 30_000 + 2 * MIN);
    expect(end(d, T + 30_000 + 2 * MIN + 20_000)?.pages).toEqual([22]);
    expect(end(seePage(draft(), 22, T + 10_000), T + 20_000)).toBeNull();
  });
  it('the app away holds nothing: neither time nor a page', () => {
    const d = resumeDraft(pauseDraft(draft(), T + 30_000), T + 10 * MIN);
    expect(end(d, T + 10 * MIN + 20_000)).toBeNull();
    expect(end(d, T + 10 * MIN + 30_000)).toMatchObject({ heldSecs: 60, pages: [21] });
    // Put away and never back: ended where it was last seen.
    expect(end(pauseDraft(draft(), T + 2 * MIN), T + 5 * 60 * MIN)?.heldSecs).toBe(120);
  });
  it('twice in a day are two, each with its own id and time', () => {
    const a = end(draft(), T + MIN)!;
    const b = end(startDraft('s2', '2026-11-30', 21, T + 5 * MIN), T + 7 * MIN)!;
    expect([a.id, a.heldSecs, b.id, b.heldSecs]).toEqual(['s1', 60, 's2', 120]);
  });
});

describe('[MEM-19] the record is always one the rules take', () => {
  it('cut to their limits, whole seconds, an end never before its start', () => {
    const r = end(listenedTo(draft(), 90_000.7, 'x'.repeat(80), T), T - 5_000, {
      timedSecs: 200_000.4,
      ayahs: [...Array.from({ length: 2500 }, (_, i) => 3000 - i), 3000],
      recordings: Array.from({ length: 60 }, (_, i) => `r${i}`),
      takes: ['a', 'a', 'b'],
    })!;
    expect([r.endedAt >= r.startedAt, r.timedSecs, r.heldSecs, r.ayahs.length, r.recordings.length, r.takes, r.listened]).toEqual([true, 86_400, 0, 2000, 50, ['a', 'b'], { secs: 90, reciter: 'x'.repeat(60) }]);
    expect(r.ayahs).toEqual([...r.ayahs].sort((x, y) => x - y));
    for (const n of [r.startedAt, r.endedAt, r.timedSecs, r.heldSecs, r.listened!.secs]) expect(Number.isInteger(n)).toBe(true);
  });
});
