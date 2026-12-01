// How long each page took (SESS-12, Revisely Dev): whole seconds, by its number. A day's session holds one map a phone, each phone its own
// whole map, so a change sent twice changes nothing and two phones never write over each other; everything else holds one. The rules
// can't look into a map's values, so what reads one takes only what can be a page's time and leaves out the rest: nothing is said rather
// than a wrong time.

/** A page's number → its seconds. */
export type PageSecs = Record<string, number>;

const A_DAY = 86_400;
/** The rules' limit (firestore.rules): a day's session holds this many phones' maps. */
export const MOST_PHONES = 20;

const isMap = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isPage = (key: string) => /^[1-9]\d{0,2}$/.test(key) && Number(key) <= 604;

/** A page's time, or null for what can't be one: not a number, under a second, or longer than a day. */
function secsOf(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const secs = Math.round(value);
  return secs >= 1 && secs <= A_DAY ? secs : null;
}

/** A map as it was kept, whatever is there. */
export function pageSecsOf(value: unknown): PageSecs {
  const out: PageSecs = {};
  if (!isMap(value)) return out;
  for (const [page, v] of Object.entries(value)) {
    const secs = secsOf(v);
    if (isPage(page) && secs != null) out[page] = secs;
  }
  return out;
}

export const anyPageSecs = (secs: PageSecs): boolean => Object.keys(secs).length > 0;

/** From milliseconds, as they are counted. */
export function pageSecsFromMs(ms: Readonly<Record<string, number>>): PageSecs {
  return pageSecsOf(Object.fromEntries(Object.entries(ms).map(([page, v]) => [page, v / 1000])));
}

/** Several maps as one: a page's times together. */
export function sumPageSecs(maps: readonly unknown[]): PageSecs {
  const out: PageSecs = {};
  for (const m of maps) for (const [page, secs] of Object.entries(pageSecsOf(m))) out[page] = (out[page] ?? 0) + secs;
  return pageSecsOf(out);
}

/** A day's, over its phones. */
export const phonesTogether = (value: unknown): PageSecs => (isMap(value) ? sumPageSecs(Object.values(value)) : {});

/**
 * A day's maps with this phone's in them. The longer of the two it has for a page: its map only grows through a day, so an older one sent
 * late takes nothing back. Null where there is nothing to put: no times, or as many phones there as the rules allow and this one isn't
 * one of them (a phone set up again each time is a new one). The minutes go either way: one refused would take them with it.
 */
export function withPhone(value: unknown, phone: string, mine: PageSecs): Record<string, unknown> | null {
  const all = isMap(value) ? value : {};
  const secs = pageSecsOf(mine);
  if (!anyPageSecs(secs)) return null;
  if (!(phone in all) && Object.keys(all).length >= MOST_PHONES) return null;
  const before = pageSecsOf(all[phone]);
  const next: PageSecs = { ...before };
  for (const [page, s] of Object.entries(secs)) next[page] = Math.max(next[page] ?? 0, s);
  return { ...all, [phone]: next };
}
