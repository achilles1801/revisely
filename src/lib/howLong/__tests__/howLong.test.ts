import { i18n } from '../../../i18n';
import { shiftDay } from '../../dayKeys';
import { dayTimes, ENOUGH, goalMinutes, hoursAndMinutes, middle, minutesOf, saidMinutes, TIME_DAYS, usuals, type TimeSources } from '../times';
import { arcPath, draggedTo, faceHours, quarters, ringsDrawing } from '../rings';
import { hourDrawing, hoursFor } from '../hour';
import { aboutWords, dayLine, dayWords, figures, leftWords, notYet, timeShort, timeWords, todayLine } from '../words';

const TODAY = '2026-11-29';
const ago = (k: number) => shiftDay(TODAY, -k);
const none: TimeSources = { revised: [], read: [], memorized: [], sessions: [] };
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const revised = (k: number, minutes: number | null, pages = range(1, 20)) => ({ day: ago(k), countsFor: ago(k), pages, minutes });
/** So many days revised, 20 pages in 40 minutes each, today the first. */
const steady = (n: number): TimeSources => ({ ...none, revised: Array.from({ length: n }, (_, k) => revised(k, 40)) });
const of = (s: TimeSources, from: string | null = null) => usuals(dayTimes(s, TODAY, from));

afterEach(async () => {
  await i18n.changeLanguage('en');
});

describe('[ACT-49] the one way a minute comes in', () => {
  it('is what was kept, and nothing where nothing was', () => {
    expect(minutesOf('revise', { minutes: 12 })).toBe(12);
    for (const minutes of [0, -3, NaN, Infinity, null, undefined]) expect(minutesOf('read', { minutes })).toBe(0);
    expect(minutesOf('memorize', { minutes: 9000 })).toBe(1440);
  });
});

describe('[ACT-49] a day', () => {
  it('counts from the first day that counts, three months at most, today first', () => {
    expect(dayTimes(none, TODAY, ago(4)).map((d) => d.day)).toEqual([ago(0), ago(1), ago(2), ago(3), ago(4)]);
    expect(dayTimes(none, TODAY, '2020-01-01')).toHaveLength(TIME_DAYS);
    expect(dayTimes(none, TODAY, null)).toHaveLength(TIME_DAYS);
    expect(dayTimes(none, TODAY, ago(-1))).toEqual([]);
  });
  it('leaves out what is before it and after today', () => {
    const [d] = dayTimes({ ...none, revised: [revised(-1, 30), revised(1, 30)] }, TODAY, TODAY);
    expect(d.revise.minutes).toBe(0);
    expect(d.revised).toBe(false);
  });
  it('its minutes are of the pages it revised ahead too, and never of those logged by hand', () => {
    const [d] = dayTimes(
      { ...none, revised: [revised(0, 30, [1, 2, 3]), { day: TODAY, countsFor: ago(-1), pages: [4, 5], minutes: null }, revised(0, null, range(100, 140))] },
      TODAY,
      TODAY,
    );
    expect(d.revise).toEqual({ minutes: 30, pages: 5 });
  });
  it('[SESS-10] timed in part: its minutes are of the pages they went into, and of no other, revised ahead or not', () => {
    const ahead = { day: TODAY, countsFor: ago(-1), pages: [21, 22, 23], minutes: null };
    const [d] = dayTimes({ ...none, revised: [{ ...revised(0, 10), timedPages: [1, 2, 3, 4, 21] }, ahead] }, TODAY, TODAY);
    expect(d.revise).toEqual({ minutes: 10, pages: 5 });
    // Two phones' or an older day's, with none named: all of them, as before.
    expect(dayTimes({ ...none, revised: [{ ...revised(0, 10), timedPages: [] }, ahead] }, TODAY, TODAY)[0].revise).toEqual({ minutes: 10, pages: 23 });
  });
  it('logged by hand it was revised, with no minutes', () => {
    const [d] = dayTimes({ ...none, revised: [revised(0, null)] }, TODAY, TODAY);
    expect(d.revised).toBe(true);
    expect(d.revise).toEqual({ minutes: 0, pages: 0 });
  });
  it('memorizing: the entry’s minutes or the sessions’, the larger, so a timed session that joined its entry counts once', () => {
    const day = (minutes: number | null, sessions: number[]) =>
      dayTimes({ ...none, memorized: [{ day: TODAY, pages: [301], minutes }], sessions: sessions.map((m) => ({ day: TODAY, minutes: m })) }, TODAY, TODAY)[0].memorize.minutes;
    expect(day(20, [20])).toBe(20);
    expect(day(null, [15])).toBe(15);
    expect(day(20, [20, 8])).toBe(28);
    expect(day(30, [])).toBe(30);
    expect(day(null, [])).toBe(0);
  });
});

