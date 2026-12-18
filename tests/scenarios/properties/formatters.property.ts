// Numbers, dates and times are written by formatters made once (BEHAVIOUR.md LANG-7): the text is exactly what
// toLocaleString, toLocaleDateString and toLocaleTimeString write, in any time zone, and writing a thousand of them
// makes no formatter per call. On Android making one costs a millisecond or more, and every row of a list made its own.

import fc from 'fast-check';
import { runs } from './fixtures';

type Format = typeof import('../../../src/i18n/format');

/** src/i18n/format as it is in `language`, with nothing kept from another test. */
function formatIn(language: string): Format {
  let format!: Format;
  jest.isolateModules(() => {
    jest.doMock('../../../src/i18n/instance', () => ({ currentLanguage: () => language, t: (key: string) => key }));
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    format = require('../../../src/i18n/format') as Format;
  });
  return format;
}

const ARABIC = '٠١٢٣٤٥٦٧٨٩';
/** Arabic as the app writes Intl's text: Arabic-Indic digits (src/i18n/digits). */
const inArabicDigits = (text: string) => text.replace(/[0-9]/g, (d) => ARABIC[Number(d)]);

const zones = fc.constantFrom('UTC', 'America/Chicago', 'Asia/Kathmandu', 'Pacific/Kiritimati', 'America/Adak', 'Europe/London', 'Australia/Lord_Howe', 'Asia/Riyadh');
// 1990 to 2060, to the millisecond: both sides of every clock change those zones make.
const moments = fc.integer({ min: Date.UTC(1990, 0, 1), max: Date.UTC(2060, 0, 1) }).map((ms) => new Date(ms));

