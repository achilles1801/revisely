// What How long things take is worked out from (ACT-49), as each place already has it: Activity's items, or on Home (HOME-13), which
// reads nothing more for it, the sessions the app holds, the readings and the year of memorizing this phone kept.

import type { ReadingSession, RevisionLog } from '../../types';
import { ownRevised } from '../activityItems';
import type { TimeSources } from './times';

type Log = Pick<RevisionLog, 'date' | 'pagesRevised' | 'assignedPages' | 'ahead' | 'durationMinutes' | 'timedPages' | 'pageSecs'>;

/** The sessions as Activity's revised items are (lib/revisionItems): the day's own with its minutes, and those revised ahead. */
export function fromLogs(logs: readonly Log[]): TimeSources['revised'] {
  return logs.flatMap((l) => [
    { day: l.date, countsFor: l.date, pages: ownRevised(l as RevisionLog), minutes: l.durationMinutes ?? null, ...(l.timedPages ? { timedPages: l.timedPages } : {}), ...(l.pageSecs ? { pageSecs: l.pageSecs } : {}) },
    ...Object.entries(l.ahead ?? {}).map(([countsFor, pages]) => ({ day: l.date, countsFor, pages, minutes: null })),
  ]);
}

export function fromReadings(readings: readonly Pick<ReadingSession, 'date' | 'durationSeconds' | 'pages' | 'pageSecs'>[]): TimeSources['read'] {
  return readings.map((r) => ({ day: r.date, pages: r.pages, minutes: Math.round(r.durationSeconds / 60), ...(r.pageSecs ? { pageSecs: r.pageSecs } : {}) }));
}

/**
 * Activity's items with the sessions this phone holds laid over them: a day's own session as it stands now, so today is in it at
 * once, offline too. What was logged by hand stays (those items have no minutes).
 */
export function withSessions(
  revised: TimeSources['revised'],
  logs: readonly Log[],
): TimeSources['revised'] {
  const held = new Set(logs.filter((l) => l.pagesRevised.length > 0).map((l) => l.date));
  const bySession = (r: TimeSources['revised'][number]) => r.minutes != null || r.countsFor !== r.day;
  return [...revised.filter((r) => !(held.has(r.day) && bySession(r))), ...fromLogs(logs.filter((l) => held.has(l.date)))];
}
