// Pace "One number" (ACT-65): what it opens on, each way's own time, and what it says with little or no time.
import { shiftDay } from '../../dayKeys';
import type { TimeSources } from '../../howLong/times';
import { getPagesForJuz } from '../../quranData';
import { bigTime, oneNumber, type OneNumberInput } from '../oneNumber';

const TODAY = '2026-12-06';
const ago = (k: number) => shiftDay(TODAY, -k);
const juz = (...n: number[]) => n.flatMap(getPagesForJuz);
const rev = (k: number, minutes: number, pages: number[]) => ({ day: ago(k), countsFor: ago(k), pages, minutes });
const none: TimeSources = { revised: [], read: [], memorized: [], sessions: [] };
const input = (o: Partial<OneNumberInput> = {}): OneNumberInput => ({
  sources: { ...none, revised: [rev(1, 52, juz(30)), rev(18, 47, juz(30)), rev(5, 41, juz(29))] },
  today: TODAY,
  from: '2026-06-01',
  memorized: juz(29, 30),
  plan: { pages: 43, perDay: 10 },
  ...o,
});
const fresh = { kind: null, thing: null };

describe('oneNumber', () => {
  it('nothing timed: no ways, so the page says so', () => {
    expect(oneNumber(input({ sources: none }), fresh).ways).toEqual([]);
  });

  it('opens on the juz timed most lately, revising, from its own days', () => {
    const v = oneNumber(input(), fresh);
    expect(v.kind).toBe('revise');
    expect(v.thing).toEqual({ of: 'juz', n: 30 });
    expect(v.answer.days.map((d) => d.day)).toEqual([ago(1), ago(18)]);
    expect(v.answer.minutes).toBeCloseTo(49.5, 0);
  });

  it('one page timed: a page is answered, from that one day', () => {
    const v = oneNumber(input({ sources: { ...none, revised: [rev(2, 3, [1])] }, memorized: [1], plan: null }), { kind: null, thing: { of: 'page' } });
    expect(v.thing).toEqual({ of: 'page' });
    expect(v.answer.minutes).toBe(3);
    expect(v.answer.days).toHaveLength(1);
  });

  it('each way has its own time for the same thing; one with none for it says it isn’t known', () => {
    const sources: TimeSources = { ...none, revised: [rev(1, 52, juz(30))], memorized: [{ day: ago(3), pages: juz(29).slice(0, 2), minutes: 90 }] };
    const v = oneNumber(input({ sources }), { kind: 'revise', thing: { of: 'juz', n: 30 } });
    expect(v.ways.map((w) => w.kind)).toEqual(['revise', 'memorize']);
    expect(v.ways[0].answer.minutes).toBe(52);
    expect(v.ways[1].answer.minutes).toBeNull();
  });

  it('all of it is revising’s alone, with a plan; asked of another kind it falls back to what that kind opens on', () => {
    const v = oneNumber(input(), { kind: 'revise', thing: { of: 'all' } });
    expect(v.thing).toEqual({ of: 'all' });
    expect(v.answer.minutes).not.toBeNull();
    expect(oneNumber(input({ plan: null }), { kind: 'revise', thing: { of: 'all' } }).thing).not.toEqual({ of: 'all' });
  });

  it('a kind asked that has no time falls back to the first that has some', () => {
    expect(oneNumber(input(), { kind: 'memorize', thing: null }).kind).toBe('revise');
  });

  it('a juz under half timed: its time spread from the pages that were, "about", and how many were', () => {
    const v = oneNumber(input({ sources: { ...none, revised: [rev(1, 52, juz(30)), rev(2, 9, juz(29).slice(0, 5))] } }), { kind: 'revise', thing: { of: 'juz', n: 29 } });
    // Nine minutes over five pages, for its twenty.
    expect(v.answer.minutes).toBeCloseTo(36, 5);
    expect(v.answer).toMatchObject({ about: true, spread: true, pages: { have: 20, timed: 5 } });
  });

  it('a surah with one page of its many timed still has a time, spread and marked as such', () => {
    // Al-Baqarah is pages 2–49; one of them timed at 3 minutes.
    const v = oneNumber(input({ sources: { ...none, revised: [rev(1, 3, [10])] }, memorized: Array.from({ length: 48 }, (_, i) => i + 2) }), { kind: 'revise', thing: { of: 'surah', n: 2 } });
    expect(v.answer.spread).toBe(true);
    expect(v.answer.pages?.timed).toBe(1);
    expect(v.answer.minutes).toBeGreaterThan(100);
  });
});

describe('placesOf', () => {
  it('revising: every juz memorized, timed or not', () => {
    const v = oneNumber(input({ sources: { ...none, revised: [rev(1, 52, juz(30))] } }), { kind: 'revise', thing: { of: 'juz', n: 29 } });
    expect(v.places.juz).toEqual([29, 30]);
    expect(v.thing).toEqual({ of: 'juz', n: 29 });
    expect(v.answer.minutes).toBeNull();
    expect(v.answer.pages?.timed).toBe(0);
  });
});

describe('bigTime', () => {
  it('minutes, whole hours, hours and minutes', () => {
    expect(bigTime(50)).toEqual([{ n: 50, unit: 'min' }]);
    expect(bigTime(120)).toEqual([{ n: 2, unit: 'h' }]);
    expect(bigTime(65)).toEqual([
      { n: 1, unit: 'h' },
      { n: 5, unit: 'min' },
    ]);
  });
});
