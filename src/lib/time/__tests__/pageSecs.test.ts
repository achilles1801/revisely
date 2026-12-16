import AsyncStorage from '@react-native-async-storage/async-storage';
import { applySessionTime, type OutboxOp } from '../../offline/ops';
import { readSession, seePage, sessionOf, startDraft } from '../../memorizing/session';
import { readItemFor } from '../../readItems';
import { revisionItemsFor } from '../../revisionItems';
import { frontTimesAt, noteAway, noteBack, noteInFront, noteLeft, pauseTimer, readingSessionFromTimer, resumeTimer, startTimer } from '../../readingTimer';
import type { FirestoreSession } from '../../../types/firestore';
import { MOST_PHONES, pageSecsFromMs, pageSecsOf, phonesTogether, sumPageSecs, withPhone, type PageSecs } from '../pageSecs';
import { forgetPhone, phoneKey, resetPhoneForTests, thisPhone } from '../phone';
import { addCounted, flushTime, resetRevisingForTests, timerDiscarded, timerEnded } from '../revising';

const S = 1000;
const M = 60 * S;
const DAY = '2026-11-25';

describe('[SESS-12] what is read of a map', () => {
  it('is only what can be a page’s time: whole seconds, a day at most, pages 1 to 604; the rest is nothing, not a wrong time', () => {
    const odd = { 1: 95, 2: 60.4, 604: 86_400, 3: 0, 4: -5, 5: 86_401, 6: '90', 7: null, 8: NaN, 9: Infinity, 10: { secs: 5 }, 0: 50, 605: 50, 1.5: 50, '01': 50, '-1': 50, page: 50, ' 11': 50, '1e2': 50 };
    expect(pageSecsOf(odd)).toEqual({ 1: 95, 2: 60, 604: 86_400 });
    for (const none of [undefined, null, 5, 'x', true, [95, 120], []]) expect(pageSecsOf(none)).toEqual({});
  });
  it('from milliseconds: whole seconds, and nothing under one', () => {
    expect(pageSecsFromMs({ 1: 95_400, 2: 400, 3: 1_600 })).toEqual({ 1: 95, 3: 2 });
  });
  it('a day’s phones together; an old map, by page and not by phone, is nothing', () => {
    expect(phonesTogether({ a: { 1: 60, 2: 30 }, b: { 1: 45 } })).toEqual({ 1: 105, 2: 30 });
    expect(phonesTogether({ 1: 95, 2: 30 })).toEqual({});
    expect(phonesTogether({ a: { 1: 60 }, b: 'x', c: null })).toEqual({ 1: 60 });
    for (const none of [undefined, null, 'x', [], {}]) expect(phonesTogether(none)).toEqual({});
    // Two phones that say a whole day each of one page: that can't be, so nothing.
    expect(sumPageSecs([{ 1: 86_400 }, { 1: 86_400, 2: 5 }])).toEqual({ 2: 5 });
  });
});

describe('[SESS-12] a day’s map of a phone', () => {
  it('is its own, beside the others’', () => {
    expect(withPhone(undefined, 'a', { 1: 60 })).toEqual({ a: { 1: 60 } });
    expect(withPhone({ b: { 1: 30 } }, 'a', { 1: 60 })).toEqual({ b: { 1: 30 }, a: { 1: 60 } });
  });
  it('sent twice, or an older one sent late, changes nothing', () => {
    const once = withPhone({}, 'a', { 1: 60, 2: 30 });
    expect(withPhone(once, 'a', { 1: 60, 2: 30 })).toEqual(once);
    expect(withPhone(once, 'a', { 1: 20 })).toEqual(once);
    expect(withPhone(once, 'a', { 1: 90, 3: 5 })).toEqual({ a: { 1: 90, 2: 30, 3: 5 } });
  });
  it('nothing to say is nothing to write', () => {
    for (const none of [{}, { 1: 0 }, { 700: 9 }] as PageSecs[]) expect(withPhone({ b: { 1: 30 } }, 'a', none)).toBeNull();
  });
  it('with as many phones as the rules allow, a new one is left out and one of them is not', () => {
    const full = Object.fromEntries(Array.from({ length: MOST_PHONES }, (_, i) => [`p${i}`, { 1: 5 }]));
    expect(withPhone(full, 'new', { 1: 60 })).toBeNull();
    expect(withPhone(full, 'p3', { 1: 60 })).toMatchObject({ p3: { 1: 60 } });
    expect(Object.keys(withPhone(full, 'p3', { 2: 9 })!)).toHaveLength(MOST_PHONES);
  });
});

