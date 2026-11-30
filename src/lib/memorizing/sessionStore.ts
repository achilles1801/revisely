// The memorizing session being held (MEM-19), and its end: written for the account that opened the page, into that account's own
// outbox, whoever is signed in by then. Until the record is in the outbox the draft and its time stay on the phone.

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AyahKey } from '../ayahKeys';
import { logger } from '../logger';
import { enqueue } from '../offline/outbox';
import { requestFlush } from '../offline/sync';
import { listRecordings } from '../recordings';
import { memoryRecords } from '../reciteMemory/store';
import { pauseDraft, sessionOf, type MemorizingSession, type SessionDraft } from './session';
import { claim, heldTimed, letGo, type TimedReading } from './timed';

const prefix = (uid: string) => `@revisely_memorizing_session:v1:${uid}:`;
/** Each session's own: one still on its way to the outbox and the next one opened never write over each other. */
const key = (uid: string, id: string) => `${prefix(uid)}${id}`;
/** On the phone: being held, or ended and on its way to the outbox with the time that goes with it. */
type Kept = { draft: SessionDraft } | { ended: MemorizingSession; timed: string[] };

/** Sessions whose end has begun in this run: what is held of one can no longer be written. */
const ending = new Set<string>();
/** One write at a time, in the order asked: a draft's still being written can't land after its end. */
let writes: Promise<unknown> = Promise.resolve();
function inOrder<T>(write: () => Promise<T>): Promise<T> {
  const next = writes.then(write, write);
  writes = next.catch(() => undefined);
  return next;
}

const write = (uid: string, id: string, kept: Kept) => inOrder(() => AsyncStorage.setItem(key(uid, id), JSON.stringify(kept)));
const forget = (uid: string, id: string) => inOrder(() => AsyncStorage.removeItem(key(uid, id))).catch(() => undefined);

export function keepDraft(uid: string, draft: SessionDraft): Promise<void> {
  return inOrder(async () => {
    if (!ending.has(draft.id)) await AsyncStorage.setItem(key(uid, draft.id), JSON.stringify({ draft } satisfies Kept));
  }).catch((err) => logger.warn('Could not keep the memorizing session', err));
}

/** Every session of this account left on the phone. */
async function readKept(uid: string): Promise<Kept[]> {
  await writes;
  const keys = (await AsyncStorage.getAllKeys().catch(() => [])).filter((k) => k.startsWith(prefix(uid)));
  const out: Kept[] = [];
  for (const k of keys.sort()) {
    try {
      const v = JSON.parse((await AsyncStorage.getItem(k)) ?? 'null') as any;
      if (typeof v?.ended?.id === 'string' && Array.isArray(v.timed)) out.push(v as Kept);
      else if (typeof v?.draft?.id === 'string' && typeof v.draft.day === 'string' && v.draft.clock) out.push(v as Kept);
    } catch {
      // A broken one is none.
    }
  }
  return out;
}

/** Into the outbox, then its time let go, then forgotten. Closed part-way it is done again under the same id, which changes nothing. */
async function put(uid: string, session: MemorizingSession, timed: readonly string[]): Promise<void> {
  await enqueue(uid, { kind: 'memorizing.put', session });
  await letGo(uid, timed);
  await forget(uid, session.id);
  requestFlush(uid);
}

const sumSecs = (timed: readonly TimedReading[]) => timed.reduce((n, r) => n + r.session.durationSeconds, 0);

/** What this phone recorded and recited between its start and its end. */
async function madeBetween(uid: string, from: number, to: number): Promise<{ recordings: string[]; takes: string[] }> {
  const within = (at: number) => at >= from && at <= to;
  const recordings = await listRecordings()
    .then((list) => list.filter((r) => within(r.createdAt)).map((r) => r.id))
    .catch(() => []);
  const takes = memoryRecords(uid).filter((r) => r.kind === 'take' && within(r.createdAt)).map((r) => r.id);
  return { recordings, takes };
}

/**
 * Ends it and puts its record in the account's outbox; null when there was nothing to keep. The time held for it goes with it, and is
 * let go, as the draft is, only once the record is there: anything thrown before leaves both, for the next start (endLeftOver).
 */
export async function endSession(uid: string, draft: SessionDraft, ayahs: readonly AyahKey[], now: number, timed?: readonly TimedReading[]): Promise<MemorizingSession | null> {
  ending.add(draft.id);
  const ended = pauseDraft(draft, now);
  const time = timed ?? (await heldTimed(uid));
  const release = claim(time.map((r) => r.id));
  try {
    const made = await madeBetween(uid, draft.startedAt, now);
    const session = sessionOf(ended, { now, timedSecs: sumSecs(time), ayahs, ...made });
    if (!session) await forget(uid, draft.id);
    else {
      const ids = time.map((r) => r.id);
      await write(uid, session.id, { ended: session, timed: ids });
      await put(uid, session, ids);
    }
    return session;
  } finally {
    release();
  }
}

/** Sessions the app closed on, or whose end failed: each ended as it was, or where it was last seen, as worked on. */
export async function endLeftOver(uid: string): Promise<void> {
  for (const kept of await readKept(uid)) {
    const end = 'ended' in kept ? put(uid, kept.ended, kept.timed) : endSession(uid, kept.draft, [], kept.draft.seenAt);
    await Promise.resolve(end).catch((err) => logger.warn('Could not end a memorizing session left over', err));
  }
}

/** Takes a session back (Undo of one kept as worked on). */
export async function dropSession(uid: string, id: string): Promise<void> {
  await enqueue(uid, { kind: 'memorizing.delete', id });
  requestFlush(uid);
}

/** Tests only. */
export function resetSessionStoreForTests(): void {
  ending.clear();
  writes = Promise.resolve();
}
