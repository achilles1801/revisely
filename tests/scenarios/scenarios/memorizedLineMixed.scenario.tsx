// MEM-5: the day's Memorized line when a run joins a page added whole and ayahs added by the ayah (E2E flow 12, Dec 2026: Al-Mulk's
// 1st page memorized whole, then its 2nd added from the reading by the ayah, read "Al-Mulk, 2nd page · 14 ayahs" and "Memorized,
// 14 ayahs": the 1st page dropped out of the line, though the account had both). The day's item is written by the app's own
// addMemorizationPages, as the Memorized sheet and "Add to memorized" write it, against the emulators.

import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setNow, setZone, ZONES } from '../harness/clock';
import { activityStack, flatText } from '../harness/screens';
import { Phone, type Booted, type OpenApp } from '../harness/phone';

const DAY = '2026-11-27';
const ayahs = (sura: number, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, k) => sura * 1000 + from + k);
const shows = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID) != null;
const text = (app: OpenApp, testID: string) => {
  const el = app.screen.queryByTestId(testID);
  return el ? flatText(el).replace(/ /g, ' ').replace(/‑/g, '-') : null;
};
const label = (app: OpenApp, testID: string) => (app.screen.queryByTestId(testID)?.props.accessibilityLabel as string | undefined)?.replace(/ /g, ' ');
const chips = (app: OpenApp) => app.screen.queryAllByTestId(/^activity-memorized-chip-/).map((el) => (el.props.testID as string).slice('activity-memorized-chip-'.length));

type Add = { pages: number[]; verses?: number[] };

/** A tester with Juz 30 memorized; on DAY, `adds` in order through the app's own write, then the day opened in Activity. */
async function dayAfter(adds: Add[]): Promise<OpenApp> {
  setZone(ZONES.chicago);
  setNow(`${DAY} 12:00`);
  const phone = new Phone();
  const first = await newAccount(phone, { memorized: pagesRange(582, 604), user: { dailyPageCapacity: 5 } });
  const uid = first.uid;
  await first.close();
  await markPreviewTester(uid);
  const app = await phone.open((mods: Booted) => {
    mods.require<{ setMemorizedLineForTests: (on: boolean) => void }>('src/lib/release/memorizedLine').setMemorizedLineForTests(true);
    mods.require<{ default: { expoConfig: { extra: Record<string, unknown> } } }>('expo-constants').default.expoConfig.extra.variant = 'dev';
    return activityStack(mods);
  });
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  const { addMemorizationPages } = app.mods.require<typeof import('../../../src/services/firestoreService')>('src/services/firestoreService');
  for (const [i, add] of adds.entries()) {
    await app.act(async () => {
      await addMemorizationPages(DAY, add.pages, Date.parse(`${DAY}T18:0${i}:00Z`), uid, null, add.verses);
    });
  }
  const nav = app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
  await app.act(async () => {
    nav.current.navigate('ActivityDay', { date: DAY });
  });
  await app.until(() => shows(app, 'activity-memorized-chip-562'), 'the Memorized entry');
  return app;
}

it('[MEM-5] Al-Mulk’s 1st page whole, then its 2nd by the ayah: one run of both pages, never the 2nd page’s ayahs alone', async () => {
  // Every ayah of the 2nd page (13 to 26), as flow 12 adds it: both pages are whole, so the run reads by the page.
  let app = await dayAfter([{ pages: [562] }, { pages: [563], verses: ayahs(67, 13, 26) }]);
  expect(chips(app)).toEqual(['562']);
  expect(text(app, 'activity-memorized-chip-562')).toBe('Start of Al-Mulk · 2 pages');
  expect(label(app, 'activity-block-memorized-header')).toBe('Memorized, 2 pages');
  await app.close();

  // Part of the 2nd page (13 to 20): by the ayah, the 1st page's 12 counted with them.
  app = await dayAfter([{ pages: [562] }, { pages: [563], verses: ayahs(67, 13, 20) }]);
  expect(chips(app)).toEqual(['562']);
  expect(text(app, 'activity-memorized-chip-562')).toBe('Al-Mulk, first 2 pages · 20 ayahs');
  expect(label(app, 'activity-block-memorized-header')).toBe('Memorized, 20 ayahs');
  await app.close();
});

it('[MEM-5] the other way round: part of Al-Mulk’s 1st page by the ayah, then its 2nd whole, counts both', async () => {
  const app = await dayAfter([{ pages: [562], verses: ayahs(67, 5, 12) }, { pages: [563] }]);
  expect(chips(app)).toEqual(['562']);
  expect(text(app, 'activity-memorized-chip-562')).toBe('Al-Mulk, 1st to 2nd page · 22 ayahs');
  expect(label(app, 'activity-block-memorized-header')).toBe('Memorized, 22 ayahs');
  await app.close();
});
