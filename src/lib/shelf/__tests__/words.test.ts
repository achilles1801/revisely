// What Coverage's page says (ACT-60), in English and Arabic.
import { i18n } from '../../../i18n/instance';
import { shiftDay } from '../../dayKeys';
import { getPagesForJuz } from '../../quranData';
import { plainText } from '../../passages';
import { pickedPart, shelfOf, type ShelfInput } from '../books';
import { partLabel, pickedWords, restWords, spine, spineLetters } from '../words';

const TODAY = '2026-12-01';
const juz = (...n: number[]) => n.flatMap(getPagesForJuz);
function shelf(memorized: number[], wait: (p: number) => number | null, o: Partial<ShelfInput> = {}, since = 60) {
  return shelfOf({
    memorized,
    last: (p) => (wait(p) == null ? null : shiftDay(TODAY, -wait(p)!)),
    since: () => shiftDay(TODAY, -since),
    today: TODAY,
    cycleDays: 23,
    comesRound: new Map(memorized.map((p) => [p, shiftDay(TODAY, 3)])),
    ...o,
  });
}
const rest = (s: ReturnType<typeof shelf>, firstRoundUntil: string | null = null) => {
  const w = restWords(s, { today: TODAY, firstRoundUntil });
  return [w.title, ...w.lines].map(plainText);
};
const picked = (s: ReturnType<typeof shelf>, of: 'juz' | 'surah', number: number) => {
  const w = pickedWords(pickedPart(s, { of, number })!, { today: TODAY, plan: s.plan });
  return [w.title, ...w.lines].map(plainText);
};
afterEach(async () => {
  await i18n.changeLanguage('en');
});

it('how they stand', () => {
  expect(rest(shelf([], () => 0))).toEqual(['Nothing memorized yet', 'Each juz you memorize stands here, with how long since you revised it.']);
  const three = shelf(juz(1, 2, 18, 30), (p) => (p <= 21 ? 31 : p <= 41 ? 25 : p < 400 ? 40 : 2));
  expect(rest(three)).toEqual(['3 juz are late', 'Juz 18 has waited longest, 40 days.']);
  expect(rest(shelf(juz(18, 30), (p) => (p < 400 ? 40 : 2)))).toEqual(['Juz 18 is late', 'It has waited 40 days.', 'It comes round on Friday 4 December.']);
  expect(rest(shelf(juz(29, 30), (p) => (p < 582 ? 14 : 3)))).toEqual(['Nothing is late', 'Juz 29 has waited longest, 14 days.']);
  expect(rest(shelf(juz(29, 30), () => 0))).toEqual(['Nothing is late', 'You revised all of it today.']);
  expect(rest(shelf(juz(29, 30), () => 50, { cycleDays: null, comesRound: undefined }))).toEqual(['Nothing is in your plan', 'Juz 29 has waited longest, 50 days.']);
  expect(rest(shelf(juz(30), () => 0))).toEqual(['Juz 30 was revised today', 'It comes round on Friday 4 December.']);
});

it('the first time round, and months in', () => {
  const s = shelf(juz(30), (p) => (p < 594 ? 1 : null), {}, 5);
  expect(rest(s, '2026-12-20')).toEqual(['12 of 23 pages so far', 'Your first time round ends on Friday 4 December.']);
  expect(rest(s, '2026-06-01')).toEqual(['12 of 23 pages so far', 'The rest come round by Friday 4 December.']);
  expect(rest(shelf(juz(30), (p) => (p < 594 ? 1 : null), { comesRound: undefined }, 5), '2026-12-20')).toEqual(['12 of 23 pages so far', 'They aren’t in your plan.']);
});

