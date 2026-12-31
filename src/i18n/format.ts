// Dates, times and numbers in the app's language (step 4 of the Arabic study).
//
// English shows exactly what it always has. Each call names the locale it has always used:
// 'en-US' (the default: names and US-order dates, "Nov 15"), 'en-GB' (day first, "15 November")
// or 'device' (the phone's own, for clock times: 12 or 24 hours as the phone is set). The orders
// the designs chose by hand ("Wednesday 28 October", no comma) stay hand-built in English.
// Another language uses Intl with its own locale and order for all of them.
import { isPlainInteger, localDigits, localNumber, localNumeral, numberText } from './digits';
import { currentLanguage, t } from './instance';

export type EnglishLocale = 'en-US' | 'en-GB' | 'device';

/** Each language's Intl locale. Arabic's digits come from digits.ts (Majd's choice 1). */
const LOCALES: Record<string, string> = { en: 'en-US', ar: 'ar' };

const isEnglish = () => currentLanguage() === 'en';

/** Intl's text in the language's digits: unchanged in English. */
const digits = (text: string): string => (isEnglish() ? text : localDigits(text, currentLanguage()));

/**
 * The locale for a toLocale…String or Intl call: in English the one this call has always used
 * (undefined = the phone's), in another language that language's.
 */
export function dateLocale(english: EnglishLocale = 'en-US'): string | undefined {
  if (isEnglish()) return english === 'device' ? undefined : english;
  return LOCALES[currentLanguage()] ?? currentLanguage();
}

/** The locale for numbers: "1,234" in English. */
export function numberLocale(): string {
  return isEnglish() ? 'en-US' : (LOCALES[currentLanguage()] ?? currentLanguage());
}

/** A date with Intl's options: "Sat, Oct 24", "October 2026". */
export function formatDate(date: Date, options: Intl.DateTimeFormatOptions, english: EnglishLocale = 'en-US'): string {
  return digits(localText(date, dateLocale(english), options, 'date'));
}

/**
 * A calendar day ('YYYY-MM-DD') with Intl's date options: "Tuesday", "November 17". It names the day as written in
 * any time zone, so each language and set of options makes its formatter once: toLocaleDateString makes a new one on
 * every call, and Activity's search words asked three times an item (Nov 17 2026).
 */
export function formatDay(day: string, options: Intl.DateTimeFormatOptions, english: EnglishLocale = 'en-US'): string {
  const [y, m, d] = day.split('-').map(Number);
  return digits(utcFormat(dateLocale(english), options, 'date').format(new Date(Date.UTC(y, m - 1, d))));
}

/** A clock time, "5:07 AM", in the phone's 12- or 24-hour style. */
export function formatTime(
  date: Date,
  options: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' },
  english: EnglishLocale = 'device',
): string {
  return digits(localText(date, dateLocale(english), options, 'time'));
}

// Dates and times are written by formatters made once (LANG-7). `date.toLocaleDateString(locale, options)` makes a new
// formatter on every call, and on Android making one costs a millisecond or more (Hermes asks Java's ICU for it; an
// iPhone's is several times cheaper): a list with a date in every row paid it per row, each time it was drawn.
//
// A kept formatter must not hold on to what can change while the app runs:
// - The phone's time zone. A formatter with no zone of its own keeps the zone it was made in. So the kept ones write
//   in UTC, and are given the moment moved by the phone's offset at that moment: the same clock and calendar reading.
// - The phone's own language and 12- or 24-hour clock ('device'). Those formatters are dropped whenever the app comes
//   back to the front (deviceSettingsMayHaveChanged), which is the only time they can have changed.
type Kind = 'date' | 'time';
const DATE_FIELDS = ['weekday', 'year', 'month', 'day'] as const;
const TIME_FIELDS = ['dayPeriod', 'hour', 'minute', 'second', 'fractionalSecondDigits'] as const;

/** The options toLocaleDateString and toLocaleTimeString read: the fields they add when none of theirs is asked for. */
function withDefaults(options: Intl.DateTimeFormatOptions, kind: Kind): Intl.DateTimeFormatOptions {
  const o = options as Record<string, unknown>;
  if (o.dateStyle !== undefined || o.timeStyle !== undefined) return options;
  const hasDate = DATE_FIELDS.some((f) => o[f] !== undefined);
  const hasTime = TIME_FIELDS.some((f) => o[f] !== undefined);
  const out: Intl.DateTimeFormatOptions = { ...options };
  if (kind === 'date' && !hasDate) Object.assign(out, { year: 'numeric', month: 'numeric', day: 'numeric' });
  if (kind === 'time' && !hasTime) Object.assign(out, { hour: 'numeric', minute: 'numeric', second: 'numeric' });
  return out;
}

const namedFormats = new Map<string, Intl.DateTimeFormat>();
let deviceFormats = new Map<string, Intl.DateTimeFormat>();

