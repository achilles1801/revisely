// What the day's + offers and counts (ACT-5, ACT-13): Revised elsewhere offers the day's pages not
// revised yet, never one twice (Nov 7 2026: the old "From your session" card kept offering pages
// already added, and the day read "22 of 20"); a page counts once a day; pages memorized for an
// earlier day are dated that day.
// The real Day screen, its + and sheets, against the emulators.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { ActivityDayView, flatText, Home, homeStack } from '../harness/screens';
import { OpenApp, Phone } from '../harness/phone';
import { getServerDoc, listServerDocs } from '../harness/serverDocs';
import { AddToDay, goBack } from '../harness/addToDay';

// The plan starts on Monday Nov 2 2026, 5 pages a day from 1–20 memorized: Mon 1–5, Tue 6–10.
const TODAY = '2026-11-03';

async function account(): Promise<Phone> {
  setZone(ZONES.london);
  setNow('2026-11-02 20:00');
  const phone = new Phone();
  const app = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  // An App Store account, not a tester: this is everyone's since the November 2026 release.
  return phone;
}

/**
 * Today's session as an ended one is saved (End session, which marks the pages not revised
 * skipped): 7, 9 and 10 revised, 6 and 8 skipped. Through the app's own outbox.
 */
async function sessionSkippingSixAndEight(app: OpenApp): Promise<void> {
  const { queueChange } = app.mods.require<typeof import('../../../src/lib/offline/queue')>('src/lib/offline/queue');
  await app.act(async () => {
    await queueChange({
      kind: 'session.add',
      date: TODAY,
      assignedPages: [6, 7, 8, 9, 10],
      pagesRevised: [7, 9, 10],
      pagesSkipped: [6, 8],
      weaknessUpdates: [],
      durationAtLeast: 10,
      durationAdd: 10,
    });
  });
  await app.untilSynced();
}

async function openToday(phone: Phone, withSession = true): Promise<OpenApp> {
  setNow(`${TODAY} 21:00`);
  const app = await phone.open(homeStack);
  await new Home(app).ready();
  if (withSession) await sessionSkippingSixAndEight(app);
  await new ActivityDayView(app).open(TODAY);
  if (withSession) await app.until(() => figure(app) === '3 of 5', 'the day to read 3 of 5');
  return app;
}

/** The Revised block's figure ("3 of 5"), or null. */
function figure(app: OpenApp): string | null {
  const block = app.screen.queryByTestId('activity-block-revised');
  if (!block) return null;
  const m = /(\d+) of (\d+)/.exec(flatText(block));
  return m ? `${m[1]} of ${m[2]}` : null;
}

async function handAdded(app: OpenApp): Promise<number[][]> {
  return (await listServerDocs(`users/${app.uid}/revisions`)).filter((d) => d.id.startsWith('manual-')).map((d) => d.pages as number[]);
}

// Revised elsewhere as 1.0.5 ships it: ACT-33's search and juz grid (lib/release/journalDesign), where only pages not revised for
// the day yet can be chosen. (Until 1.0.5 the store app's sheet listed the day's pages not revised, each ticked.)
const press = async (app: OpenApp, testID: string) => {
  await app.until(() => app.screen.queryByTestId(testID) != null, testID);
  await app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getByTestId(testID)));
};
const off = (app: OpenApp, testID: string) => app.screen.getByTestId(testID).props.accessibilityState?.disabled === true;
const says = (app: OpenApp, testID: string) => {
  const el = app.screen.queryByTestId(testID);
  return el ? flatText(el).replace(/\u00a0/g, ' ') : null;
};
/** Juz 1's memorized pages (1–20) but those today's session revised (7, 9, 10). */
const NOT_REVISED = [1, 2, 3, 4, 5, 6, 8, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];

