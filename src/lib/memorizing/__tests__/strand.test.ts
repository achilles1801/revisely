import { memorizingStrand, type StrandCell, type StrandItem } from '../strand';
import { ayahCount, ayahKey } from '../../ayahKeys';

const ayahs = (day: string, sura: number, from: number, to: number): StrandItem => ({
  day,
  pages: [],
  verses: Array.from({ length: to - from + 1 }, (_, i) => ayahKey(sura, from + i)),
});
/** A day as "12-04:5" (its ayahs), "+" joined to the day before, "w" worked on, "✓114" a surah finished; a gap as "gap 11-04..11-17". */
const shape = (c: StrandCell) =>
  c.kind === 'gap'
    ? `gap ${c.first.slice(5)}..${c.last.slice(5)} ${c.days}d`
    : `${c.day.slice(5)}:${c.ayahs.length}${c.joined ? '+' : ''}${c.worked ? 'w' : ''}${c.finished.map((s) => `✓${s}`).join('')}`;

describe('[MEM-21] the days of memorizing as one line', () => {
  it('nothing at all: a week of days with nothing, today the last', () => {
    const cells = memorizingStrand([], '2026-12-05');
    expect(cells.map(shape)).toEqual(['11-29:0', '11-30:0', '12-01:0', '12-02:0', '12-03:0', '12-04:0', '12-05:0']);
  });

  it('five ayahs on Friday: its coin, and the days round it', () => {
    const cells = memorizingStrand([ayahs('2026-12-04', 17, 1, 5)], '2026-12-05');
    expect(cells.map(shape)).toEqual(['11-29:0', '11-30:0', '12-01:0', '12-02:0', '12-03:0', '12-04:5', '12-05:0']);
  });

  it('days in a row are joined; a day between with nothing breaks the join', () => {
    const items = [ayahs('2026-12-01', 17, 1, 4), ayahs('2026-12-02', 17, 5, 9), ayahs('2026-12-04', 17, 10, 12), ayahs('2026-12-05', 17, 13, 13)];
    expect(memorizingStrand(items, '2026-12-05').map(shape).slice(-5)).toEqual(['12-01:4', '12-02:5+', '12-03:0', '12-04:3', '12-05:1+']);
  });

  it('a week or more with nothing between two days is one gap; under a week, its days', () => {
    const items = [ayahs('2026-11-03', 17, 1, 2), ayahs('2026-11-18', 17, 3, 4), ayahs('2026-11-25', 17, 5, 6), ayahs('2026-12-05', 17, 7, 7)];
    expect(memorizingStrand(items, '2026-12-05').map(shape)).toEqual([
      '11-03:2',
      'gap 11-04..11-17 14d',
      '11-18:2',
      '11-19:0', '11-20:0', '11-21:0', '11-22:0', '11-23:0', '11-24:0',
      '11-25:2',
      'gap 11-26..12-04 9d',
      '12-05:1',
    ]);
  });

  it('today is a day of its own after a long break, and a day worked on with nothing marked is kept', () => {
    const cells = memorizingStrand([ayahs('2026-11-01', 17, 1, 2)], '2026-12-05', [{ day: '2026-11-20' }]);
    expect(cells.map(shape)).toEqual(['11-01:2', 'gap 11-02..11-19 18d', '11-20:0w', 'gap 11-21..12-04 14d', '12-05:0']);
  });

  it('a surah is finished the day its last ayah still to memorize is marked, counting what was memorized outside any item', () => {
    // An-Nas has 6 ayahs: 1–2 memorized with no item (the editor), 3–4 on the 3rd, 5–6 on the 4th.
    const memorized = new Set(Array.from({ length: ayahCount(114) }, (_, i) => ayahKey(114, i + 1)));
    const items = [ayahs('2026-12-03', 114, 3, 4), ayahs('2026-12-04', 114, 5, 6)];
    expect(memorizingStrand(items, '2026-12-05', [], memorized).map(shape).slice(-3)).toEqual(['12-03:2', '12-04:2+✓114', '12-05:0']);
    // Not all of it memorized now: never finished.
    expect(memorizingStrand(items, '2026-12-05', [], new Set([ayahKey(114, 3)])).map(shape).slice(-3)).toEqual(['12-03:2', '12-04:2+', '12-05:0']);
  });

  it('what is dated after today is left out', () => {
    expect(memorizingStrand([ayahs('2026-12-06', 17, 1, 5)], '2026-12-05').every((c) => c.kind === 'day' && c.ayahs.length === 0)).toBe(true);
  });
});
