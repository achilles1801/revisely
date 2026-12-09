// The day card's time is the day's whole time (ACT-64; Majd, Dec 5 2026: "the time shown on today's card should've been that time spent
// in my recording, id imagine it'd be additive so it'd just add up all the time spent from today's journal and it'd be mindful of
// duplicates"; Dec 7: "idk what numbers on there to add up to give me 24"): each kind's figure in the day, the takes' less what of them
// a timer counted already.
import { dayFacts } from '../dayFacts';
import { takesAddByDay, takesAddMinutes } from '../../../lib/time/dayTime';

const DAY = '2026-12-05';
const base = { revised: [], memorized: [], read: [], noteDays: new Set<string>() };
const revised = (minutes: number | null) => ({ day: DAY, countsFor: DAY, pages: [1, 2, 3], assigned: [1, 2, 3, 4, 5], minutes });

describe('[ACT-64] the day card’s time', () => {
  it('the revision’s, the timed readings’ and the memorizing worked on, added up', () => {
    const facts = dayFacts(DAY, { ...base, revised: [revised(25)], read: [{ day: DAY, pages: [50], minutes: 10 }], worked: new Map([[DAY, 7]]) }, 0, undefined);
    expect(facts.time).toBe('42 min');
  });

  it('Majd’s Dec 8: Revised 28 and Memorized 24 make 52, his memorizing counted on a day something was marked', () => {
    const memorized = [{ day: DAY, pages: [284], verses: [17019] }];
    const facts = dayFacts(DAY, { ...base, revised: [revised(28)], memorized, worked: new Map(), memorizing: new Map([[DAY, 24]]) }, 0, undefined);
    expect(facts.time).toBe('52 min');
    // Before Dec 9 2026 a marked day's memorizing was left out: 28.
    expect(dayFacts(DAY, { ...base, revised: [revised(28)], memorized, worked: new Map() }, 0, undefined).time).toBe('28 min');
  });

  it('memorizing alone on a marked day says its time on the card (its line has none); worked on says it on its own line', () => {
    const memorized = [{ day: DAY, pages: [284], verses: [17019] }];
    expect(dayFacts(DAY, { ...base, memorized, memorizing: new Map([[DAY, 24]]) }, 0, undefined).time).toBe('24 min');
    const worked = dayFacts(DAY, { ...base, worked: new Map([[DAY, 7]]), memorizing: new Map([[DAY, 7]]) }, 0, undefined);
    expect(worked.time).toBeNull();
    expect(worked.extras.map((e) => e.text)).toEqual(['Worked on · 7 min']);
  });

  it('a revision alone says its own; one other kind alone says it on its own line, not twice', () => {
    expect(dayFacts(DAY, { ...base, revised: [revised(25)] }, 0, undefined).time).toBe('25 min');
    expect(dayFacts(DAY, { ...base, read: [{ day: DAY, pages: [50], minutes: 10 }] }, 0, undefined).time).toBeNull();
    expect(dayFacts(DAY, { ...base, revised: [revised(null)] }, 0, undefined).time).toBeNull();
  });

  it('Majd’s Dec 6: the revision’s timers 3 and 15, the takes 1 and 5 beside them: 24 in all, every minute a row', () => {
    const at = (h: number, m: number) => Date.UTC(2026, 11, 6, h, m);
    const timers = [
      { from: at(22, 12), to: at(22, 15) },
      { from: at(30, 45), to: at(31, 1) },
    ];
    const takes = [
      { from: at(29, 29), to: at(29, 34) },
      { from: at(30, 44), to: at(30, 45) },
    ];
    const adds = takesAddMinutes(takes, 6, timers);
    expect(adds).toBe(6);
    expect(dayFacts(DAY, { ...base, revised: [revised(18)] }, 2, undefined, adds).time).toBe('24 min');
  });

  it('a take under a timer counts once: what of it the timer counted already comes off', () => {
    const at = (m: number) => Date.UTC(2026, 11, 5, 15, m);
    // A 5-minute take inside a 20-minute timer, and 3 of a 4-minute one under a timed reading's end.
    expect(takesAddMinutes([{ from: at(5), to: at(10) }], 5, [{ from: at(0), to: at(20) }])).toBe(0);
    expect(takesAddMinutes([{ from: at(28), to: at(32) }], 4, [{ from: at(20), to: at(31) }])).toBe(1);
    // Nothing timed that day: all of them.
    expect(takesAddMinutes([{ from: at(0), to: at(5) }], 5, [])).toBe(5);
  });

  it('takes alone say the day’s time (their own line says only how many)', () => {
    expect(dayFacts(DAY, base, 2, undefined, 6).time).toBe('6 min');
    expect(dayFacts(DAY, { ...base, revised: [revised(null)] }, 2, undefined, 6).time).toBe('6 min');
  });

  it('Majd’s Dec 7: takes made in the revision are its rows, so the card adds none of them again: 23, as Revised says', () => {
    const at = (h: number, m: number) => Date.UTC(2026, 11, 8, h, m);
    const takes = new Map([
      [
        '2026-12-07',
        [
          { id: 'k1', from: at(9, 7), to: at(9, 7) + 315_000, minutes: 5 },
          { id: 'k2', from: at(9, 13), to: at(9, 13) + 438_000, minutes: 7 },
          // One recited in the reader later, apart from the revision: the card adds it.
          { id: 'k3', from: at(11, 0), to: at(11, 2), minutes: 2 },
        ],
      ],
    ]);
    const revision = {
      date: '2026-12-07',
      timed: [
        { id: 'take:k1', from: at(9, 7), to: at(9, 7) + 315_000 },
        { id: 'take:k2', from: at(9, 13), to: at(9, 13) + 438_000 },
        { id: 't1', from: at(9, 23), to: at(9, 34) },
      ],
    };
    const adds = takesAddByDay(takes, [revision], []).get('2026-12-07')!;
    expect(adds).toBe(2);
    expect(dayFacts('2026-12-07', { ...base, revised: [{ ...revised(23), day: '2026-12-07', countsFor: '2026-12-07' }] }, 3, undefined, adds).time).toBe('25 min');
    expect(takesAddByDay(new Map([['2026-12-07', takes.get('2026-12-07')!.slice(0, 2)]]), [revision], []).get('2026-12-07')).toBe(0);
  });
});
