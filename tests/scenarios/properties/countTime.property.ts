// How a revision's time is counted (BEHAVIOUR.md SESS-10, SESS-11): whatever they do, and whenever it is saved or the app closes.
import { minutesShown } from '../../../src/lib/time/minutes';
import AsyncStorage from '@react-native-async-storage/async-storage';
import fc from 'fast-check';
import { applySessionTime, mergeSessionAdd, overlaySessions, type OutboxEntry, type OutboxOp } from '../../../src/lib/offline/ops';
import { MAX_STILL, pauseClock, resumeClock, signOn, startClock, takeFrom, type Clock } from '../../../src/lib/time/clock';
import { addCounted, flushTime, resetRevisingForTests } from '../../../src/lib/time/revising';
import type { FirestoreSession } from '../../../src/types/firestore';
import { runs } from './fixtures';

const S = 1000;
const M = 60 * S;
const DAY = '2026-11-25';

/** What happens, with how long before it (seconds). */
const step = fc.record({
  what: fc.constantFrom('touch', 'away', 'back', 'take', 'nothing'),
  after: fc.oneof({ weight: 6, arbitrary: fc.integer({ min: 0, max: 240 }) }, { weight: 1, arbitrary: fc.integer({ min: 600, max: 20_000 }) }),
});

it('[SESS-10] the clock: what is taken is the time in front, at most ten minutes past the last sign, never twice and never lost', () => {
  fc.assert(
    fc.property(fc.array(step, { maxLength: 60 }), fc.constantFrom(MAX_STILL.revise, MAX_STILL.memorize), (steps, still) => {
      let now = 1_800_000_000_000;
      let c: Clock = startClock(now);
      let taken = 0;
      // The same, worked out a second at a time.
      let front = true;
      let sign = now;
      let expected = 0;
      for (const s of steps) {
        for (let k = 0; k < s.after; k++) {
          if (front && now + k * S - sign < still) expected += S;
        }
        now += s.after * S;
        if (s.what === 'touch') {
          c = signOn(c, now, still);
          if (front) sign = now;
        } else if (s.what === 'away') {
          c = pauseClock(c, now, still);
          front = false;
        } else if (s.what === 'back') {
          c = resumeClock(c, now);
          if (!front) sign = now;
          front = true;
        } else if (s.what === 'take') {
          const t = takeFrom(c, now, still);
          c = t.clock;
          taken += t.ms;
        }
      }
      expect(taken + takeFrom(c, now, still).ms).toBe(expected);
    }),
    { numRuns: runs(200) },
  );
});

it('[SESS-10] [SESS-14] whatever is counted, however it is saved and wherever the app closes, the day has its whole minutes, once', async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(fc.record({ secs: fc.integer({ min: 0, max: 400 }), then: fc.constantFrom('flush', 'closed', 'closedInside', 'nothing') }), { maxLength: 25 }), fc.integer({ min: 0, max: 300 }), async (parts, before) => {
      await AsyncStorage.clear();
      resetRevisingForTests();
      let has = before;
      const queue = async (op: OutboxOp) => {
        if (op.kind === 'session.time' && has < op.atLeast) has += op.minutes;
      };
      let total = 0;
      for (const p of parts) {
        await addCounted('u', DAY, p.secs * S, false);
        total += p.secs;
        if (p.then === 'flush') await flushTime('u', DAY, () => has, queue);
        if (p.then === 'closedInside') {
          await flushTime('u', DAY, () => has, async (op) => {
            await queue(op);
            throw new Error('closed');
          }).catch(() => undefined);
        }
        if (p.then !== 'nothing' && p.then !== 'flush') resetRevisingForTests();
      }
      await flushTime('u', DAY, () => has, queue);
      // Its whole minutes (lib/time/minutes): none under 15 seconds, a minute at least from 15, then to the nearest (Majd, Dec 5 2026).
      expect(has - before).toBe(minutesShown(total));
    }),
    { numRuns: runs(80) },
  );
});

const session = (over: Partial<FirestoreSession> = {}): FirestoreSession =>
  ({ id: DAY, date: DAY, state: 'IN_PROGRESS', createdAt: null, updatedAt: null, completedAt: null, durationMinutes: null, assignedPages: [1, 2, 3], totalAssignedPages: 3, pagesRevised: [1], pagesSkipped: [], weaknessUpdates: [], completionPercentage: 33, ...over }) as unknown as FirestoreSession;

it('[SESS-10] a stretch of time sent twice counts once, changes nothing else of the day, and never leaves a minute that wasn’t there', () => {
  fc.assert(
    fc.property(fc.option(fc.integer({ min: 1, max: 600 }), { nil: null }), fc.integer({ min: 0, max: 300 }), fc.uniqueArray(fc.integer({ min: 1, max: 604 }), { maxLength: 20 }), (had, minutes, pages) => {
      const op = { kind: 'session.time' as const, id: DAY, minutes, atLeast: (had ?? 0) + minutes, pages };
      const was = session({ durationMinutes: had });
      const once = applySessionTime(was, op)!;
      expect(once.durationMinutes ?? 0).toBe((had ?? 0) + minutes);
      // The rules take minutes above 0, or none.
      expect(once.durationMinutes === null || once.durationMinutes > 0).toBe(true);
      expect(applySessionTime(once, op)).toEqual(once);
      expect({ ...once, durationMinutes: had, timedPages: undefined }).toEqual({ ...was, timedPages: undefined });
      expect(applySessionTime(null, op)).toBeNull();
      const entry = (o: OutboxOp): OutboxEntry => ({ id: 'e', op: o, at: 1 });
      expect(overlaySessions([was], [entry(op), entry(op)])[0]).toEqual(once);
      expect(overlaySessions([], [entry(op)])).toEqual([]);
    }),
    { numRuns: runs(150) },
  );
});

it('[SET-9] in Revisely Dev a page’s save leaves the day’s minutes as they are; the store app’s counts at least one, as it always has', () => {
  fc.assert(
    fc.property(fc.option(fc.integer({ min: 1, max: 600 }), { nil: null }), fc.boolean(), fc.integer({ min: 0, max: 60 }), (had, exists, add) => {
      const op = { kind: 'session.add' as const, date: DAY, assignedPages: [1, 2, 3], pagesRevised: [2], pagesSkipped: [], weaknessUpdates: [], durationAtLeast: (had ?? 0) + add, durationAdd: add };
      const before = exists ? session({ durationMinutes: had }) : null;
      expect(mergeSessionAdd(before, { ...op, untimed: true }, 1).durationMinutes).toBe(exists ? had : null);
      const store = mergeSessionAdd(before, op, 1).durationMinutes!;
      expect(store).toBe(Math.max(1, exists ? (had ?? 0) + add : (had ?? 0) + add));
    }),
    { numRuns: runs(100) },
  );
});
