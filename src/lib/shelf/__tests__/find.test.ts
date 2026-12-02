// What the magnifier finds (ACT-61).
import { getAllSurahs } from '../../quranData';
import { findPlaces, type Place } from '../find';

const all: Place[] = [
  ...Array.from({ length: 30 }, (_, i): Place => ({ of: 'juz', number: i + 1 })),
  ...getAllSurahs().map((s): Place => ({ of: 'surah', number: s.number })),
];
const found = (q: string, places = all) => findPlaces(q, places).map((p) => `${p.of} ${p.number}`);

it('nothing typed, all of them', () => expect(found('  ')).toHaveLength(144));

it('a juz by its number, and the surah of that number', () => {
  expect(found('30')).toEqual(['juz 30', 'surah 30']);
  expect(found('juz 30')).toEqual(['juz 30']);
  expect(found('الجزء ٣٠')).toEqual(['juz 30']);
  expect(found('surah 30')).toEqual(['surah 30']);
  expect(found('114')).toEqual(['surah 114']);
  expect(found('999')).toEqual([]);
});

it.each([
  ['mulk', 67],
  ['Al-Mulk', 67],
  ['الملك', 67],
  ['naba', 78],
  ['yusuf', 12],
  ['ya-sin', 36],
  ['an naml', 27],
])('a surah by its name: %s', (q, n) => expect(found(q)[0]).toBe(`surah ${n}`));

it('the names that begin with it first, then those that have it', () => {
  const q = found('qa');
  expect(q.indexOf('surah 50')).toBeLessThan(q.indexOf('surah 2'));
  expect(q).toContain('surah 2');
});

it('only what there is', () => {
  expect(found('yusuf', [{ of: 'surah', number: 67 }])).toEqual([]);
  expect(found('1', [{ of: 'juz', number: 30 }])).toEqual([]);
});
