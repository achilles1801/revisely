// The day Gaps and Consistency count from (ACT-31): the first revision, when it is known to be the first.
import { countedFrom, type CountedFromInput } from '../countedFrom';

const TODAY = '2026-11-28';
const items = (...days: string[]) => days.map((day) => ({ day, pages: [582] }));
const of = (o: Partial<CountedFromInput>) =>
  countedFrom({ revised: [], read: [], itemsFrom: '2026-08-30', today: TODAY, firstDay: '2026-11-01', logs: [], logsRead: 100, lastRevisedOn: new Map(), ...o });

describe('[ACT-31] the day Gaps and Consistency count from', () => {
  it('every item read: the first day revised, and the first revised or read', () => {
    expect(of({ revised: items('2026-11-12', '2026-11-09') })).toEqual({ revised: '2026-11-09', active: '2026-11-09' });
    expect(of({ revised: items('2026-11-09'), read: [{ day: '2026-11-04' }] })).toEqual({ revised: '2026-11-09', active: '2026-11-04' });
    // A session with nothing revised isn't a revision, and nothing from tomorrow counts.
    expect(of({ revised: [{ day: '2026-11-03', pages: [] }, ...items('2026-11-09', '2026-11-30')], read: [{ day: '2026-11-30' }] }).revised).toBe('2026-11-09');
  });

  it('nothing on record: today; a page or a session on record with no item isn’t known', () => {
    expect(of({})).toEqual({ revised: TODAY, active: TODAY });
    expect(of({ read: [{ day: '2026-11-20' }] })).toEqual({ revised: TODAY, active: '2026-11-20' });
    expect(of({ lastRevisedOn: new Map([[582, '2026-11-10']]) })).toEqual({ revised: null, active: null });
    expect(of({ logs: [{ date: '2026-11-10' }] }).revised).toBeNull();
  });

  it('an account older than the items read: the first of them only when no session and no page’s last revision is older', () => {
    const late = { firstDay: '2026-03-01', revised: items('2026-11-18', '2026-11-19'), logs: [{ date: '2026-11-18' }, { date: '2026-11-19' }] };
    expect(of(late)).toEqual({ revised: '2026-11-18', active: null });
    // A page last revised, or a session, before them; more sessions than the app reads; none held at all.
    expect(of({ ...late, lastRevisedOn: new Map([[3, '2026-05-01']]) }).revised).toBeNull();
    expect(of({ ...late, logs: [...late.logs, { date: '2026-06-01' }] }).revised).toBeNull();
    expect(of({ ...late, logsRead: 2 }).revised).toBeNull();
    expect(of({ ...late, logs: [] }).revised).toBeNull();
    // The account's first day not known: the same care.
    expect(of({ ...late, firstDay: null, logs: [] }).revised).toBeNull();
    // Nothing in the items read, whatever came before.
    expect(of({ ...late, revised: [] }).revised).toBeNull();
  });
});
