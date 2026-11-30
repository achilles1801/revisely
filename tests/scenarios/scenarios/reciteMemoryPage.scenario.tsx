// Recite's memory on the page (BEHAVIOUR.md, RMEM-3): the real reader, on an account whose takes are on the server,
// in Revisely Dev (the live check's gate: the Dev app, a tester, the microphone stream).

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { OpenApp, Phone } from '../harness/phone';
import { readerStack } from '../harness/screens';
import { tapPoint } from '../harness/pager';
import { plain } from '../harness/words';
import type { Mark } from '../../../src/lib/reciteLive/contract';
import type { TakeRecord } from '../../../src/lib/reciteMemory/record';

jest.mock('../../../src/lib/variant', () => ({ ...jest.requireActual('../../../src/lib/variant'), isDevVariant: () => true }));
jest.mock('../../../src/lib/recite/micSource', () => ({ ...jest.requireActual('../../../src/lib/recite/micSource'), isMicStreamAvailable: () => true }));
// The checker sleeps on Cloud Run; nothing here reaches it.
jest.mock('../../../src/lib/reciteCheck/service', () => ({ ...jest.requireActual('../../../src/lib/reciteCheck/service'), warmUpReciteCheck: jest.fn() }));

const W = 31453; // ٱلْمُتَصَدِّقِينَ, Yusuf 88, on page 246
const lookalike: Mark = { id: `${W}:word:lookalike`, w: W, ayah: [12, 88], kind: 'word', detail: 'lookalike', heard: 'ٱلْمُحْسِنِينَ', heardExact: true, t: [41.2, 42], sure: 'clear' };

function take(id: string, at: number, day: string, marks: Mark[]): TakeRecord {
  return { id, kind: 'take', take: null, createdAt: at, rev: at, day, level: 'words', hidden: id === 'take1', from: 31413, to: 31458, secs: 100, mistakes: marks.length, tajweed: 0, unclear: 0, accuracy: 1 - marks.length / 124, marks, passed: [], recordingId: null };
}

const nav = (app: OpenApp) => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;

async function openPage246(phone: Phone): Promise<OpenApp> {
  const app = await phone.open(readerStack);
  await app.untilLoaded();
  const { setQuranWordsForTests } = app.mods.require('src/lib/recite/quranWords');
  setQuranWordsForTests(app.mods.require('src/lib/recite/__fixtures__/quranWords').wordsData());
  await app.act(() => nav(app).current.navigate('QuranReader', { pageNumber: 246 }));
  await app.until(() => nav(app).current.getCurrentRoute()?.name === 'QuranReader', 'the reader');
  return app;
}

const past = (app: OpenApp) => app.screen.queryByTestId('past-mark-word');

async function tap(app: OpenApp, testID: string): Promise<void> {
  const { fireEvent } = app.mods.rtl;
  await app.until(() => app.screen.queryByTestId(testID) != null, testID);
  const el = app.screen.getByTestId(testID);
  await app.act(async () => {
    fireEvent.press(el);
  });
  await app.idle(50);
}

