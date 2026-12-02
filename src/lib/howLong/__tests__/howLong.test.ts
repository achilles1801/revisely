import { i18n } from '../../../i18n';
import { shiftDay } from '../../dayKeys';
import { dayTimes, hoursAndMinutes, middle, minutesOf, saidMinutes, TIME_DAYS, type TimeSources } from '../times';
import { goalNote, timeLabels, timeShort, timeWords } from '../words';

const TODAY = '2026-11-29';
const ago = (k: number) => shiftDay(TODAY, -k);
const none: TimeSources = { revised: [], read: [], memorized: [], sessions: [] };
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const revised = (k: number, minutes: number | null, pages = range(1, 20)) => ({ day: ago(k), countsFor: ago(k), pages, minutes });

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
});

describe('[ACT-49] what is said', () => {
  it('to 1 under 10 minutes, to 5 from there', () => {
    expect([0.2, 1.4, 1.6, 9.4, 9.6, 12, 38, 58, 61, 63].map(saidMinutes)).toEqual([1, 1, 2, 9, 10, 10, 40, 60, 60, 65]);
    expect(hoursAndMinutes(82)).toEqual({ hours: 1, minutes: 20 });
  });
  it('the times', () => {
    expect([1, 2, 38, 60, 82, 120].map(timeWords)).toEqual(['1 minute', '2 minutes', '40 minutes', '1 hour', '1 hour 20 minutes', '2 hours']);
    expect([2, 38, 60, 82].map(timeShort)).toEqual(['2 min', '40 min', '1 h', '1 h 20']);
    expect([38, 60, 65].map(timeLabels)).toEqual([['40 min'], ['1 h', '60 min'], ['1 h 5 min', '65 min']]);
  });
  it('[ACT-53] under a goal in minutes while time isn’t counted, that it isn’t; else nothing', () => {
    expect(goalNote({ kind: 'minutes', n: 20 }, false)).toMatch(/isn’t counted/);
    expect(goalNote({ kind: 'minutes', n: 20 }, true)).toBeNull();
    expect(goalNote({ kind: 'pages', n: 1 }, false)).toBeNull();
  });
  it('in Arabic, two of something is its word, and the digits are Arabic’s', async () => {
    await i18n.changeLanguage('ar');
    expect(timeWords(2)).toBe('دقيقتان');
    expect(timeWords(120)).toBe('ساعتان');
    expect(timeWords(38)).toBe('٤٠ دقيقة');
  });
});
