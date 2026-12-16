import { dayValue, memorizingWeeks, weekUnit, type WeekItem, type WeekPage } from '../weeks';
import { ayahKey } from '../../ayahKeys';

// Al-Isra 17:1–5 are on page 282; page 377 holds 13 ayahs and 378 nine (the app's page data). Weeks run Sunday to Saturday: Saturday 5 December 2026 ends one.
const ayahs = (day: string, sura: number, from: number, to: number): WeekItem => ({
  day,
  pages: [],
  verses: Array.from({ length: to - from + 1 }, (_, i) => ayahKey(sura, from + i)),
});
const page = (day: string, ...pages: number[]): WeekItem => ({ day, pages });
const shape = (p: WeekPage) =>
  p.kind === 'break' ? `break ${p.first.slice(5)}..${p.last.slice(5)} ${p.weeks}w` : `week -${p.back} ${p.days[0].day.slice(5)} ${p.marked}d ${p.ayahs}a`;

describe('[MEM-20] the weeks of memorizing', () => {
  it('nothing at all: this week alone, empty', () => {
    const weeks = memorizingWeeks([], '2026-12-05');
    expect(weeks.map(shape)).toEqual(['week -0 11-29 0d 0a']);
  });

  it('five ayahs on Friday: this week, the day counted, its surah named', () => {
    const [w] = memorizingWeeks([ayahs('2026-12-04', 17, 1, 5)], '2026-12-05');
    expect(shape(w)).toBe('week -0 11-29 1d 5a');
    expect(w.kind === 'week' && w.surahs).toEqual([17]);
    expect(w.kind === 'week' && w.days.map((d) => d.ayahs.length)).toEqual([0, 0, 0, 0, 0, 5, 0]);
  });

  it('a run of weeks with nothing between two is one page, however long; a lone empty week too', () => {
    const items = [page('2026-11-03', 377), page('2026-11-25', 378), ayahs('2026-12-04', 17, 1, 5)];
    expect(memorizingWeeks(items, '2026-12-05').map(shape)).toEqual([
      'week -0 11-29 1d 5a',
      'week -1 11-22 1d 9a',
      'break 11-08..11-21 2w',
      'week -4 11-01 1d 13a',
    ]);
    // Nothing yet this week: still its own page, and the empty week before it a break.
    expect(memorizingWeeks([page('2026-11-17', 378)], '2026-12-02').map(shape)).toEqual(['week -0 11-29 0d 0a', 'break 11-22..11-28 1w', 'week -2 11-15 1d 9a']);
  });

  it('a day worked on with nothing marked keeps its week (MEM-19); a day after today is not counted', () => {
    const weeks = memorizingWeeks([page('2026-12-09', 380)], '2026-12-05', [{ day: '2026-11-18' }]);
    expect(weeks.map(shape)).toEqual(['week -0 11-29 0d 0a', 'break 11-22..11-28 1w', 'week -2 11-15 0d 0a']);
    expect(weeks[2].kind === 'week' && weeks[2].days.find((d) => d.day === '2026-11-18')?.worked).toBe(true);
  });

  it('two items on one day are one day, their ayahs once', () => {
    const [w] = memorizingWeeks([ayahs('2026-12-03', 17, 1, 3), ayahs('2026-12-03', 17, 3, 5)], '2026-12-05');
    expect(shape(w)).toBe('week -0 11-29 1d 5a');
  });

  it('bars count ayahs, or pages where a day holds a page or more', () => {
    const [few] = memorizingWeeks([ayahs('2026-12-04', 17, 1, 5)], '2026-12-05');
    const [many] = memorizingWeeks([page('2026-12-01', 377, 378, 379), ayahs('2026-12-04', 17, 1, 5)], '2026-12-05');
    if (few.kind !== 'week' || many.kind !== 'week') throw new Error('weeks');
    expect(weekUnit(few.days)).toBe('ayahs');
    expect(few.days.map((d) => dayValue(d, 'ayahs'))).toEqual([0, 0, 0, 0, 0, 5, 0]);
    expect(weekUnit(many.days)).toBe('pages');
    expect(dayValue(many.days[2], 'pages')).toBe(3);
    expect(dayValue(many.days[5], 'pages')).toBeGreaterThan(0);
    expect(dayValue(many.days[5], 'pages')).toBeLessThan(1);
  });
});