describe('what the day’s + offers and counts (ACT-5, ACT-13)', () => {
  it('[ACT-5] [ACT-33] Revised elsewhere takes only pages not revised today: Juz 1 is its 17 pages, the session’s 7, 9 and 10 left out; then nothing of it is left to choose', async () => {
    const app = await openToday(await account());
    const add = new AddToDay(app);
    await add.open();
    await add.choose('revised');
    expect(says(app, 'elsewhere-summary')).toBe('Nothing chosen yet');
    expect(off(app, 'add-revised-add')).toBe(true);
    await press(app, 'juz-cell-1');
    expect(says(app, 'elsewhere-summary')).toBe('Juz 1');
    expect(says(app, 'elsewhere-summary-detail')).toMatch(/^17 pages/);
    await add.add('revised');
    await app.until(() => figure(app) === '5 of 5', 'the day to read 5 of 5', 10_000);
    await app.untilSynced();
    expect(await handAdded(app)).toEqual([NOT_REVISED]);

    // Opened again: Juz 1 has nothing left to choose.
    await add.open();
    await add.choose('revised');
    expect(off(app, 'juz-cell-1')).toBe(true);
    await app.close();
  });

  it('[ACT-5] while the day’s log is read, nothing is offered and Add is off: pages added by hand are never offered again; never stuck, whether the read fails or never ends', async () => {
    const app = await openToday(await account());
    const service = app.mods.require<typeof import('../../../src/services/firestoreService')>('src/services/firestoreService');
    const real = service.getActivityItemsForDay;
    type Read = ReturnType<typeof real>;
    let how: 'held' | 'fails' | 'real' = 'held';
    let release: (() => void)[] = [];
    const spy = jest.spyOn(service, 'getActivityItemsForDay').mockImplementation((...args) =>
      how === 'real'
        ? real(...args)
        : how === 'fails'
          ? (Promise.reject(new Error('unavailable')) as Read)
          : (new Promise((done) => release.push(() => done(real(...args)))) as Read),
    );
    const add = new AddToDay(app);
    const sheet = async () => {
      await add.open();
      await add.press('sheet-action-revised');
      await app.until(() => app.screen.queryByTestId('add-revised-sheet') != null, 'the sheet');
    };
    const shown = () => app.screen.queryByTestId('add-revised-body') != null;
    // ACT-33's sheet has no Cancel: its backdrop closes it.
    const close = async () => {
      await app.act(async () => app.mods.rtl.fireEvent.press(app.screen.getByTestId('backdrop', { includeHiddenElements: true })));
      await app.until(() => app.screen.queryByTestId('add-revised-sheet') == null, 'the sheet to close');
    };

    // Added by hand while nothing of the day could be read: the grid comes after the wait all the same, and Add works.
    await sheet();
    expect([shown(), off(app, 'add-revised-add')]).toEqual([false, true]);
    await app.until(shown, 'what it offers, without the read', 10_000);
    await press(app, 'juz-cell-1');
    expect(off(app, 'add-revised-add')).toBe(false);
    await add.add('revised');
    await app.untilSynced();

    // Opened again, the read still held: nothing is offered; then it comes, and Juz 1 has nothing left.
    release = [];
    await sheet();
    await app.idle(800);
    expect([shown(), off(app, 'add-revised-add')]).toEqual([false, true]);
    expect(app.screen.queryByTestId('add-revised-reading')).not.toBeNull();
    await app.act(async () => release.forEach((done) => done()));
    await app.until(shown, 'what it offers');
    expect(off(app, 'juz-cell-1')).toBe(true);
    await close();

    // A read that fails ends the wait at once.
    how = 'fails';
    await sheet();
    await app.until(shown, 'what it offers, the read failed', 2_500);
    await close();
    how = 'real';
    expect(await handAdded(app)).toEqual([NOT_REVISED]);
    spy.mockRestore();
    await app.close();
  });

  it('[ACT-13] a page counts once a day, whatever logged it: pages logged again, or not assigned, don’t raise the figure', async () => {
    const app = await openToday(await account());
    // As an older build's Revised sheet could log them: 7 (revised in the session) and 8, twice, and 15.
    const { queueChange } = app.mods.require<typeof import('../../../src/lib/offline/queue')>('src/lib/offline/queue');
    const { manualRevisionItem } = app.mods.require<typeof import('../../../src/lib/manualRevision')>('src/lib/manualRevision');
    for (const pages of [[7, 8], [7, 8], [15]]) {
      await app.act(async () => {
        await queueChange({ kind: 'revision.add', item: manualRevisionItem({ uid: app.uid, day: TODAY, now: Date.now(), pages, minutes: null }) });
      });
    }
    await app.untilSynced();
    await app.until(() => figure(app) === '4 of 5', 'the day to read 4 of 5', 10_000);
    await app.idle(500);
    expect(figure(app)).toBe('4 of 5');
    await app.close();
  });

  it('[ACT-5] pages memorized for Monday, added on Tuesday, are dated Monday', async () => {
    const phone = await account();
    setNow(`${TODAY} 21:00`);
    const app = await phone.open(homeStack);
    await new Home(app).ready();
    await new ActivityDayView(app).open('2026-11-02');
    // + → Memorized → the picker (MEM-8), on where they left off, page 21 → Whole page → Add.
    const add = new AddToDay(app);
    await add.open();
    await add.choose('memorized');
    await press(app, 'add-memorized-choose');
    await app.until(() => app.screen.queryByTestId('memorized-picker-done') != null, 'the picker');
    await press(app, 'memorized-picker-whole');
    await press(app, 'memorized-picker-done');
    await app.until(() => app.screen.queryByTestId('memorized-picker-done') == null, 'the picker to go');
    await add.add('memorized');
    await app.untilSynced();
    const page = await getServerDoc(`users/${app.uid}/pages/21`);
    expect(page?.status).toBe('memorized');
    expect(String(page?.dateMemorized)).toMatch(/^2026-11-02T/);
    await goBack(app);
    await app.close();
  });
});
