// What How long things take is worked out from (ACT-49), as each place already has it: Activity's items, or on Home (HOME-13), which
// reads nothing more for it, the sessions the app holds, the readings and the year of memorizing this phone kept.

import type { ReadingSession, RevisionLog } from '../../types';
import { ownRevised } from '../activityItems';
import type { TimeSources } from './times';

/** The sessions as Activity's revised items are (lib/revisionItems): the day's own with its minutes, and those revised ahead. */
export function fromLogs(logs: readonly Pick<RevisionLog, 'date' | 'pagesRevised' | 'assignedPages' | 'ahead' | 'durationMinutes'>[]): TimeSources['revised'] {
  return logs.flatMap((l) => [
    { day: l.date, countsFor: l.date, pages: ownRevised(l as RevisionLog), minutes: l.durationMinutes ?? null },
    ...Object.entries(l.ahead ?? {}).map(([countsFor, pages]) => ({ day: l.date, countsFor, pages, minutes: null })),
  ]);
}

export function fromReadings(readings: readonly Pick<ReadingSession, 'date' | 'durationSeconds' | 'pages'>[]): TimeSources['read'] {
  return readings.map((r) => ({ day: r.date, pages: r.pages, minutes: Math.round(r.durationSeconds / 60) }));
}
