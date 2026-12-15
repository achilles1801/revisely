// A Read item (Activity spec section 2): one per timed reading session, linked to it.
// Written beside the session (dual write, C2) with the same fields the backfill uses,
// so a session and its item always agree.

import { minutesShown } from './time/minutes';
import { isDevVariant } from './variant';
import { devAreaOn } from './release/devFeatures';
import type { PageSecs } from './time/pageSecs';

export interface ReadItem {
  id: string;
  uid: string;
  day: string;
  occurredAt: number;
  source: 'auto';
  pages: number[];
  minutes: number | null;
  recordings: string[];
  readingSessionId: string;
  /** How long each page was in front (SESS-12). */
  pageSecs?: PageSecs;
}

const MAX_MINUTES = 1440;

export function readItemFor(
  id: string,
  uid: string,
  session: { date: string; startedAt: number; durationSeconds: number; pages: number[]; pageSecs?: PageSecs },
): ReadItem {
  const minutes = Number.isFinite(session.durationSeconds / 60)
    ? Math.min(MAX_MINUTES, Math.max(0, devAreaOn('countTime') ? minutesShown(session.durationSeconds) : Math.round(session.durationSeconds / 60)))
    : null;
  return {
    id,
    uid,
    day: session.date,
    occurredAt: session.startedAt,
    source: 'auto',
    pages: [...session.pages],
    minutes,
    recordings: [],
    readingSessionId: id,
    ...(session.pageSecs ? { pageSecs: session.pageSecs } : {}),
  };
}
