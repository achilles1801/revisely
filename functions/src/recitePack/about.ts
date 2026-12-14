// What a Recite pack turns on, in keys a phone can name in plain words (Majd, Dec 10 2026: "i don't like how i don't know
// what model im using in dev like if the fixes are in or not"). The pack maker (scripts/recite-pack-make.js) works it out
// from the pack's own config.json as it uploads it and keeps it with the pack's record; the recitePack callable hands it
// to the phone with the pack; the app shows it for the pack its engine has open. Nothing here changes what a pack does.

/** One thing a pack can turn on, and the first engine that runs it (an older engine ignores it). */
export interface PackFeature {
  key: string;
  on: boolean;
  /** The first engine version that runs it. */
  since: string;
  /** The day it first reached a Revisely Dev pack. */
  added: string;
  /** Plain words for the reciter: under 60 characters, sentence case, no full stop, no internal names (Live marks UI). */
  text: string;
  /** A setting's value where it has one (the qalqalah bar). */
  value?: number;
}

export interface PackAbout {
  /** The pack's name (its manifest's version): "pack-dev026-la". */
  name: string;
  /** The day it was made, UTC: "2026-12-10". */
  made: string;
  features: PackFeature[];
}

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const obj = (v: unknown): Json => (isObj(v) ? v : {});

/** The switches a phone names, in the order it lists them, each read from the pack's config.json. */
const FEATURES: {
  key: string;
  since: string;
  added: string;
  text: string;
  on: (env: Json, live: Json, engine: Json) => boolean;
  value?: (engine: Json) => number | undefined;
}[] = [
  { key: 'smallCheck', since: '0.2.4', added: '2026-12-07', text: 'A second check before a mark is shown', on: (env) => env.RECITE_SMALL_CHECK === '1' && env.RECITE_HOLD_HEARD === '1' },
  { key: 'heardReplaced', since: '0.2.4', added: '2026-12-07', text: 'Says which word you said instead', on: (env) => env.RECITE_HEARD_REPLACED === '1' },
  { key: 'findAgain', since: '0.2.4', added: '2026-12-07', text: 'Finds your place again when it loses you', on: (_e, live) => live.FIND_AGAIN === true },
  { key: 'notClearVowels', since: '0.2.5', added: '2026-12-08', text: 'Not clear is used only for vowels', on: (env) => env.RECITE_UNCLEAR_VOWELS === '1' },
  {
    key: 'qalqBar',
    since: '0.2.6',
    added: '2026-12-09',
    text: 'Qalqalah is marked only when clearly missed',
    on: (_e, _l, engine) => typeof engine.QALQ_BAR === 'number',
    value: (engine) => (typeof engine.QALQ_BAR === 'number' ? engine.QALQ_BAR : undefined),
  },
  { key: 'findTail', since: '0.2.6', added: '2026-12-09', text: 'Finds you again after you jump back', on: (_e, live) => live.FIND_TAIL === true },
  { key: 'seekFrame', since: '0.2.6', added: '2026-12-09', text: 'Shows when it is looking for your place', on: (_e, live) => live.SEEK_FRAME === true },
  { key: 'lookalike', since: '0.2.6', added: '2026-12-10', text: 'Names the look-alike passage you went into', on: (_e, live) => live.LOOKALIKE_LIVE === true },
  { key: 'latch', since: '0.2.7', added: '2026-12-10', text: 'A slip you fix right away still counts', on: (env) => env.RECITE_LATCH === '1' },
  {
    key: 'maddPause',
    since: '0.2.7',
    added: '2026-12-10',
    text: 'Strict: a pause inside a madd isn’t counted in its length',
    on: (_e, _l, engine) => engine.MADD_PAUSE === true,
  },
  {
    key: 'lookalikeStay',
    since: '0.2.7',
    added: '2026-12-10',
    text: 'Stays with you as you read on in a look-alike passage',
    on: (_e, live) => typeof live.LA_STAY === 'number' && live.LA_STAY > 0,
  },
  {
    key: 'heldTail',
    since: '0.2.8',
    added: '2026-12-15',
    text: 'A note you hold long isn’t marked as an extra word',
    // RECITE_HELD_TAIL (config's P.held_tail; the env records it): 0 removes nothing, so only a dial above 0 is on
    on: (env) => typeof env.RECITE_HELD_TAIL === 'string' && Number(env.RECITE_HELD_TAIL) > 0,
  },
];

const NAME = /^[A-Za-z0-9._-]{1,64}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const KEY = /^[a-zA-Z]{1,32}$/;
const VERSION = /^\d+\.\d+\.\d+$/;
const MAX_FEATURES = 12;
/** Plain words: printable, no full stop at the end, under 60 characters. */
const TEXT = /^[^\u0000-\u001f]{1,59}$/;

/** A pack's `about` from its config.json and manifest.json (parsed) and the day it is made. */
export function aboutOf(config: unknown, manifest: unknown, made: string): PackAbout {
  const c = obj(config);
  const env = obj(c.env);
  const constants = obj(c.constants);
  const live = obj(constants.live);
  const engine = obj(constants.engine);
  const version = obj(manifest).version;
  if (typeof version !== 'string' || !NAME.test(version)) throw new Error('the manifest has no usable version');
  if (!DAY.test(made)) throw new Error(`not a day: ${made}`);
  return {
    name: version,
    made,
    features: FEATURES.map((f) => {
      const on = f.on(env, live, engine);
      const value = on && f.value ? f.value(engine) : undefined;
      return { key: f.key, on, since: f.since, added: f.added, text: f.text, ...(value !== undefined ? { value } : {}) };
    }),
  };
}

/** A record's `about`, checked; null when absent or malformed (the pack itself stays good without it). */
export function parseAbout(raw: unknown): PackAbout | null {
  if (!isObj(raw)) return null;
  const { name, made, features } = raw;
  if (typeof name !== 'string' || !NAME.test(name) || typeof made !== 'string' || !DAY.test(made)) return null;
  if (!Array.isArray(features) || features.length > MAX_FEATURES) return null;
  const out: PackFeature[] = [];
  for (const f of features) {
    if (!isObj(f) || typeof f.key !== 'string' || !KEY.test(f.key) || typeof f.on !== 'boolean') return null;
    if (typeof f.since !== 'string' || !VERSION.test(f.since)) return null;
    if (typeof f.added !== 'string' || !DAY.test(f.added)) return null;
    if (typeof f.text !== 'string' || !TEXT.test(f.text) || f.text.endsWith('.')) return null;
    if (f.value !== undefined && (typeof f.value !== 'number' || !Number.isFinite(f.value))) return null;
    out.push({ key: f.key, on: f.on, since: f.since, added: f.added, text: f.text, ...(f.value !== undefined ? { value: f.value as number } : {}) });
  }
  return { name, made, features: out };
}
