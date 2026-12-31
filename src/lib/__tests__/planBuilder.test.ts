import {
  applyGroupSelection,
  buildBalancedPlanFromStart,
  buildJuzPlanFromStart,
  defaultStartPage,
  effectiveDailyPages,
  groupDays,
  isGroupFullyIncluded,
  moveDay,
  removeDay,
  insertDay,
  orderPages,
  planStats,
  resolveStartPage,
  rotateCustomPlanToToday,
  rotateDaysToStartPage,
  rotatePagesToStart,
  splitIntoBalancedDays,
  addPagesToPlan,
} from '../planBuilder';
import { plainText } from '../passages';
import { getAllSurahs, getJuzForPage, getPagesForJuz } from '../quranData';
import {
  describeStartPage,
  memorizedJuzGroups,
  memorizedSurahGroups,
  pageRangeLabel,
  summarizeDay,
} from '../planDisplay';
import type { UserPage } from '../../types';

function range(a: number, b: number): number[] {
  return Array.from({ length: b - a + 1 }, (_, i) => a + i);
}

function makePage(pageNumber: number): UserPage {
  return {
    pageNumber,
    status: 'memorized',
    dateMemorized: '2026-01-01',
    weaknessRating: 4,
    lastRevisedDate: null,
    totalRevisionCount: 0,
    skipCount: 0,
  };
}

describe('orderPages', () => {
  it('dedupes and sorts ascending, or descending for reverse', () => {
    expect(orderPages([5, 1, 3, 3])).toEqual([1, 3, 5]);
    expect(orderPages([5, 1, 3], 'reverse')).toEqual([5, 3, 1]);
  });
});

describe('resolveStartPage', () => {
  const memorized = [1, 2, 3, 10, 11, 12];

  it('returns the start page itself when memorized', () => {
    expect(resolveStartPage(memorized, 10)).toBe(10);
  });

  it('snaps forward to the next memorized page', () => {
    expect(resolveStartPage(memorized, 5)).toBe(10);
  });

  it('wraps to the first memorized page past the end', () => {
    expect(resolveStartPage(memorized, 200)).toBe(1);
  });

  it('snaps backward in reverse and wraps to the last page', () => {
    expect(resolveStartPage(memorized, 5, 'reverse')).toBe(3);
    expect(resolveStartPage([10, 11], 2, 'reverse')).toBe(11);
  });

  it('defaults to the natural beginning and handles empty sets', () => {
    expect(resolveStartPage(memorized, null)).toBe(1);
    expect(resolveStartPage(memorized, undefined, 'reverse')).toBe(12);
    expect(resolveStartPage([], 3)).toBeNull();
  });
});

describe('rotatePagesToStart', () => {
  it('starts at the chosen page and wraps the rest to the end', () => {
    expect(rotatePagesToStart([1, 2, 3, 4, 5], 3)).toEqual([3, 4, 5, 1, 2]);
  });

  it('works in reverse', () => {
    expect(rotatePagesToStart([1, 2, 3, 4, 5], 3, 'reverse')).toEqual([3, 2, 1, 5, 4]);
  });
});

describe('splitIntoBalancedDays', () => {
  it('uses the fewest days that fit the quota and evens them out', () => {
    const days = splitIntoBalancedDays(range(1, 25), 10);
    expect(days.map((d) => d.length)).toEqual([9, 8, 8]);
    expect(days.flat()).toEqual(range(1, 25));
  });

  it('gives exact days when the quota divides evenly', () => {
    expect(splitIntoBalancedDays(range(1, 20), 5).map((d) => d.length)).toEqual([
      5, 5, 5, 5,
    ]);
  });

  it('returns a single day when the quota exceeds the total', () => {
    expect(splitIntoBalancedDays([1, 2, 3], 20)).toEqual([[1, 2, 3]]);
  });

  it('guards against zero / invalid quotas', () => {
    expect(splitIntoBalancedDays([1, 2], 0)).toEqual([[1], [2]]);
    expect(splitIntoBalancedDays([], 5)).toEqual([]);
  });
});

