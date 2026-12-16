// A day's Memorized entry is edited itself (BEHAVIOUR.md MEM-15; Majd, Nov 30 2026: "editing a memorized card a) doesn't do
// anything after i click save change (it should take me back to the journal) and b) doesn't actually update the memorized
// entry in my journal at all"). The real day, sheet, picker, outbox and rules, against the emulators, as 1.0.5 ships them (the
// store app's Edit opened Memorized pages before). Al-Mulk's pages: 562 is 1–12, 563 is 13–26, 564 is 27–30 and Al-Qalam 1–15.
// The picker is its list of each ayah's first words, as VoiceOver has it (MEM-8): a drawn page has no size under the harness.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange, saveCustomPlan } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { getServerDoc, setServerDoc } from '../harness/serverDocs';
import { ActivityDayView, Home, flatText, homeStack } from '../harness/screens';
import { AddToDay, goBack } from '../harness/addToDay';
import { OpenApp, Phone } from '../harness/phone';
import { plainText } from '../../../src/lib/passages';

const YESTERDAY = '2026-11-02';
const TODAY = '2026-11-03';
const alMulk = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => 67000 + from + i);

type Doc = Record<string, any> | null;
const page = (app: OpenApp, n: number): Promise<Doc> => getServerDoc(`users/${app.uid}/pages/${n}`);
const item = (app: OpenApp, id: string): Promise<Doc> => getServerDoc(`users/${app.uid}/memorizations/${id}`);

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
  const { AccessibilityInfo } = app.mods.require<typeof import('react-native')>('react-native');
  (AccessibilityInfo as { isScreenReaderEnabled: unknown }).isScreenReaderEnabled = async () => true;
  return { phone, app };
}

const route = (app: OpenApp): string => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current.getCurrentRoute().name;
const has = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID) != null;
const says = (app: OpenApp, testID: string) => plainText(flatText(app.screen.getByTestId(testID)));

async function press(app: OpenApp, testID: string): Promise<void> {
  await app.until(() => has(app, testID), testID);
  await app.act(async () => {
    app.mods.rtl.fireEvent.press(app.screen.getByTestId(testID));
  });
  await app.idle(50);
}

/** What the day's Memorized block says, as VoiceOver reads its header ("Memorized, 2 pages"). */
const blockSays = (app: OpenApp): string | null => {
  const el = app.screen.queryAllByLabelText(/^Memorized(,|$)/).find((x) => (x.props.accessibilityActions ?? []).length > 0);
  return el ? plainText(String(el.props.accessibilityLabel)) : null;
};