describe('[ACT-49] what is usual', () => {
  it('the middle one', () => {
    expect(middle([])).toBeNull();
    expect(middle([3])).toBe(3);
    expect(middle([9, 1, 2])).toBe(2);
    expect(middle([1, 2, 3, 10])).toBe(2.5);
  });
  it('a page’s time waits for ten days, and a day left open for hours doesn’t move it', () => {
    expect(of(steady(ENOUGH.revise - 1)).revise.aPage).toBeNull();
    expect(of(steady(ENOUGH.revise)).revise.aPage).toBe(2);
    const open = { ...steady(20), revised: steady(20).revised.map((r, k) => (k === 3 ? { ...r, minutes: 600 } : r)) };
    expect(of(open).revise).toMatchObject({ aPage: 2, aDay: 40, days: 20 });
  });
  it('reading: the sittings on more than one page, so going over a page before memorizing it says nothing of reading', () => {
    const read = [...Array.from({ length: 5 }, (_, k) => ({ day: ago(k), pages: range(293, 304), minutes: 36 })), ...Array.from({ length: 9 }, (_, k) => ({ day: ago(k), pages: [50], minutes: 25 }))];
    expect(of({ ...none, read }).read).toMatchObject({ aPage: 3, pages: 12, of: 5 });
    expect(of({ ...none, read: read.slice(0, 4) }).read.aPage).toBeNull();
  });
  it('memorizing: all the time, with the days nothing was marked, over the pages marked', () => {
    const memorized = [0, 2, 4].map((k) => ({ day: ago(k), pages: [300 - k], minutes: 40 }));
    const sessions = [{ day: ago(1), minutes: 30 }];
    expect(of({ ...none, memorized, sessions }).memorize.aPage).toBe(50);
    expect(of({ ...none, memorized: memorized.slice(0, 2), sessions }).memorize.aPage).toBeNull();
    // Pages marked by hand with no minutes don't make the others quicker.
    expect(of({ ...none, memorized: [...memorized, { day: ago(6), pages: [1, 2, 3], minutes: null }], sessions }).memorize.aPage).toBe(50);
  });
  it('a goal is its amount at that', () => {
    const m = { ...of(none).memorize, aPage: 50, anAyah: 5 };
    expect(goalMinutes({ kind: 'pages', n: 0.5 }, m)).toBe(25);
    expect(goalMinutes({ kind: 'ayahs', n: 3 }, m)).toBe(15);
    expect(goalMinutes({ kind: 'minutes', n: 20 }, m)).toBeNull();
    expect(goalMinutes(null, m)).toBeNull();
    expect(goalMinutes({ kind: 'pages', n: 1 }, { ...m, aPage: null })).toBeNull();
  });
});

