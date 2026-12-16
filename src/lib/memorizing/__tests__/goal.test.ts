import { i18n } from '../../../i18n';
import { AMOUNTS, amountWords, chipWords, FIRST_GOAL, goalWords, readGoal, readRest, sameGoal, TIMES, toggleDay, WEEK, weekdayWord, type Weekday } from '../goal';

afterEach(async () => {
  await i18n.changeLanguage('en');
});

describe('[MEM-17] the goal as the rules keep it', () => {
  it('reads each kind at its edges', () => {
    for (const g of [{ kind: 'ayahs', n: 1 }, { kind: 'ayahs', n: 100 }, { kind: 'pages', n: 0.25 }, { kind: 'pages', n: 20 }, { kind: 'minutes', n: 1 }, { kind: 'minutes', n: 480 }])
      expect(readGoal(g)).toEqual(g);
  });
  it('anything the rules refuse is no goal', () => {
    for (const g of [null, undefined, 'pages', [], {}, { kind: 'pages' }, { n: 1 }, { kind: 'juz', n: 1 }, { kind: 'ayahs', n: 0 }, { kind: 'ayahs', n: 101 }, { kind: 'ayahs', n: 1.5 },
      { kind: 'pages', n: 0.2 }, { kind: 'pages', n: 20.5 }, { kind: 'pages', n: '1' }, { kind: 'pages', n: NaN }, { kind: 'minutes', n: 0 }, { kind: 'minutes', n: 481 }, { kind: 'minutes', n: 2.5 }])
      expect(readGoal(g)).toBeNull();
  });
  it('everything the sheet offers is one', () => {
    for (const g of [...AMOUNTS, ...TIMES]) expect(readGoal(g)).toEqual(g);
    expect(AMOUNTS.some((g) => sameGoal(g, FIRST_GOAL))).toBe(true);
  });
  it('days off: each once, in order, never all seven', () => {
    expect(readRest([5, 1, 5])).toEqual([1, 5]);
    expect(readRest([7, -1, '5', 2.5])).toEqual([]);
    expect(readRest([0, 1, 2, 3, 4, 5, 6])).toEqual([]);
    for (const v of [null, undefined, '5', { 0: 5 }]) expect(readRest(v)).toEqual([]);
  });
});

describe('[MEM-17] turning days on and off', () => {
  it('a tap takes a day off, and a tap puts it back', () => {
    expect(toggleDay([], 5)).toEqual([5]);
    expect(toggleDay([5], 5)).toEqual([]);
    expect(toggleDay([5], 1)).toEqual([1, 5]);
  });
  it('the last day left on stays', () => {
    const six: Weekday[] = [0, 1, 2, 3, 4, 5];
    expect(toggleDay(six, 6)).toEqual(six);
  });
  it('weekdays start on Sunday', () => {
    expect(WEEK.map(weekdayWord)).toEqual(['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);
  });
});

describe('[MEM-17] the goal in words', () => {
  it('in English', () => {
    expect(AMOUNTS.map(chipWords)).toEqual(['3 ayahs', '½ page', '1 page', '2 pages']);
    expect(TIMES.map(chipWords)).toEqual(['5 min', '10 min', '20 min', '30 min']);
    expect(amountWords({ kind: 'ayahs', n: 1 })).toBe('1 ayah');
    expect(amountWords({ kind: 'pages', n: 1.5 })).toBe('1.5 pages');
    expect(goalWords(FIRST_GOAL, [])).toBe('Half a page a day');
    expect(goalWords(FIRST_GOAL, [5])).toBe('Half a page a day, not Fridays');
    // In a sentence ("Your goal: half a page a day").
    expect(goalWords(FIRST_GOAL, [], true)).toBe('half a page a day');
    expect(goalWords({ kind: 'ayahs', n: 3 }, [5], true)).toBe('3 ayahs a day, not Fridays');
    expect(goalWords({ kind: 'minutes', n: 20 }, [5, 6])).toBe('20 minutes a day, not Fridays or Saturdays');
    expect(goalWords({ kind: 'ayahs', n: 3 }, [0, 5, 6])).toBe('3 ayahs, 4 days a week');
    expect(goalWords({ kind: 'pages', n: 1 }, [0, 1, 2, 3, 4, 5])).toBe('1 page, 1 day a week');
  });
  it('in Arabic, with its own plurals and digits', async () => {
    await i18n.changeLanguage('ar');
    expect(AMOUNTS.map(chipWords)).toEqual(['٣ آيات', 'نصف صفحة', 'صفحة واحدة', 'صفحتان']);
    expect(TIMES.map(chipWords)).toEqual(['٥ د', '١٠ د', '٢٠ د', '٣٠ د']);
    expect(goalWords(FIRST_GOAL, [])).toBe('نصف صفحة كل يوم');
    expect(goalWords({ kind: 'minutes', n: 20 }, [5])).toBe('٢٠ دقيقة كل يوم، عدا الجمعة');
    expect(goalWords({ kind: 'pages', n: 2 }, [0, 1, 2, 3, 4])).toBe('صفحتان، يومين في الأسبوع');
  });
});
