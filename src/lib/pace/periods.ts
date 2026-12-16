// The periods Pace answers for (ACT-63): the last three months, this week and last, and the months. Pure.

import { shiftDay } from '../dayKeys';
import { TIME_DAYS } from '../howLong/times';
import { weekBack } from '../weekPanel';

export interface Period {
  /** '3m', 'week', 'lastWeek', or a month ("2026-11"). */
  key: string;
  from: string;
  to: string;
}

/** The months offered, this one first: as far back as what was read. */
const MOST_MONTHS = 6;

const lastOf = (month: string): string => {
  const [y, m] = month.split('-').map(Number);
  return `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`;
};
const before = (month: string): string => {
  const [y, m] = month.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
};

/** `first`: the first day there is anything of. A month that began before it counts from it; one that ended before it isn't there. */
export function periods(today: string, first: string | null): Period[] {
  const start = first ?? today;
  const cut = (p: Period): Period => ({ ...p, from: p.from < start ? start : p.from, to: p.to > today ? today : p.to });
  const week = weekBack(today, 0);
  const last = weekBack(today, 1);
  const out: Period[] = [
    { key: '3m', from: shiftDay(today, -(TIME_DAYS - 1)), to: today },
    { key: 'week', from: week[0], to: today },
    { key: 'lastWeek', from: last[0], to: last[6] },
  ];
  let month = today.slice(0, 7);
  for (let i = 0; i < MOST_MONTHS; i++, month = before(month)) out.push({ key: month, from: `${month}-01`, to: lastOf(month) });
  return out.filter((p) => p.to >= start && p.from <= today).map(cut);
}

/** The period asked for, while it is still there; else the last three months. */
export const periodOf = (all: readonly Period[], key: string): Period => all.find((p) => p.key === key) ?? all[0];
