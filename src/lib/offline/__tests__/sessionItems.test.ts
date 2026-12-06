// SYNC-9: Activity lays a revision session changed on this phone over the items it read, from the session as the phone
// holds it, so a session finished shows at once whatever waits ahead of it in the outbox.

import { overlaySessions, type OutboxEntry, type OutboxOp } from '../ops';
import { overlayDayItems, type DayItems } from '../dayItems';
import { isSessionItem, overlaySessionItems, sessionDaysIn, type SessionOf } from '../sessionItems';
import type { FirestoreSession } from '../../../types/firestore';

const DAY = '2026-12-05';
const AT = Date.parse('2026-12-05T02:20:45Z');
const entry = (op: OutboxOp, id = `e${Math.random()}`): OutboxEntry => ({ id, op, at: AT });
const add = (over: Partial<Extract<OutboxOp, { kind: 'session.add' }>> = {}): OutboxOp => ({
  kind: 'session.add',
  date: DAY,
  assignedPages: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  pagesRevised: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  pagesSkipped: [],
  weaknessUpdates: [],
  durationAtLeast: 0,
  ...over,
});
const take: OutboxOp = {
  kind: 'reciteMemory.put',
  record: {
    id: 't1',
    kind: 'take',
    take: null,
    createdAt: AT - 256_000,
    rev: AT,
    day: DAY,
    level: 'words',
    hidden: false,
    from: 1,
    to: 300,
    secs: 256,
    mistakes: 0,
    tajweed: 0,
    unclear: 0,
    accuracy: 1,
    marks: [],
    passed: [],
    recordingId: null,
  },
};
/** The session as AppContext's sessionFor gives it: the account's sessions with the waiting changes in. */
const holding =
  (sessions: FirestoreSession[], entries: OutboxEntry[]): SessionOf =>
  (day) =>
    overlaySessions(sessions, entries).find((s) => s.id === day) ?? null;
const read = (over: Partial<DayItems> = {}): DayItems => ({
  revisions: [],
  memorized: [],
  reads: [],
  doneAhead: [],
  ...over,
});

describe('a revision session changed on this phone, in Activity (SYNC-9)', () => {
  it('finds the days a change touches, and tells a session’s items from pages added by hand', () => {
    expect(
      sessionDaysIn([
        entry(take),
        entry(add()),
        entry({
          kind: 'session.edit',
          id: '2026-12-04',
          addRevised: [],
          removeRevised: [],
          pagesSkipped: [],
          durationMinutes: 0,
          weaknessUpdates: [],
          checked: [],
        } as OutboxOp),
      ]),
    ).toEqual([DAY, '2026-12-04']);
    expect(isSessionItem({ id: DAY, day: DAY }, DAY)).toBe(true);
    expect(isSessionItem({ id: `${DAY}-ahead-2026-12-06`, day: DAY }, DAY)).toBe(true);
    expect(isSessionItem({ id: `manual-${DAY}-1`, day: DAY }, DAY)).toBe(false);
  });

  it('the day shows the session finished while a take’s record waits ahead of it', () => {
    const entries = [entry(take), entry(add())];
    const shown = overlayDayItems(read(), entries, DAY, 'u1', holding([], entries));
    expect(shown.revisions).toEqual([
      expect.objectContaining({
        id: DAY,
        day: DAY,
        countsFor: DAY,
        pages: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
        skipped: [],
      }),
    ]);
  });

  it('replaces the session’s item the server sent before, and keeps pages added by hand', () => {
    const entries = [entry(add())];
    const before = read({
      revisions: [
        {
          id: DAY,
          day: DAY,
          countsFor: DAY,
          pages: [1, 2, 3],
          skipped: [],
          assigned: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
          minutes: null,
        },
        { id: `manual-${DAY}-1`, day: DAY, countsFor: DAY, pages: [40], skipped: [], assigned: [], minutes: null },
      ],
    });
    const server: FirestoreSession = {
      id: DAY,
      date: DAY,
      assignedPages: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      pagesRevised: [1, 2, 3],
      pagesSkipped: [],
      weaknessUpdates: [],
      durationMinutes: 0,
    } as unknown as FirestoreSession;
    const shown = overlayDayItems(before, entries, DAY, 'u1', holding([server], entries));
    expect(shown.revisions.map((r) => [r.id, r.pages.length])).toEqual([
      [`manual-${DAY}-1`, 1],
      [DAY, 10],
    ]);
  });

  it('a day the phone can’t tell keeps what was read, and nothing changes without a session change', () => {
    const before = read({
      revisions: [{ id: DAY, day: DAY, countsFor: DAY, pages: [1], skipped: [], assigned: [], minutes: null }],
    });
    expect(overlayDayItems(before, [entry(add())], DAY, 'u1', () => undefined)).toBe(before);
    expect(overlayDayItems(before, [entry(take)], DAY, 'u1', () => null)).toBe(before);
  });

  it('pages revised ahead show on the day they count for', () => {
    const entries = [
      entry(add({ date: '2026-12-04', pagesRevised: [11, 12], assignedPages: [1, 2], ahead: { [DAY]: [11, 12] } })),
    ];
    const shown = overlayDayItems(read(), entries, DAY, 'u1', holding([], entries));
    expect(shown.doneAhead).toEqual([{ fromDay: '2026-12-04', pages: [11, 12] }]);
  });

  it('the Activity page’s items: the session laid over, in the page’s own shape', () => {
    const entries = [entry(take), entry(add())];
    const items = [{ id: `manual-${DAY}-1`, day: DAY, extra: true }];
    const out = overlaySessionItems(items, entries, holding([], entries), 'u1', (i) => ({
      id: i.id,
      day: i.day,
      extra: false,
    }));
    expect(out).toEqual([
      { id: `manual-${DAY}-1`, day: DAY, extra: true },
      { id: DAY, day: DAY, extra: false },
    ]);
  });
});
