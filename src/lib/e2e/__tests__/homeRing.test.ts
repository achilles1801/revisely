// The E2E build's link for Home's ring (src/lib/e2e/homeRing.ts; 29-learn-new-surahs.yaml): on and off, read by
// homeRingEnabled in an E2E build only, with Home v3 on.

import { e2eHomeRingOn, handleHomeRingLink } from '../homeRing';
import { HOME_RING_RELEASED, homeRingEnabled } from '../../release/homeRing';


describe('e2e/home-ring', () => {
  let log: jest.SpyInstance;
  beforeEach(() => {
    log = jest.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => {
    log.mockRestore();
    handleHomeRingLink('revisely://e2e/home-ring?on=0');
  });

  it('turns it on and off, and takes no other link', () => {
    expect(e2eHomeRingOn()).toBe(false);
    expect(handleHomeRingLink('revisely://e2e/home-ring?on=1')).toBe(true);
    expect(e2eHomeRingOn()).toBe(true);
    expect(handleHomeRingLink('revisely://e2e/home-ring?on=0')).toBe(true);
    expect(e2eHomeRingOn()).toBe(false);
    expect(handleHomeRingLink('revisely://e2e/home-v3?on=1')).toBe(false);
  });

  it('changes nothing outside an E2E build (the bundler inlines the build’s variables): the switch is as released', () => {
    for (const on of ['0', '1']) {
      handleHomeRingLink('revisely://e2e/home-ring?on=' + on);
      expect(homeRingEnabled()).toBe(HOME_RING_RELEASED);
    }
  });
});
