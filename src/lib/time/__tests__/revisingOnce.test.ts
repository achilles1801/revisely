// A revision's time counts each moment once (SESS-11; Majd, Dec 5 2026: "i did mistake detection for my revision session which already
// accounts for the time i spent ... id imagine it'd be additive so it'd just add up all the time spent ... and it'd be mindful of
// duplicates").
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { OutboxOp } from '../../offline/ops';
import { resetAdoptedForTests } from '../../offline/reset';
import { addCounted, covered, flushTime, resetRevisingForTests, takeEnded, timerEnded } from '../revising';

const UID = 'u1';
const DAY = '2026-12-05';
const M = 60_000;
const at = (m: number) => Date.UTC(2026, 11, 5, 15, 0) + m * M;

let has = 0;
const queue = async (op: OutboxOp) => {
  if (op.kind === 'session.time' && has < op.atLeast) has += op.minutes;
};
const flush = () => flushTime(UID, DAY, () => has, queue);
const timer = (id: string, from: number, to: number) => ({
  id,
  session: { date: DAY, startedAt: from, endedAt: to, durationSeconds: (to - from) / 1000, mode: 'stopwatch' as const, targetSeconds: null, pages: [], pagesVisited: [] },
});

beforeEach(async () => {
  await AsyncStorage.clear();
  resetAdoptedForTests();
  resetRevisingForTests();
  has = 0;
});

describe('[SESS-11] a revision’s time, each moment once', () => {
  it('a take made in it is its time, with the timer off and time not counted', async () => {
    await takeEnded(UID, DAY, { id: 'k1', from: at(0), to: at(12) });
    await flush();
    expect(has).toBe(12);
  });

  it('the timer over a take: the timer adds only the time outside it, whichever ends first', async () => {
    await takeEnded(UID, DAY, { id: 'k1', from: at(10), to: at(22) });
    await timerEnded(UID, DAY, timer('t1', at(0), at(88)), [], [[at(0), at(88)]]);
    await flush();
    expect(has).toBe(88);

    resetRevisingForTests();
    await AsyncStorage.clear();
    has = 0;
    await timerEnded(UID, DAY, timer('t1', at(0), at(88)), [], [[at(0), at(88)]]);
    await takeEnded(UID, DAY, { id: 'k1', from: at(10), to: at(22) });
    await flush();
    expect(has).toBe(88);
  });

  it('a take partly outside the timer adds what is outside; a pause in the timer is outside it', async () => {
    await timerEnded(UID, DAY, timer('t1', at(0), at(40)), [], [
      [at(0), at(10)],
      [at(20), at(40)],
    ]);
    await takeEnded(UID, DAY, { id: 'k1', from: at(5), to: at(25) });
    await flush();
    expect(has).toBe(40);
  });

  it('time counted while a take ran counts once; counted after it, what is outside it', async () => {
    await addCounted(UID, DAY, 8 * M, false, { at: at(8) });
    await takeEnded(UID, DAY, { id: 'k1', from: at(2), to: at(14) });
    await addCounted(UID, DAY, 6 * M, false, { at: at(16) });
    await flush();
    // 0–8 counted, 2–14 the take, 10–16 counted: 0 to 16.
    expect(has).toBe(16);
  });

  it('the same take written twice (its marks changed after) counts once', async () => {
    await takeEnded(UID, DAY, { id: 'k1', from: at(0), to: at(5) });
    await takeEnded(UID, DAY, { id: 'k1', from: at(0), to: at(5) });
    await flush();
    expect(has).toBe(5);
  });

  it('covered counts each moment once', () => {
    expect(covered([{ id: 'a', from: 0, to: 10 }, { id: 'b', from: 5, to: 15 }, { id: 'c', from: 20, to: 25 }])).toBe(20);
  });
});
