// All activity names a day's notes as the day does (ACT-34, Revisely Dev; Majd's pick of the redesign audit's board 7, Nov 29
// 2026). The day's page stopped saying "Daily log" on Nov 24 (#964): a note is "Note · 9:40 PM", and what was revised away from
// the app has a pencil. The list still said "Daily log", "9:40 pm" and a pencil for all of them.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { OpenApp, Phone, type Booted } from '../harness/phone';
import { readerStack, flatText } from '../harness/screens';
import { setServerDoc } from '../harness/serverDocs';

const DAY = '2026-11-03';
const at = (clock: string) => Date.parse(`${DAY}T${clock}:00-06:00`);

const ENTRIES = [
  { id: 'n-hand', at: at('06:10'), kind: 'revision', text: 'Ya-Sin, p. 440–445', minutes: 12 },
  { id: 'n-mem', at: at('08:30'), kind: 'memorization', text: 'Al-Mulk 1–5', minutes: null },
  { id: 'n-note', at: at('21:40'), kind: 'note', text: 'The turn at the end keeps slipping.', minutes: null },
];

/** The day's notes as the app keeps them: one document each, under their day. */
async function notes(uid: string): Promise<void> {
  for (const e of ENTRIES)
    await setServerDoc(`users/${uid}/journal/${DAY}/entries/${e.id}`, { ...e, uid, day: DAY, tag: null });
}

/** Activity with the journal's new look on (Revisely Dev's) or off (the store app's). */
const stack = (design: boolean) => (mods: Booted) => {
  mods.require<{ setJournalDesignReleasedForTests: (on: boolean) => void }>('src/lib/release/journalDesign').setJournalDesignReleasedForTests(design);
  return readerStack(mods);
};

const row = (app: OpenApp, id: string) => app.screen.queryByTestId(`item-log-${DAY}-${id}`);
const said = (app: OpenApp, id: string) => {
  const el = row(app, id);
  return el ? flatText(el).replace(/[\u00a0\u202f]/g, ' ') : null;
};

async function open(phone: Phone, design: boolean): Promise<OpenApp> {
  const app = await phone.open(stack(design));
  await app.untilLoaded();
  const nav = app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
  await app.act(async () => nav.current.navigate('ActivityAll'));
  await app.until(() => nav.current.getCurrentRoute()?.name === 'ActivityAll', 'All activity');
  await app.until(() => row(app, 'n-note') != null, 'the day’s notes in All activity');
  return app;
}

async function search(app: OpenApp, words: string): Promise<void> {
  const { fireEvent } = app.mods.rtl;
  await app.act(async () => {
    fireEvent.changeText(app.screen.getByTestId('activity-search'), words);
  });
}

it('[ACT-34] All activity says Note, Revised elsewhere and Memorized, with the day’s icons and times, and its filter says Notes', async () => {
  setZone(ZONES.chicago);
  setNow('2026-11-03 22:00');
  const phone = new Phone('phone');
  let app = await newAccount(phone, { memorized: pagesRange(582, 604), user: { dailyPageCapacity: 5 } });
  await notes(app.uid);
  await app.close();

  app = await open(phone, true);
  // A note: the day's name, mark and time. (Its row: the mark, the name, when, then the line.)
  expect(said(app, 'n-note')).toMatch(/^\[document-text-outline\] Note Today 9:40 PM · The turn at the end keeps slipping\.$/);
  // What was done away from the app: the day's pencil, and the person's own words alone.
  expect(said(app, 'n-hand')).toMatch(/^\[create-outline\] Revised elsewhere Today 6:10 AM · Ya-Sin, p\. 440–445 · 12 ?m(in)?$/);
  expect(said(app, 'n-mem')).toMatch(/^\[create-outline\] Memorized Today 8:30 AM · Al-Mulk 1–5$/);
  expect(app.screen.queryByText('Daily log')).toBeNull();
  expect(flatText(app.screen.getByTestId('filter-log'))).toContain('Notes');
  // VoiceOver hears the same.
  expect((row(app, 'n-note')!.props.accessibilityLabel as string).replace(/[\u00a0\u202f]/g, ' ')).toBe('Note, Today. 9:40 PM · The turn at the end keeps slipping.');

  // The search reads the notes' words as before, and their names; "daily log" names nothing here any more.
  for (const [words, id] of [['slipping', 'n-note'], ['note', 'n-note'], ['elsewhere', 'n-hand'], ['440', 'n-hand'], ['mulk', 'n-mem']]) {
    await search(app, words);
    await app.until(() => row(app, id) != null, `${id} found by "${words}"`);
  }
  await search(app, 'daily log');
  await app.until(() => app.screen.queryByTestId('all-empty') != null, 'nothing under “daily log”');
  await search(app, '');

  // The filter lists all three.
  const { fireEvent } = app.mods.rtl;
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('filter-log'));
  });
  for (const id of ['n-note', 'n-hand', 'n-mem']) expect(row(app, id)).not.toBeNull();
  await app.close();

  // The store app's list is as it was.
  app = await open(phone, false);
  expect(said(app, 'n-note')).toMatch(/^\[create-outline\] Daily log Today 9:40 pm · The turn/);
  expect(said(app, 'n-hand')).toMatch(/Daily log Today 6:10 am · Revised Ya-Sin, p\. 440–445/);
  expect(flatText(app.screen.getByTestId('filter-log'))).toContain('Daily log');
  await app.close();
});