describe('[SESS-12] in the day’s session', () => {
  const session = (o: Partial<FirestoreSession> = {}) => ({ id: DAY, date: DAY, pagesRevised: [1, 2], assignedPages: [1, 2], pagesSkipped: [], weaknessUpdates: [], durationMinutes: 4, ...o }) as unknown as FirestoreSession;
  const op = (phone: string, secs: Record<string, number>, minutes = 3): Extract<OutboxOp, { kind: 'session.time' }> => ({ kind: 'session.time', id: DAY, minutes, atLeast: 4 + minutes, pages: [2], pageSecs: { phone, secs } });
  it('goes in with its minutes, once', () => {
    const once = applySessionTime(session(), op('a', { 1: 100, 2: 80 }))!;
    expect(once).toMatchObject({ durationMinutes: 7, pageSecs: { a: { 1: 100, 2: 80 } } });
    expect(applySessionTime(once, op('a', { 1: 100, 2: 80 }))).toEqual(once);
  });
  it('at twenty phones the twenty-first’s times are left out inside the merge, and its minutes and pages still go', () => {
    const full = Object.fromEntries(Array.from({ length: MOST_PHONES }, (_, i) => [`p${i}`, { 1: 5 }]));
    const next = applySessionTime(session({ pageSecs: full }), op('new', { 1: 100 }))!;
    expect(next.durationMinutes).toBe(7);
    expect(next.timedPages).toEqual([2]);
    expect(next.pageSecs).toEqual(full);
  });
  it('a change from before there were any (an older app’s, waiting in the outbox) leaves what is there', () => {
    const { pageSecs: _, ...before } = op('a', {});
    expect(applySessionTime(session({ pageSecs: { a: { 1: 5 } } }), before)).toMatchObject({ durationMinutes: 7, pageSecs: { a: { 1: 5 } } });
    expect(applySessionTime(session(), before)).not.toHaveProperty('pageSecs');
  });
  it('its Revised item has the phones together; with none, no such field', () => {
    const item = (s: FirestoreSession) => revisionItemsFor(s, 'u')[0];
    expect(item(session({ pageSecs: { a: { 1: 60 }, b: { 1: 5, 2: 30 } } })).pageSecs).toEqual({ 1: 65, 2: 30 });
    expect(item(session())).not.toHaveProperty('pageSecs');
    expect(item(session({ pageSecs: { a: { 1: -3 } } }))).not.toHaveProperty('pageSecs');
    // The pages revised ahead are in their day's own item's, with the minutes.
    const [own, ahead] = revisionItemsFor(session({ ahead: { '2026-11-26': [3] }, pageSecs: { a: { 1: 60, 3: 40 } } }), 'u');
    expect([own.pageSecs, 'pageSecs' in ahead]).toEqual([{ 1: 60, 3: 40 }, false]);
  });
});