describe('[ACT-49] what is said', () => {
  it('to 1 under 10 minutes, to 5 from there', () => {
    expect([0.2, 1.4, 1.6, 9.4, 9.6, 12, 38, 58, 61, 63].map(saidMinutes)).toEqual([1, 1, 2, 9, 10, 10, 40, 60, 60, 65]);
    expect(hoursAndMinutes(82)).toEqual({ hours: 1, minutes: 20 });
  });
  it('the times', () => {
    expect([1, 2, 38, 60, 82, 120].map(timeWords)).toEqual(['1 minute', '2 minutes', '40 minutes', '1 hour', '1 hour 20 minutes', '2 hours']);
    expect([2, 38, 60, 82].map(timeShort)).toEqual(['2 min', '40 min', '1 h', '1 h 20']);
    expect(leftWords(24)).toBe('about 25 min left');
    expect(aboutWords(82)).toBe('about 1 h 20');
  });
  const all: TimeSources = {
    ...steady(20),
    read: Array.from({ length: 5 }, (_, k) => ({ day: ago(k), pages: range(293, 304), minutes: 36 })),
    memorized: [0, 2, 4].map((k) => ({ day: ago(k), pages: [300 - k], minutes: 45 })),
  };
  it('each kind there is enough of, revising first, the goal’s amount when there is one', () => {
    expect(figures(of(all), null).map((f) => [f.value, f.unit, f.of])).toEqual([
      ['2', 'min', 'to revise a page'],
      ['3', 'min', 'to read a page'],
      ['45', 'min', 'to memorize a page'],
    ]);
    const goal = figures(of(all), { kind: 'pages', n: 0.5 })[2];
    expect([goal.value, goal.of, goal.spoken]).toEqual(['25', 'to memorize half a page', 'About 25 minutes to memorize half a page']);
    expect(figures(of(all), { kind: 'pages', n: 2 })[2]).toMatchObject({ value: '1 h 30', unit: null });
    // A goal in minutes is its own answer: a page's time stays.
    expect(figures(of(all), { kind: 'minutes', n: 20 })[2].of).toBe('to memorize a page');
    expect(figures(of(steady(20)), null).map((f) => f.kind)).toEqual(['revise']);
    expect(figures(of(none), null)).toEqual([]);
  });
  it('with nothing to say yet, what is missing', () => {
    expect(notYet(of(steady(5)))).toBe('How long a page takes you shows after 10 days of revising. 5 so far.');
    expect(notYet(of({ ...none, revised: [revised(0, null)] }))).toBe('Nothing here has minutes yet. Pages logged by hand have none.');
    expect(notYet(of(none))).toBe('How long things take you shows here once you have revised.');
  });
  it('a day of them', () => {
    expect(dayLine(of(all).revise)).toBe('About 40 minutes on a day you revise.');
    expect(dayLine(of(all).read)).toBe('About 35 minutes on a day you read.');
    expect(dayLine(of(none).memorize)).toBeNull();
    const [today] = dayTimes(all, TODAY, null);
    expect(dayWords({ ...today, revise: { minutes: 34, pages: 20 } }, 'revise')).toEqual({ date: 'Sunday 29 November', line: '34 minutes revising' });
    expect(dayWords({ ...today, read: { minutes: 61, pages: 20 } }, 'read').line).toBe('1 hour 1 minute reading');
    const [hand] = dayTimes({ ...none, revised: [revised(0, null)] }, TODAY, null);
    expect(dayWords(hand, 'revise').line).toBe('Logged by hand, with no minutes');
    expect(dayWords(hand, 'read').line).toBe('Nothing that day');
  });
  it('today', () => {
    expect(todayLine(20, 20, 40, 40)).toBe('Today’s 20 pages take about 40 minutes.');
    expect(todayLine(20, 11, 40, 22)).toBe('Today’s 20 pages take about 40 minutes. About 20 minutes left.');
    expect(todayLine(1, 0, 2, 0)).toBe('Today’s 1 page takes about 2 minutes. It’s done.');
    expect(todayLine(0, 0, 0, 0)).toBe('Nothing to revise today.');
  });
  it('in Arabic, two of something is its word, and the digits are Arabic’s', async () => {
    await i18n.changeLanguage('ar');
    expect(timeWords(2)).toBe('دقيقتان');
    expect(timeWords(120)).toBe('ساعتان');
    expect(timeWords(38)).toBe('٤٠ دقيقة');
    expect(figures(of(all), null).map((f) => f.value)).toEqual(['٢', '٣', '٤٥']);
    expect(dayLine(of(all).revise)).toBe('نحو ٤٠ دقيقة في اليوم الذي تراجع فيه.');
    expect(leftWords(24)).toBe('بقي نحو ٢٥ د');
  });
});

