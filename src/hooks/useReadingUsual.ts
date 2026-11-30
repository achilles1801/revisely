// How long they usually read at a time (ACT-49), for the reader's timer while How long things take is set to Home (HOME-13, Revisely
// Dev): minutes on a day they read, from the readings this phone kept. Null otherwise. Apart from useUsual, which needs far more.

import { useMemo } from 'react';
import { useActivityKept } from '../lib/activityKept';
import { fromReadings } from '../lib/howLong/sources';
import { dayTimes, usual } from '../lib/howLong/times';
import { useHowLong } from '../lib/release/howLong';

export function useReadingUsual(uid: string | null | undefined, today: string | null): number | null {
  const on = useHowLong() === 'home';
  const readings = useActivityKept(on ? uid : null)?.readings;
  return useMemo(() => {
    if (!on || !today || !readings) return null;
    const days = dayTimes({ revised: [], read: fromReadings(readings), memorized: [], sessions: [] }, today, null);
    const u = usual('read', days);
    // Said once there are as many as a page's time waits for: one sitting isn't what is usual.
    return u.aPage != null ? u.aDay : null;
  }, [on, today, readings]);
}
