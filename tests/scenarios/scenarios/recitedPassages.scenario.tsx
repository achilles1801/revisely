// Recited by passage (BEHAVIOUR.md, RMEM-10; Settings › Testing › Recited by passage, Revisely Dev): a day's takes of one
// stretch are one row in its Recited, its takes a tap away (the after-the-take review, Dec 9 2026: three takes of one page
// were three rows that looked alike). The real Activity and reader, on an account whose takes are on the server.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { OpenApp, Phone } from '../harness/phone';
import { readerStack } from '../harness/screens';
import type { TakeRecord } from '../../../src/lib/reciteMemory/record';

jest.mock('../../../src/lib/variant', () => ({ ...jest.requireActual('../../../src/lib/variant'), isDevVariant: () => true }));
jest.mock('../../../src/lib/recite/micSource', () => ({ ...jest.requireActual('../../../src/lib/recite/micSource'), isMicStreamAvailable: () => true }));
jest.mock('../../../src/lib/reciteCheck/service', () => ({ ...jest.requireActual('../../../src/lib/reciteCheck/service'), warmUpReciteCheck: jest.fn(), sendLabel: jest.fn() }));

const PAGE = { from: 31413, to: 31458 }; // Yusuf 87–88, page 246
const OTHER = { from: 31600, to: 31640 };

function take(id: string, at: number, day: string, where: { from: number; to: number }, mistakes: number): TakeRecord {
  return {
    id, kind: 'take', take: `k-${id}`, createdAt: at, rev: at, day, level: 'words', hidden: false, ...where, secs: 120, mistakes,
    tajweed: 0, unclear: 0, accuracy: 1 - mistakes / 124, marks: [], passed: [], recordingId: null,
  };
}

const nav = (app: OpenApp) => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
const text = (app: OpenApp, testID: string) => ([app.screen.getByTestId(testID).props.children].flat() as unknown[]).join('');

async function tap(app: OpenApp, testID: string): Promise<void> {
  const { fireEvent } = app.mods.rtl;
  await app.until(() => app.screen.queryAllByTestId(testID).length > 0, testID);
  const el = app.screen.getAllByTestId(testID)[0];
  await app.act(async () => {
    fireEvent.press(el);
  });
  await app.idle(50);
}

it('[RMEM-10] [RMEM-5] a day’s three takes of one page are one row: how many, when and their mistakes; a tap shows them, and a take still shows on its page', async () => {
  setZone(ZONES.chicago);
  setNow('2026-12-10 21:41');
  const phone = new Phone('phone');
  let app = await newAccount(phone, { memorized: pagesRange(240, 250), user: { dailyPageCapacity: 5 } });
  await markPreviewTester(app.uid);
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  const { remember } = app.mods.require('src/lib/reciteMemory/store');
  const today = '2026-12-10';
  const { takeClock } = app.mods.require('src/lib/reciteMemory/describe');
  const first = Date.now();
  await app.act(() => remember(app.uid, take('t1', first, today, PAGE, 2)));
  await app.act(() => remember(app.uid, take('t2', first + 11 * 60_000, today, PAGE, 1)));
  await app.act(() => remember(app.uid, take('o1', first + 17 * 60_000, today, OTHER, 0)));
  const last = first + 24 * 60_000;
  await app.act(() => remember(app.uid, take('t3', last, today, PAGE, 0)));
  await app.untilSynced();
  await app.close();

  app = await phone.open(readerStack);
  await app.untilLoaded();
  app.mods.require('src/lib/recite/quranWords').setQuranWordsForTests(app.mods.require('src/lib/recite/__fixtures__/quranWords').wordsData());
  app.mods.require('src/lib/reciteCheck/settings').setReciteCheckSettings(app.uid, { noticeSeen: true, recitedByPassage: true });

  await app.act(() => nav(app).current.navigate('ActivityDay', { date: today }));
  await app.until(() => app.screen.queryByTestId('activity-passage-head') != null, 'the passage’s row');
  const { within } = app.mods.rtl;
  const recited = within(app.screen.getByTestId('activity-block-recited'));
  // One row for page 246's three takes, where the newest is; the other passage's take a row of its own.
  expect(recited.getAllByTestId('activity-passage-head')).toHaveLength(1);
  expect(recited.getAllByTestId('activity-take-head')).toHaveLength(1);
  expect(text(app, 'activity-passage-count')).toBe('3');
  expect(text(app, 'activity-passage-line')).toBe(`3 takes · ${takeClock(first)}–${takeClock(last)} · 2, 1, 0 mistakes`);
  expect(text(app, 'activity-passage-score')).toBe('100%');

  // A tap: its takes under it; a take shows on its page as before.
  await tap(app, 'activity-passage-head');
  await app.until(() => recited.queryAllByTestId('activity-take-head').length === 4, 'its takes');
  // Newest first: the page's last take is the first under its row.
  const heads = recited.getAllByTestId('activity-take-head');
  await app.act(async () => {
    app.mods.rtl.fireEvent.press(heads[0]);
  });
  await app.until(() => nav(app).current.getCurrentRoute()?.name === 'QuranReader', 'the reader');
  expect(nav(app).current.getCurrentRoute()?.params).toMatchObject({ pageNumber: 246, showTake: 't3' });
  await app.close();
});
