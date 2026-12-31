// The i18next instance behind t(). UI text comes from t(), keyed by the folder it shows in;
// English (src/i18n/en) is the source and the fallback. How to add strings: src/i18n/README.md.
//
// The language is decided once, at launch (choice.ts applies the one chosen in Revisely Dev before
// the first screen): changing it means a restart, which a right-to-left language needs anyway
// (React Native lays out RTL from the next launch). So t() is a plain function, usable in
// components and in lib/ alike; call it where the text is used, never in a module-level constant,
// which would keep the language of the first import.
//
// A number given to t() is written in the language's digits ("{{count}} صفحة" → "١٢ صفحة"):
// English's are left exactly as they were.
//
// Hermes has no Intl.PluralRules, which i18next's plurals use; the polyfill installs itself only
// where it's missing (Node, in Jest, has it).
import 'intl-pluralrules';
import i18next, { type FormatterModule } from 'i18next';
import { ar } from './ar';
import { localNumber } from './digits';
import { en } from './en';
import { deviceLanguages, FALLBACK, LANGUAGES, resolveLanguage } from './language';
import './types';

export const i18n = i18next.createInstance();

/** Numbers in a value, in the language's digits; everything else as given. */
const digitsFormatter: FormatterModule = {
  type: 'formatter',
  init: () => undefined,
  add: () => undefined,
  addCached: () => undefined,
  // i18next types the result as a string; anything not a number goes back exactly as given, as before.
  format: (value: unknown, _format?: string, lng?: string): string =>
    (typeof value === 'number' && lng && lng !== 'en' ? localNumber(value, lng) : value) as string,
};

void i18n.use(digitsFormatter).init({
  lng: resolveLanguage(deviceLanguages()),
  fallbackLng: FALLBACK,
  supportedLngs: [...LANGUAGES],
  resources: { en: { translation: en }, ar: { translation: ar } },
  // Everything is bundled: init finishes before this module returns.
  initAsync: false,
  // React escapes text itself. Every value goes through the formatter (numbers get the language's digits).
  interpolation: { escapeValue: false, alwaysFormat: true },
  returnNull: false,
});

const lookUp = i18n.getFixedT(null, 'translation');

// A text asked for again is answered from a kept copy (BEHAVIOUR.md LANG-8). A lookup walks the key's path, fills in
// the values and looks for nested keys, about 0.3 ms each on an Android phone, and a screen asks for hundreds every
// time it renders (Settings: 363). The same key with the same values gives the same text until the language or the
// strings themselves change, and then every copy is dropped.
const KEPT_MAX = 4000;
const kept = new Map<string, string>();
const forget = () => kept.clear();
i18n.on('languageChanged', forget);
i18n.store.on('added', forget);
i18n.store.on('removed', forget);

/** What a call is kept under: its key and plain values. null: asked for each time (a value that isn't plain). */
function keptAs(key: unknown, options: unknown): string | null {
  if (typeof key !== 'string') return null;
  if (options === undefined) return key;
  if (options === null || typeof options !== 'object') return null;
  let name = key;
  for (const field in options as Record<string, unknown>) {
    const value = (options as Record<string, unknown>)[field];
    if (typeof value === 'string') name += `\u0001${field}\u0002s${value.length}:${value}`;
    else if (typeof value === 'number') name += `\u0001${field}\u0002n${Object.is(value, -0) ? '-0' : String(value)}`;
    else if (typeof value === 'boolean') name += `\u0001${field}\u0002b${String(value)}`;
    else return null;
  }
  return name;
}

/** The text for a key, in the app's language. */
export const t = ((key: unknown, options?: unknown, ...rest: unknown[]) => {
  const look = lookUp as unknown as (...args: unknown[]) => unknown;
  const name = rest.length === 0 ? keptAs(key, options) : null;
  if (name === null) return look(key, options, ...rest);
  const had = kept.get(name);
  if (had !== undefined) return had;
  const text = options === undefined ? look(key) : look(key, options);
  if (typeof text === 'string') {
    if (kept.size >= KEPT_MAX) kept.clear();
    kept.set(name, text);
  }
  return text;
}) as unknown as typeof lookUp;

/** How many texts are kept (tests). */
export function keptTexts(): number {
  return kept.size;
}

/** The language the app is showing ('en', 'ar'). */
export function currentLanguage(): string {
  return i18n.language;
}