describe('[SESS-12] as a revision is counted', () => {
  const UID = 'u1';
  let sent: OutboxOp[] = [];
  const flush = () => flushTime(UID, DAY, () => 0, async (op) => void sent.push(op));
  const secs = () => (sent[sent.length - 1] as Extract<OutboxOp, { kind: 'session.time' }> | undefined)?.pageSecs?.secs;
  beforeEach(async () => {
    await AsyncStorage.clear();
    resetRevisingForTests();
    resetPhoneForTests();
    sent = [];
  });
  it('each page its own, over the day: every change carries all of it, over a restart too', async () => {
    await addCounted(UID, DAY, 2 * M, false, { page: 1 });
    await addCounted(UID, DAY, 90 * S, false, { page: 2 });
    await flush();
    expect(secs()).toEqual({ 1: 120, 2: 90 });
    resetRevisingForTests();
    await addCounted(UID, DAY, 60 * S, false, { page: 1 });
    await flush();
    expect(secs()).toEqual({ 1: 180, 2: 90 });
    expect(new Set(sent.map((o) => (o as { pageSecs?: { phone: string } }).pageSecs?.phone)).size).toBe(1);
  });
  it('nothing is written for it alone: it goes with the next whole minute', async () => {
    // Under 15 seconds is no minute yet (lib/time/minutes).
    await addCounted(UID, DAY, 10 * S, false, { page: 1 });
    await flush();
    expect(sent).toEqual([]);
  });
  it('not counted, a timer’s pages are timed and its minutes are the timer’s; with no timer, nothing at all', async () => {
    await addCounted(UID, DAY, 5 * M, false, { page: 1, counts: false });
    await flush();
    expect(sent).toEqual([]);
    await addCounted(UID, DAY, 100 * S, true, { page: 2, counts: false });
    await timerEnded(UID, DAY, { id: 't', session: { date: DAY, startedAt: 1, endedAt: 2, durationSeconds: 240, mode: 'stopwatch', targetSeconds: null, pages: [], pagesVisited: [] } }, [2]);
    await flush();
    expect(sent[0]).toMatchObject({ minutes: 4, pages: [2] });
    expect(secs()).toEqual({ 2: 100 });
  });
  it('a timer thrown away: counting, its pages’ times stay, as its minutes do; not counting, they go with it', async () => {
    await addCounted(UID, DAY, 100 * S, true, { page: 2, counts: false });
    await timerDiscarded(UID, DAY);
    await addCounted(UID, DAY, 2 * M, false, { page: 3 });
    await addCounted(UID, DAY, 60 * S, true, { page: 4 });
    await timerDiscarded(UID, DAY);
    await flush();
    expect(sent[0]).toMatchObject({ minutes: 3 });
    expect(secs()).toEqual({ 3: 120, 4: 60 });
  });
  it('what an app from before this kept is taken as it is', async () => {
    await AsyncStorage.setItem(`@revisely_revising_time:v1:${UID}`, JSON.stringify({ day: DAY, ms: 2 * M, added: 0, pages: [1], under: { ms: M, pages: [2] }, sending: null, held: [], made: { at: Date.now() } }));
    await addCounted(UID, DAY, 60 * S, true, { page: 2 });
    await timerDiscarded(UID, DAY);
    await flush();
    expect(sent[0]).toMatchObject({ minutes: 4, pages: [1, 2] });
    expect(secs()).toEqual({ 2: 60 });
  });
  it('another day starts from nothing', async () => {
    await addCounted(UID, '2026-11-24', 5 * M, false, { page: 9 });
    await addCounted(UID, DAY, 2 * M, false, { page: 1 });
    await flush();
    expect(secs()).toEqual({ 1: 120 });
  });
  it('a phone that can’t keep which it is sends its minutes without them', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    await addCounted(UID, DAY, 3 * M, false, { page: 1 });
    // The next thing asked of the phone is which it is.
    (AsyncStorage.getItem as jest.Mock).mockImplementationOnce(async () => Promise.reject(new Error('full')));
    await flush();
    expect(sent[0]).toMatchObject({ minutes: 3 });
    expect(sent[0]).not.toHaveProperty('pageSecs');
  });
  it('which phone: made once, the same after a restart, and nothing of the phone or of whose it is', async () => {
    const [a, b] = await Promise.all([thisPhone(UID), thisPhone(UID)]);
    expect(a).toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9]{20}$/);
    resetPhoneForTests();
    expect(await thisPhone(UID)).toBe(a);
    // Another account on it has its own, and a deleted one's is gone.
    expect(await thisPhone('u2')).not.toBe(a);
    await forgetPhone(UID);
    expect(await AsyncStorage.getItem(phoneKey(UID))).toBeNull();
    expect(await thisPhone(UID)).not.toBe(a);
    resetPhoneForTests();
    await AsyncStorage.setItem(phoneKey(UID), 'not/one');
    expect(await thisPhone(UID)).toMatch(/^[A-Za-z0-9]{20}$/);
  });
});

