// The shelf as it stood on an earlier day (ACT-62): from what was really revised, and nothing where that isn't known.
import { shiftDay } from '../../dayKeys';
import { getPagesForJuz } from '../../quranData';
import { plainText } from '../../passages';
import { i18n } from '../../../i18n/instance';
import { shelfOf, type ShelfInput } from '../books';
import { firstRevised, knowsThePast, pastDays, shelfOn, type RevisedOn } from '../past';
import { asOfWords, partLabel, pastDayName, pastPicked, pastWords } from '../words';

const TODAY = '2026-12-01';
const juz = (...n: number[]) => n.flatMap(getPagesForJuz);
/** An account by what it revised: each page's last is its latest there. */
function account(memorized: number[], revised: RevisedOn[], since: (p: number) => string | null = () => '2026-06-01'): ShelfInput {
  const last = new Map<number, string>();
  for (const r of revised) for (const p of r.pages) if ((last.get(p) ?? '') < r.day) last.set(p, r.day);
  return { memorized, last: (p) => last.get(p) ?? null, since, today: TODAY, cycleDays: 20, comesRound: new Map() };
}
afterEach(async () => {
  await i18n.changeLanguage('en');
});

describe('the days there are', () => {
  const days = (first: string | null, today = TODAY) => pastDays(today, first).map((d) => `${d.kind} ${d.day}`);
  it('a week ago, then the first of each month, back to the first revision', () => {
    expect(days('2026-09-14', '2026-12-09')).toEqual(['week 2026-12-02', 'date 2026-12-01', 'date 2026-11-01', 'date 2026-10-01']);
    expect(days('2026-09-14')).toEqual(['week 2026-11-24', 'date 2026-11-01', 'date 2026-10-01']);
  });
  it('none before anything was revised, a year at most, over a year’s end, and never the same day twice', () => {
    expect(days(null)).toEqual([]);
    expect(days('2026-11-29')).toEqual([]);
    expect(days('2026-11-24')).toEqual(['week 2026-11-24']);
    expect(days('2020-01-01')).toHaveLength(13 - 1);
    expect(days('2025-12-10', '2027-01-20')).toContain('date 2026-02-01');
    expect(days('2026-01-01', '2026-11-08').filter((d) => d.endsWith('2026-11-01'))).toEqual(['week 2026-11-01']);
  });
  it('the first day anything was revised', () => {
    expect(firstRevised([{ day: '2026-11-02', pages: [1] }, { day: '2026-10-02', pages: [] }, { day: '2026-10-30', pages: [2] }])).toBe('2026-10-30');
    expect(firstRevised([])).toBeNull();
  });
});

describe('only where what was revised is all of it', () => {
  const revised: RevisedOn[] = [{ day: '2026-11-02', pages: [582, 583] }, { day: '2026-11-20', pages: [582] }];
  it('each page’s own last day is there', () => {
    expect(knowsThePast(account([582, 583, 584], revised), revised)).toBe(true);
  });
  it('a page whose day isn’t there, or that has one it was never revised on: nothing can be told', () => {
    const input = account([582, 583], revised);
    expect(knowsThePast({ ...input, last: (p) => (p === 583 ? '2026-11-10' : input.last(p)) }, revised)).toBe(false);
    expect(knowsThePast({ ...input, last: () => null }, revised)).toBe(false);
    expect(knowsThePast({ ...input, memorized: [582, 583, 590], last: (p) => (p === 590 ? '2026-08-01' : input.last(p)) }, revised)).toBe(false);
  });
  it('a day either side is the same revision', () => {
    const input = account([582, 583], revised);
    expect(knowsThePast({ ...input, last: (p) => (p === 583 ? '2026-11-03' : '2026-11-19') }, revised)).toBe(true);
  });
});