describe('buildBalancedPlanFromStart', () => {
  const memorized = range(1, 30);

  it('starts today at the chosen page and wraps around', () => {
    const days = buildBalancedPlanFromStart(memorized, { pagesPerDay: 10, startPage: 21 });
    expect(days).toEqual([range(21, 30), range(1, 10), range(11, 20)]);
  });

  it('never repeats or drops a page', () => {
    const days = buildBalancedPlanFromStart(memorized, { pagesPerDay: 7, startPage: 13 });
    const flat = days.flat();
    expect(flat).toHaveLength(30);
    expect(new Set(flat).size).toBe(30);
    expect(flat[0]).toBe(13);
    expect(Math.max(...days.map((d) => d.length))).toBeLessThanOrEqual(7);
  });

  it('resolves a non-memorized start (e.g. a surah start) to the next memorized page', () => {
    const days = buildBalancedPlanFromStart([1, 2, 50, 51], { pagesPerDay: 2, startPage: 22 });
    expect(days).toEqual([[50, 51], [1, 2]]);
  });

  it('supports reverse order', () => {
    const days = buildBalancedPlanFromStart(range(1, 6), {
      pagesPerDay: 3,
      startPage: 4,
      direction: 'reverse',
    });
    expect(days).toEqual([[4, 3, 2], [1, 6, 5]]);
  });

  it('matches the plain split when no start is given', () => {
    expect(buildBalancedPlanFromStart(range(1, 4), { pagesPerDay: 2 })).toEqual([
      [1, 2],
      [3, 4],
    ]);
  });
});

describe('rotateDaysToStartPage', () => {
  const days = [[1, 2], [3, 4], [5, 6]];

  it('brings the day containing the start page to index 0', () => {
    expect(rotateDaysToStartPage(days, 4)).toEqual([[3, 4], [5, 6], [1, 2]]);
  });

  it('snaps to the next day when the page is not in the plan', () => {
    expect(rotateDaysToStartPage([[1], [10], [20]], 12)).toEqual([[20], [1], [10]]);
  });

  it('returns a copy when no start is given', () => {
    const out = rotateDaysToStartPage(days, null);
    expect(out).toEqual(days);
    expect(out).not.toBe(days);
  });
});

describe('groupDays', () => {
  it('merges consecutive days', () => {
    expect(groupDays([[1], [2], [3]], 2)).toEqual([[1, 2], [3]]);
    expect(groupDays([[1], [2]], 1)).toEqual([[1], [2]]);
  });
});

