// The launch's re-derive of the pages from the sessions (AppContext's self-heal) reads the sessions as they are when it
// works the pages out (BEHAVIOUR.md SYNC-8, AHEAD-6). It starts once the server has answered for the pages and the sessions,
// then reads the pages logged by hand from the server, and only then works the pages out. Until Dec 18 2026 it used the
// sessions it was started with: a session that arrived during that read was left out, and its pages went back to the day
// they were revised before, on the phone and on the server. Found in the catch-up scenario (checklistCatchUp, SESS-7),
// where a launch's first answer came without the session just saved and the next with it: 5 runs in 80 on develop.
import type { ReactElement } from 'react';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { deleteServerDoc, getServerDoc, setServerDoc, timestamp } from '../harness/serverDocs';
import { Home, homeStack } from '../harness/screens';
import { Phone, type Booted, revoMomentSeen } from '../harness/phone';

const BEFORE = '2026-11-18';
const TODAY = '2026-11-21';
const PAGES = pagesRange(583, 588);

/** A day's session, its Revised item and its pages, as a phone writes them. */
async function revisedOn(uid: string, day: string, count: number): Promise<void> {
  const at = `${day}T18:00:00.000Z`;
  await setServerDoc(`users/${uid}/sessions/${day}`, {
    id: day, date: day, state: 'COMPLETED', createdAt: timestamp(at), updatedAt: timestamp(at), completedAt: timestamp(at),
    durationMinutes: 10, assignedPages: PAGES, totalAssignedPages: PAGES.length, pagesRevised: PAGES, pagesSkipped: [],
    weaknessUpdates: [], completionPercentage: 100,
  });
  await setServerDoc(`users/${uid}/revisions/${day}`, {
    id: day, uid, day, occurredAt: Date.parse(at), countsFor: day, source: 'session', pages: PAGES, skipped: [], assigned: PAGES,
    minutes: 10, recordings: [],
  });
  for (const p of PAGES) await setServerDoc(`users/${uid}/pages/${p}`, { lastRevisedAt: timestamp(at), totalRevisionCount: count });
}

/** Home, with the self-heal's read of the pages logged by hand held until `gate.release()`. */
function heldHeal(gate: { reached: boolean; release: () => void; open: Promise<void> }) {
  return (mods: Booted): ReactElement => {
    const svc = mods.require<{ getManualRevisionItems: (...a: unknown[]) => Promise<unknown> }>('src/services/firestoreService');
    const read = svc.getManualRevisionItems;
    let first = true;
    svc.getManualRevisionItems = async (...a: unknown[]) => {
      if (first) {
        first = false;
        gate.reached = true;
        await gate.open;
      }
      return read(...a);
    };
    return homeStack(mods);
  };
}

it('[SYNC-8] [AHEAD-6] a session that arrives while the launch re-derives the pages is in what it re-derives: its pages are never set back', async () => {
  setZone(ZONES.london);
  setNow(`${TODAY} 19:00`);
  const phone = new Phone();
  const made = await newAccount(phone, { memorized: PAGES, user: { dailyPageCapacity: PAGES.length } });
  const uid = made.uid;
  await made.untilSynced();
  await made.close();
  revoMomentSeen(phone, uid);
  // Revised three days ago.
  await revisedOn(uid, BEFORE, 1);

  let release = () => undefined as void;
  const gate = { reached: false, release: () => release(), open: new Promise<void>((r) => (release = r)) };
  const app = await phone.open(heldHeal(gate));
  await new Home(app).ready();
  await app.until(() => gate.reached, 'the launch’s re-derive to start');
  expect(app.app.logs.map((l) => l.date)).toEqual([BEFORE]);

  // Meanwhile another phone revises them today: its session, its item and its pages reach this one.
  await revisedOn(uid, TODAY, 2);
  const { lastRevisedInput } = app.mods.require<typeof import('../../../src/lib/lastRevised')>('src/lib/lastRevised');
  const lastOf = () => PAGES.map((p) => lastRevisedInput(app.app.user, app.app.pages, TODAY).last(p));
  await app.until(() => app.app.logs.some((l) => l.date === TODAY), 'today’s session');
  await app.until(() => lastOf().every((d) => d === TODAY), 'the pages revised today');

  // The re-derive goes on: from the sessions as they are now, today's among them.
  await app.act(async () => gate.release());
  await app.idle(1500);
  await app.untilSynced();
  await app.idle(500);
  expect(lastOf()).toEqual(PAGES.map(() => TODAY));
  for (const p of PAGES) {
    const doc = await getServerDoc(`users/${uid}/pages/${p}`);
    expect([p, String(doc?.lastRevisedAt).slice(0, 10), doc?.totalRevisionCount]).toEqual([p, TODAY, 2]);
  }
  await app.close();
});

