// What's running in this build (RECITE-52, Revisely Dev; Majd, Dec 10 2026: "i don't like how i don't know what model im
// using in dev like if the fixes are in or not ... if i go rn to dev and start a take idk if my fixes r in or not"): where
// a take runs, the phone's engine and pack, the fixes on in plain words with the day each reached Dev, and the app update.
// The app's own fixes are listed here; the pack's come from the pack itself (its `features`, engine info); the Testing
// switches on are named as Settings names them. Pure.

import { formatDay, t } from '../../i18n';
import type { EngineInfo, RunsOn } from './where';

/** One thing on in this build: plain words, and the day it reached Revisely Dev (YYYY-MM-DD) when known. */
export interface OnItem {
  text: string;
  since?: string;
}

/**
 * The app's fixes in Revisely Dev, newest first: each in plain words, with the day it reached Dev. A fix goes on this list
 * when it reaches Dev and comes off once it has been in the store app for a while (it is just how the app works then).
 */
export const APP_FIXES = [
  { key: 'settings.whatsOn.fixFollowBack', since: '2026-12-10' }, // RECITE-20
  { key: 'settings.whatsOn.fixKeepsUp', since: '2026-12-10' }, // fewer page redraws
  { key: 'settings.whatsOn.fixFixedCounts', since: '2026-12-10' }, // RECITE-33
  { key: 'settings.whatsOn.fixSimilarAyah', since: '2026-12-09' }, // RECITE-45, RECITE-49
  { key: 'settings.whatsOn.fixFindingPlace', since: '2026-12-09' }, // RECITE-46
] as const;

/** The Testing switches that change a take, by the name Settings gives them (on only). */
export interface TestingSwitches {
  wordAtPlace?: boolean;
  mistakesFirst?: boolean;
  summaryPage?: boolean;
  stopCheck?: boolean;
}
const SWITCHES = [
  { on: 'wordAtPlace', key: 'settings.testing.wordAtPlace' },
  { on: 'mistakesFirst', key: 'settings.testing.mistakesFirst' },
  { on: 'summaryPage', key: 'settings.testing.summaryPage' },
  { on: 'stopCheck', key: 'settings.testing.stopCheck' },
] as const;

/** The pack's own list from its engine info: plain words, at most 12, anything malformed left out. */
export function packFeatures(info: EngineInfo | null): OnItem[] {
  const raw = (info as { features?: unknown } | null)?.features;
  if (!Array.isArray(raw)) return [];
  const out: OnItem[] = [];
  for (const f of raw) {
    const text = f && typeof f === 'object' ? (f as { text?: unknown }).text : null;
    const since = f && typeof f === 'object' ? (f as { since?: unknown }).since : null;
    if (typeof text !== 'string' || !text.trim() || text.length > 80) continue;
    out.push({ text: text.trim(), ...(typeof since === 'string' && DAY.test(since) ? { since } : {}) });
    if (out.length >= 12) break;
  }
  return out;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The day the pack was made, from its engine info; null when it doesn't say. */
export function packDate(info: EngineInfo | null): string | null {
  const d = (info as { pack_date?: unknown } | null)?.pack_date;
  return typeof d === 'string' && DAY.test(d) ? d : null;
}

export interface WhatsOn {
  /** Where takes run: the phone's engine, or the server; null when not known. */
  on: RunsOn | null;
  /** The phone's engine ("0.2.6"), its pack ("v9em-ae09de003e5e") and the pack's day; null when no engine is open. */
  engine: string | null;
  pack: string | null;
  packDate: string | null;
  /** The app's fixes, then the pack's, then the Testing switches on. */
  fixes: OnItem[];
  pack_features: OnItem[];
  switches: OnItem[];
  /** The app update running (its group's first 8 characters) and when it was made; null: the build's own bundle. */
  update: string | null;
  updateAt: Date | null;
}

export function whatsOn(input: {
  on: RunsOn | null;
  info: EngineInfo | null;
  switches: TestingSwitches;
  update: string | null;
  updateAt: Date | null;
}): WhatsOn {
  const version = input.info?.version;
  return {
    on: input.on,
    engine: typeof version === 'string' && version ? version.replace(/^recite-core\s*/, '') : null,
    pack: typeof input.info?.pack === 'string' && input.info.pack ? input.info.pack : null,
    packDate: packDate(input.info),
    fixes: APP_FIXES.map((f) => ({ text: t(f.key), since: f.since })),
    pack_features: packFeatures(input.info),
    switches: SWITCHES.filter((s) => input.switches[s.on] === true).map((s) => ({ text: t(s.key) })),
    update: input.update,
    updateAt: input.updateAt,
  };
}

/** Everything on, in the order shown. */
export function allOn(w: WhatsOn): OnItem[] {
  return [...w.fixes, ...w.pack_features, ...w.switches];
}

/** "Dec 9": a day as the list shows it. */
export function onDay(day: string): string {
  return formatDay(day, { month: 'short', day: 'numeric' });
}

let runningInTests: boolean | undefined;
/** For tests: show the take's first line (it takes the bar's place for 5 s, where tests read "Listening…"). */
export function setRunningLineForTests(on: boolean | undefined): void {
  runningInTests = on;
}
/** Whether a take's first line says what's running: Revisely Dev's, never in an E2E build; under Jest only when asked. */
export function runningLineShown(dev: boolean): boolean {
  if (process.env.NODE_ENV === 'test') return dev && runningInTests === true;
  return dev && process.env.EXPO_PUBLIC_E2E !== '1';
}

/**
 * The take's first line (RECITE-52), in the place of "Listening…": where it runs and how many fixes are on.
 * "Listening on the phone · 7 fixes on"; "Listening on the server · 7 fixes on".
 */
export function runningLine(w: WhatsOn): string {
  const count = allOn(w).length;
  if (w.on === 'phone') return t('settings.whatsOn.linePhone', { count });
  if (w.on === 'server') return t('settings.whatsOn.lineServer', { count });
  return t('settings.whatsOn.lineAny', { count });
}

/** The card a tap on that line opens: where, the update, then each thing on with its day. */
export function runningCard(w: WhatsOn): string {
  const head =
    w.on === 'phone' && w.engine
      ? w.packDate
        ? t('settings.whatsOn.cardPhoneDated', { engine: w.engine, day: onDay(w.packDate) })
        : t('settings.whatsOn.cardPhone', { engine: w.engine })
      : w.on === 'server'
        ? t('settings.whatsOn.cardServer')
        : null;
  const update = w.update ? t('settings.whatsOn.update', { id: w.update }) : t('settings.whatsOn.updateBuilt');
  const items = allOn(w).map((i) => (i.since ? t('settings.whatsOn.itemDated', { text: i.text, day: onDay(i.since) }) : t('settings.whatsOn.item', { text: i.text })));
  const lines: (string | null)[] = [head, update, ...items];
  return lines.filter((x): x is string => !!x).join('\n');
}
