// Answers asked for again and again are kept, never worked out again (BEHAVIOUR.md LANG-8, TAB-8). On Majd's Android
// phone a tap inside Activity or Settings cost 300 to 800 ms of JavaScript (CI's emulator, Dec 19 2026), and two things
// showed in every one: looking a text up (t(), about 0.3 ms each, 363 of them on every render of Settings) and the day's
// prayer times (three days of the sun's sums for every render that shows a prayer or needs the day's Fajr).
// The kept answer is exactly the worked-out one: in English and Arabic, with any values, at any place, day and zone.

import fc from 'fast-check';
import { en } from '../../../src/i18n/en';
import { i18n, keptTexts, t } from '../../../src/i18n/instance';
import { CALCULATION_METHODS, dayTimes, keptDayTimes } from '../../../src/lib/prayer/times';
import { restoreZone, runs, useZone } from './fixtures';

type Tree = { [key: string]: string | Tree };

/** Every text in the English strings, by its key. */
function leaves(node: Tree, path: string[] = []): { key: string; text: string }[] {
  return Object.entries(node).flatMap(([name, value]) =>
    typeof value === 'string' ? [{ key: [...path, name].join('.'), text: value }] : leaves(value, [...path, name]),
  );
}
const TEXTS = leaves(en as unknown as Tree);
const valuesOf = (text: string) => [...new Set([...text.matchAll(/\{\{\s*([A-Za-z0-9_]+)/g)].map((m) => m[1]))];

/** A text's key with a value for each thing it fills in (a count for a plural's key). */
const asked = fc.constantFrom(...TEXTS).chain(({ key, text }) => {
  const plural = /_(zero|one|two|few|many|other)$/.exec(key);
  const names = valuesOf(text);
  const value = fc.oneof(fc.integer({ min: -3, max: 1200 }), fc.double({ noNaN: true, min: -10, max: 10 }), fc.string({ maxLength: 12 }), fc.boolean());
  const fields: Record<string, fc.Arbitrary<unknown>> = Object.fromEntries(names.map((n) => [n, n === 'count' ? fc.integer({ min: 0, max: 1200 }) : value]));
  if (plural) fields.count = fc.integer({ min: 0, max: 1200 });
  const base = plural ? key.slice(0, -plural[0].length) : key;
  return fc.record({
    key: fc.constantFrom(key, base),
    options: Object.keys(fields).length ? fc.oneof(fc.record(fields), fc.constant(undefined)) : fc.constant(undefined),
  });
});

const lookedUp = (key: string, options: unknown) => (options === undefined ? i18n.t(key as never) : i18n.t(key as never, options as never));
const kept = (key: string, options: unknown) => (options === undefined ? t(key as never) : t(key as never, options as never));

afterEach(async () => {
  await i18n.changeLanguage('en');
});

describe('texts are kept (LANG-8)', () => {
  it.each(['en', 'ar'])('[LANG-8] a kept text is exactly the looked-up one, with any values, asked once or again (%s)', async (language) => {
    await i18n.changeLanguage(language);
    expect(TEXTS.length).toBeGreaterThan(1000);
    fc.assert(
      fc.property(asked, ({ key, options }) => {
        const text = lookedUp(key, options);
        expect(kept(key, options)).toBe(text);
        expect(kept(key, options)).toBe(text);
      }),
      { numRuns: runs(2000) },
    );
  });

  it('[LANG-8] a text asked for a thousand times is looked up once', () => {
    const translate = jest.spyOn((i18n as unknown as { translator: { translate: (...args: unknown[]) => unknown } }).translator, 'translate');
    try {
      const first = t('settings.title');
      expect(first).not.toBe('settings.title');
      const withValues = t('common.pages' as never, { count: 12 } as never);
      expect(withValues).toBe('12 pages');
      translate.mockClear();
      for (let i = 0; i < 1000; i++) {
        expect(t('settings.title')).toBe(first);
        expect(t('common.pages' as never, { count: 12 } as never)).toBe(withValues);
      }
      expect(translate).not.toHaveBeenCalled();
      // A value that isn't a plain one (an object) is looked up each time: nothing says two of them are the same.
      t('settings.title', { thing: {} } as never);
      t('settings.title', { thing: {} } as never);
      expect(translate).toHaveBeenCalledTimes(2);
    } finally {
      translate.mockRestore();
    }
  });

  it('[LANG-8] values that read alike are not the same answer: 1 and "1", and a value that holds another’s separator', () => {
    i18n.addResource('en', 'translation', 'probeKept.pair', '{{a}}/{{b}}');
    try {
      expect(t('probeKept.pair' as never, { a: 'x', b: 'y' } as never)).toBe('x/y');
      expect(t('probeKept.pair' as never, { a: 'x\u0001b\u0002s1:y', b: 'z' } as never)).toBe('x\u0001b\u0002s1:y/z');
      expect(t('probeKept.pair' as never, { a: 1, b: '1' } as never)).toBe('1/1');
      expect(t('probeKept.pair' as never, { a: '1', b: 1 } as never)).toBe('1/1');
    } finally {
      i18n.removeResourceBundle('en', 'probeKept');
    }
  });

  it('[LANG-8] another language, or a changed string, drops every kept text', async () => {
    const english = t('settings.title');
    expect(keptTexts()).toBeGreaterThan(0);
    await i18n.changeLanguage('ar');
    expect(keptTexts()).toBe(0);
    const arabic = t('settings.title');
    expect(arabic).not.toBe(english);
    expect(arabic).toBe(i18n.t('settings.title'));
    await i18n.changeLanguage('en');
    expect(t('settings.title')).toBe(english);

    i18n.addResource('en', 'translation', 'probeKept.word', 'first');
    expect(t('probeKept.word' as never)).toBe('first');
    i18n.addResource('en', 'translation', 'probeKept.word', 'second');
    expect(t('probeKept.word' as never)).toBe('second');
  });
});

type PrayerLib = typeof import('../../../src/lib/prayer/times');
/** The prayer library with nothing kept. */
function freshLib(): PrayerLib {
  let lib!: PrayerLib;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    lib = require('../../../src/lib/prayer/times') as PrayerLib;
  });
  return lib;
}

