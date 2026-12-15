// Deleting a Memorized entry on the Day (ACT-7, MEM-3): it takes off exactly the ayahs that entry
// added. Ayahs another day's entry also holds stay, and so does a page memorized before any entry
// that holds it (marked in the memorized pages, or at sign-up). Undo of an add takes the ayahs out of
// its own day's entry only. The pages, the memorized pages' share (off Home since 1.0.5, MEM-9) and the custom plan follow. The
// real rules run in the emulator. Entries are added through the 1.0.5 Memorized sheet's picker (MEM-8), in its VoiceOver list; one
// that holds ayahs memorized already comes from an older build, as 1.0.5's sheet never adds them.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange, saveCustomPlan } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { getServerDoc, setServerDoc } from '../harness/serverDocs';
import { ActivityDayView, Home, flatText, homeStack } from '../harness/screens';
import { AddToDay, goBack } from '../harness/addToDay';
import { OpenApp, Phone } from '../harness/phone';

const YESTERDAY = '2026-11-02';
const TODAY = '2026-11-03';
/** Al-Mulk's ayahs `from` to `to`, as keys (sura × 1000 + ayah). Its pages: 562 is 1–12, 563 is 13–26. */
const alMulk = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => 67000 + from + i);

type Queue = { queueChange: (op: unknown) => Promise<void> };

/** A tester with pages 1–20 memorized at sign-up (Nov 1), opened on Home today. */
async function tester(): Promise<{ phone: Phone; app: OpenApp }> {
  setZone(ZONES.london);
  setNow('2026-11-01 06:00');
  const phone = new Phone();
  let app = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  await markPreviewTester(uid);
  setNow(`${TODAY} 09:00`);
  app = await phone.open(homeStack);
  await new Home(app).ready();
  // The picker as a list of each ayah's first words, as VoiceOver has it: a drawn page has no size under the harness.
  const { AccessibilityInfo } = app.mods.require<typeof import('react-native')>('react-native');
  (AccessibilityInfo as { isScreenReaderEnabled: unknown }).isScreenReaderEnabled = async () => true;
  return { phone, app };
}

const has = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID) != null;
async function press(app: OpenApp, testID: string): Promise<void> {
  await app.until(() => has(app, testID), testID);
  await app.act(async () => {
    app.mods.rtl.fireEvent.press(app.screen.getByTestId(testID));
  });
  await app.idle(50);
}
async function picked(app: OpenApp): Promise<void> {
  await press(app, 'memorized-picker-done');
  await app.until(() => !has(app, 'memorized-picker-done'), 'the picker to go');
}
/** The picker on the page an ayah is on: its surah jumped to (the page's name, then the surah's wheel and Go), then on. */
async function toAyah(app: OpenApp, key: number): Promise<void> {
  const row = `memorized-picker-ayah-${key}`;
  if (!has(app, row)) {
    await press(app, 'memorized-picker-where');
    await press(app, `range-wheel-surah-${Math.floor(key / 1000)}`);
    await press(app, 'range-use');
    await app.until(() => !has(app, 'range-use'), 'the surah’s page');
  }
  for (let i = 0; i < 4 && !has(app, row); i++) await press(app, 'memorized-picker-next');
  await app.until(() => has(app, row), `the page of ${key}`);
}

/** Opens `day` and adds Al-Mulk's ayahs `from` to `to` there: + → Memorized → on the page, a hold where it starts, a tap where it stops. */
async function addAlMulk(app: OpenApp, day: string, from: number, to: number): Promise<void> {
  await new ActivityDayView(app).open(day);
  const add = new AddToDay(app);
  await add.open();
  await add.choose('memorized');
  await press(app, 'add-memorized-choose');
  await app.until(() => has(app, 'memorized-picker-done'), 'the picker');
  await toAyah(app, 67000 + from);
  await app.act(async () => {
    app.mods.rtl.fireEvent(app.screen.getByTestId(`memorized-picker-ayah-${67000 + from}`), 'longPress');
  });
  await toAyah(app, 67000 + to);
  await press(app, `memorized-picker-ayah-${67000 + to}`);
  await picked(app);
  await add.add('memorized');
  await app.untilSynced();
  await goBack(app);
}

/** A day's entry as an older build wrote it (or another phone on one): what it holds, memorized already or not. */
async function olderEntry(app: OpenApp, day: string, entry: { pages: number[]; verses?: number[] }): Promise<void> {
  await setServerDoc(`users/${app.uid}/memorizations/${day}`, { id: day, uid: app.uid, day, occurredAt: Date.parse(`${day}T10:00:00Z`), source: 'manual', minutes: null, recordings: [], ...entry });
  await app.idle(500);
}

const page = (app: OpenApp, n: number) => getServerDoc(`users/${app.uid}/pages/${n}`);
const item = (app: OpenApp, day: string) => getServerDoc(`users/${app.uid}/memorizations/${day}`);

