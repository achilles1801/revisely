// A stopwatch left running with nobody there stops by itself (SESS-13; Majd, Dec 5 2026: "i left and forgot to end the timer so when i
// came back it was still going").
import { elapsedMs, pauseTimer, resumeTimer, signTimer, startTimer, stopIfAway, timerStill } from '../readingTimer';

const MIN = 60_000;
const at = (m: number) => Date.UTC(2026, 11, 5, 9, 0) + m * MIN;

describe('[SESS-13] a stopwatch with nobody there stops by itself', () => {
  it('stops at the last sign plus 10 minutes, with what it had then, and says so', () => {
    const t = signTimer(startTimer('stopwatch', null, '2026-12-05', at(0)), at(4));
    expect(stopIfAway(t, at(14))).toBe(t);
    const stopped = stopIfAway(t, at(90));
    expect(stopped.runningSince).toBeNull();
    expect(elapsedMs(stopped, at(200))).toBe(14 * MIN);
    expect(stopped.away).toEqual({ at: at(14), ms: 14 * MIN });
  });

  it('started on the memorizing page, 20 minutes, as time counted there waits', () => {
    const t = startTimer('stopwatch', null, '2026-12-05', at(0), 'memorizing');
    expect(timerStill(t)).toBe(20 * MIN);
    expect(stopIfAway(t, at(19)).runningSince).not.toBeNull();
    expect(stopIfAway(t, at(60)).away).toEqual({ at: at(20), ms: 20 * MIN });
  });

  it('a pause and its resume: the time paused is never counted, and resuming is a sign', () => {
    const paused = pauseTimer(startTimer('stopwatch', null, '2026-12-05', at(0)), at(5));
    const resumed = resumeTimer(paused, at(30));
    expect(resumed.sign).toBe(at(30));
    const stopped = stopIfAway(resumed, at(100));
    expect(stopped.away).toEqual({ at: at(40), ms: 15 * MIN });
    // Resumed after stopping by itself: the note goes, and it counts on from there.
    const again = resumeTimer(stopped, at(120));
    expect(again.away).toBeNull();
    expect(elapsedMs(again, at(125))).toBe(20 * MIN);
  });

  it('a timer of a set length ends at its length, as it always has; paused, nothing changes', () => {
    const timed = startTimer('countDown', 30 * 60, '2026-12-05', at(0));
    expect(stopIfAway(timed, at(25))).toBe(timed);
    const paused = pauseTimer(startTimer('stopwatch', null, '2026-12-05', at(0)), at(3));
    expect(stopIfAway(paused, at(500))).toBe(paused);
  });

  it('a timer kept before signs were: from when it last started running', () => {
    const { sign: _sign, ...old } = startTimer('stopwatch', null, '2026-12-05', at(0));
    expect(stopIfAway(old, at(60)).away).toEqual({ at: at(10), ms: 10 * MIN });
  });
});
