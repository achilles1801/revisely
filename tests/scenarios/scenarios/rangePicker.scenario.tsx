// The Surah / Juz picker of Activity's Memorized sheet (ACT-5, MEM-8): Surah or Juz opens a wheel; "Use these pages"
// shows that surah's or juz's pages in a row, with its name and how many (1.0.5; before, it filled From and To with its
// first and last page). On Nov 7 2026 the wheel never showed: it is `flex: 1` (made to share a row with another wheel), and
// in the picker's column that collapsed it to nothing, so "Use these pages" filled Al-Fatihah.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { ActivityDayView, Home, homeStack } from '../harness/screens';
import { OpenApp, Phone } from '../harness/phone';
import { parentFlexDirection } from '../../../jest/scrollable';
import { plainText } from '../../../src/lib/passages';

const TODAY = '2026-11-03';

async function openDay(): Promise<OpenApp> {
  setZone(ZONES.london);
  setNow('2026-11-02 20:00');
  const phone = new Phone();
  const first = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const uid = first.uid;
  await first.untilSynced();
  await first.close();
  // An App Store account, not a tester: this is everyone's since the November 2026 release.
  setNow(`${TODAY} 21:00`);
  const app = await phone.open(homeStack);
  await new Home(app).ready();
  await new ActivityDayView(app).open(TODAY);
  return app;
}

async function press(app: OpenApp, testID: string): Promise<void> {
  await app.until(() => app.screen.queryByTestId(testID) != null, testID);
  await app.act(async () => {
    app.mods.rtl.fireEvent.press(app.screen.getByTestId(testID));
  });
}

/** The + menu's row, and the sheet it opens once the menu has gone. */
async function openSheet(app: OpenApp, row: 'memorized'): Promise<void> {
  await press(app, 'day-add');
  await press(app, `sheet-action-${row}`);
  await app.until(() => app.screen.queryByTestId(`add-${row}-sheet`) != null, `the ${row} sheet`);
}

/** What the sheet shows after "Use these pages": the pages in its row, the choice's name and how much. */
function chosen(app: OpenApp): { pages: number[]; name: string; sub: string } {
  const pages = app.screen.queryAllByTestId(/^add-memorized-preview-\d+$/).map((el) => Number(String(el.props.testID).split('-').pop()));
  const text = (id: string) => plainText(([app.screen.queryByTestId(id)?.props.children].flat() as unknown[]).join(''));
  return { pages, name: text('add-memorized-name'), sub: text('add-memorized-sub') };
}

/** The wheel shows: it shares a row, where `flex: 1` gives it the width and its own height. */
function expectWheelShown(app: OpenApp): void {
  expect(parentFlexDirection(app.screen.getByTestId('range-wheel') as never)).toBe('row');
}

describe('the Memorized sheet’s Surah / Juz picker (ACT-5)', () => {
  it('[ACT-5] [MEM-8] Memorized → Surah shows the wheel; Al-Mulk shows its pages, 562 to 564', async () => {
    const app = await openDay();
    await openSheet(app, 'memorized');
    await press(app, 'add-memorized-tab-surah');
    await app.until(() => app.screen.queryByTestId('range-wheel') != null, 'the surah wheel');
    expectWheelShown(app);
    await press(app, 'range-wheel-surah-67');
    await press(app, 'range-use');
    await app.until(() => chosen(app).name === 'Al-Mulk', `Al-Mulk chosen (the sheet says "${chosen(app).name}")`);
    expect(chosen(app)).toEqual({ pages: [562, 563, 564], name: 'Al-Mulk', sub: '3 pages' });
    await app.close();
  });

  it('[ACT-5] [MEM-8] the Juz tab’s wheel shows too; Juz 2 is its 20 pages from 22', async () => {
    const app = await openDay();
    await openSheet(app, 'memorized');
    await press(app, 'add-memorized-tab-juz');
    await app.until(() => app.screen.queryByTestId('range-wheel-juz-2') != null, 'the juz wheel');
    expectWheelShown(app);
    await press(app, 'range-wheel-juz-2');
    await press(app, 'range-use');
    await app.until(() => chosen(app).sub === '20 pages', `Juz 2 chosen (the sheet says "${chosen(app).name}", "${chosen(app).sub}")`);
    // The row draws its first pages; it starts at the juz's first.
    expect(chosen(app).pages[0]).toBe(22);
    expect(chosen(app).name).toMatch(/Juz 2/);
    await app.close();
  });
});
