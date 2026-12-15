// After a take, a take is shown by its mistakes (BEHAVIOUR.md RECITE-40, Revisely Dev). The after-the-take review (Dec 9 2026):
// the day's Recited listed three takes of one An-Naml page as "98.5%" in a mistake's amber, and a long take read "97.7%" for
// 12 mistakes, while Recitation's page led with mistakes a page. The real day screen in Revisely Dev, the takes kept on the
// account as the app keeps them, against the emulators.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { OpenApp, Phone, type Booted } from '../harness/phone';
import { activityStack, readerStack } from '../harness/screens';
import type { TakeRecord } from '../../../src/lib/reciteMemory/record';

// Overview's day preview, from before the one Activity tab (1.0.5): its switch off in each cold start (harness/phone).
(globalThis as { __scenarioSwitchesOff?: string[] }).__scenarioSwitchesOff = ['activityOneTab'];

jest.mock('../../../src/lib/variant', () => ({ ...jest.requireActual('../../../src/lib/variant'), isDevVariant: () => true }));
jest.mock('../../../src/lib/recite/micSource', () => ({ ...jest.requireActual('../../../src/lib/recite/micSource'), isMicStreamAvailable: () => true }));
jest.mock('../../../src/lib/reciteCheck/service', () => ({ ...jest.requireActual('../../../src/lib/reciteCheck/service'), warmUpReciteCheck: jest.fn() }));

type Settings = typeof import('../../../src/lib/reciteCheck/settings');

function take(id: string, at: number, fields: Partial<TakeRecord> = {}): TakeRecord {
  return {
    id,
    kind: 'take',
    take: `srv-${id}`,
    createdAt: at,
    rev: at,
    day: '2026-12-09',
    level: 'words',
    hidden: true,
    from: 31413,
    to: 31458,
    secs: 100,
    mistakes: 0,
    tajweed: 0,
    unclear: 0,
    accuracy: 1,
    marks: [],
    passed: [],
    recordingId: null,
    ...fields,
  };
}

const nav = (app: OpenApp) => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
const texts = (app: OpenApp, testID: string) => app.screen.queryAllByTestId(testID).map((el) => ([el.props.children].flat() as unknown[]).join(''));

async function tap(app: OpenApp, testID: string): Promise<void> {
  const { fireEvent } = app.mods.rtl;
  await app.until(() => app.screen.queryByTestId(testID) != null, testID);
  const el = app.screen.getByTestId(testID);
  await app.act(async () => {
    fireEvent.press(el);
  });
}

function prepare(mods: Booted) {
  const { setQuranWordsForTests } = mods.require<typeof import('../../../src/lib/recite/quranWords')>('src/lib/recite/quranWords');
  setQuranWordsForTests(mods.require<{ wordsData: () => never }>('src/lib/recite/__fixtures__/quranWords').wordsData());
  // Jest keeps the score unless a test says so; the switch itself is the account's (Settings → Testing).
  mods.require<Settings>('src/lib/reciteCheck/settings').setMistakesFirstForTests(true);
}

function stack(mods: Booted) {
  prepare(mods);
  return activityStack(mods);
}

