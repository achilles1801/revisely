// A revision session finished shows in Activity at once, whatever waits ahead of it in the outbox (SYNC-9).
// Majd, Dec 6 2026, Revisely Dev: "i finished my revision in revision session on home … it was SUPER slow to update in
// activity and in today's journal like i literally had to close out and reopen revisely just to see it". His last take's
// record (256 s, with its recording) waited 1 min 45 s in the outbox, and the session's writes waited behind it; Activity
// reads the items the server writes beside a session, so it showed the session unfinished all that time. Home didn't
// wait: it lays the outbox over the account's sessions. These hold a long take's record at the head of the outbox (the
// phone offline, so it can't get through) and save the session behind it, as the session screen does.

import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setNow, setZone, ZONES } from '../harness/clock';
import { ActivityDayView, activityStack, flatText, Home, homeStack } from '../harness/screens';
import { Phone, type OpenApp } from '../harness/phone';

// Juz 30, five pages a day: 587–591 on Tuesday Nov 3.
const TODAY = '2026-11-03';
const TODAYS = pagesRange(587, 591);

async function account(): Promise<{ phone: Phone; uid: string }> {
  setZone(ZONES.chicago);
  setNow('2026-11-02 20:00');
  const phone = new Phone();
  const first = await newAccount(phone, { memorized: pagesRange(582, 604), user: { dailyPageCapacity: 5 } });
  const uid = first.uid;
  await first.close();
  await markPreviewTester(uid);
  return { phone, uid };
}

/** A ten-minute take's record kept, as a take with Mark mistakes keeps it when it ends: into the outbox. */
async function keepLongTake(app: OpenApp, uid: string): Promise<void> {
  const { remember } = app.mods.require<typeof import('../../../src/lib/reciteMemory/store')>('src/lib/reciteMemory/store');
  const now = Date.now();
  await app.act(() =>
    remember(uid, {
      id: `take-${now}`,
      kind: 'take',
      take: null,
      createdAt: now - 600_000,
      rev: now,
      day: TODAY,
      level: 'words',
      hidden: false,
      from: 1,
      to: 400,
      secs: 600,
      mistakes: 2,
      tajweed: 0,
      unclear: 0,
      accuracy: 0.97,
      marks: [],
      passed: [],
      recordingId: null,
    }),
  );
}

/** The session's save when its last page is marked (ActiveRevisionScreen's commitPendingPages). */
async function finishTodaysSession(app: OpenApp): Promise<void> {
  await app.act(() =>
    app.app.addLog({
      date: TODAY,
      assignedPages: TODAYS,
      pagesRevised: TODAYS,
      pagesSkipped: [],
      weaknessUpdates: [],
      durationMinutes: 12,
    }),
  );
}

/** What waits in the outbox, oldest first. */
function waiting(app: OpenApp, uid: string): string[] {
  const { pendingEntries } = app.mods.require<typeof import('../../../src/lib/offline/outbox')>('src/lib/offline/outbox');
  return pendingEntries(uid).map((e) => e.op.kind);
}

const shows = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID) != null;
const text = (app: OpenApp, testID: string) => {
  const el = app.screen.queryByTestId(testID);
  return el ? flatText(el).replace(/ /g, ' ') : null;
};

it('[SYNC-9] the day’s journal shows a session finished behind a long take still waiting to be sent, offline, at once', async () => {
  const { phone, uid } = await account();
  setNow(`${TODAY} 09:00`);
  const app = await phone.open(homeStack);
  await new Home(app).ready();
  const day = new ActivityDayView(app);
  await day.open(TODAY);
  await app.idle(300);
  expect(shows(app, 'activity-block-revised')).toBe(false);

  await phone.goOffline();
  await keepLongTake(app, uid);
  await finishTodaysSession(app);
  // The take is still first in line, and the session waits behind it: the day shows the session all the same.
  expect(waiting(app, uid)[0]).toBe('reciteMemory.put');
  expect(waiting(app, uid)).toContain('session.add');
  await app.until(() => shows(app, 'activity-block-revised'), 'the day’s Revised block, at once', 3_000);
  expect(waiting(app, uid)[0]).toBe('reciteMemory.put');

  // Back online, both reach the server, and the day still shows the session.
  await phone.goOnline();
  await app.untilSynced();
  await app.idle(300);
  expect(shows(app, 'activity-block-revised')).toBe(true);
  await app.close();
});

it('[SYNC-9] Activity’s day ring shows a session finished behind a long take still waiting to be sent, offline, at once', async () => {
  const { phone, uid } = await account();
  setNow(`${TODAY} 09:00`);
  const app = await phone.open(activityStack);
  // Revisely Dev's one tab (ACT-35), where Majd saw it.
  app.mods.require<{ setActivityOneTabForTests: (on: boolean) => void }>('src/lib/release/activityOneTab').setActivityOneTabForTests(true);
  app.mods.require<{ setJournalDesignReleasedForTests: (on: boolean) => void }>('src/lib/release/journalDesign').setJournalDesignReleasedForTests(true);
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  const nav = app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
  await app.act(async () => {
    nav.current.navigate('Activity');
  });
  await app.until(() => shows(app, 'activity-blocks-views'), 'Activity');
  // Read from the server before the connection goes: nothing revised today yet.
  await app.until(() => text(app, 'preview-ring-figure') != null, 'today’s ring on the day');
  expect(text(app, 'preview-ring-figure')).not.toBe('5 of 5 revised');

  await phone.goOffline();
  await keepLongTake(app, uid);
  await finishTodaysSession(app);
  expect(waiting(app, uid)[0]).toBe('reciteMemory.put');
  await app.until(() => text(app, 'preview-ring-figure') === '5 of 5 revised', 'today’s ring full, at once', 3_000);
  expect(waiting(app, uid)[0]).toBe('reciteMemory.put');

  await phone.goOnline();
  await app.untilSynced();
  await app.idle(300);
  expect(text(app, 'preview-ring-figure')).toBe('5 of 5 revised');
  await app.close();
});