it('[SYNC-8] the launch’s re-derive waits for an answer that has the sessions this phone last saw: a first answer without one never sets its pages back', async () => {
  setZone(ZONES.london);
  setNow(`${TODAY} 19:00`);
  const phone = new Phone();
  const made = await newAccount(phone, { memorized: PAGES, user: { dailyPageCapacity: PAGES.length } });
  const uid = made.uid;
  await made.untilSynced();
  await made.close();
  revoMomentSeen(phone, uid);
  await revisedOn(uid, BEFORE, 1);
  await revisedOn(uid, TODAY, 2);
  // The phone sees today's session (and keeps it in its copy).
  const first = await phone.open(homeStack);
  await new Home(first).ready();
  await first.until(() => first.app.logs.some((l) => l.date === TODAY), 'today’s session');
  await first.untilSynced();
  await first.close();

  // The next launch's first answer comes without it, as a launch right after saving one can get.
  await deleteServerDoc(`users/${uid}/sessions/${TODAY}`);
  const app = await phone.open(homeStack);
  await new Home(app).ready();
  await app.until(() => app.app.logs.length > 0 && !app.app.logs.some((l) => l.date === TODAY), 'the answer without today’s session');
  await app.idle(2000);
  await app.untilSynced();
  const { lastRevisedInput } = app.mods.require<typeof import('../../../src/lib/lastRevised')>('src/lib/lastRevised');
  const lastOf = () => PAGES.map((p) => lastRevisedInput(app.app.user, app.app.pages, TODAY).last(p));
  const onServer = async () => {
    const out: string[] = [];
    for (const p of PAGES) out.push(String((await getServerDoc(`users/${uid}/pages/${p}`))?.lastRevisedAt).slice(0, 10));
    return out;
  };
  // Nothing set back, here or on the server.
  expect(lastOf()).toEqual(PAGES.map(() => TODAY));
  expect(await onServer()).toEqual(PAGES.map(() => TODAY));

  // The next answer has it: still today, and the re-derive has run on it.
  await revisedOn(uid, TODAY, 2);
  await app.until(() => app.app.logs.some((l) => l.date === TODAY), 'today’s session back');
  await app.idle(1500);
  await app.untilSynced();
  expect(lastOf()).toEqual(PAGES.map(() => TODAY));
  expect(await onServer()).toEqual(PAGES.map(() => TODAY));
  await app.close();
});

it('[SYNC-8] a session deleted on another phone is re-derived without at the launch after (the phone’s copy has dropped it)', async () => {
  setZone(ZONES.london);
  setNow(`${TODAY} 19:00`);
  const phone = new Phone();
  const made = await newAccount(phone, { memorized: PAGES, user: { dailyPageCapacity: PAGES.length } });
  const uid = made.uid;
  await made.untilSynced();
  await made.close();
  revoMomentSeen(phone, uid);
  await revisedOn(uid, BEFORE, 1);
  await revisedOn(uid, TODAY, 2);
  const first = await phone.open(homeStack);
  await new Home(first).ready();
  await first.until(() => first.app.logs.some((l) => l.date === TODAY), 'today’s session');
  await first.close();
  // Another phone deletes today's session (and its item); its pages still say today.
  await deleteServerDoc(`users/${uid}/sessions/${TODAY}`);
  await deleteServerDoc(`users/${uid}/revisions/${TODAY}`);
  // This launch waits (the copy had it); the one after re-derives without it.
  const waiting = await phone.open(homeStack);
  await new Home(waiting).ready();
  await waiting.until(() => waiting.app.logs.length > 0 && !waiting.app.logs.some((l) => l.date === TODAY), 'the answer without it');
  await waiting.idle(1500);
  await waiting.close();
  const after = await phone.open(homeStack);
  await new Home(after).ready();
  const { lastRevisedInput } = after.mods.require<typeof import('../../../src/lib/lastRevised')>('src/lib/lastRevised');
  const lastOf = () => PAGES.map((p) => lastRevisedInput(after.app.user, after.app.pages, TODAY).last(p));
  await after.until(() => lastOf().every((d) => d === BEFORE), 'the pages re-derived without the deleted session');
  await after.untilSynced();
  expect(String((await getServerDoc(`users/${uid}/pages/${PAGES[0]}`))?.lastRevisedAt).slice(0, 10)).toBe(BEFORE);
  await after.close();
});
