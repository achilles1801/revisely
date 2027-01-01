import type { User, UserPage } from '../../types';
import { alsoTomorrow, comesUpIn, todayHoldsOtherPages, waitingPastTomorrow } from '../addedToPlan';

const memorized = Array.from({ length: 40 }, (_, i) => ({ pageNumber: i + 1, status: 'memorized' }) as UserPage);
const context = { revisionDate: new Date(2026, 10, 25), memorized };
const planned = (days: number[][], carryOver: User['carryOver'] = null) =>
  ({ id: 'u', dailyPageCapacity: 3, carryOver, customPlan: { days, direction: 'forward', cycleStartDate: '2026-11-25' } }) as unknown as User;

describe('[MEM-6] pages added to a plan, once saved', () => {
  it('says the first and the last day they come up; none of them planned, none', () => {
    const user = planned([[1, 2], [3, 4], [5, 6], [7]]);
    expect(comesUpIn(user, [4, 7], context)).toEqual({ first: 1, last: 3 });
    expect(comesUpIn(user, [30], context)).toBeNull();
  });

  it('those that come today (today switched to a new plan) or tomorrow don’t go first tomorrow too', () => {
    const user = planned([[1, 2], [3, 4], [5, 6]]);
    expect(waitingPastTomorrow(user, [2, 4], context)).toEqual([]);
    expect(alsoTomorrow(user, [2, 4], context)).toBe(user);
    expect(alsoTomorrow(user, [2, 4, 6], context).carryOver).toEqual({ day: '2026-11-26', pages: [6], skip: 0, source: 'insights' });
  });

  it('a page taken out of the days again before Save doesn’t go tomorrow', () => {
    expect(waitingPastTomorrow(planned([[1, 2], [3, 4], [5, 6]]), [6, 9], context)).toEqual([6]);
  });

  it('go in front of the pages already first tomorrow, none twice', () => {
    const user = planned([[1, 2], [3, 4], [5, 6], [7, 8]], { day: '2026-11-26', pages: [8], skip: 0, source: 'insights' });
    expect(alsoTomorrow(user, [6, 8], context).carryOver?.pages).toEqual([6, 8]);
  });

  it('today holds other pages with leftovers or pages from Insights, not when a jump or a new plan holds it', () => {
    const today = '2026-11-25';
    expect(todayHoldsOtherPages(planned([[1]], { day: today, pages: [9], skip: 1, from: { 9: '2026-11-24' } }), context.revisionDate)).toBe(true);
    expect(todayHoldsOtherPages(planned([[1]], { day: today, pages: [9], skip: 0, source: 'insights' }), context.revisionDate)).toBe(true);
    expect(todayHoldsOtherPages(planned([[1]], { day: today, pages: [9], skip: 0 }), context.revisionDate)).toBe(false);
    expect(todayHoldsOtherPages(planned([[1]], { day: '2026-11-26', pages: [9], skip: 0, source: 'insights' }), context.revisionDate)).toBe(false);
  });
});
