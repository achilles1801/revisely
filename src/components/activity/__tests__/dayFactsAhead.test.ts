// The day card beside a figure that counts pages revised ahead (ACT-32, AHEAD-2; Majd, Dec 14 2026: "reading 9/10 makes it
// seem like i missed a page today"): "10 of 10", and which pages were revised ahead, and when.
import { aheadWords, dayFacts } from '../dayFacts';

const SUN = '2026-12-13';
const plan = [573, 574, 575, 576, 577, 578, 579, 580, 581, 582];
const base = { memorized: [], read: [], noteDays: new Set<string>() };
const sunday = { day: SUN, countsFor: SUN, pages: plan.slice(1), assigned: plan, minutes: 49 };

describe('[ACT-32] [AHEAD-2] the day card with a page revised ahead', () => {
  it('Majd’s Sunday: 10 of 10, its ring full, and “1 page revised ahead on Saturday” first among the facts', () => {
    const facts = dayFacts(SUN, { ...base, revised: [{ day: '2026-12-12', countsFor: SUN, pages: [573], minutes: null }, sunday] }, 3, undefined);
    expect(facts.revised).toMatchObject({ share: 1, figure: '10 of 10', pages: plan.slice(1) });
    expect(facts.extras[0]).toEqual({
      key: 'ahead',
      text: '1 page revised ahead on Saturday',
      lines: ['1 page revised ahead on Saturday', '1 revised ahead on Sat', '1 revised ahead'],
    });
  });

  it('none revised ahead: no such line', () => {
    const facts = dayFacts(SUN, { ...base, revised: [sunday] }, 0, undefined);
    expect(facts.revised?.figure).toBe('9 of 10');
    expect(facts.extras.some((e) => e.key === 'ahead')).toBe(false);
  });

  it('a week or more before: its date; on two days: how many alone', () => {
    expect(aheadWords(SUN, [{ day: '2026-12-05', pages: [573, 574] }])).toEqual([
      '2 pages revised ahead on 5 December',
      '2 revised ahead on 5 Dec',
      '2 revised ahead',
    ]);
    expect(aheadWords(SUN, [{ day: '2026-12-11', pages: [573] }, { day: '2026-12-12', pages: [574, 575] }])).toEqual(['3 pages revised ahead', '3 revised ahead']);
  });
});
