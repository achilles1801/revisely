// A page two surahs share counts for each only by its own memorized ayahs (BEHAVIOUR.md MEM-24). Majd, Dec 7 2026, on Coverage: "i
// haven't even memorized hud yet and it's saying i revised hud. it's because hud ends on the same page that yusuf starts ... revisely needs
// to be smarter than this". His account: Yusuf begun by the ayah on page 235, where Hud ends, and none of Hud. The real Activity screens in
// Revisely Dev, against the emulators.

import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setNow, setZone, ZONES } from '../harness/clock';
import { activityStack, ActivityDayView, flatText, Home, homeStack } from '../harness/screens';
import { Phone, type Booted, type OpenApp } from '../harness/phone';
import { setServerDoc, timestamp } from '../harness/serverDocs';

const TODAY = '2026-12-07';
const YESTERDAY = '2026-12-06';
/** Yusuf 1–4: all of Yusuf on page 235, the rest of the page being Hud's last ayahs. */
const YUSUF_ON_235 = [12001, 12002, 12003, 12004];

const shows = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID, { includeHiddenElements: true }) != null;
const text = (app: OpenApp, testID: string) => {
  const el = app.screen.queryByTestId(testID, { includeHiddenElements: true });
  return el ? flatText(el).replace(/ /g, ' ').replace(/‑/g, '-') : null;
};
const label = (app: OpenApp, testID: string) =>
  (app.screen.queryByTestId(testID)?.props.accessibilityLabel as string | undefined)?.replace(/ /g, ' ').replace(/‑/g, '-');
async function tap(app: OpenApp, testID: string): Promise<void> {
  await app.until(() => app.screen.queryByTestId(testID) != null, testID);
  await app.act(async () => {
    app.mods.rtl.fireEvent.press(app.screen.getByTestId(testID));
  });
  await app.idle(50);
}

function devActivity(mods: Booted) {
  mods.require<{ default: { expoConfig: { extra: Record<string, unknown> } } }>('expo-constants').default.expoConfig.extra.variant = 'dev';
  mods.require<{ setActivityOneTabForTests: (on: boolean) => void }>('src/lib/release/activityOneTab').setActivityOneTabForTests(true);
  return activityStack(mods);
}
const navOf = (app: OpenApp) => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current;

/**
 * Yusuf's pages 236–240 memorized whole, and on page 235 its first four ayahs alone (by the ayah, MEM-13): none of Hud. Page 235 was
 * revised yesterday; the rest not yet.
 */
async function yusufBegun(): Promise<Phone> {
  setZone(ZONES.chicago);
  setNow('2026-11-30 12:00');
  const phone = new Phone();
  const first = await newAccount(phone, { memorized: pagesRange(236, 240), user: { dailyPageCapacity: 5 } });
  const { uid } = first;
  await first.close();
  await markPreviewTester(uid);
  await setServerDoc(`users/${uid}/pages/235`, { pageNumber: 235, status: 'learning', verses: YUSUF_ON_235 });
  const at = `${YESTERDAY}T18:00:00.000Z`;
  await setServerDoc(`users/${uid}/revisions/manual-${YESTERDAY}-235`, {
    id: `manual-${YESTERDAY}-235`, uid, day: YESTERDAY, countsFor: YESTERDAY, occurredAt: Date.parse(at), source: 'manual', pages: [235], skipped: [], assigned: [], minutes: null, recordings: [],
  });
  await setServerDoc(`users/${uid}/pages/235`, { lastRevisedAt: timestamp(at) });
  setNow(`${TODAY} 09:00`);
  return phone;
}

it('[MEM-24] Coverage: Yusuf begun on the page where Hud ends is Yusuf’s; Hud has no chip, no page and no "revised"', async () => {
  const phone = await yusufBegun();
  const app = await phone.open(devActivity);
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  await app.until(() => app.app.pages.find((p) => p.pageNumber === 235)?.status === 'in_progress', 'page 235 partly memorized');
  await app.act(async () => navOf(app).navigate('Activity'));
  await app.until(() => shows(app, 'insights-row-coverage'), 'Coverage’s row');
  await tap(app, 'insights-row-coverage');
  await app.until(() => shows(app, 'shelf-words'), 'the shelf');

  await tap(app, 'shelf-book-12');
  await app.until(() => /^Juz 12/.test(label(app, 'shelf-words') ?? ''), 'Juz 12 picked');
  // Its surahs: Yusuf alone. Hud ends on page 235 too, but nothing of Hud is memorized there.
  expect(shows(app, 'shelf-surah-12')).toBe(true);
  expect(shows(app, 'shelf-surah-11')).toBe(false);
  expect(label(app, 'shelf-words')).not.toMatch(/Hud/);

  // Yusuf has all six of its pages they have, page 235 among them; the page revised yesterday is Yusuf's.
  await tap(app, 'shelf-surah-12');
  await app.until(() => /^Yusuf/.test(label(app, 'shelf-words') ?? ''), 'Yusuf picked');
  expect(label(app, 'shelf-words')).toMatch(/You have 6 of its 14 pages\./);
  expect(label(app, 'shelf-surah-12')).not.toMatch(/Hud/);
  await app.close();
});

it('[MEM-24] Activity’s day: the page revised yesterday is named Yusuf, not "Hud to Yusuf"', async () => {
  const phone = await yusufBegun();
  const app = await phone.open(homeStack);
  await new Home(app).ready();
  await app.until(() => app.app.pages.find((p) => p.pageNumber === 235)?.status === 'in_progress', 'page 235 partly memorized');
  await new ActivityDayView(app).open(YESTERDAY);
  await app.until(() => shows(app, 'activity-block-revised-subline'), 'yesterday’s Revised block', 15_000);
  const said = text(app, 'activity-block-revised-subline') ?? '';
  expect(said).toMatch(/Yusuf/);
  expect(said).not.toMatch(/Hud/);
  await app.close();
});
