// The Activity day's + ("Add to <day>") and the sheet each of its rows opens, driven as a finger
// drives them: the real AddToDaySheet and its Revised, Memorized and Note sheets.

import type { OpenApp } from './phone';

export type AddRow = 'revised' | 'memorized' | 'note';

export class AddToDay {
  constructor(private readonly app: OpenApp) {}

  private get rtl() {
    return this.app.mods.rtl;
  }

  async press(testID: string): Promise<void> {
    await this.app.until(() => this.app.screen.queryByTestId(testID) != null, testID);
    await this.app.act(async () => {
      this.rtl.fireEvent.press(this.app.screen.getByTestId(testID));
    });
  }

  /** The day's +: the menu opens. */
  async open(): Promise<void> {
    await this.press('day-add');
    await this.app.until(() => this.app.screen.queryByTestId('activity-add-menu') != null, 'the add menu');
  }

  /** A row of the menu: its sheet opens once the menu has gone. */
  async choose(row: AddRow): Promise<void> {
    await this.press(`sheet-action-${row}`);
    await this.app.until(() => this.app.screen.queryByTestId(`add-${row}-sheet`) != null, `the ${row} sheet`);
    // Revised elsewhere offers nothing until the day's own log is read (ACT-5).
    if (row === 'revised') await this.app.until(() => this.app.screen.queryByTestId('add-revised-body') != null, 'what it offers');
  }

  async type(testID: string, text: string): Promise<void> {
    await this.app.act(async () => {
      this.rtl.fireEvent.changeText(this.app.screen.getByTestId(testID), text);
    });
  }

  /** The sheet's Add; waits for the sheet to go. */
  async add(row: AddRow): Promise<void> {
    await this.press(`add-${row}-add`);
    await this.app.until(() => this.app.screen.queryByTestId(`add-${row}-sheet`) == null, `the ${row} sheet to close`);
  }

  /** The pages Revised elsewhere offers (each a ticked row), in order. */
  offered(): number[] {
    return this.app.screen
      .queryAllByTestId(/^add-revised-page-\d+$/)
      .map((el) => Number(String(el.props.testID).replace('add-revised-page-', '')));
  }

  /** + → Revised elsewhere → untick every offered page not in `keep` (all kept when omitted) → Add. */
  async revisedElsewhere(keep?: number[]): Promise<void> {
    await this.open();
    await this.choose('revised');
    // The day's items load as the sheet opens (useDayItems): pages already revised leave the list.
    await this.app.idle(400);
    if (keep) {
      for (const p of this.offered()) if (!keep.includes(p)) await this.press(`add-revised-page-${p}`);
    }
    await this.add('revised');
  }

  /** + → Memorized → pages `from` to `to` → Add. */
  async memorized(from: number, to: number): Promise<void> {
    await this.open();
    await this.choose('memorized');
    // The sheet opens on Ayahs (MEM-1); pages are its Whole pages tab, From and To on a wheel.
    await this.press('add-memorized-tab-pages');
    await this.pickPage('from', from);
    await this.pickPage('to', to);
    await this.add('memorized');
  }

  /** + → Memorized → Ayahs, From `from` to `to` (sura × 1000 + ayah) → Add. */
  async memorizedAyahs(from: number, to: number): Promise<void> {
    await this.open();
    await this.choose('memorized');
    await this.pickAyah('from', from);
    await this.pickAyah('to', to);
    await this.add('memorized');
  }

  /** The Memorized sheet's Ayahs: `which` row's wheels (opened if they aren't), then the surah and the ayah. */
  async pickAyah(which: 'from' | 'to', key: number): Promise<void> {
    const id = `add-memorized-${which}-ayah`;
    if (this.app.screen.queryByTestId(`${id}-picker`) == null) await this.press(id);
    await this.press(`${id}-picker-surah-${Math.floor(key / 1000)}`);
    await this.press(`${id}-picker-ayah-${key % 1000}`);
  }

  /** The Memorized sheet's Whole pages: `which` row's wheel (opened if it isn't), then `page`'s row. */
  async pickPage(which: 'from' | 'to', page: number): Promise<void> {
    if (this.app.screen.queryByTestId(`add-memorized-${which}-picker`) == null) await this.press(`add-memorized-${which}`);
    await this.press(`add-memorized-${which}-picker-page-${page}`);
  }

  /** + → Note → `text` → Add. */
  async note(text: string): Promise<void> {
    await this.open();
    await this.choose('note');
    await this.type('add-note-text', text);
    await this.add('note');
  }
}

/** Back from the pushed screen (the day) to the one under it. */
export async function goBack(app: OpenApp): Promise<void> {
  const nav = app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
  await app.act(async () => {
    nav.current.goBack();
  });
  await app.idle(100);
}
