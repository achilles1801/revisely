// Which language the app shows. English is the source and the fallback. Arabic has strings (src/i18n/ar) but is
// offered only in Revisely Dev until every screen has it and the native release that declares it is out
// (src/i18n/README.md, "Arabic"): the store app offers SHIPPED alone.

/** The languages the app has strings for. */
export const LANGUAGES = ['en', 'ar'] as const;
export type Language = (typeof LANGUAGES)[number];
export const FALLBACK: Language = 'en';

/** The languages the store app offers. Arabic joins once it ships whole. */
export const SHIPPED: readonly Language[] = ['en'];

/** Each language's name in itself, as the picker shows it. */
export const LANGUAGE_NAMES: Record<Language, string> = { en: 'English', ar: 'العربية' };

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value);
}

/**
 * Tests and E2E builds always run in English, whatever the machine's or simulator's language:
 * scenario queries and Maestro flows match the English text.
 *
 * `e2e` is written out in full: the bundler inlines `process.env.EXPO_PUBLIC_E2E` only as that text. Read off `env`
 * (until Nov 29 2026) it was never there in an E2E build, so the build wasn't pinned, and a flow's Arabic launch
 * restarted the app for its direction.
 */
export function pinnedToEnglish(
  env: Record<string, string | undefined> = process.env,
  e2e: boolean = process.env.EXPO_PUBLIC_E2E === '1',
): boolean {
  return env.JEST_WORKER_ID != null || env.NODE_ENV === 'test' || e2e;
}

/**
 * The first of the phone's preferred languages (BCP 47 tags, most preferred first) that the app
 * has, else English. "ar-SA" matches "ar".
 */
export function resolveLanguage(
  preferred: readonly string[],
  supported: readonly string[] = SHIPPED,
  pinned: boolean = pinnedToEnglish(),
): Language {
  if (pinned) return FALLBACK;
  for (const tag of preferred) {
    const lower = tag.toLowerCase().replace(/_/g, '-');
    const exact = supported.find((l) => l.toLowerCase() === lower);
    if (isLanguage(exact)) return exact;
    const base = supported.find((l) => l.toLowerCase() === lower.split('-')[0]);
    if (isLanguage(base)) return base;
  }
  return FALLBACK;
}

/** The phone's preferred languages, as far as JavaScript can tell without a native module. */
export function deviceLanguages(): string[] {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale;
    return locale ? [locale] : [];
  } catch {
    return [];
  }
}
