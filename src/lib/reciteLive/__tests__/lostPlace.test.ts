// The take has lost the reciter's place (RECITE-46): the checker's `seek`, parsed and kept in the take's state.

import { LiveEvent, parseEvent } from '../contract';
import { applyEvent, liveConnecting, type LiveState } from '../state';

const run = (events: LiveEvent[], from: LiveState = liveConnecting()) => events.reduce(applyEvent, from);
const found: LiveEvent[] = [{ type: 'ready', take: 't1', protocol: 6 }, { type: 'locked', w: 10, s: 1, a: 1 }, { type: 'at', w: 12 }];

describe('seek', () => {
  it('is read from the checker, and anything else of it is dropped', () => {
    expect(parseEvent('{"type":"seek","on":true,"t":41.5}')).toEqual({ type: 'seek', on: true, t: 41.5 });
    expect(parseEvent('{"type":"seek","on":false}')).toEqual({ type: 'seek', on: false });
    expect(parseEvent('{"type":"seek","on":"yes"}')).toBeNull();
  });

  it('opens once the reciter has been found, and the place that moves, seek off, or a new lock closes it', () => {
    const open = run([...found, { type: 'seek', on: true, t: 30 }]);
    expect(open.lost).toEqual({ cursor: 12 });
    // Opening again changes nothing; the same `at` changes nothing.
    expect(run([{ type: 'seek', on: true }, { type: 'at', w: 12 }], open)).toBe(open);
    expect(run([{ type: 'at', w: 13 }], open).lost).toBeNull();
    expect(run([{ type: 'seek', on: false }], open).lost).toBeNull();
    expect(run([{ type: 'locked', w: 400, s: 5, a: 3, where: 'quran' }], open).lost).toBeNull();
  });

  it('never before the reciter is first found: that search is the start’s own', () => {
    const before = run([{ type: 'ready', take: 't1', protocol: 6 }, { type: 'seek', on: true }]);
    expect(before.lost ?? null).toBeNull();
  });
});
