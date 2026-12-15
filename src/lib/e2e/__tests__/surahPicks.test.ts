// The E2E build's link for the memorized pickers by the ayah (src/lib/e2e/surahPicks.ts; 26-memorized-by-ayah.yaml).

import { e2eSurahPicksOn, handleSurahPicksLink } from '../surahPicks';
import { surahPicksByAyahEnabled } from '../../release/surahPicksByAyah';
import { storeAppBefore105 } from '../../release/testing';

// Written for the store app's screens before 1.0.5: they stay tested, switched off (lib/release/testing).
beforeEach(() => storeAppBefore105(true));
afterEach(() => storeAppBefore105(false));

describe('e2e/surah-picks', () => {
  let log: jest.SpyInstance;
  beforeEach(() => {
    log = jest.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => {
    log.mockRestore();
    handleSurahPicksLink('revisely://e2e/surah-picks?on=0');
  });

  it('turns it on and off, and takes no other link', () => {
    expect(e2eSurahPicksOn()).toBe(false);
    expect(handleSurahPicksLink('revisely://e2e/surah-picks?on=1')).toBe(true);
    expect(e2eSurahPicksOn()).toBe(true);
    expect(handleSurahPicksLink('revisely://e2e/beginner-path?on=1')).toBe(false);
  });

  it('never turns it on outside an E2E build (under tests it stays off)', () => {
    handleSurahPicksLink('revisely://e2e/surah-picks?on=1');
    expect(surahPicksByAyahEnabled()).toBe(false);
  });
});