it('[RMEM-3] [RMEM-4] a word missed before stays marked on the page; its card shows its takes and the clear rule; Clear now takes it off, with Undo; See all shows the passage’s progress', async () => {
  setZone(ZONES.chicago);
  setNow('2026-11-13 20:12');
  const phone = new Phone('phone');
  let app = await newAccount(phone, { memorized: pagesRange(240, 250), user: { dailyPageCapacity: 5 } });
  await markPreviewTester(app.uid);
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  const { remember } = app.mods.require('src/lib/reciteMemory/store');
  // Friday, with the page hidden: ٱلْمُحْسِنِينَ for ٱلْمُتَصَدِّقِينَ. Sunday: said right.
  await app.act(() => remember(app.uid, take('take1', Date.now(), '2026-11-13', [lookalike])));
  setNow('2026-11-15 19:51');
  await app.act(() => remember(app.uid, take('take2', Date.now(), '2026-11-15', [])));
  await app.untilSynced();
  await app.close();

  app = await openPage246(phone);
  await app.until(() => past(app) != null, 'the remembered mistake on page 246');
  const words = app.mods.require('src/lib/recite/quranWords').getQuranWords();
  expect(past(app)?.props.accessibilityLabel).toBe(`Past mistake: Wrong word, ${words.uthmani(W)}`);
  expect(app.screen.getByTestId('past-highlight-word')).toBeTruthy();

  // A tap on the word: its history.
  const box = app.mods.require('src/lib/reciteLive/geometry').wordBox(words, W);
  await app.act(() => tapPoint((box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2));
  await app.until(() => app.screen.queryByTestId('past-card') != null, 'the word’s card');
  // A mark's card about Friday's mistake: the day by its place, what was heard and what it should be; then its history.
  const hidden = { includeHiddenElements: true };
  const texts = (id: string) => app.screen.getAllByTestId(id, hidden).map((n: { props: { children: unknown } }) => plain(String(n.props.children)));
  expect(texts('mark-card-place')).toEqual(['Yusuf, 12th page · Fri 13 Nov']);
  expect(texts('mark-side-label')).toEqual(['Heard', 'Should be']);
  expect(texts('mark-side-word')[1]).toBe(words.uthmani(W));
  expect(app.screen.queryByTestId('mark-line', hidden) ?? app.screen.queryByTestId('mark-line-words', hidden)).toBeTruthy();
  expect([texts('past-card-often'), texts('past-card-clears')]).toEqual([['Wrong in 1 of 2 takes'], ['Right today. 1 more day clears it']]);
  expect(app.screen.getAllByTestId('past-card-day-done', hidden)).toHaveLength(1);
  expect(app.screen.queryByText('Your takes')).toBeNull();
  // No recording of these takes on this phone: nothing to play.
  expect(app.screen.queryByTestId('past-try-play')).toBeNull();

  // Clear now: off the page at once, kept on the account; Undo puts it back.
  await tap(app, 'past-card-clear');
  await app.until(() => past(app) == null && app.screen.queryByTestId('past-card') == null, 'the mark to go');
  await app.untilSynced();
  await tap(app, 'undo-toast-action');
  await app.until(() => past(app) != null, 'Undo to put the mark back');
  await app.untilSynced();

  // See all: the passage's progress, both takes, up since Friday.
  await app.act(() => tapPoint((box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2));
  await tap(app, 'past-card-see-all');
  await app.until(() => app.screen.queryByTestId('progress-sheet') != null, 'the passage’s progress');
  expect(app.screen.getByTestId('progress-line').props.children).toBe('Up from 99.1% on Fri 13 Nov · 2 takes');
  expect(app.screen.getByTestId('progress-latest').props.children).toBe('100%');
  expect(app.screen.getAllByTestId('progress-take')).toHaveLength(2);
  expect(app.screen.getAllByTestId('progress-open-word')).toHaveLength(1);
  await app.close();
});

// Majd's board 17, Nov 29 2026: "2 takes" over one dot in an empty chart, the takes four minutes apart.
it('[RMEM-9] two takes of one day are two dots in the passage’s progress, the first and last takes’ times under them; one of another day before them brings the dates', async () => {
  setZone(ZONES.chicago);
  setNow('2026-11-15 10:03');
  const phone = new Phone('phone');
  let app = await newAccount(phone, { memorized: pagesRange(240, 250), user: { dailyPageCapacity: 5 } });
  await markPreviewTester(app.uid);
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  const { remember } = app.mods.require('src/lib/reciteMemory/store');
  await app.act(() => remember(app.uid, take('take1', Date.now(), '2026-11-15', [lookalike])));
  setNow('2026-11-15 10:07');
  await app.act(() => remember(app.uid, take('take2', Date.now(), '2026-11-15', [lookalike])));
  await app.untilSynced();
  await app.close();

  const progress = async (): Promise<{ x: number[]; from: string | null; to: string | null }> => {
    await app.until(() => past(app) != null, 'the remembered mistake on page 246');
    const words = app.mods.require('src/lib/recite/quranWords').getQuranWords();
    const box = app.mods.require('src/lib/reciteLive/geometry').wordBox(words, W);
    await app.act(() => tapPoint((box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2));
    await tap(app, 'past-card-see-all');
    await app.until(() => app.screen.queryByTestId('progress-sheet') != null, 'the passage’s progress');
    const all = { includeHiddenElements: true };
    const label = (end: string) => app.screen.queryByTestId(`progress-chart-${end}`, all)?.props.children ?? null;
    const { Circle } = app.mods.require('react-native-svg');
    const x = app.screen.UNSAFE_getAllByType(Circle).filter((c: { props: { testID?: string } }) => c.props.testID === 'progress-dot');
    return { x: x.map((c: { props: { cx: number } }) => c.props.cx), from: label('from'), to: label('to') };
  };

  app = await openPage246(phone);
  let seen = await progress();
  expect(app.screen.getByTestId('progress-line').props.children).toBe('The same as earlier today · 2 takes');
  expect(seen.x).toHaveLength(2);
  const plot = seen.x[1] - seen.x[0];
  expect(plot).toBeGreaterThan(200);
  expect([seen.from, seen.to]).toEqual(['10:03 AM', '10:07 AM']);
  expect(app.screen.getAllByTestId('progress-take')).toHaveLength(2);
  // A take of Friday, from another phone: three dots a step apart over the same plot, and the days' dates under it.
  const store = app.mods.require('src/lib/reciteMemory/store');
  await app.act(() => store.remember(app.uid, take('take0', Date.parse('2026-11-13T20:12:00-06:00'), '2026-11-13', [])));
  await app.untilSynced();
  await app.close();
  app = await openPage246(phone);
  seen = await progress();
  expect(seen.x).toHaveLength(3);
  expect(seen.x[2] - seen.x[0]).toBeCloseTo(plot);
  expect(seen.x[1] - seen.x[0]).toBeCloseTo(plot / 2);
  expect([seen.from, seen.to]).toEqual(['13 Nov', 'Today']);
  await app.close();
});

// Majd, Nov 29 2026: "the "hear it" plays the whole ayah when i just wanna know what the part i messed up sounds like …
// they should both play the same thing".
it('[RECITE-36] Hear it on a past word plays the phrase its take played, in Al-Husary’s voice where the account’s has no word times, and says so; an ayah with no times plays whole, as before', async () => {
  setZone(ZONES.chicago);
  setNow('2026-11-15 19:51');
  const phone = new Phone('phone');
  let app = await newAccount(phone, { memorized: pagesRange(240, 250), user: { dailyPageCapacity: 5 } });
  await markPreviewTester(app.uid);
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  // Yusuf 88 has 21 words, with a pause mark after its 17th: the take played the last four, 40 to 44.5 s.
  const first = W - 20;
  const said = { t: [40, 44.5] as [number, number], w: [first + 17, W] as [number, number] };
  const { remember } = app.mods.require('src/lib/reciteMemory/store');
  await app.act(() => remember(app.uid, take('take1', Date.now(), '2026-11-15', [{ ...lookalike, said }])));
  await app.untilSynced();
  await app.close();

  /** 12:88's times: each word half a second, and a second's stop after the words `stops` (from 1). */
  const times = (stops: number[]) => {
    const bytes: number[] = [];
    for (let i = 0; i < 21; i++) bytes.push(stops.includes(i) ? 50 : 0, 25);
    const lines: string[] = Array(6236).fill('');
    lines[1596 + 87] = bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
    return lines.join('\n');
  };
  const hear = async (stops: number[] | null) => {
    const { setWordTimesForTests } = app.mods.require('src/lib/reciteLive/wordTimes');
    setWordTimesForTests(stops ? times(stops) : null);
    const { createAudioPlayer } = app.mods.require('expo-audio');
    // How loud it is as it starts, and over the fade.
    let startVolume: number | undefined;
    const p = {
      isLoaded: true,
      currentTime: 0,
      volume: 1,
      play: jest.fn(() => void (startVolume = p.volume)),
      pause: jest.fn(),
      remove: jest.fn(),
      addListener: jest.fn(() => ({ remove: jest.fn() })),
      seekTo: jest.fn(async (t: number) => void (p.currentTime = t)),
    };
    createAudioPlayer.mockImplementationOnce(() => p);
    const words = app.mods.require('src/lib/recite/quranWords').getQuranWords();
    const box = app.mods.require('src/lib/reciteLive/geometry').wordBox(words, W);
    await app.act(() => tapPoint((box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2));
    await app.until(() => app.screen.queryByTestId('past-card') != null, 'the word’s card');
    const label = app.screen.getByTestId('past-card-hear').props.accessibilityLabel;
    await tap(app, 'past-card-hear');
    await app.until(() => p.play.mock.calls.length > 0, 'Hear it to play');
    const from = p.currentTime;
    const volumeAt = async (t: number) => {
      p.currentTime = t;
      await app.act(async () => new Promise((r) => setTimeout(r, 60)));
      return p.volume;
    };
    const fade = stops ? [await volumeAt(from + 0.05), await volumeAt(from + 0.1), await volumeAt(from + 0.5)] : [];
    const uri = createAudioPlayer.mock.calls.at(-1)[0].uri as string;
    const { stopHearing } = app.mods.require('src/lib/reciteLive/hearAudio');
    await app.act(async () => stopHearing());
    return { label, uri, startVolume, fade, seek: p.seekTo.mock.calls[0]?.[0] as number | undefined };
  };

  app = await openPage246(phone);
  await app.until(() => past(app) != null, 'the remembered mistake on page 246');
  await app.act(async () => app.mods.require('src/lib/recitation').getRecitation().setVoice('alafasy:murattal'));
  // Where Al-Husary stops after the 17th word: the last four words, from a little before the 18th.
  const part = await hear([17]);
  expect(part.uri).toMatch(/Husary_64kbps\/012088\.mp3$/);
  expect(part.label).toBe('Hear it · Al-Husary');
  // 0.15 s before the 18th word, and the 0.1 s it fades in over before that, silent as it starts.
  expect(part.seek).toBeCloseTo(17 * 0.5 + 1 - 0.15 - 0.1, 2);
  expect(part.startVolume).toBe(0);
  expect(part.fade.map((v) => Math.round(v * 10) / 10)).toEqual([0.5, 1, 1]);
  await app.close();

  // No times for the ayah: the whole of it, in the account's own voice, as before.
  app = await openPage246(phone);
  await app.until(() => past(app) != null, 'the remembered mistake again');
  await app.act(async () => app.mods.require('src/lib/recitation').getRecitation().setVoice('alafasy:murattal'));
  const whole = await hear(null);
  expect(whole.uri).toMatch(/Alafasy_64kbps\/012088\.mp3$/);
  expect(whole.label).toBe('Hear it');
  expect(whole.seek).toBeUndefined();
  expect(whole.startVolume).toBe(1);
  await app.close();
});

it('[RMEM-5] a day lists its takes in one Recited row that opens them; Show on the page opens the take with its marks until Done; All activity has Recitations', async () => {
  setZone(ZONES.chicago);
  setNow('2026-11-15 19:51');
  const phone = new Phone('phone');
  let app = await newAccount(phone, { memorized: pagesRange(240, 250), user: { dailyPageCapacity: 5 } });
  await markPreviewTester(app.uid);
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  const { remember } = app.mods.require('src/lib/reciteMemory/store');
  // The revision day (no Fajr boundary on this account): the date.
  const today = '2026-11-15';
  await app.act(() => remember(app.uid, { ...take('take1', Date.now(), today, [lookalike]), hidden: false }));
  await app.untilSynced();
  await app.close();

  app = await phone.open(readerStack);
  await app.untilLoaded();
  const { setQuranWordsForTests } = app.mods.require('src/lib/recite/quranWords');
  setQuranWordsForTests(app.mods.require('src/lib/recite/__fixtures__/quranWords').wordsData());
  await app.act(() => nav(app).current.navigate('ActivityDay', { date: today }));
  await app.until(() => app.screen.queryByTestId('activity-block-recited') != null, 'the Recited row');
  expect(app.screen.getByText('1 take')).toBeTruthy();
  // The day lists the take itself, under Recited: its time, length and mistakes.
  await app.until(() => app.screen.queryByTestId('activity-take-line') != null, 'the day’s take');
  expect(app.screen.getByTestId('activity-take-line').props.children).toBe('7:51 PM · 2 min · 1 mistake');

  // A tap: Show on the page, the reader at page 246 with the take's mark, and its bar.
  await tap(app, 'activity-take-head');
  await app.until(() => nav(app).current.getCurrentRoute()?.name === 'QuranReader', 'the reader');
  expect(nav(app).current.getCurrentRoute()?.params).toMatchObject({ pageNumber: 246, showTake: 'take1' });
  await app.until(() => app.screen.queryByTestId('shown-take-bar') != null && app.screen.queryByTestId('live-mark-word') != null, 'the take on its page');
  expect(past(app)).toBeNull();
  await tap(app, 'shown-take-done');
  await app.until(() => app.screen.queryByTestId('shown-take-bar') == null && past(app) != null, 'the page as it is, with the word still to fix');

  // All activity: Recitations, With mistakes.
  await app.act(() => nav(app).current.navigate('ActivityAll'));
  await tap(app, 'filter-recitation');
  await app.until(() => app.screen.queryAllByTestId('activity-all-take').length === 1, 'the take in Recitations');
  await tap(app, 'filter-takes-hidden');
  await app.until(() => app.screen.queryAllByTestId('activity-all-take').length === 0, 'no take with the page hidden');
  await tap(app, 'filter-takes-mistakes');
  await app.until(() => app.screen.queryAllByTestId('activity-all-take').length === 1, 'the take with mistakes');
  await app.close();
});