describe('buildJuzPlanFromStart', () => {
  // Juz 1 = pages 1–21, juz 2 = 22–41, juz 3 = 42–61 (Madani mushaf).
  const pages = [...range(1, 3), ...range(22, 24), ...range(42, 44)].map(makePage);

  it('builds one day per juz starting with the juz that holds the start page', () => {
    const days = buildJuzPlanFromStart(pages, { startPage: 22 });
    expect(days.map((d) => d[0])).toEqual([22, 42, 1]);
  });

  it('groups several juz per day', () => {
    const days = buildJuzPlanFromStart(pages, { juzPerDay: 2 });
    expect(days).toHaveLength(2);
    expect(days[0]).toEqual([...range(1, 3), ...range(22, 24)]);
  });

  it('reverses the day order', () => {
    const days = buildJuzPlanFromStart(pages, { direction: 'reverse' });
    expect(days.map((d) => d[0])).toEqual([42, 22, 1]);
  });

  // The mushaf's own ajzaʼ (Majd, Dec 30 2026: "use the real juz boundaries"). Before, a surah crossing one line stayed
  // whole with the juz it starts in: days of 5 to 35 pages, and Juz 21 began on 405.
  describe('[SCHED-2] each day starts and ends where its juz does', () => {
    const whole = range(1, 604).map(makePage);

    it('the whole Qur’an: 30 days of 20 to 23 pages, Juz 21 from 402 to 421', () => {
      const days = buildJuzPlanFromStart(whole, { startPage: 402 });
      expect(days).toHaveLength(30);
      expect(days[0]).toEqual(range(402, 421));
      expect(days[29]).toEqual(range(382, 401));
      expect([...new Set(days.map((d) => d.length))].sort()).toEqual([20, 21, 23]);
    });

    it('a start picked inside a juz begins that juz: 410 is Juz 21, from 402', () => {
      expect(buildJuzPlanFromStart(whole, { startPage: 410 })[0]).toEqual(range(402, 421));
      expect(buildJuzPlanFromStart(whole, { startPage: 410, direction: 'reverse' })[0]).toEqual(range(402, 421));
    });

    it('a surah that crosses the line goes on the next day: Al-Kahf (293-304)', () => {
      expect(buildJuzPlanFromStart(range(293, 304).map(makePage))).toEqual([range(293, 301), range(302, 304)]);
    });

    it('a juz with one page memorized is a day of one page', () => {
      expect(buildJuzPlanFromStart([403, ...range(582, 604)].map(makePage))).toEqual([[403], range(582, 604)]);
    });

    // A user report, Dec 30 2026: a day "in the middle of rum". Page 404 ends Al-'Ankabut and starts Ar-Rum; it went with
    // Al-'Ankabut to Juz 20, so Juz 21's day began on Ar-Rum's 2nd page. 18 of the 30 days began off their juz, these six
    // at the start of neither a juz nor a surah.
    const all30 = buildJuzPlanFromStart(whole);

    it.each([
      [12, 222, 236],
      [20, 382, 386],
      [21, 402, 405],
      [24, 462, 468],
      [26, 502, 503],
      [27, 522, 524],
    ])('Juz %i’s day starts on page %i, not inside a surah on %i', (juz, first, before) => {
      expect(all30[juz - 1][0]).toBe(first);
      expect(all30[juz - 1].indexOf(before)).toBeGreaterThan(0);
    });

    it('all 30, the whole Qur’an memorized: each day is its juz, from its first page to its last', () => {
      expect(all30).toEqual(Array.from({ length: 30 }, (_, i) => getPagesForJuz(i + 1)));
    });

    it('only some pages memorized: each day starts on the first memorized page of its juz', () => {
      // The 4th to 9th page of every juz, and Juz 21 from 404, the page Al-'Ankabut and Ar-Rum share.
      const some = Array.from({ length: 30 }, (_, i) => (i === 20 ? range(404, 412) : getPagesForJuz(i + 1).slice(3, 9)));
      expect(buildJuzPlanFromStart(some.flat().map(makePage))).toEqual(some);
    });

    it('a page two surahs share, or beside a juz line, is on one day: its own juz’s', () => {
      const surahs = getAllSurahs();
      const shared = range(1, 604).filter((p) => surahs.filter((s) => s.startPage <= p && p <= s.endPage).length > 1);
      const lines = range(2, 30).flatMap((j) => [getPagesForJuz(j)[0] - 1, getPagesForJuz(j)[0]]);
      expect(shared).toContain(404);
      for (const plan of [all30, buildJuzPlanFromStart(whole, { startPage: 404, direction: 'reverse' })]) {
        for (const p of [...shared, ...lines]) {
          const on = plan.filter((d) => d.includes(p));
          expect(on).toHaveLength(1);
          expect(on[0].filter((q) => q === p)).toHaveLength(1);
          expect(on[0][0]).toBe(getPagesForJuz(getJuzForPage(p))[0]);
        }
      }
      // Only those pages memorized: each once too.
      const few = [...new Set([...shared, ...lines])].sort((x, y) => x - y);
      expect(buildJuzPlanFromStart(few.map(makePage)).flat()).toEqual(few);
    });

    it('two juz a day from Juz 21, and in reverse', () => {
      const two = buildJuzPlanFromStart(whole, { juzPerDay: 2, startPage: 402 });
      expect(two).toHaveLength(15);
      expect(two[0]).toEqual(range(402, 441));
      const back = buildJuzPlanFromStart(whole, { juzPerDay: 2, startPage: 402, direction: 'reverse' });
      expect(back[0]).toEqual([...range(402, 421), ...range(382, 401)]);
    });
  });
});

describe('effectiveDailyPages', () => {
  it('uses the page capacity in pages mode and ~20 pages per juz in juz mode', () => {
    expect(
      effectiveDailyPages({ scheduleMode: 'pages', dailyPageCapacity: 12, dailyJuzCount: 1 }),
    ).toBe(12);
    expect(
      effectiveDailyPages({ scheduleMode: 'juz', dailyPageCapacity: 12, dailyJuzCount: 2 }),
    ).toBe(40);
  });
});

describe('defaultStartPage', () => {
  it("prefers where today's revision begins", () => {
    expect(defaultStartPage([[40, 41], [1, 2]], [1, 2, 40, 41])).toBe(40);
  });

  it('skips a rest day today', () => {
    expect(defaultStartPage([[], [7]], [1, 7])).toBe(7);
  });

  it('falls back to the first memorized page', () => {
    expect(defaultStartPage([], [9, 3])).toBe(3);
    expect(defaultStartPage([], [])).toBeNull();
  });
});

describe('planStats', () => {
  it('counts days, rest days and the per-day range', () => {
    expect(planStats([[1, 2, 3], [], [4]])).toEqual({
      dayCount: 3,
      totalPages: 4,
      restDays: 1,
      minPerDay: 1,
      maxPerDay: 3,
    });
  });
});