const places = fc.record({ latitude: fc.double({ min: -89, max: 89, noNaN: true }), longitude: fc.double({ min: -180, max: 180, noNaN: true }) });
const days = fc.record({ y: fc.integer({ min: 2020, max: 2035 }), m: fc.integer({ min: 0, max: 11 }), d: fc.integer({ min: 1, max: 28 }), h: fc.integer({ min: 0, max: 23 }) });
const settings = fc.record({
  method: fc.constantFrom(...CALCULATION_METHODS.map((m) => m.id)),
  highLatitude: fc.constantFrom('recommended', 'middleofthenight', 'seventhofthenight', 'twilightangle'),
  madhab: fc.constantFrom('standard', 'hanafi'),
  adjustments: fc.record({
    fajr: fc.integer({ min: -30, max: 30 }),
    dhuhr: fc.integer({ min: -30, max: 30 }),
    asr: fc.integer({ min: -30, max: 30 }),
    maghrib: fc.integer({ min: -30, max: 30 }),
    isha: fc.integer({ min: -30, max: 30 }),
  }),
});
const zones = fc.constantFrom('UTC', 'America/Chicago', 'Asia/Kathmandu', 'Pacific/Kiritimati', 'Pacific/Apia', 'Europe/London', 'Asia/Riyadh');
const stamps = (times: ReturnType<PrayerLib['dayTimes']>) =>
  JSON.stringify(Object.entries(times).map(([name, at]) => [name, at instanceof Date ? at.getTime() : at]));

describe('a day’s prayer times are kept (TAB-8)', () => {
  afterEach(() => restoreZone());

  it('[TAB-8] the kept times are exactly the worked-out ones: any place, day, settings and zone, asked once or again', () => {
    fc.assert(
      fc.property(zones, places, days, settings, settings, (zone, place, { y, m, d, h }, s, other) => {
        useZone(zone);
        const date = new Date(y, m, d, h);
        const worked = stamps(freshLib().dayTimes(place, date, s as never));
        expect(stamps(dayTimes(place, date, s as never))).toBe(worked);
        expect(stamps(dayTimes(place, date, s as never))).toBe(worked);
        // The same place and day with other settings, or a place beside it, is its own answer.
        expect(stamps(dayTimes(place, date, other as never))).toBe(stamps(freshLib().dayTimes(place, date, other as never)));
        const beside = { latitude: place.latitude, longitude: place.longitude > 0 ? place.longitude - 7 : place.longitude + 7 };
        expect(stamps(dayTimes(beside, date, s as never))).toBe(stamps(freshLib().dayTimes(beside, date, s as never)));
        // The same place and date in another zone is another day's noon: its own answer, never this one's.
        useZone(zone === 'UTC' ? 'Pacific/Kiritimati' : 'UTC');
        const there = new Date(y, m, d, h);
        expect(stamps(dayTimes(place, there, s as never))).toBe(stamps(freshLib().dayTimes(place, there, s as never)));
      }),
      { numRuns: runs(300) },
    );
  });

  it('[TAB-8] a day asked for a thousand times, at any hour, is worked out once, and a caller that moves a time changes nobody else’s', () => {
    useZone('America/Chicago');
    const place = { latitude: 29.76, longitude: -95.37 };
    const s = { method: 'NorthAmerica', highLatitude: 'recommended', madhab: 'standard', adjustments: { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 } } as never;
    const first = dayTimes(place, new Date(2026, 11, 19, 9), s);
    const before = keptDayTimes();
    for (let i = 0; i < 1000; i++) dayTimes(place, new Date(2026, 11, 19, i % 24, i % 60), s);
    expect(keptDayTimes()).toBe(before);
    const fajr = first.fajr!.getTime();
    first.fajr!.setHours(23);
    expect(dayTimes(place, new Date(2026, 11, 19, 9), s).fajr!.getTime()).toBe(fajr);
    // The next day is its own.
    dayTimes(place, new Date(2026, 11, 20, 9), s);
    expect(keptDayTimes()).toBe(before + 1);
  });
});
