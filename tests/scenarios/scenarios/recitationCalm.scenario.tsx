// A calmer Recitation page (BEHAVIOUR.md ACT-44; Settings › Testing › "Calmer Recitation page", Revisely Dev): one chart in
// ink with the lit week's mistakes by kind in words, and one line of what's left to fix, in place of a legend of kinds, tiles
// and a red and green bar (the after-the-take review, Dec 9 2026). The real Activity tab and its Recitation page, the takes
// kept on the account as the app keeps them, against the emulators.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { OpenApp, Phone, type Booted } from '../harness/phone';
import { activityStack } from '../harness/screens';
import type { Mark } from '../../../src/lib/reciteLive/contract';
import type { TakeRecord } from '../../../src/lib/reciteMemory/record';

jest.mock('../../../src/lib/variant', () => ({ ...jest.requireActual('../../../src/lib/variant'), isDevVariant: () => true }));
jest.mock('../../../src/lib/recite/micSource', () => ({ ...jest.requireActual('../../../src/lib/recite/micSource'), isMicStreamAvailable: () => true }));
jest.mock('../../../src/lib/reciteCheck/service', () => ({ ...jest.requireActual('../../../src/lib/reciteCheck/service'), warmUpReciteCheck: jest.fn() }));

type Settings = typeof import('../../../src/lib/reciteCheck/settings');

const W = 31453; // Yusuf 88, page 246
const wrong: Mark = { id: `${W}:word:`, w: W, ayah: [12, 88], kind: 'word', heard: 'ٱلْمُحْسِنِينَ', heardExact: true, sure: 'clear' };
const slip: Mark = { id: '31443:harakat:', w: 31443, ayah: [12, 88], kind: 'harakat', heard: 'بِبِضَـٰعَةٌ', heardExact: true, slip: { expected: 'ٍ', heard: 'ٌ' }, sure: 'clear' };

function take(id: string, at: number, day: string, marks: Mark[]): TakeRecord {
  return {
    id, kind: 'take', take: `srv-${id}`, createdAt: at, rev: at, day, level: 'words', hidden: false, from: 31413, to: 31458, secs: 100,
    mistakes: marks.length, tajweed: 0, unclear: 0, accuracy: 1 - marks.length / 124, marks, passed: [], recordingId: null,
  };
}

const nav = (app: OpenApp) => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
const text = (app: OpenApp, testID: string) => ([app.screen.getByTestId(testID).props.children].flat() as unknown[]).join('');

function stack(mods: Booted) {
  const { setQuranWordsForTests } = mods.require<typeof import('../../../src/lib/recite/quranWords')>('src/lib/recite/quranWords');
  setQuranWordsForTests(mods.require<{ wordsData: () => never }>('src/lib/recite/__fixtures__/quranWords').wordsData());
  return activityStack(mods);
}

it('[ACT-44] with Testing’s "Calmer Recitation page" on, Recitation is one chart in ink with the week’s kinds in words, and one line of what’s left: no legend, tiles or red and green bar', async () => {
  setZone(ZONES.chicago);
  setNow('2026-12-09 20:00');
  const phone = new Phone('phone');
  let app = await newAccount(phone, { memorized: pagesRange(240, 250), user: { dailyPageCapacity: 5 } });
  await markPreviewTester(app.uid);
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  const { remember } = app.mods.require<typeof import('../../../src/lib/reciteMemory/store')>('src/lib/reciteMemory/store');
  // This week (from Monday 7 Dec): a wrong word and a harakat slip on Tuesday, the same wrong word today.
  await app.act(() => remember(app.uid, take('t1', Date.now() - 86_400_000, '2026-12-08', [wrong, slip])));
  await app.act(() => remember(app.uid, take('t2', Date.now(), '2026-12-09', [wrong])));
  await app.untilSynced();
  await app.close();

  setNow('2026-12-09 20:05');
  app = await phone.open(stack);
  await app.untilLoaded();
  // Revisely Dev's Activity: one tab, its sections as rows (ACT-35); tests have it only when they say so.
  app.mods.require<{ setActivityOneTabForTests: (on: boolean) => void }>('src/lib/release/activityOneTab').setActivityOneTabForTests(true);
  app.mods.require<{ setJournalDesignReleasedForTests: (on: boolean) => void }>('src/lib/release/journalDesign').setJournalDesignReleasedForTests(true);
  await app.act(async () => app.mods.require<Settings>('src/lib/reciteCheck/settings').setReciteCheckSettings(app.uid, { calmRecitation: true }));
  await app.act(async () => nav(app).current.navigate('Activity'));
  await app.until(() => app.screen.queryByTestId('insights-row-recitation') != null, 'Recitation’s row');
  await app.act(async () => app.mods.rtl.fireEvent.press(app.screen.getByTestId('insights-row-recitation')));
  await app.until(() => app.screen.queryByTestId('insights-recitation-pick') != null, 'Recitation’s page');

  // One chart: no legend of kinds, no hint; this week said with its kinds in words.
  expect(app.screen.queryAllByTestId(/^insights-recitation-kind-/)).toHaveLength(0);
  expect(app.screen.queryByText(/Tap a (week|month) to see it/)).toBeNull();
  expect(text(app, 'insights-recitation-pick')).toMatch(/^This week · [\d.]+ a page: 2 words, 1 haraka or letter$/);
  // What's left: one line, no tiles, no red and green bar.
  expect(text(app, 'insights-recitation-still')).toBe('0 of 2 words fixed · 2 still marked');
  for (const id of ['insights-recitation-fixed-tile', 'insights-recitation-slipping-tile', 'insights-recitation-share']) {
    expect(app.screen.queryByTestId(id)).toBeNull();
  }
  await app.close();
});