describe('rotateCustomPlanToToday', () => {
  const plan = { days: [[1], [2], [3]], cycleStartDate: '2026-06-01' };

  it('is unchanged on the start day', () => {
    expect(rotateCustomPlanToToday(plan, new Date(2026, 5, 1, 15))).toEqual([[1], [2], [3]]);
  });

  it("puts today's slot first", () => {
    expect(rotateCustomPlanToToday(plan, new Date(2026, 5, 3, 9))).toEqual([[3], [1], [2]]);
    expect(rotateCustomPlanToToday(plan, new Date(2026, 5, 5, 9))).toEqual([[2], [3], [1]]);
  });

  it('does not rotate a cycle that starts in the future', () => {
    expect(rotateCustomPlanToToday(plan, new Date(2026, 4, 30))).toEqual([[1], [2], [3]]);
  });
});

describe('moveDay', () => {
  it('moves a day and clamps the target', () => {
    expect(moveDay([[1], [2], [3]], 0, 1)).toEqual([[2], [1], [3]]);
    expect(moveDay([[1], [2], [3]], 2, 99)).toEqual([[1], [2], [3]]);
    expect(moveDay([[1], [2], [3]], 2, -1)).toEqual([[3], [1], [2]]);
  });
});

describe('removeDay / insertDay', () => {
  it('removes a day and puts it back', () => {
    expect(removeDay([[1], [2], [3]], 1)).toEqual([[1], [3]]);
    expect(insertDay([[1], [3]], 1, [2])).toEqual([[1], [2], [3]]);
  });

  it('keeps at least one day', () => {
    expect(removeDay([[1]], 0)).toEqual([[1]]);
  });
});

describe('planDisplay', () => {
  it('summarizes a day', () => {
    expect(summarizeDay([])).toMatchObject({ title: 'Rest Day', isRest: true });
    const s = summarizeDay(range(22, 31));
    expect(s.title).toBe('Juz 2');
    expect(plainText(s.subtitle)).toBe('Al-Baqarah, 21st to 30th page · 10 pages');
    expect(summarizeDay([21, 22]).title).toBe('Juz 1–2');
    // Surahs first, never page numbers; a whole surah by name; scattered pages list their surahs.
    expect(plainText(summarizeDay(range(542, 561)).subtitle)).toBe('Al-Mujadila to At-Tahrim · 20 pages');
    expect(plainText(summarizeDay([2, 3, 4]).subtitle)).toBe('Start of Al-Baqarah · 3 pages');
    expect(summarizeDay([2, 300, 450, 600]).subtitle).toBe("Al-Baqarah, Al-Kahf +4 · 4 pages");
    // The cycle's end, then its start: up to three parts, in the day's order.
    expect(plainText(summarizeDay([601, 602, 603, 604, 1, 582, 583]).subtitle)).toBe(
      "Al-'Asr to An-Nas, then Al-Fatihah, then An-Naba to An-Nazi'at · 7 pages",
    );
  });

  it('formats page ranges', () => {
    expect(pageRangeLabel([3, 1, 2])).toBe('p. 1–3');
    expect(pageRangeLabel([1, 5, 6, 9], 2)).toBe('p. 1, 5–6 +1 more');
  });

  it('groups memorized pages by surah including shared short-surah pages', () => {
    const groups = memorizedSurahGroups([603]);
    expect(groups.map((g) => g.number)).toEqual([109, 110, 111]);
  });

  it('groups memorized pages by juz', () => {
    expect(memorizedJuzGroups([22, 1, 2])).toEqual([
      expect.objectContaining({ juz: 1, pages: [1, 2] }),
      expect.objectContaining({ juz: 2, pages: [22] }),
    ]);
  });

  it('describes a start page', () => {
    const start = describeStartPage(22);
    expect({ ...start, title: plainText(start.title) }).toEqual({ title: 'Juz 2', subtitle: 'p. 22' });
    expect(plainText(describeStartPage(542).title)).toBe('Al-Mujadila');
  });
});