describe('as it stood', () => {
  const revised: RevisedOn[] = [
    { day: '2026-10-20', pages: juz(29) },
    { day: '2026-10-28', pages: juz(30) },
    { day: '2026-11-25', pages: [...juz(29), ...juz(30)] },
  ];
  const input = account(juz(28, 29, 30), revised, (p) => (p < 562 ? '2026-11-10' : '2026-10-01'));
  it('each page by its latest revision up to that day, and only what was memorized by then', () => {
    const shelf = shelfOf(shelfOn(input, revised, '2026-11-01'));
    expect(shelf.books.map((b) => [b.number, b.oldest.wait])).toEqual([[29, 12], [30, 4]]);
    expect(shelfOf(shelfOn(input, revised, '2026-11-10')).books.map((b) => b.number)).toEqual([28, 29, 30]);
    // That very day counts.
    expect(shelfOf(shelfOn(input, revised, '2026-10-28')).books[1].oldest.wait).toBe(0);
    expect(shelfOf(shelfOn(input, revised, '2026-09-01')).books).toEqual([]);
  });
  it('a page whose memorized day isn’t known is there from its first revision', () => {
    const unknown = account(juz(30), [{ day: '2026-10-28', pages: juz(30) }], () => null);
    expect(shelfOf(shelfOn(unknown, [{ day: '2026-10-28', pages: juz(30) }], '2026-10-27')).books).toEqual([]);
    expect(shelfOf(shelfOn(unknown, [{ day: '2026-10-28', pages: juz(30) }], '2026-10-28')).books).toHaveLength(1);
  });
  it('nothing is late or comes round: what the plan was then isn’t on record', () => {
    const shelf = shelfOf(shelfOn(input, revised, '2026-11-24'));
    expect(shelf.plan).toBe(false);
    expect(shelf.late).toEqual([]);
    expect(shelf.books.every((b) => b.next == null && b.late === 0)).toBe(true);
  });
  it('today, it is the same days as the account’s own', () => {
    const now = shelfOf(input);
    const then = shelfOf(shelfOn(input, revised, TODAY));
    expect(then.books.map((b) => b.oldest)).toEqual(now.books.map((b) => b.oldest));
  });
});

describe('the words', () => {
  const said = (memorized: number[], revised: RevisedOn[], day: string, since?: (p: number) => string | null) => {
    const w = pastWords(shelfOf(shelfOn(account(memorized, revised, since), revised, day)));
    expect(w.lines).toEqual([]);
    return plainText(w.title);
  };
  const two: RevisedOn[] = [{ day: '2026-10-18', pages: juz(28) }, { day: '2026-10-30', pages: juz(29) }];
  it('the longest wait then, that day, part of it, one juz, and none yet', () => {
    expect(said(juz(28, 29), two, '2026-11-01')).toBe('Juz 28 had waited longest, 14 days');
    expect(said(juz(28, 29), [{ day: '2026-11-01', pages: juz(28, 29) }], '2026-11-01')).toBe('All of it was revised that day');
    expect(said(juz(28, 29), two, '2026-10-20', () => '2026-10-10')).toBe('20 of 40 pages so far');
    expect(said(juz(28), two, '2026-11-01')).toBe('Juz 28 had waited 14 days');
    expect(said(juz(28), two, '2026-10-01', () => '2026-10-10')).toBe('Nothing was memorized yet');
  });
  it('a book, and VoiceOver’s words for it', () => {
    const shelf = shelfOf(shelfOn(account(juz(28, 29), two), two, '2026-10-30'));
    expect(shelf.books.map((b) => plainText(pastPicked(b).title))).toEqual(['Juz 28 had waited 12 days', 'Juz 29 was revised that day']);
    expect(shelf.books.map((b) => plainText(partLabel(b, true)))).toEqual(['Juz 28 had waited 12 days', 'Juz 29 was revised that day']);
    const part = shelfOf(shelfOn(account(juz(28), [{ day: '2026-10-18', pages: juz(28).slice(0, 5) }], () => '2026-10-17'), [{ day: '2026-10-18', pages: juz(28).slice(0, 5) }], '2026-10-18'));
    expect(plainText(pastPicked(part.books[0]).title)).toBe('Juz 28 wasn’t all revised yet');
  });
  it('the day, as the page says it and as its menu has it', async () => {
    expect([null, { day: '2026-11-24', kind: 'week' as const }, { day: '2026-11-01', kind: 'date' as const }].map(asOfWords)).toEqual(['As of today', 'As of a week ago', 'As of 1 November']);
    expect([null, { day: '2026-11-24', kind: 'week' as const }, { day: '2026-11-01', kind: 'date' as const }].map(pastDayName)).toEqual(['Today', 'A week ago', '1 November']);
    await i18n.changeLanguage('ar');
    expect(asOfWords({ day: '2026-11-01', kind: 'date' })).not.toMatch(/[0-9a-z]/i);
  });
});