it('[RECITE-40] with Testing’s "Takes by their mistakes" on, a day’s Recited shows each take by its mistakes: "2 mistakes" in ink, "No mistakes" in the clean colour, never a percentage; off, as before', async () => {
  setZone(ZONES.chicago);
  setNow('2026-12-09 20:00');
  const phone = new Phone('phone');
  let app = await newAccount(phone, { memorized: pagesRange(240, 250), user: { dailyPageCapacity: 5 } });
  await markPreviewTester(app.uid);
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  const { remember } = app.mods.require<typeof import('../../../src/lib/reciteMemory/store')>('src/lib/reciteMemory/store');
  await app.act(() => remember(app.uid, take('take-1', Date.now() - 120_000, { mistakes: 2, accuracy: 0.985 })));
  await app.act(() => remember(app.uid, take('take-2', Date.now(), { mistakes: 0, accuracy: 1 })));
  await app.untilSynced();
  await app.close();

  setNow('2026-12-09 20:05');
  app = await phone.open(stack);
  await app.untilLoaded();
  // Off unless turned on: the percentage first.
  await app.act(async () => nav(app).current.navigate('Activity'));
  await tap(app, 'preview-row-recited');
  await app.until(() => nav(app).current.getCurrentRoute()?.name === 'ActivityDay', 'the day');
  await app.until(() => texts(app, 'activity-take-score').join() === '100%,98.5%', 'the percentages');
  // Settings → Testing → "Takes by their mistakes" on.
  await app.act(async () => app.mods.require<Settings>('src/lib/reciteCheck/settings').setReciteCheckSettings(app.uid, { mistakesFirst: true }));
  await app.until(() => texts(app, 'activity-take-score').join() === 'No mistakes,2 mistakes', 'the takes by their mistakes');

  // Newest first: the clean take, then the one with two mistakes. No percentage anywhere in the block.
  expect(texts(app, 'activity-take-score')).toEqual(['No mistakes', '2 mistakes']);
  for (const line of texts(app, 'activity-take-line')) expect(line).not.toMatch(/mistake|%/);
  const { StyleSheet } = app.mods.require<typeof import('react-native')>('react-native');
  const { paletteV2 } = app.mods.require<typeof import('../../../src/theme/v2')>('src/theme/v2');
  const colours = app.screen.queryAllByTestId('activity-take-score').map((el) => (StyleSheet.flatten(el.props.style) as { color: string }).color);
  const palette = [paletteV2(false, 'indigo'), paletteV2(true, 'indigo')];
  for (const c of colours) {
    expect(palette.flatMap((p) => [p.warn, p.onRedSubtle])).not.toContain(c);
  }
  expect(palette.map((p) => p.good)).toContain(colours[0]);
  expect(palette.map((p) => p.text)).toContain(colours[1]);

  // Settings → Testing → "Takes by their mistakes" off: the percentage, as before.
  await app.act(async () => app.mods.require<Settings>('src/lib/reciteCheck/settings').setReciteCheckSettings(app.uid, { mistakesFirst: false }));
  await app.until(() => texts(app, 'activity-take-score').join() === '100%,98.5%', 'the percentages back');
  expect(texts(app, 'activity-take-line')[1]).toMatch(/2 mistakes/);
  await app.close();
});

it('[RECITE-40] [RMEM-9] with it on, a passage’s progress page follows it: the latest take’s mistakes, a chart of each take’s mistakes up from 0 (two equal takes level, never a zoomed percentage), each take’s mistakes in its list', async () => {
  setZone(ZONES.chicago);
  setNow('2026-12-09 20:00');
  const phone = new Phone('phone');
  let app = await newAccount(phone, { memorized: pagesRange(240, 250), user: { dailyPageCapacity: 5 } });
  await markPreviewTester(app.uid);
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  const { remember } = app.mods.require<typeof import('../../../src/lib/reciteMemory/store')>('src/lib/reciteMemory/store');
  // Two takes of page 246 with one mistake each, two days apart: 99.2% twice, once drawn on a 96–100% axis.
  await app.act(() => remember(app.uid, take('take-1', Date.now() - 2 * 86_400_000, { day: '2026-12-07', mistakes: 1, accuracy: 0.992 })));
  await app.act(() => remember(app.uid, take('take-2', Date.now(), { mistakes: 1, accuracy: 0.992 })));
  await app.untilSynced();
  await app.close();

  setNow('2026-12-09 20:05');
  app = await phone.open((mods) => {
    prepare(mods);
    return readerStack(mods);
  });
  await app.untilLoaded();
  await app.act(async () => app.mods.require<Settings>('src/lib/reciteCheck/settings').setReciteCheckSettings(app.uid, { mistakesFirst: true }));
  await app.act(async () => nav(app).current.navigate('ActivityDay', { date: '2026-12-09' }));
  await tap(app, 'activity-take-head');
  await tap(app, 'shown-take-open');
  await app.until(() => app.screen.queryByTestId('take-summary') != null, 'the take’s summary');
  await tap(app, 'take-summary-progress');
  await app.until(() => app.screen.queryByTestId('progress-latest') != null, 'its progress');

  expect(texts(app, 'progress-latest')).toEqual(['1 mistake']);
  expect(texts(app, 'progress-line')[0]).toMatch(/^The same as/);
  const hidden = { includeHiddenElements: true };
  const labels = app.screen.getAllByTestId('progress-grid-label', hidden).map((el) => String((el.props.children as { props: { children: unknown } }).props.children));
  expect(labels).toEqual(['2', '1', '0']);
  const ys = app.screen.getAllByTestId('progress-dot', hidden).map((el) => el.props.cy as number);
  expect(ys[0]).toBe(ys[1]);
  expect(texts(app, 'progress-take-figure')).toEqual(['1 mistake', '1 mistake']);
  for (const line of texts(app, 'progress-take-line')) expect(line).not.toMatch(/mistake|%/);
  await app.close();
});