describe('applyGroupSelection', () => {
  const groups = [
    { key: 'surah:1', pages: [1] },
    { key: 'surah:2', pages: [2, 3, 4, 5] },
    { key: 'juz:2', pages: [22, 23] },
  ];

  it('keeps partial content untouched when nothing changes', () => {
    const day = [3, 4];
    expect(applyGroupSelection(day, groups, new Set(), new Set())).toEqual([3, 4]);
  });

  it('adds newly checked groups after existing pages', () => {
    expect(
      applyGroupSelection([3, 4], groups, new Set(), new Set(['juz:2', 'surah:1'])),
    ).toEqual([3, 4, 1, 22, 23]);
  });

  it('removes groups that were unchecked', () => {
    expect(
      applyGroupSelection([1, 22, 23], groups, new Set(['surah:1', 'juz:2']), new Set(['juz:2'])),
    ).toEqual([22, 23]);
  });

  it('completes a partially included group when checked', () => {
    expect(applyGroupSelection([3], groups, new Set(), new Set(['surah:2']))).toEqual([
      3, 2, 4, 5,
    ]);
  });

  it('reports full inclusion', () => {
    expect(isGroupFullyIncluded([1, 2], groups[0])).toBe(true);
    expect(isGroupFullyIncluded([2, 3], groups[1])).toBe(false);
  });
});

describe('[MEM-6] pages added to a plan go where they belong in the mushaf', () => {
  const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  // Today is 367–385; 359–366 belong just before it, at the end of the cycle.
  const plan = [range(367, 385), range(386, 404), range(405, 427), range(82, 101), range(102, 106)];
  const added = range(359, 366);

  it('between two days they join the smaller one, never tomorrow’s because it is tomorrow', () => {
    const { days, joined, fromNextTurn } = addPagesToPlan(plan, added, 'join');
    expect(days).toEqual([...plan.slice(0, 4), [...range(102, 106), ...added]]);
    expect([joined, fromNextTurn]).toEqual([[{ before: 5, after: 13 }], []]);
  });

  it('as a new day they are a day there, and the cycle grows by one', () => {
    const { days } = addPagesToPlan(plan, added, 'own');
    expect(days).toEqual([...plan, added]);
  });

  it('more pages than the biggest day has make more than one day', () => {
    const { days } = addPagesToPlan(plan, range(428, 477), 'own');
    expect(days.map((d) => d.length)).toEqual([19, 19, 23, 17, 17, 16, 20, 5]);
  });

  it('inside a later day, a new day cuts that day and them into even days', () => {
    const { days } = addPagesToPlan([[1, 2], [10, 11, 12, 20, 21, 22], [30, 31]], [15, 16], 'own');
    expect(days).toEqual([[1, 2], [10, 11, 12, 15], [16, 20, 21, 22], [30, 31]]);
  });

  it('inside today’s own day they wait for its next turn, either way', () => {
    for (const how of ['join', 'own'] as const) {
      const { days, fromNextTurn } = addPagesToPlan([[10, 11, 20, 21], [30, 31]], [15], how);
      expect(days).toEqual([[10, 11, 15, 20, 21], [30, 31]]);
      expect(fromNextTurn).toEqual([15]);
    }
  });

  it('inside today’s own day while today also holds leftovers, they go right after it', () => {
    const plan = [[10, 11, 20, 21], [30, 31]];
    expect(addPagesToPlan(plan, [15], 'join', 'forward', 'after')).toEqual({ days: [[10, 11, 20, 21], [15, 30, 31]], joined: [{ before: 2, after: 3 }], fromNextTurn: [] });
    expect(addPagesToPlan(plan, [15], 'own', 'forward', 'after').days).toEqual([[10, 11, 20, 21], [15], [30, 31]]);
    // No other day to join.
    expect(addPagesToPlan([[10, 20]], [15], 'join', 'forward', 'after')).toEqual({ days: [[10, 20], [15]], joined: [], fromNextTurn: [] });
  });

  it('before the plan’s first page and after its last, they follow its last in that order', () => {
    expect(addPagesToPlan([[10, 11], [20, 21]], [2, 3, 22], 'own').days).toEqual([[10, 11], [20, 21], [22, 2], [3]]);
  });

  it('pages of several places each go to their own; a reverse plan is read the other way', () => {
    expect(addPagesToPlan([[10, 11], [20, 21], [30, 31]], [12, 32], 'own').days).toEqual([[10, 11], [12], [20, 21], [30, 31], [32]]);
    expect(addPagesToPlan([[31, 30], [21, 20], [11, 10]], [25], 'own', 'reverse').days).toEqual([[31, 30], [25], [21, 20], [11, 10]]);
  });

  it('beside its neighbour, not beside the same page repeated on another day (ACT-24)', () => {
    expect(addPagesToPlan([[10, 11], [20, 21, 40], [30, 31], [39, 40]], [41], 'own').days).toEqual([[10, 11], [20, 21, 40], [30, 31], [39, 40], [41]]);
  });
});
