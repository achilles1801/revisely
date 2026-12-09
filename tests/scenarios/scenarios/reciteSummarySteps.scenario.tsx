// A take's summary on one page (BEHAVIOUR.md, RECITE-44; Settings › Testing › Summary on one page): its words peeked and
// its marks taken off with Not a mistake are steps with its findings, never rows of their own (Majd's bar: "i shouldn't
// open it and feel like there's 100 different compartments"). The real Activity and reader, on an account whose take is on
// the server, in Revisely Dev.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { OpenApp, Phone } from '../harness/phone';
import { readerStack } from '../harness/screens';
import type { Mark } from '../../../src/lib/reciteLive/contract';
import type { MemoryRecord, TakeRecord } from '../../../src/lib/reciteMemory/record';

jest.mock('../../../src/lib/variant', () => ({ ...jest.requireActual('../../../src/lib/variant'), isDevVariant: () => true }));
jest.mock('../../../src/lib/recite/micSource', () => ({ ...jest.requireActual('../../../src/lib/recite/micSource'), isMicStreamAvailable: () => true }));
// The checker sleeps on Cloud Run; nothing here reaches it (Put back's label included).
jest.mock('../../../src/lib/reciteCheck/service', () => ({ ...jest.requireActual('../../../src/lib/reciteCheck/service'), warmUpReciteCheck: jest.fn(), sendLabel: jest.fn() }));

const W = 31453; // ٱلْمُتَصَدِّقِينَ, Yusuf 88, on page 246
const lookalike: Mark = { id: `${W}:word:lookalike`, w: W, ayah: [12, 88], kind: 'word', detail: 'lookalike', heard: 'ٱلْمُحْسِنِينَ', heardExact: true, t: [41.2, 42], sure: 'clear' };
// Called Not a mistake during the take: kept apart, so it can still be put back.
const slip: Mark = { id: '31443:harakat:', w: 31443, ayah: [12, 88], kind: 'harakat', heard: 'بِبِضَـٰعَةٌ', heardExact: true, slip: { expected: 'ٍ', heard: 'ٌ' }, sure: 'clear' };
const PEEKED = 31420;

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

it('[RECITE-44] [RMEM-8] on one page, a peek and a mark taken off are steps with the findings: the first finding at the start, the mark put back from its own step stays on show as a finding', async () => {
  setZone(ZONES.chicago);
  setNow('2026-12-10 20:05');
  const phone = new Phone('phone');
  let app = await newAccount(phone, { memorized: pagesRange(240, 250), user: { dailyPageCapacity: 5 } });
  await markPreviewTester(app.uid);
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  const { remember } = app.mods.require('src/lib/reciteMemory/store');
  const today = '2026-12-10';
  const take: TakeRecord = {
    id: 'take1', kind: 'take', take: null, createdAt: Date.now(), rev: Date.now(), day: today, level: 'words', hidden: false,
    from: 31413, to: 31458, secs: 100, mistakes: 1, tajweed: 0, unclear: 0, accuracy: 1 - 1 / 124, marks: [lookalike],
    passed: [], recordingId: null, removed: [slip], peeked: [PEEKED],
  };
  await app.act(() => remember(app.uid, take));
  await app.untilSynced();
  await app.close();

  app = await phone.open(readerStack);
  await app.untilLoaded();
  app.mods.require('src/lib/recite/quranWords').setQuranWordsForTests(app.mods.require('src/lib/recite/__fixtures__/quranWords').wordsData());
  app.mods.require('src/lib/reciteCheck/settings').setReciteCheckSettings(app.uid, { noticeSeen: true, summaryPage: true });

  await app.act(() => nav(app).current.navigate('ActivityDay', { date: today }));
  await tap(app, 'activity-take-head');
  await app.until(() => app.screen.queryByTestId('shown-take-open') != null, 'the take on its page');
  await tap(app, 'shown-take-open');
  await app.until(() => app.screen.queryByTestId('take-summary-strip') != null, 'the summary on one page');
  const { act } = app.mods.rtl;
  act(() => {
    app.screen.getByTestId('take-summary-strip').props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 26 } } });
  });

  // The steps, word by word: the peek, the mark taken off, the wrong word. The wrong word is on show at the start.
  expect(app.screen.getAllByTestId(/^take-summary-strip-dot/)).toHaveLength(1);
  expect(app.screen.getByTestId('take-summary-strip-peeked')).toBeTruthy();
  expect(app.screen.getByTestId('take-summary-strip-removed')).toBeTruthy();
  expect(text(app, 'take-summary-step')).toBe('3 of 3');
  expect(app.screen.getAllByTestId('take-summary-finding-word')).toHaveLength(1);
  // No rows of their own.
  expect(app.screen.queryByTestId('take-summary-removed-toggle')).toBeNull();
  expect(app.screen.queryByTestId('take-summary-peeked-row')).toBeNull();

  // The mark taken off, as a step: put back from there, it is the take's again, counted, and still on show.
  await tap(app, 'take-summary-step-previous');
  expect(text(app, 'take-summary-step')).toBe('2 of 3');
  expect(text(app, 'take-summary-removed-note')).toBe('Marked not a mistake');
  await tap(app, 'take-summary-put-back');
  const { memoryRecords } = app.mods.require('src/lib/reciteMemory/store');
  const kept = () => (memoryRecords(app.uid) as MemoryRecord[]).find((r) => r.id === 'take1') as TakeRecord | undefined;
  await app.until(() => kept()?.marks.length === 2, 'the mark put back on the take');
  expect(kept()).toMatchObject({ mistakes: 2 });
  await app.until(() => app.screen.queryByTestId('take-summary-finding-harakat') != null, 'the haraka as a finding');
  expect(text(app, 'take-summary-step')).toBe('2 of 3');
  expect(app.screen.getAllByTestId(/^take-summary-strip-dot/)).toHaveLength(2);
  expect(app.screen.queryByTestId('take-summary-strip-removed')).toBeNull();

  // The peek, as a step: its words, a tap away on the page.
  await tap(app, 'take-summary-step-previous');
  expect(text(app, 'take-summary-step')).toBe('1 of 3');
  expect(app.screen.getByTestId('take-summary-peeked-row')).toBeTruthy();
  await app.untilSynced();

  await tap(app, 'take-summary-done');
  await app.until(() => app.screen.queryByTestId('take-summary') == null, 'the summary to close');
  await app.close();
});