const dateOptions = fc.constantFrom<Intl.DateTimeFormatOptions>(
  {},
  { weekday: 'long' },
  { weekday: 'short' },
  { weekday: 'narrow' },
  { month: 'long' },
  { month: 'short' },
  { month: 'short', day: 'numeric' },
  { month: 'long', day: 'numeric' },
  { month: 'long', year: 'numeric' },
  { weekday: 'short', month: 'short', day: 'numeric' },
  { weekday: 'long', day: 'numeric', month: 'long' },
  { day: 'numeric', month: 'long', year: 'numeric' },
  { year: 'numeric', month: 'numeric', day: 'numeric' },
  { hour: 'numeric' },
  { weekday: 'long', timeZone: 'UTC' },
  { month: 'short', day: 'numeric', timeZone: 'Asia/Riyadh' },
  { month: 'short', day: 'numeric', timeZoneName: 'short' },
);
const timeOptions = fc.constantFrom<Intl.DateTimeFormatOptions>(
  { hour: 'numeric', minute: '2-digit' },
  { hour: 'numeric' },
  { hour: '2-digit', minute: '2-digit', hour12: false },
  { hour: 'numeric', minute: '2-digit', second: '2-digit' },
  {},
  { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Riyadh' },
);
const englishLocales = fc.constantFrom('en-US' as const, 'en-GB' as const, 'device' as const);
const localeOf = (english: 'en-US' | 'en-GB' | 'device') => (english === 'device' ? undefined : english);

const numberOptions = fc.constantFrom<Intl.NumberFormatOptions | undefined>(
  undefined,
  {},
  { maximumFractionDigits: 0 },
  { maximumFractionDigits: 1 },
  { minimumFractionDigits: 1, maximumFractionDigits: 1 },
  { useGrouping: false },
  { useGrouping: true },
  { style: 'percent' },
  { minimumIntegerDigits: 2 },
);
const numbers = fc.oneof(
  fc.integer({ min: -2_000_000, max: 2_000_000 }),
  fc.integer({ min: 0, max: 700 }),
  fc.constantFrom(0, -0, 1, 999, 1000, -1000, 999_999, 1_000_000, 1441, 6236, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER + 2, 1e21, NaN, Infinity, -Infinity),
  fc.double({ min: -100_000, max: 100_000, noNaN: true }),
);

describe('numbers, dates and times through kept formatters', () => {
  const zone = process.env.TZ;
  afterEach(() => {
    process.env.TZ = zone;
  });

  it('[LANG-7] a number reads exactly as toLocaleString writes it, in English and in Arabic', () => {
    const en = formatIn('en');
    const ar = formatIn('ar');
    fc.assert(
      fc.property(numbers, numberOptions, (n, options) => {
        expect(en.formatNumber(n, options)).toBe(n.toLocaleString('en-US', options));
        // Arabic: no thousands separator unless asked, Arabic-Indic digits and marks (src/i18n/digits).
        const western = n.toLocaleString('en-US', { useGrouping: false, ...options });
        expect(ar.formatNumber(n, options)).toBe(inArabicDigits(western.replace(/,/g, '٬').replace(/\./g, '٫').replace(/%/g, '٪')));
      }),
      { numRuns: runs(600) },
    );
  });

  it('[LANG-7] a date and a time read exactly as toLocaleDateString and toLocaleTimeString write them, in any time zone, the zone changing as the app runs', () => {
    const en = formatIn('en');
    const ar = formatIn('ar');
    fc.assert(
      fc.property(zones, moments, dateOptions, timeOptions, englishLocales, (tz, date, dates, times, english) => {
        // The phone's zone changes while the formatters made in the zone before are still kept.
        process.env.TZ = tz;
        expect(en.formatDate(date, dates, english)).toBe(date.toLocaleDateString(localeOf(english), dates));
        expect(en.formatTime(date, times, english)).toBe(date.toLocaleTimeString(localeOf(english), times));
        expect(ar.formatDate(date, dates, english)).toBe(inArabicDigits(date.toLocaleDateString('ar', dates)));
        expect(ar.formatTime(date, times, english)).toBe(inArabicDigits(date.toLocaleTimeString('ar', times)));
        expect(en.weekdayName(date)).toBe(date.toLocaleDateString('en-US', { weekday: 'long' }));
        expect(en.monthName(date, 'short')).toBe(date.toLocaleDateString('en-US', { month: 'short' }));
      }),
      { numRuns: runs(400) },
    );
  });

  it('[LANG-7] a calendar day reads as its own local midnight does, whatever the zone', () => {
    const en = formatIn('en');
    const days = fc.tuple(fc.integer({ min: 2020, max: 2040 }), fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 28 }));
    fc.assert(
      fc.property(zones, days, englishLocales, (tz, [y, m, d], english) => {
        process.env.TZ = tz;
        const day = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        for (const options of [{ weekday: 'long' }, { month: 'long', day: 'numeric' }, {}] as Intl.DateTimeFormatOptions[]) {
          expect(en.formatDay(day, options, english)).toBe(new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(localeOf(english), { ...options, timeZone: 'UTC' }));
        }
      }),
      { numRuns: runs(150) },
    );
  });

  it('[LANG-7] a list’s worth of numbers and dates makes no formatter per row', () => {
    const en = formatIn('en');
    const ar = formatIn('ar');
    const number = jest.spyOn(Number.prototype, 'toLocaleString');
    const dateText = jest.spyOn(Date.prototype, 'toLocaleDateString');
    const timeText = jest.spyOn(Date.prototype, 'toLocaleTimeString');
    const NumberFormat = jest.spyOn(Intl, 'NumberFormat');
    const DateTimeFormat = jest.spyOn(Intl, 'DateTimeFormat');
    try {
      // The Read tab's list: 114 surahs, a number in each row's mark and in what VoiceOver reads; Activity: a date and a time a row.
      for (let round = 0; round < 10; round++) {
        for (let n = 1; n <= 114; n++) {
          const at = new Date(2026, 0, n, 5, n % 60);
          for (const f of [en, ar]) {
            f.formatNumber(n);
            f.formatNumber(n * 37);
            f.formatNumber(n / 7, { maximumFractionDigits: 1 });
            f.formatDate(at, { weekday: 'short', month: 'short', day: 'numeric' });
            f.dayMonth(at, { weekday: 'long' });
            f.formatTime(at);
            f.formatDay(`2026-01-${String((n % 28) + 1).padStart(2, '0')}`, { weekday: 'long' });
          }
        }
      }
      // 15,960 texts: none through a call that makes its own formatter, and a handful of formatters in all.
      expect(number).not.toHaveBeenCalled();
      expect(dateText).not.toHaveBeenCalled();
      expect(timeText).not.toHaveBeenCalled();
      expect(NumberFormat.mock.calls.length + DateTimeFormat.mock.calls.length).toBeLessThanOrEqual(24);
    } finally {
      jest.restoreAllMocks();
    }
  });

  it('[LANG-7] the phone’s own clock style is read again once the app comes back to the front', () => {
    const en = formatIn('en');
    const at = new Date(2026, 0, 5, 17, 7);
    const DateTimeFormat = jest.spyOn(Intl, 'DateTimeFormat');
    try {
      en.formatTime(at);
      en.formatTime(at);
      const made = DateTimeFormat.mock.calls.length;
      expect(made).toBe(1);
      // Back from the phone's Settings, where 24-hour time may have been switched on.
      en.deviceSettingsMayHaveChanged();
      en.formatTime(at);
      expect(DateTimeFormat.mock.calls.length).toBe(made + 1);
      // A named locale's formatter holds nothing of the phone's: kept.
      en.formatDate(at, { month: 'short' });
      const named = DateTimeFormat.mock.calls.length;
      en.deviceSettingsMayHaveChanged();
      en.formatDate(at, { month: 'short' });
      expect(DateTimeFormat.mock.calls.length).toBe(named);
    } finally {
      jest.restoreAllMocks();
    }
  });
});
