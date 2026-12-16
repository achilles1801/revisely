// The E2E build's link for the memorized pickers by the ayah (src/lib/e2e/surahPicks.ts; 26-memorized-by-ayah.yaml).

import { e2eSurahPicksOn, handleSurahPicksLink } from '../surahPicks';
import { SURAH_PICKS_BY_AYAH_RELEASED, surahPicksByAyahEnabled } from '../../release/surahPicksByAyah';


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

  it('changes nothing outside an E2E build (the bundler inlines the build’s variables): the switch is as released', () => {
    for (const on of ['0', '1']) {
      handleSurahPicksLink('revisely://e2e/surah-picks?on=' + on);
      expect(surahPicksByAyahEnabled()).toBe(SURAH_PICKS_BY_AYAH_RELEASED);
    }
  });
});