/** The entry's Edit, from its header's menu; the sheet opens on it. */
async function edit(app: OpenApp, id: string): Promise<void> {
  const header = () => app.screen.queryAllByLabelText(/^Memorized(,|$)/).find((x) => (x.props.accessibilityActions ?? []).some((a: { name: string }) => a.name === `edit-${id}`));
  await app.until(() => header() != null, `Edit of ${id}`);
  await app.act(async () => {
    app.mods.rtl.fireEvent(header()!, 'accessibilityAction', { nativeEvent: { actionName: `edit-${id}` } });
  });
}
async function editSheet(app: OpenApp, id: string): Promise<void> {
  await edit(app, id);
  await app.until(() => has(app, 'edit-memorized-save'), 'the entry’s sheet');
  await app.idle(50);
}
/** Change, at `at` (a page of the row) or where it opens. */
async function change(app: OpenApp, at?: number): Promise<void> {
  await press(app, at ? `add-memorized-preview-${at}` : 'add-memorized-change');
  await app.until(() => has(app, 'memorized-picker-done'), 'the picker');
}
const picked = async (app: OpenApp) => {
  await press(app, 'memorized-picker-done');
  await app.until(() => !has(app, 'memorized-picker-done'), 'the picker to go');
};
async function save(app: OpenApp): Promise<void> {
  await press(app, 'edit-memorized-save');
  await app.until(() => !has(app, 'edit-memorized-save'), 'the sheet to go');
}
/** The next page of the mushaf in the picker, taken whole. */
async function takeNextPage(app: OpenApp): Promise<void> {
  await press(app, 'memorized-picker-next');
  await press(app, 'memorized-picker-whole');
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

/** The day's + → Memorized → chosen on the page (MEM-8): a hold where it starts, a tap where it stops → Add. */
async function addAyahs(app: OpenApp, from: number, to: number): Promise<void> {
  const add = new AddToDay(app);
  await add.open();
  await add.choose('memorized');
  await press(app, 'add-memorized-choose');
  await app.until(() => has(app, 'memorized-picker-done'), 'the picker');
  await toAyah(app, from);
  await app.act(async () => {
    app.mods.rtl.fireEvent(app.screen.getByTestId(`memorized-picker-ayah-${from}`), 'longPress');
  });
  await toAyah(app, to);
  await press(app, `memorized-picker-ayah-${to}`);
  await picked(app);
  await add.add('memorized');
}

/**
 * A day's entry holding Al-Mulk `from`–`to` though some of it is memorized in another entry: as the sheet before 1.0.5 logged it, or
 * another phone on an older build. The 1.0.5 sheet never adds what is memorized (MEM-8), so it can't write one.
 */
async function olderEntry(app: OpenApp, day: string, from: number, to: number): Promise<void> {
  const verses = alMulk(from, to);
  const pages = [...new Set(verses.map((k) => (k % 1000 <= 12 ? 562 : 563)))];
  await setServerDoc(`users/${app.uid}/memorizations/${day}`, { id: day, uid: app.uid, day, occurredAt: Date.parse(`${day}T10:00:00Z`), source: 'manual', pages, verses, minutes: null, recordings: [] });
  await app.idle(500);
}

async function dayWith(app: OpenApp, day: string, from: number, to: number): Promise<void> {
  await new ActivityDayView(app).open(day);
  await addAyahs(app, 67000 + from, 67000 + to);
  await app.untilSynced();
}

describe('editing a day’s Memorized entry (MEM-15)', () => {
  it('[MEM-15] a page added: yesterday’s entry has it, dated yesterday, and Save is back on the day, which shows it', async () => {
    const { app } = await tester();
    await dayWith(app, YESTERDAY, 1, 12);
    await editSheet(app, YESTERDAY);
    expect(says(app, 'add-memorized-name')).toBe('Al-Mulk, 1st page');
    await change(app);
    await takeNextPage(app);
    await picked(app);
    expect(says(app, 'add-memorized-name')).toBe('Al-Mulk, first 2 pages');
    await save(app);
    expect(route(app)).toBe('ActivityDay');
    await app.until(() => blockSays(app) === 'Memorized, 2 pages', 'the day to show the entry changed');
    await app.untilSynced();
    expect(await item(app, YESTERDAY)).toMatchObject({ id: YESTERDAY, day: YESTERDAY, pages: [562, 563], verses: alMulk(1, 26), source: 'manual' });
    // Not today's entry, which is where it went.
    expect(await item(app, TODAY)).toBeNull();
    expect(await page(app, 563)).toMatchObject({ status: 'memorized' });
    expect(String((await page(app, 563))!.dateMemorized)).toContain(YESTERDAY);
    await app.close();
  });

  it('[MEM-15] a page taken off leaves the entry and stops being memorized; Home follows', async () => {
    const { app } = await tester();
    await dayWith(app, YESTERDAY, 1, 26);
    await editSheet(app, YESTERDAY);
    await change(app, 563);
    await press(app, 'memorized-picker-clear');
    await picked(app);
    await save(app);
    await app.until(() => blockSays(app) === 'Memorized, 1 page', 'the day to show one page');
    await app.untilSynced();
    expect(await item(app, YESTERDAY)).toMatchObject({ pages: [562], verses: alMulk(1, 12) });
    expect(await page(app, 562)).toMatchObject({ status: 'memorized' });
    expect(await page(app, 563)).toMatchObject({ status: 'not_memorized' });
    await app.close();
  });

  it('[MEM-15] the ayah they reached moves: the entry and the page keep the ayahs up to it', async () => {
    const { app } = await tester();
    await dayWith(app, YESTERDAY, 1, 20);
    expect(await page(app, 563)).toMatchObject({ status: 'learning', verses: alMulk(13, 20) });
    await editSheet(app, YESTERDAY);
    await change(app, 563);
    await app.until(() => has(app, 'memorized-picker-ayah-67016'), 'the page’s ayahs');
    await press(app, 'memorized-picker-ayah-67016');
    await picked(app);
    await save(app);
    await app.untilSynced();
    expect(await item(app, YESTERDAY)).toMatchObject({ pages: [562, 563], verses: alMulk(1, 16) });
    expect(await page(app, 563)).toMatchObject({ status: 'learning', verses: alMulk(13, 16) });
    // And on again, past where it was: the same entry, longer.
    await editSheet(app, YESTERDAY);
    await change(app, 563);
    await press(app, 'memorized-picker-ayah-67024');
    await picked(app);
    await save(app);
    await app.untilSynced();
    expect(await item(app, YESTERDAY)).toMatchObject({ pages: [562, 563], verses: alMulk(1, 24) });
    expect(await page(app, 563)).toMatchObject({ status: 'learning', verses: alMulk(13, 24) });
    await app.close();
  });

  it('[MEM-15] the minutes change, and none clears them; the pages don’t', async () => {
    const { app } = await tester();
    await dayWith(app, YESTERDAY, 1, 12);
    const set = async (text: string) => {
      await editSheet(app, YESTERDAY);
      await app.act(async () => {
        app.mods.rtl.fireEvent.changeText(app.screen.getByTestId('edit-memorized-minutes'), text);
      });
      await save(app);
      await app.untilSynced();
      return (await item(app, YESTERDAY))!;
    };
    expect(await set('25')).toMatchObject({ minutes: 25, pages: [562], verses: alMulk(1, 12) });
    expect((await set('40')).minutes).toBe(40);
    const none = await set('');
    expect(none).toMatchObject({ minutes: null, pages: [562], verses: alMulk(1, 12) });
    // More than a day has can't be saved.
    await editSheet(app, YESTERDAY);
    await app.act(async () => {
      app.mods.rtl.fireEvent.changeText(app.screen.getByTestId('edit-memorized-minutes'), '1441');
    });
    expect(app.screen.getByTestId('edit-memorized-save').props.accessibilityState?.disabled).toBe(true);
    await app.close();
  });

  it('[MEM-15] two entries on a day: Edit changes its own, and a page the other holds stays memorized', async () => {
    const { app } = await tester();
    await dayWith(app, YESTERDAY, 1, 26);
    await goBack(app);
    // A second entry of the day, whole page 563 (as an older build or another phone wrote one).
    await setServerDoc(`users/${app.uid}/memorizations/second`, { id: 'second', uid: app.uid, day: YESTERDAY, occurredAt: Date.parse('2026-11-02T18:00:00Z'), source: 'manual', pages: [563], minutes: 5, recordings: [] });
    await new ActivityDayView(app).open(YESTERDAY);
    await editSheet(app, YESTERDAY);
    expect(says(app, 'add-memorized-name')).toBe('Al-Mulk, first 2 pages');
    await change(app, 563);
    await press(app, 'memorized-picker-clear');
    await picked(app);
    await save(app);
    await app.untilSynced();
    expect(await item(app, YESTERDAY)).toMatchObject({ pages: [562], verses: alMulk(1, 12) });
    expect(await item(app, 'second')).toMatchObject({ pages: [563], minutes: 5 });
    expect(await page(app, 563)).toMatchObject({ status: 'memorized' });
    // The second one's own Edit: 563 is nobody else's now.
    await editSheet(app, 'second');
    await change(app);
    await takeNextPage(app);
    await press(app, 'memorized-picker-prev');
    await press(app, 'memorized-picker-clear');
    await picked(app);
    await save(app);
    await app.untilSynced();
    expect(await item(app, 'second')).toMatchObject({ pages: [564], minutes: 5 });
    expect(await item(app, YESTERDAY)).toMatchObject({ pages: [562] });
    expect(await page(app, 563)).toMatchObject({ status: 'not_memorized' });
    expect(await page(app, 564)).toMatchObject({ status: 'memorized' });
    await app.close();
  });

  it('[MEM-15] [ACT-13] offline: the day and the phone’s pages change at once, the server once there is a connection', async () => {
    const { phone, app } = await tester();
    await dayWith(app, YESTERDAY, 1, 26);
    await phone.goOffline();
    await editSheet(app, YESTERDAY);
    await change(app, 563);
    await press(app, 'memorized-picker-clear');
    await picked(app);
    await app.act(async () => {
      app.mods.rtl.fireEvent.changeText(app.screen.getByTestId('edit-memorized-minutes'), '15');
    });
    await press(app, 'edit-memorized-save');
    await app.until(() => !has(app, 'edit-memorized-save'), 'the sheet to go', 15_000);
    expect(route(app)).toBe('ActivityDay');
    await app.until(() => blockSays(app) === 'Memorized, 1 page', 'the day to show one page');
    expect(app.app.pages.find((p) => p.pageNumber === 563)?.status).toBe('not_memorized');
    await phone.goOnline();
    await app.untilSynced();
    expect(await item(app, YESTERDAY)).toMatchObject({ pages: [562], verses: alMulk(1, 12), minutes: 15 });
    expect(await page(app, 563)).toMatchObject({ status: 'not_memorized' });
    await app.close();
  });

  it('[MEM-15] Undo puts the entry, its minutes, the pages and the custom plan back', async () => {
    const { app } = await tester();
    await dayWith(app, YESTERDAY, 1, 26);
    await goBack(app);
    await saveCustomPlan(app, [pagesRange(1, 20), [562, 563]]);
    await new ActivityDayView(app).open(YESTERDAY);
    const before = await item(app, YESTERDAY);
    const pageBefore = await page(app, 563);
    await editSheet(app, YESTERDAY);
    await change(app, 563);
    await press(app, 'memorized-picker-clear');
    await picked(app);
    await app.act(async () => {
      app.mods.rtl.fireEvent.changeText(app.screen.getByTestId('edit-memorized-minutes'), '15');
    });
    await save(app);
    await app.untilSynced();
    const planned = async () => ((await getServerDoc(`users/${app.uid}`)) as unknown as { customPlan: { days: { pages: number[] }[] } }).customPlan.days.flatMap((d) => d.pages);
    expect(await planned()).not.toContain(563);
    await press(app, 'undo-toast-action');
    await app.until(() => blockSays(app) === 'Memorized, 2 pages', 'the day to show two pages again');
    await app.untilSynced();
    expect(await item(app, YESTERDAY)).toMatchObject({ pages: before!.pages, verses: before!.verses, minutes: before!.minutes });
    const after = (await page(app, 563))!;
    expect([after.status, after.verses ?? null, String(after.dateMemorized)]).toEqual([pageBefore!.status, pageBefore!.verses ?? null, String(pageBefore!.dateMemorized)]);
    expect(await planned()).toContain(563);
    await app.close();
  });

  it('[MEM-15] [ACT-7] a page also in another day’s entry leaves this one and stays memorized; so does one memorized before any', async () => {
    const { app } = await tester();
    await dayWith(app, YESTERDAY, 13, 26);
    await goBack(app);
    // Today's adds 1–12; its entry says 1–26, 13–26 being yesterday's too.
    await dayWith(app, TODAY, 1, 12);
    await goBack(app);
    await olderEntry(app, TODAY, 1, 26);
    await new ActivityDayView(app).open(TODAY);
    await app.until(() => blockSays(app) === 'Memorized, 2 pages', 'the entry of 2 pages');
    await editSheet(app, TODAY);
    await change(app, 563);
    await press(app, 'memorized-picker-clear');
    await picked(app);
    await save(app);
    await app.untilSynced();
    expect(await item(app, TODAY)).toMatchObject({ pages: [562], verses: alMulk(1, 12) });
    expect(await item(app, YESTERDAY)).toMatchObject({ pages: [563], verses: alMulk(13, 26) });
    expect(await page(app, 563)).toMatchObject({ status: 'memorized' });
    // Page 20 was memorized at sign-up, then logged whole with 21 and 22 today, as the sheet before 1.0.5 logged pages already
    // memorized (or another phone on an older build): taken off the entry, it stays.
    await goBack(app);
    const at = '2026-11-03T10:00:00.000Z';
    for (const n of [21, 22]) await setServerDoc(`users/${app.uid}/pages/${n}`, { status: 'memorized', dateMemorized: at });
    await setServerDoc(`users/${app.uid}/memorizations/older`, { id: 'older', uid: app.uid, day: TODAY, occurredAt: Date.parse(at), source: 'manual', pages: [20, 21, 22], minutes: null, recordings: [] });
    await app.until(() => app.app.pages.find((p) => p.pageNumber === 22)?.status === 'memorized', 'the older entry’s pages');
    await new ActivityDayView(app).open(TODAY);
    await editSheet(app, 'older');
    await change(app, 20);
    await press(app, 'memorized-picker-clear');
    await press(app, 'memorized-picker-next');
    await press(app, 'memorized-picker-clear');
    await picked(app);
    await save(app);
    await app.untilSynced();
    expect(await page(app, 20)).toMatchObject({ status: 'memorized' });
    expect(await page(app, 21)).toMatchObject({ status: 'not_memorized' });
    expect(await page(app, 22)).toMatchObject({ status: 'memorized' });
    expect(await item(app, 'older')).toMatchObject({ pages: [22] });
    expect(await item(app, TODAY)).toMatchObject({ pages: [562] });
    await app.close();
  });

  it('[MEM-15] [ACT-7] the earlier day’s entry edited: an ayah a later day’s entry holds stays memorized', async () => {
    const { app } = await tester();
    // Yesterday first, so only today's entry (not the page's date) says 563 is memorized still.
    await dayWith(app, YESTERDAY, 1, 26);
    await goBack(app);
    // Today's entry holds 13–20, memorized yesterday already.
    await olderEntry(app, TODAY, 13, 20);
    await new ActivityDayView(app).open(YESTERDAY);
    await editSheet(app, YESTERDAY);
    await change(app, 563);
    await press(app, 'memorized-picker-clear');
    await picked(app);
    await save(app);
    await app.untilSynced();
    expect(await item(app, YESTERDAY)).toMatchObject({ pages: [562], verses: alMulk(1, 12) });
    expect(await item(app, TODAY)).toMatchObject({ pages: [563], verses: alMulk(13, 20) });
    expect(await page(app, 563)).toMatchObject({ status: 'learning', verses: alMulk(13, 20) });
    await app.close();
  });

  it('[MEM-15] [ACT-7] everything taken off asks as Delete does, and leaves what Delete leaves; Cancel keeps the sheet', async () => {
    const { app } = await tester();
    await dayWith(app, YESTERDAY, 1, 15);
    await goBack(app);
    // Today's adds 16–20; its entry says 10–20, 10–15 being yesterday's too.
    await dayWith(app, TODAY, 16, 20);
    await goBack(app);
    await olderEntry(app, TODAY, 10, 20);
    await new ActivityDayView(app).open(TODAY);
    const { Alert } = app.mods.require<typeof import('react-native')>('react-native');
    const asked: string[] = [];
    let answer = 'Cancel';
    (Alert as { alert: unknown }).alert = (title: string, _m?: string, buttons?: { text?: string; onPress?: () => void }[]) => {
      asked.push(title);
      buttons?.find((b) => b.text === answer)?.onPress?.();
    };
    await editSheet(app, TODAY);
    await change(app, 562);
    await press(app, 'memorized-picker-clear');
    await press(app, 'memorized-picker-next');
    await press(app, 'memorized-picker-clear');
    await picked(app);
    expect(says(app, 'add-memorized-name')).toBe('Nothing chosen');
    await press(app, 'edit-memorized-save');
    expect(asked).toEqual(['Delete this memorization?']);
    expect(has(app, 'edit-memorized-save')).toBe(true);
    expect(await item(app, TODAY)).toMatchObject({ verses: alMulk(10, 20) });
    answer = 'Delete';
    await press(app, 'edit-memorized-save');
    await app.until(() => !has(app, 'edit-memorized-save'), 'the sheet to go');
    await app.until(() => !new ActivityDayView(app).memorizedBlockShown(), 'the entry to leave the day');
    await app.untilSynced();
    // As [ACT-7]'s Delete of the same entry: yesterday's ayahs stay.
    expect(await item(app, TODAY)).toBeNull();
    expect(await item(app, YESTERDAY)).toMatchObject({ pages: [562, 563], verses: alMulk(1, 15) });
    expect(await page(app, 562)).toMatchObject({ status: 'memorized' });
    expect(await page(app, 563)).toMatchObject({ status: 'learning', verses: alMulk(13, 15) });
    await app.close();
  });

  it('[MEM-15] an entry of two parts: editing one leaves the other; nothing changed writes nothing', async () => {
    const { app } = await tester();
    await dayWith(app, YESTERDAY, 1, 12);
    await addAyahs(app, 112001, 112004);
    await app.untilSynced();
    const before = await item(app, YESTERDAY);
    await editSheet(app, YESTERDAY);
    await save(app);
    await app.untilSynced();
    expect(await item(app, YESTERDAY)).toEqual(before);
    expect(has(app, 'undo-toast-action')).toBe(false);
    await editSheet(app, YESTERDAY);
    await change(app, 562);
    await takeNextPage(app);
    await picked(app);
    await save(app);
    await app.untilSynced();
    expect(await item(app, YESTERDAY)).toMatchObject({ pages: [562, 563, 604], verses: [...alMulk(1, 26), 112001, 112002, 112003, 112004] });
    expect(await page(app, 604)).toMatchObject({ status: 'learning', verses: [112001, 112002, 112003, 112004] });
    await app.close();
  });
});
