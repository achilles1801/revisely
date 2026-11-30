// How long things usually take (ACT-49), from what this phone already has: for Home, the memorizing goal's sheet and the reader's
// timer, while How long things take is set to Home (HOME-13, Revisely Dev). Reads nothing from the server. Null otherwise.

import { useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { getCurrentRevisionDay } from '../lib/algorithm';
import { useActivityKept } from '../lib/activityKept';
import { fromLogs, fromReadings } from '../lib/howLong/sources';
import { dayTimes, usuals, type TimeKind, type Usual } from '../lib/howLong/times';
import { useHowLong } from '../lib/release/howLong';
import { useKeptYear } from './useMemorizingYear';

const NONE: never[] = [];

export function useUsual(): Record<TimeKind, Usual> | null {
  const on = useHowLong() === 'home';
  const { user, logs } = useApp();
  const uid = on ? user?.id : null;
  const year = useKeptYear(uid, on);
  const readings = useActivityKept(uid)?.readings;
  const today = user ? getCurrentRevisionDay(user) : null;
  return useMemo(() => {
    if (!on || !today) return null;
    const sources = {
      revised: fromLogs(logs),
      read: fromReadings(readings ?? NONE),
      memorized: year?.items ?? NONE,
      sessions: year?.sessions ?? NONE,
    };
    return usuals(dayTimes(sources, today, null));
  }, [on, today, logs, readings, year]);
}
