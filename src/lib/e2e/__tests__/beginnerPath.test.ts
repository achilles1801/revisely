// The E2E build's link for the beginner path (src/lib/e2e/beginnerPath.ts; 25-beginner-picker.yaml): on and off, read by
// beginnerPathEnabled in an E2E build only (25-beginner-picker's screenshots show it there).

import { e2eBeginnerPathOn, handleBeginnerPathLink } from '../beginnerPath';
import { beginnerPathEnabled } from '../../release/beginnerPath';
import { storeAppBefore105 } from '../../release/testing';

// Written for the store app's screens before 1.0.5: they stay tested, switched off (lib/release/testing).
beforeEach(() => storeAppBefore105(true));
afterEach(() => storeAppBefore105(false));

describe('e2e/beginner-path', () => {
  let log: jest.SpyInstance;
  beforeEach(() => {
    log = jest.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => {
    log.mockRestore();
    handleBeginnerPathLink('revisely://e2e/beginner-path?on=0');
  });

  it('turns it on and off, and takes no other link', () => {
    expect(e2eBeginnerPathOn()).toBe(false);
    expect(handleBeginnerPathLink('revisely://e2e/beginner-path?on=1')).toBe(true);
    expect(e2eBeginnerPathOn()).toBe(true);
    expect(handleBeginnerPathLink('revisely://e2e/beginner-path?on=0')).toBe(true);
    expect(e2eBeginnerPathOn()).toBe(false);
    expect(handleBeginnerPathLink('revisely://e2e/home-v3?on=1')).toBe(false);
  });

  it('never turns it on outside an E2E build (the bundler inlines the build’s variables, so under tests it stays off)', () => {
    handleBeginnerPathLink('revisely://e2e/beginner-path?on=1');
    expect(beginnerPathEnabled()).toBe(false);
  });
});
