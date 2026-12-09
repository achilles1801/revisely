// The day's card adds the day's memorizing on every day, marked or not (BEHAVIOUR.md ACT-64, MEM-19; Revisely Dev; Majd, Dec 5 2026:
// "just add up all the time spent from today's journal and it'd be mindful of duplicates"). His Dec 8 card said 28 min, the revision's,
// beside a journal of Revised 28 and Memorized 24: a day with something marked left its memorizing out. The real Activity screen
// against the emulators.

import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setNow, setZone, ZONES } from '../harness/clock';
import { activityStack, flatText } from '../harness/screens';
import { Phone, type Booted, type OpenApp } from '../harness/phone';
import { setServerDoc } from '../harness/serverDocs';
import { ayahsOnPage } from '../../../src/lib/ayahKeys';

jest.mock('../../../src/lib/release/memorizing', () => ({ ...jest.requireActual('../../../src/lib/release/memorizing'), memorizingEnabled: () => true }));
jest.mock('../../../src/lib/release/memorizedInSettings', () => ({ ...jest.requireActual('../../../src/lib/release/memorizedInSettings'), memorizedInSettingsEnabled: () => true }));

const DAY = '2026-11-27';
const shows = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID) != null;
const text = (app: OpenApp, testID: string) => {
  const el = app.screen.queryByTestId(testID);
  return el ? flatText(el).replace(/ /g, ' ') : null;
};

function devActivity(mods: Booted) {
  mods.require<{ default: { expoConfig: { extra: Record<string, unknown> } } }>('expo-constants').default.expoConfig.extra.variant = 'dev';
  mods.require<{ setActivityOneTabForTests: (on: boolean) => void }>('src/lib/release/activityOneTab').setActivityOneTabForTests(true);
  return activityStack(mods);
}

/** A tester with juz 30 memorized; on DAY, a 12-minute revision and the memorizing given. */
async function account(memorizing: (uid: string) => Promise<void>): Promise<Phone> {
  setZone(ZONES.chicago);
  setNow(`2026-11-02 12:00`);
  const phone = new Phone();
  const first = await newAccount(phone, { memorized: pagesRange(582, 604), user: { dailyPageCapacity: 5 } });
  const uid = first.uid;
  await first.close();
  await markPreviewTester(uid);
  const pages = [582, 583, 584, 585, 586];
  await setServerDoc(`users/${uid}/revisions/${DAY}`, {
    id: DAY, uid, day: DAY, countsFor: DAY, occurredAt: Date.parse(`${DAY}T18:00:00Z`), source: 'session', pages, skipped: [], assigned: pages, minutes: 12, recordings: [],
  });
  await memorizing(uid);
  phone.storage.set('@revisely_ramadan_theme:v1', 'off');
  setNow(`${DAY} 19:00`);
  return phone;
}
const session = (uid: string, id: string, at: string, heldSecs: number, ayahs: number[] = []) =>
  setServerDoc(`users/${uid}/memorizing/${id}`, {
    v: 1, day: DAY, startedAt: Date.parse(at), endedAt: Date.parse(at) + heldSecs * 1000, timedSecs: 0, heldSecs, pages: [581], ayahs, recordings: [], takes: [], listened: null, pageSecs: { 581: heldSecs },
  });

async function card(phone: Phone): Promise<OpenApp> {
  const app = await phone.open(devActivity);
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  const nav = app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
  await app.act(async () => {
    nav.current.navigate('Activity');
  });
  await app.until(() => shows(app, 'preview-ring-figure'), 'today’s card');
  return app;
}

it('[ACT-64] [MEM-19] a day with something marked: the card adds its memorizing, worked on and marked, once: 12 + 15 + 5 = 32', async () => {
  const phone = await account(async (uid) => {
    // Worked on first, then marked, on the same page; the entry has no minutes of its own.
    await session(uid, 'w1', `${DAY}T15:00:00Z`, 300);
    await session(uid, 'm1', `${DAY}T15:10:00Z`, 900, ayahsOnPage(581));
    await setServerDoc(`users/${uid}/memorizations/${DAY}`, { id: DAY, uid, day: DAY, occurredAt: Date.parse(`${DAY}T15:25:00Z`), source: 'manual', pages: [581], minutes: null, recordings: [], verses: ayahsOnPage(581) });
  });
  const app = await card(phone);
  await app.until(() => text(app, 'preview-time-text') === '32 min', 'the day’s time with its memorizing');
  await app.close();
});

it('[ACT-64] a timer’s minutes a mark brought to the entry count once: 12 + 20 = 32, not 52', async () => {
  const phone = await account(async (uid) => {
    await setServerDoc(`users/${uid}/memorizing/t1`, {
      v: 1, day: DAY, startedAt: Date.parse(`${DAY}T15:00:00Z`), endedAt: Date.parse(`${DAY}T15:21:00Z`), timedSecs: 1200, heldSecs: 1260, pages: [581], ayahs: ayahsOnPage(581), recordings: [], takes: [], listened: null,
    });
    await setServerDoc(`users/${uid}/memorizations/${DAY}`, { id: DAY, uid, day: DAY, occurredAt: Date.parse(`${DAY}T15:21:00Z`), source: 'manual', pages: [581], minutes: 20, recordings: [], verses: ayahsOnPage(581) });
  });
  const app = await card(phone);
  await app.until(() => text(app, 'preview-time-text') === '32 min', 'the timer’s 20 once');
  await app.close();
});