/** The formatter for these options in this locale (undefined: the phone's own), made once. */
function keptFormat(locale: string | undefined, options: Intl.DateTimeFormatOptions, kind: Kind): Intl.DateTimeFormat {
  const kept = locale === undefined ? deviceFormats : namedFormats;
  const key = `${locale ?? ''}|${kind}|${JSON.stringify(options)}`;
  let format = kept.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, withDefaults(options, kind));
    kept.set(key, format);
  }
  return format;
}

/** The kept formatter that writes in UTC (for a moment moved by the phone's offset, or a calendar day). */
function utcFormat(locale: string | undefined, options: Intl.DateTimeFormatOptions, kind: Kind): Intl.DateTimeFormat {
  return keptFormat(locale, { ...options, timeZone: 'UTC' }, kind);
}

/** `date.toLocaleDateString(locale, options)` ('date') or `date.toLocaleTimeString(locale, options)` ('time'). */
function localText(date: Date, locale: string | undefined, options: Intl.DateTimeFormatOptions, kind: Kind): string {
  // A zone of its own: the formatter keeps nothing of the phone's.
  if (options.timeZone !== undefined) return keptFormat(locale, options, kind).format(date);
  // The zone's name is the phone's zone itself: asked each time.
  if (options.timeZoneName !== undefined || Number.isNaN(date.getTime())) {
    return kind === 'date' ? date.toLocaleDateString(locale, options) : date.toLocaleTimeString(locale, options);
  }
  return utcFormat(locale, options, kind).format(new Date(date.getTime() - date.getTimezoneOffset() * 60_000));
}

/** The phone's language or clock style may have changed (the app is back at the front): its formatters are made again. */
export function deviceSettingsMayHaveChanged(): void {
  deviceFormats = new Map();
}

/** A number, "1,234" (in Arabic "١٢٣٤": digits.ts). */
export function formatNumber(n: number, options?: Intl.NumberFormatOptions): string {
  if (!isEnglish()) return localNumber(n, currentLanguage(), options);
  // A count with no options, the usual case, is its digits in threes: no formatter is asked (LANG-7).
  if (options === undefined && isPlainInteger(n)) return groupedInteger(n);
  return numberText(n, numberLocale(), options);
}

/** A whole number as en-US writes it: "7", "604", "1,234", "-12,345". */
function groupedInteger(n: number): string {
  const text = String(Math.abs(n));
  if (text.length <= 3) return n < 0 ? `-${text}` : text;
  let out = '';
  for (let end = text.length; end > 0; end -= 3) out = text.slice(Math.max(0, end - 3), end) + (out ? `,${out}` : '');
  return n < 0 ? `-${out}` : out;
}

/** "87%", "17.9%" (to `decimals` places); in Arabic «٨٧٪», «١٧٫٩٪». */
export function formatPercentage(n: number, decimals = 0): string {
  const text = n.toFixed(decimals);
  return isEnglish() ? `${text}%` : `${localNumeral(text, currentLanguage())}٪`;
}

/** The week's day letters, Sunday first: S M T W T F S; in Arabic «ح ن ث ر خ ج س». */
export function weekdayLetters(): string[] {
  return t('common.weekdayLetters').split(' ');
}

/** A number written by the code ("0.4" from toFixed) in the language's digits; unchanged in English. */
export function formatNumeral(text: string): string {
  return isEnglish() ? text : localNumeral(text, currentLanguage());
}

/** "Wednesday", "Wed", "W". */
export function weekdayName(date: Date, width: 'long' | 'short' | 'narrow' = 'long', timeZone?: string): string {
  return formatDate(date, timeZone ? { weekday: width, timeZone } : { weekday: width });
}

/** "October", "Oct". */
export function monthName(date: Date, width: 'long' | 'short' = 'long', timeZone?: string): string {
  return formatDate(date, timeZone ? { month: width, timeZone } : { month: width });
}

/**
 * The day and the month, day first: "28 October", "1 Oct", "28 October 2025" with `year`; with
 * `weekday`, "Wednesday 28 October" or "Mon 16 Nov". No commas in English, as the designs have it.
 */
export function dayMonth(
  date: Date,
  opts: { month?: 'long' | 'short'; weekday?: 'long' | 'short'; year?: boolean } = {},
): string {
  const month = opts.month ?? 'long';
  if (isEnglish()) {
    const parts = [`${date.getDate()}`, monthName(date, month)];
    if (opts.weekday) parts.unshift(weekdayName(date, opts.weekday));
    if (opts.year) parts.push(`${date.getFullYear()}`);
    return parts.join(' ');
  }
  return formatDate(date, {
    day: 'numeric',
    month,
    // Arabic has no shorter day to put in a date: an iPhone gives «ثلاثاء» where a date says «الثلاثاء» (as Android does).
    ...(opts.weekday ? { weekday: currentLanguage() === 'ar' ? 'long' : opts.weekday } : {}),
    ...(opts.year ? { year: 'numeric' } : {}),
  });
}
