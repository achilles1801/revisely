// [MEM-16] What the memorizing page marks: the memorized ayahs of the surah in hand, and where they stopped.
import { ayahsOnPage } from '../../ayahKeys';
import { memorizingMarks } from '../pageMarks';

const keys = (refs: { sura: number; ayah: number }[]) => refs.map((r) => r.sura * 1000 + r.ayah);
// Al-Isra begins on page 282 (madani1405); An-Nahl ends there.
const isra1 = { pageNumber: 282, status: 'in_progress' as const, verses: [17001] };

describe('[MEM-16] the memorizing page’s marks', () => {
  it('washes what is memorized of the surah he chose, and stops at the next ayah', () => {
    const m = memorizingMarks([isra1], [281, 282, 283], 17);
    expect(keys(m.memorized)).toEqual([17001]);
    expect(m.stop).toEqual({ page: 282, sura: 17, ayah: 2 });
  });

  it('with none chosen, any surah begun and not memorized whole is in hand', () => {
    const m = memorizingMarks([isra1], [282], null);
    expect(keys(m.memorized)).toEqual([17001]);
    expect(m.stop).toMatchObject({ sura: 17, ayah: 2 });
  });

  it('a surah memorized whole is left as printed; nothing begun, no stop', () => {
    const nahlEnd = { pageNumber: 282, status: 'in_progress' as const, verses: ayahsOnPage(282).filter((k) => Math.floor(k / 1000) === 16) };
    const nahl = Array.from({ length: 14 }, (_, i) => ({ pageNumber: 267 + i, status: 'memorized' as const }));
    const m = memorizingMarks([...nahl, { pageNumber: 281, status: 'memorized' as const }, nahlEnd], [282], null);
    expect(m.memorized).toEqual([]);
    expect(m.stop).toBeNull();
  });

  it('the stop only where it is shown', () => {
    expect(memorizingMarks([isra1], [290], 17).stop).toBeNull();
  });
});
