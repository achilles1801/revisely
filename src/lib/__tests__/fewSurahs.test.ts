// A day's surahs in few words (ACT-20's sub-line; Majd's Dec 7 2026 read "Juz 15 · Yusuf to Maryam" for two pages of Yusuf, three of
// Al-Isra and five of Maryam, which says every surah between them too).
import { fewSurahs } from '../passages';

describe('[ACT-20] a day’s surahs, few', () => {
  it('pages apart name their surahs, never the ones between', () => {
    expect(fewSurahs([247, 248, 282, 283, 284, 305, 306, 307, 308, 309], undefined, 'madani1405')).toBe('Yusuf and 2 more');
    expect(fewSurahs([247, 248, 305, 306], undefined, 'madani1405')).toBe('Yusuf and Maryam');
    expect(fewSurahs([247, 248], undefined, 'madani1405')).toBe('Yusuf');
  });

  it('a page two surahs share is the surahs of what is memorized of it (MEM-24)', () => {
    // Page 235 holds Hud's end and Yusuf's start: only Yusuf's ayahs memorized there.
    const partial = new Map([[235, [12001, 12002, 12003]]]);
    expect(fewSurahs([235, 236], partial, 'madani1405')).toBe('Yusuf');
  });
});