it('a book, and a surah, that is picked', () => {
  const s = shelf([...juz(30), ...juz(18).slice(0, 10)], (p) => (p < 400 ? 40 : p === 604 ? 24 : 1));
  expect(picked(s, 'juz', 18)).toEqual(['Juz 18 was revised 40 days ago', 'Late. It comes round on Friday 4 December.', 'You have 10 of its 20 pages.']);
  expect(picked(s, 'juz', 30)).toEqual(['Juz 30 was revised 24 days ago', '1 of its 23 pages is late. It comes round on Friday 4 December.']);
  expect(picked(s, 'surah', 78)).toEqual(['An-Naba was revised yesterday', 'It comes round on Friday 4 December.']);
  expect(picked(s, 'surah', 112)).toEqual(['Al-Ikhlas was revised 24 days ago', 'Late. It comes round on Friday 4 December.']);
});

it('the days it comes round, or that it doesn’t', () => {
  const at = (comesRound: ShelfInput['comesRound']) => picked(shelf(juz(30), () => 2, { comesRound }), 'juz', 30)[1];
  const on = (n: number) => new Map(juz(30).map((p) => [p, shiftDay(TODAY, n)]));
  expect([at(on(0)), at(on(1)), at(on(9)), at(new Map())]).toEqual(['It comes round today.', 'It comes round tomorrow.', 'It comes round on Thursday 10 December.', 'It isn’t in your plan.']);
  // With no plan there is nothing to come round, and nothing is late.
  expect(picked(shelf(juz(30), () => 2, { cycleDays: null, comesRound: undefined }), 'juz', 30)).toEqual(['Juz 30 was revised 2 days ago']);
});

it('one not revised yet, all of it and part of it, and one never revised', () => {
  expect(picked(shelf(juz(30), () => null, {}, 5), 'juz', 30)[0]).toBe('Juz 30 isn’t revised yet');
  expect(picked(shelf(juz(30), (p) => (p < 600 ? 1 : null), {}, 5), 'juz', 30)[0]).toBe('Juz 30 isn’t all revised yet');
  expect(picked(shelf(juz(30), () => null, {}, 90), 'juz', 30)[0]).toBe('Juz 30 was never revised');
  expect(picked(shelf(juz(30), (p) => (p < 600 ? 1 : null), {}, 90), 'juz', 30)[0]).toBe('Part of Juz 30 was never revised');
});

it('along the spine, and how long its longest word is', () => {
  const day = (wait: number, state: 'dated' | 'notYet' | 'never' = 'dated') => spine({ state, wait });
  expect([day(0), day(1), day(40), day(3, 'notYet'), day(90, 'never')]).toEqual(['today', '1 day', '40 days', 'not yet', 'never']);
  expect(spineLetters(shelf(juz(1, 30), (p) => (p < 30 ? 365 : 2)).books)).toBe('365 days'.length);
});

it('VoiceOver hears the juz, its days and that it is late', () => {
  const s = shelf(juz(17, 18, 29, 30), (p) => (p < 342 ? 1 : p < 400 ? 40 : p < 582 ? 0 : 5));
  expect(s.books.map((b) => partLabel(b))).toEqual(['Juz 17, revised yesterday', 'Juz 18, revised 40 days ago, late', 'Juz 29, revised today', 'Juz 30, revised 5 days ago']);
});

it('Arabic: a juz is masculine, a surah feminine, and no day is said as a Latin digit', async () => {
  await i18n.changeLanguage('ar');
  const s = shelf(juz(18, 30), (p) => (p < 400 ? 40 : 2));
  expect(rest(s)).toEqual(['الجزء ١٨ متأخر', 'مضى عليه ٤٠ يومًا.', expect.stringMatching(/^يحين دوره /)]);
  expect(picked(s, 'juz', 30)[0]).toBe('راجعت الجزء ٣٠ قبل يومين');
  expect(picked(s, 'surah', 78)[1]).toMatch(/^يحين دورها /);
  for (const line of [...rest(s), ...picked(s, 'juz', 18), ...s.books.map((b) => spine(b.oldest))]) expect(line).not.toMatch(/[0-9a-z]/i);
});
