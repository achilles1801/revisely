// A revision's timers, each a row in its day (ACT-64; Majd, Dec 5 2026: "aside from not even seeing the timed session, i don't believe
// there's a way to edit it either").
import { applySessionTime, applySessionTimed } from '../ops';
import type { FirestoreSession, TimedSitting } from '../../../types/firestore';

const row = (id: string, minutes: number, added = minutes): TimedSitting => ({ id, from: 1, to: 2, minutes, added });
const session = (over: Partial<FirestoreSession> = {}) =>
  ({
    id: '2026-12-05',
    date: '2026-12-05',
    durationMinutes: 40,
    timed: [row('t1', 30, 25)],
    ...over,
  }) as FirestoreSession;

describe('[ACT-64] a revision’s timers as rows', () => {
  it('a timer’s minutes edited: the revision’s change by as much, and what it added with them', () => {
    const edited = applySessionTimed(session(), { kind: 'session.timed', id: '2026-12-05', entry: 't1', minutes: 20 })!;
    expect(edited.durationMinutes).toBe(30);
    expect(edited.timed).toEqual([row('t1', 20, 15)]);
    // Never below none.
    expect(
      applySessionTimed(session({ durationMinutes: 5 }), {
        kind: 'session.timed',
        id: '2026-12-05',
        entry: 't1',
        minutes: 1,
      })!.durationMinutes,
    ).toBeNull();
  });

  it('deleted: what it added comes off, and its row goes; one not there changes nothing', () => {
    const gone = applySessionTimed(session(), { kind: 'session.timed', id: '2026-12-05', entry: 't1', minutes: null })!;
    expect(gone.durationMinutes).toBe(15);
    expect(gone.timed).toEqual([]);
    const same = session();
    expect(applySessionTimed(same, { kind: 'session.timed', id: '2026-12-05', entry: 'nope', minutes: 3 })).toBe(same);
  });

  it('rows come with the day’s time, by id: sent twice, one row', () => {
    const op = {
      kind: 'session.time' as const,
      id: '2026-12-05',
      minutes: 5,
      atLeast: 45,
      pages: [],
      timed: [row('t2', 5)],
    };
    const once = applySessionTime(session(), op)!;
    expect(once.timed!.map((x) => x.id)).toEqual(['t1', 't2']);
    expect(applySessionTime(once, op)!.timed!.map((x) => x.id)).toEqual(['t1', 't2']);
  });
});
