// The year of memorized items and sessions kept on the phone (lib/activityKept, Insights' own copy), with every change the server
// takes folded in: the streak on Home's first frame, online or not (HOME-8, MEM-18).

import { activityKept, askActivity, keepActivity } from '../activityKept';
import { onApplied } from '../offline/sync';
import { memorizingEnabled } from '../release/memorizing';
import { sessionsWith, yearSession, type YearSession } from './session';
import { changesMemorized, itemsWith, type YearItem } from './year';

export interface KeptYear {
  from: string;
  /** The day it was read for. */
  to?: string;
  list: YearItem[];
  sessions: YearSession[];
}

/** The kept copy. One kept before items had their ids (Nov 30 2026): a day's item is under its day. */
export function keptYear(uid: string | null | undefined): KeptYear | null {
  const year = activityKept(uid)?.year;
  return year ? { ...year, list: year.list.map((i) => ({ ...i, id: (i as Partial<YearItem>).id ?? i.day })), sessions: year.sessions ?? [] } : null;
}

onApplied((uid, entry) => {
  if (!memorizingEnabled()) return;
  const { op } = entry;
  const ofSession = op.kind === 'memorizing.put' || op.kind === 'memorizing.delete';
  if (!ofSession && !changesMemorized(entry)) return;
  const year = keptYear(uid);
  if (!year) return;
  keepActivity(askActivity(uid), 'year', {
    ...year,
    list: ofSession ? year.list : itemsWith(year.list, [entry], uid),
    sessions: ofSession ? sessionsWith(year.sessions, [op]).map((s) => ('heldSecs' in s ? yearSession(s) : s)) : year.sessions,
  });
});
