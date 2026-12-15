// The Activity day's + ("Add to <day>") and the sheet each of its rows opens, driven as a finger
// drives them: the real AddToDaySheet and its Revised, Memorized and Note sheets.

import type { OpenApp } from './phone';

export type AddRow = 'revised' | 'memorized' | 'note';
/** A part of a juz in Revised elsewhere's picker (ACT-33): all of it, a half, or one of its four parts (an index among those shown). */
export type ElsewherePart = 'whole' | 'first' | 'second' | number;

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

  /**
   * The pages the old Revised elsewhere list offered (each a ticked row), in order. 1.0.5's sheet is ACT-33's picker, which
   * offers no list: this is empty there.
   */
  offered(): number[] {
    return this.app.screen
      .queryAllByTestId(/^add-revised-page-\d+$/)
      .map((el) => Number(String(el.props.testID).replace('add-revised-page-', '')));
  }

  /**
   * In Revised elsewhere's picker (ACT-33, 1.0.5): a juz, or part of it. A tap on the juz chooses every page of it that can be
   * logged; a hold opens it, for its first or second half or one of its four parts (`part` an index among those it shows, the
   * parts with a page that can still be logged). It chooses only memorized pages not yet revised for the day, and never two
   * pages the picker has no part for: a test that needs exact pages takes the part that holds them. Returns what the foot says
   * is chosen.
   */
  async pickElsewhere(juz: number, part: ElsewherePart = 'whole'): Promise<string> {
    await this.app.until(() => this.app.screen.queryByTestId(`juz-cell-${juz}`) != null, `Juz ${juz} in the grid`);
    if (part === 'whole') {
      await this.press(`juz-cell-${juz}`);
    } else {
      await this.app.act(async () => {
        this.rtl.fireEvent(this.app.screen.getByTestId(`juz-cell-${juz}`), 'longPress');
      });
      await this.app.until(() => this.app.screen.queryByTestId('elsewhere-juz') != null, `Juz ${juz} opened`);
      await this.press(typeof part === 'number' ? `elsewhere-part-${part}` : `elsewhere-half-${part}`);
      await this.press('elsewhere-juz-done');
      await this.app.until(() => this.app.screen.queryByTestId('elsewhere-juz') == null, 'back to the thirty juz');
    }
    return this.summary();
  }

  /** What Revised elsewhere's foot says is chosen ("Juz 1, 1st to 5th page"). */
  summary(): string {
    const el = this.app.screen.queryByTestId('elsewhere-summary');
    return el ? ([el.props.children].flat() as unknown[]).join('') : '';
  }

  /** The line under it: what Add does to the day's figure ("6 pages · today stays 0 of 5"), or that extra pages never change it. */
  summaryDetail(): string {
    const el = this.app.screen.queryByTestId('elsewhere-summary-detail');
    return el ? ([el.props.children].flat() as unknown[]).join('').replace(/\u00a0/g, ' ') : '';
  }

  /** + → Revised elsewhere → each pick (ACT-33's picker) → Add. Returns what was chosen, as the foot said it. */
  async revisedElsewhere(...picks: { juz: number; part?: ElsewherePart }[]): Promise<string> {
    await this.open();
    await this.choose('revised');
    // The day's items load as the sheet opens (useDayRead): pages already revised can't be chosen.
    await this.app.idle(400);
    for (const p of picks) await this.pickElsewhere(p.juz, p.part);
    const chosen = this.summary();
    await this.add('revised');
    return chosen;
  }

  /** + → Memorized → whole pages `from` to `to`, chosen on the page (MEM-8) → Add. */
  async memorized(from: number, to: number): Promise<void> {
    const { ayahsOnPage } = this.app.mods.require<typeof import('../../../src/lib/ayahKeys')>('src/lib/ayahKeys');
    const last = ayahsOnPage(to);
    await this.memorizedAyahs(ayahsOnPage(from)[0], last[last.length - 1]);
  }

  /** + → Memorized → ayahs `from` to `to` (sura × 1000 + ayah), chosen on the page (MEM-8) → Add. */
  async memorizedAyahs(from: number, to: number): Promise<void> {
    await this.open();
    await this.choose('memorized');
    await this.pickAyahs(from, to);
    await this.add('memorized');
  }

  /**
   * The Memorized sheet's picker (MEM-8), as VoiceOver has it (a list of each ayah by its first words: a drawn page has no
   * size under the harness): a hold on `from` starts there, a tap on `to` is where they reached, then Done.
   */
  async pickAyahs(from: number, to: number): Promise<void> {
    const { AccessibilityInfo } = this.app.mods.require<typeof import('react-native')>('react-native');
    (AccessibilityInfo as { isScreenReaderEnabled: unknown }).isScreenReaderEnabled = async () => true;
    const { pageOfAyah } = this.app.mods.require<typeof import('../../../src/lib/ayahKeys')>('src/lib/ayahKeys');
    await this.app.until(
      () => this.app.screen.queryByTestId('add-memorized-choose') != null || this.app.screen.queryByTestId('add-memorized-change') != null,
      'the Memorized sheet’s page',
    );
    await this.press(this.app.screen.queryByTestId('add-memorized-choose') != null ? 'add-memorized-choose' : 'add-memorized-change');
    await this.app.until(() => this.app.screen.queryByTestId('memorized-picker') != null, 'the picker');
    // The picker read VoiceOver's state when it mounted, with the day: tell it VoiceOver is on now, as iOS does when it turns on
    // (its screenReaderChanged listener; React Native's jest mock keeps them in its calls).
    if (this.app.screen.queryByTestId('memorized-picker-list') == null) {
      const listeners = ((AccessibilityInfo as unknown as { addEventListener?: { mock?: { calls: [string, (on: boolean) => void][] } } }).addEventListener?.mock?.calls ?? [])
        .filter(([event]) => event === 'screenReaderChanged')
        .map(([, listener]) => listener);
      await this.app.act(async () => {
        for (const listener of listeners) listener(true);
      });
    }
    await this.app.until(() => this.app.screen.queryByTestId('memorized-picker-list') != null, 'the picker, as a list');
    await this.toPickerPage(pageOfAyah(from));
    await this.app.act(async () => {
      this.rtl.fireEvent(this.app.screen.getByTestId(`memorized-picker-ayah-${from}`), 'longPress');
    });
    if (to !== from) {
      await this.toPickerPage(pageOfAyah(to));
      await this.press(`memorized-picker-ayah-${to}`);
    }
    await this.press('memorized-picker-done');
    await this.app.until(() => this.app.screen.queryByTestId('memorized-picker-done') == null, 'the picker to go');
  }

  /** The picker's arrows, a page at a time, to `page`. */
  private async toPickerPage(page: number): Promise<void> {
    const { ayahsOnPage, pageOfAyah } = this.app.mods.require<typeof import('../../../src/lib/ayahKeys')>('src/lib/ayahKeys');
    const first = ayahsOnPage(page)[0];
    for (let i = 0; i < 604 && this.app.screen.queryByTestId(`memorized-picker-ayah-${first}`) == null; i++) {
      const row = this.app.screen.queryAllByTestId(/^memorized-picker-ayah-\d+$/)[0];
      const now = row ? pageOfAyah(Number(String(row.props.testID).split('-').pop())) : page;
      await this.press(now < page ? 'memorized-picker-next' : 'memorized-picker-prev');
    }
    await this.app.until(() => this.app.screen.queryByTestId(`memorized-picker-ayah-${first}`) != null, `the picker on page ${page}`);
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
