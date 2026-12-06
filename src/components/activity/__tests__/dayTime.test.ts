// The day card's time is the day's whole time (ACT-64; Majd, Dec 5 2026: "the time shown on today's card should've been that time spent
// in my recording, id imagine it'd be additive so it'd just add up all the time spent from today's journal and it'd be mindful of
// duplicates").
import { dayFacts } from '../dayFacts';

const DAY = '2026-12-05';
const base = { revised: [], memorized: [], read: [], noteDays: new Set<string>() };
const revised = (minutes: number | null) => ({ day: DAY, countsFor: DAY, pages: [1, 2, 3], assigned: [1, 2, 3, 4, 5], minutes });

describe('[ACT-64] the day card’s time', () => {
  it('the revision’s, the timed readings’ and the memorizing worked on, added up', () => {
    const facts = dayFacts(DAY, { ...base, revised: [revised(25)], read: [{ day: DAY, pages: [50], minutes: 10 }], worked: new Map([[DAY, 7]]) }, 0, undefined);
    expect(facts.time).toBe('42 min');
  });

  it('a revision alone says its own; one other kind alone says it on its own line, not twice', () => {
    expect(dayFacts(DAY, { ...base, revised: [revised(25)] }, 0, undefined).time).toBe('25 min');
    expect(dayFacts(DAY, { ...base, read: [{ day: DAY, pages: [50], minutes: 10 }] }, 0, undefined).time).toBeNull();
    expect(dayFacts(DAY, { ...base, revised: [revised(null)] }, 0, undefined).time).toBeNull();
  });
});