describe('[ACT-51] the rings', () => {
  it('once round is an hour until a fifth of the days are longer', () => {
    expect(faceHours([])).toBe(1);
    expect(faceHours([0, 40, 50, 59, 60, 116])).toBe(1);
    expect(faceHours([40, 50, 70, 80])).toBe(2);
    expect(faceHours([130, 130])).toBe(3);
    expect(quarters(2)).toEqual([30, 60, 90, 120]);
  });
  it('a ring a day, today outside, as long as its minutes; a day with none draws nothing, one logged by hand a dot', () => {
    const days = dayTimes({ ...none, revised: [revised(0, 30), revised(2, null), revised(3, 15)] }, TODAY, ago(3));
    const d = ringsDrawing(days, 'revise', 440);
    expect(d.rings.map((g) => [g.turn, g.dot])).toEqual([[0.5, false], [0, false], [0, true], [0.25, false]]);
    expect(d.rings[0].r).toBeGreaterThan(d.rings[3].r);
    expect(d.path.match(/M/g)).toHaveLength(2);
    expect(d.dots.match(/M/g)).toHaveLength(1);
  });
  it('a day past the clock is a whole ring, and a whole ring is drawn', () => {
    const d = ringsDrawing(dayTimes({ ...none, revised: [revised(0, 500), ...range(1, 9).map((k) => revised(k, 20))] }, TODAY, ago(9)), 'revise', 400);
    expect(d.hours).toBe(1);
    expect(d.rings[0].turn).toBe(1);
    expect(arcPath(200, 100, 1)).toMatch(/^M200 100A100 100 0 1 1 /);
    expect(arcPath(200, 100, 1)).not.toContain('NaN');
    expect(arcPath(200, 100, 0)).toBe('');
  });
  it('a drag goes a day every four points, and stops at the ends', () => {
    expect(draggedTo(0, 40, 91)).toBe(10);
    expect(draggedTo(10, -400, 91)).toBe(0);
    expect(draggedTo(80, 400, 91)).toBe(90);
  });
});

describe('[ACT-52] the hour', () => {
  it('a petal a page, the done ones apart, half a page half as wide', () => {
    const d = hourDrawing({ pages: 20, done: 9, aPage: 2 }, 440)!;
    expect([d.hours, d.petals, d.minutes, d.left]).toEqual([1, 20, 40, 22]);
    expect(d.done.match(/Z/g)).toHaveLength(9 * 15);
    expect(d.todo.match(/Z/g)).toHaveLength(11 * 15);
    const half = hourDrawing({ pages: 0.5, done: 0, aPage: 50 }, 440)!;
    expect([half.petals, half.minutes]).toEqual([1, 25]);
    expect(half.todo.match(/Z/g)).toHaveLength(8);
    const some = hourDrawing({ pages: 0.5, done: 0.25, aPage: 50 }, 440)!;
    expect([some.done.match(/Z/g)?.length, some.todo.match(/Z/g)?.length]).toEqual([4, 4]);
    expect(hourDrawing({ pages: 0.5, done: 0.5, aPage: 50 }, 440)!.todo).toBe('');
  });
  it('two hours when it is longer as it is said, and no drawing past three', () => {
    expect([58, 61, 63, 121, 124].map(hoursFor)).toEqual([1, 1, 2, 2, 3]);
    expect(hourDrawing({ pages: 40, done: 0, aPage: 2 }, 440)!.hours).toBe(2);
    expect(hourDrawing({ pages: 200, done: 0, aPage: 2 }, 440)).toBeNull();
    expect(hourDrawing({ pages: 0, done: 0, aPage: 2 }, 440)).toBeNull();
  });
});
