import { counted, MAX_STILL, pauseClock, resumeClock, signOn, startClock, takeFrom } from '../clock';

const S = 1000;
const M = 60 * S;
const STILL = MAX_STILL.revise;

describe('a clock that runs while its page is in front (SESS-10)', () => {
  it('counts seconds, not whole minutes: twenty pages of half a minute are ten minutes', () => {
    let c = startClock(0);
    let total = 0;
    for (let k = 1; k <= 20; k++) {
      const t = takeFrom(signOn(c, k * 30 * S, STILL), k * 30 * S, STILL);
      c = t.clock;
      total += t.ms;
    }
    expect(total).toBe(10 * M);
  });

  it('a break of 40 minutes with the app away adds nothing', () => {
    let c = pauseClock(signOn(startClock(0), 2 * M, STILL), 3 * M, STILL);
    expect(counted(c, 43 * M, STILL)).toBe(3 * M);
    c = resumeClock(c, 43 * M);
    expect(counted(c, 45 * M, STILL)).toBe(5 * M);
  });

  it('a phone put down on a page counts ten minutes of it, and goes on from the next touch', () => {
    let c = startClock(0);
    expect(counted(c, 2 * 60 * M, STILL)).toBe(10 * M);
    c = signOn(c, 2 * 60 * M, STILL);
    expect(counted(c, 2 * 60 * M + M, STILL)).toBe(11 * M);
  });

  it('memorizing, twenty', () => {
    expect(counted(startClock(0), 2 * 60 * M, MAX_STILL.memorize)).toBe(20 * M);
  });

  it('taken while the phone lies still, the same ten minutes are never taken twice', () => {
    let c = startClock(0);
    let total = 0;
    for (let at = 5; at <= 120; at += 5) {
      const t = takeFrom(c, at * M, STILL);
      c = t.clock;
      total += t.ms;
    }
    expect(total).toBe(10 * M);
  });

  it('paused twice, resumed twice, or the phone’s clock set back: nothing is counted that wasn’t there', () => {
    const p = pauseClock(startClock(10 * M), 11 * M, STILL);
    expect(pauseClock(p, 30 * M, STILL)).toEqual(p);
    expect(signOn(p, 30 * M, STILL)).toEqual(p);
    const r = resumeClock(p, 40 * M);
    expect(resumeClock(r, 45 * M)).toEqual(r);
    expect(counted(startClock(10 * M), 5 * M, STILL)).toBe(0);
    expect(takeFrom(startClock(10 * M), 5 * M, STILL).ms).toBe(0);
    expect(counted(pauseClock(startClock(10 * M), 5 * M, STILL), 5 * M, STILL)).toBe(0);
  });
});