describe('deleting a Memorized entry (ACT-7, MEM-3)', () => {
  it('[ACT-7] [MEM-3] [MEM-9] an entry covering part of a page: Delete takes off exactly its ayahs, and the memorized pages follow', async () => {
    const { app } = await tester();
    await addAlMulk(app, TODAY, 1, 20);
    expect(await page(app, 563)).toMatchObject({ status: 'learning', verses: alMulk(13, 20) });

    const day = new ActivityDayView(app);
    await day.open(TODAY);
    await day.deleteMemorized();
    await app.untilSynced();

    // Al-Mulk 1–20 was this entry's alone: both pages go back, the part page with no ayahs left.
    expect(await page(app, 562)).toMatchObject({ status: 'not_memorized' });
    expect(await page(app, 563)).toMatchObject({ status: 'not_memorized', verses: null });
    expect(await item(app, TODAY)).toBeNull();
    // On the phone too, and the memorized pages' share is the sign-up pages' again (20 of 604; off Home since 1.0.5, MEM-9).
    const onPhone = app.app.pages.find((p) => p.pageNumber === 563);
    expect(onPhone?.status).toBe('not_memorized');
    expect(onPhone?.verses ?? null).toBeNull();
    await goBack(app);
    await app.act(async () => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current.navigate('Memorization'));
    await app.until(() => has(app, 'memorized-share'), 'Memorized pages');
    await app.until(() => flatText(app.screen.getByTestId('memorized-share')) === '3.3% of the Quran', 'the share, 3.3%');
    await app.close();
  });

  it('[ACT-7] [MEM-3] ayahs another day’s entry also holds stay; the rest of the entry goes', async () => {
    const { app } = await tester();
    // Yesterday Al-Mulk 1–15; today adds 16–20, and its entry, as an older build logged it, says 10–20 (10–15 again).
    await addAlMulk(app, YESTERDAY, 1, 15);
    await addAlMulk(app, TODAY, 16, 20);
    await olderEntry(app, TODAY, { pages: [562, 563], verses: alMulk(10, 20) });
    expect(await page(app, 563)).toMatchObject({ status: 'learning', verses: alMulk(13, 20) });

    const day = new ActivityDayView(app);
    await day.open(TODAY);
    await day.deleteMemorized();
    await app.untilSynced();

    // Yesterday's entry still holds Al-Mulk 1–15: its first page stays whole, the second keeps 13–15.
    expect(await page(app, 562)).toMatchObject({ status: 'memorized' });
    expect(await page(app, 563)).toMatchObject({ status: 'learning', verses: alMulk(13, 15) });
    expect(await item(app, TODAY)).toBeNull();
    expect(await item(app, YESTERDAY)).toMatchObject({ pages: [562, 563], verses: alMulk(1, 15) });
    await app.close();
  });

  it('[ACT-7] a page memorized before the entry stays; the custom plan drops the pages that went', async () => {
    const { app } = await tester();
    // Whole pages 20–22 today, as an older build logged them: 20 was memorized at sign-up (1.0.5's sheet never adds it again).
    const at = '2026-11-03T10:00:00.000Z';
    for (const n of [21, 22]) await setServerDoc(`users/${app.uid}/pages/${n}`, { status: 'memorized', dateMemorized: at });
    await olderEntry(app, TODAY, { pages: [20, 21, 22] });
    await app.until(() => app.app.pages.find((p) => p.pageNumber === 22)?.status === 'memorized', 'the entry’s pages');
    await saveCustomPlan(app, [pagesRange(1, 11), pagesRange(12, 22)]);

    const day = new ActivityDayView(app);
    await day.open(TODAY);
    await day.deleteMemorized();
    await app.untilSynced();

    expect(await page(app, 20)).toMatchObject({ status: 'memorized' });
    expect(await page(app, 21)).toMatchObject({ status: 'not_memorized' });
    expect(await page(app, 22)).toMatchObject({ status: 'not_memorized' });
    // The server keeps each day of the plan as { pages }.
    const user = (await getServerDoc(`users/${app.uid}`)) as { customPlan: { days: { pages: number[] }[] } };
    const planned = user.customPlan.days.flatMap((d) => d.pages);
    expect(planned).toContain(20);
    expect(planned).not.toContain(21);
    expect(planned).not.toContain(22);
    await app.close();
  });

  it('[MEM-3] [MEM-5] Undo of an add from a sitting takes its ayahs out of its own day only', async () => {
    const { app } = await tester();
    await addAlMulk(app, YESTERDAY, 1, 15);
    // Today's sitting held Al-Mulk's first two pages; its add, from the first ayah to go (16), stops at 20.
    const { queueChange } = app.mods.require<Queue>('src/lib/offline/queue');
    const startedAt = Date.now() - 30 * 60_000;
    await app.act(() =>
      queueChange({
        kind: 'reading.add',
        id: 'sitting-1',
        session: { date: TODAY, startedAt, endedAt: Date.now(), durationSeconds: 30 * 60, mode: 'stopwatch', targetSeconds: null, pages: [562, 563], pagesVisited: [562, 563] },
      }),
    );
    await app.untilSynced();
    await new ActivityDayView(app).open(TODAY);
    const add = new AddToDay(app);
    await add.press('activity-add-memorized-sitting-1');
    await press(app, 'add-memorized-preview-563');
    await press(app, 'memorized-picker-ayah-67020');
    await picked(app);
    await add.press('add-memorized-add');
    await app.untilSynced();
    expect(await page(app, 563)).toMatchObject({ status: 'learning', verses: alMulk(13, 20) });

    await add.press('undo-toast-action');
    await app.untilSynced();
    // Every page as it was before the add, and yesterday's entry untouched.
    expect(await page(app, 562)).toMatchObject({ status: 'memorized' });
    expect(await page(app, 563)).toMatchObject({ status: 'learning', verses: alMulk(13, 15) });
    expect(await item(app, YESTERDAY)).toMatchObject({ pages: [562, 563], verses: alMulk(1, 15) });
    expect(await item(app, TODAY)).toBeNull();
    await app.close();
  });
});
