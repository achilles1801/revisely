// How Not clear shows on the page (RECITE-41): the pick, and whether it is drawn while a take runs.

import { setUnclearLookForTests, unclearDrawn, unclearLook } from '../unclearLook';

afterEach(() => setUnclearLookForTests(undefined));

describe('unclearLook', () => {
  it('is amber under Jest unless a test picks another (the store app, tests and E2E builds draw it as before)', () => {
    expect(unclearLook()).toBe('amber');
    setUnclearLookForTests('under');
    expect(unclearLook()).toBe('under');
  });
});

describe('unclearDrawn', () => {
  it('only after the take: never while it runs, as amber once it has stopped', () => {
    expect(unclearDrawn('after', true)).toBe(false);
    expect(unclearDrawn('after', false)).toBe(true);
  });

  it('the other looks always draw it', () => {
    for (const look of ['under', 'amber'] as const) {
      expect(unclearDrawn(look, true)).toBe(true);
      expect(unclearDrawn(look, false)).toBe(true);
    }
  });
});