describe('[SESS-12] as a reading is timed', () => {
  const T = 1_000_000;
  const start = (target: number | null = null) => startTimer(target ? 'countDown' : 'stopwatch', target, DAY, T);
  it('each page while it is in front: not with the reader left, the app away, or the timer paused', () => {
    let t = noteInFront(start(), 10, T);
    t = noteInFront(t, 11, T + 60 * S);
    t = noteAway(t, T + 100 * S);
    t = noteBack(t, T + 700 * S);
    t = noteLeft(t, T + 720 * S);
    t = noteInFront(t, 11, T + 900 * S);
    t = pauseTimer(t, T + 910 * S);
    t = resumeTimer(t, T + 2000 * S);
    expect(frontTimesAt(t, T + 2005 * S)).toEqual({ 10: 60 * S, 11: (40 + 20 + 10 + 5) * S });
    expect(readingSessionFromTimer(t, T + 2005 * S, { pageSecs: true }).pageSecs).toEqual({ 10: 60, 11: 75 });
  });
  it('the same page noted again, coming back to nothing, and leaving twice, change nothing', () => {
    const t = noteInFront(start(), 10, T);
    expect(noteInFront(t, 10, T + 5 * S)).toBe(t);
    expect(noteBack(t, T + 5 * S)).toBe(t);
    const left = noteLeft(t, T + 5 * S);
    expect(noteLeft(left, T + 9 * S)).toBe(left);
    expect(noteAway(left, T + 9 * S)).toBe(left);
    expect(noteBack(left, T + 9 * S)).toBe(left);
    expect(frontTimesAt(left, T + 99 * S)).toEqual({ 10: 5 * S });
  });
  it('a timed session ends when its time is up, however late that is seen', () => {
    const t = noteInFront(start(600), 10, T);
    expect(readingSessionFromTimer(t, T + 3 * 3600 * S, { pageSecs: true })).toMatchObject({ durationSeconds: 600, pageSecs: { 10: 600 } });
    const paused = resumeTimer(pauseTimer(t, T + 400 * S), T + 1000 * S);
    expect(readingSessionFromTimer(paused, T + 9000 * S, { pageSecs: true }).pageSecs).toEqual({ 10: 600 });
  });
  it('the store app saves none, and a timer that saw no page has none', () => {
    expect(readingSessionFromTimer(noteInFront(start(), 10, T), T + 60 * S)).not.toHaveProperty('pageSecs');
    expect(readingSessionFromTimer(start(), T + 60 * S, { pageSecs: true })).not.toHaveProperty('pageSecs');
  });
  it('its Read item has the same', () => {
    const s = readingSessionFromTimer(noteInFront(start(), 10, T), T + 60 * S, { pageSecs: true });
    expect(readItemFor('r', 'u', s).pageSecs).toEqual({ 10: 60 });
    expect(readItemFor('r', 'u', { ...s, pageSecs: undefined })).not.toHaveProperty('pageSecs');
  });
});

describe('[SESS-12] as memorizing is counted', () => {
  const T = 1_000_000;
  const with_ = { timedSecs: 0, ayahs: [], recordings: [], takes: [] };
  const held = (counts: boolean | undefined) => seePage(startDraft('s', DAY, 300, T, counts), 301, T + 5 * M);
  it('counted, each page by the session’s own clock', () => {
    expect(sessionOf(held(true), { ...with_, now: T + 8 * M })!.pageSecs).toEqual({ 300: 300, 301: 180 });
    // Nobody there: the clock stops twenty minutes after the last touch, and so does the page's.
    expect(sessionOf(held(true), { ...with_, now: T + 90 * M })!.pageSecs).toEqual({ 300: 300, 301: 1200 });
  });
  it('not counted, the timer’s alone; with neither, none; and none from the store app', () => {
    expect(sessionOf(held(false), { ...with_, now: T + 8 * M, timedSecs: 100, timedPages: { 301: 100 } })!.pageSecs).toEqual({ 301: 100 });
    expect(sessionOf(held(false), { ...with_, now: T + 8 * M })).not.toHaveProperty('pageSecs');
    expect(sessionOf(held(undefined), { ...with_, now: T + 8 * M, timedPages: { 301: 100 } })).not.toHaveProperty('pageSecs');
  });
  it('read back as it was kept; an odd one is none', () => {
    const doc = { day: DAY, startedAt: T, endedAt: T, pages: [], ayahs: [], recordings: [], takes: [] };
    expect(readSession('s', { ...doc, pageSecs: { 301: 100, 700: 5, 2: -1 } })!.pageSecs).toEqual({ 301: 100 });
    for (const pageSecs of [undefined, 'x', [5], { 301: 'x' }]) expect(readSession('s', { ...doc, pageSecs })).not.toHaveProperty('pageSecs');
  });
});
