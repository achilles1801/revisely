import { i18n } from '../../../i18n';
import { ayahsOnPage } from '../../ayahKeys';
import { plainText } from '../../passages';
import { markedToday, memorizingToday, type TodaysItem } from '../today';
import type { MemorizingPrefs } from '../prefs';

afterEach(() => i18n.changeLanguage('en'));

const MONDAY = '2026-11-30';
const prefs = (over: Partial<MemorizingPrefs> = {}): MemorizingPrefs => ({ goal: { kind: 'pages', n: 0.5 }, rest: [], hidden: false, pausedOn: null, past: [], ...over });
/** A page's first `n` ayahs, as an item marked by the ayah. */
const ayahs = (page: number, n: number, minutes?: number): TodaysItem => ({ day: MONDAY, pages: [page], verses: ayahsOnPage(page).slice(0, n), ...(minutes ? { minutes } : {}) });
const whole = (...pages: number[]): TodaysItem => ({ day: MONDAY, pages });
const at = (page: number, i = 0) => ayahsOnPage(page)[i];
const home = (over: Partial<Parameters<typeof memorizingToday>[0]> = {}) =>
  memorizingToday({ prefs: prefs(), items: [], leftOff: at(378), lastDay: '2026-11-29', today: MONDAY, ...over });
const said = (over: Parameters<typeof home>[0] = {}) => plainText(home(over)!.status);

describe('[HOME-11] whether Home has it', () => {
  it('not without a goal, hidden, or with nothing left to memorize', () => {
    expect(home({ prefs: null })).toBeNull();
    expect(home({ prefs: prefs({ hidden: true }) })).toBeNull();
    expect(home({ leftOff: null })).toBeNull();
    expect(home()).not.toBeNull();
  });
});

describe('[HOME-11] the ring and its words', () => {
  it('nothing yet: the track, and the goal', () => {
    expect(home()!.ring).toEqual({ kind: 'track' });
    expect(said()).toBe('Half a page today');
    expect(home()!.button).toBe('Memorize');
    expect(plainText(home()!.place)).toBe('An-Naml, 2nd page');
    expect(home()!.page).toBe(378);
  });
  it('some of it: filled that far, and said as a share (pages) or a count (ayahs, minutes)', () => {
    const some = home({ prefs: prefs({ goal: { kind: 'pages', n: 2 } }), items: [whole(378)] })!;
    expect(some.ring).toEqual({ kind: 'arc', fraction: 0.5 });
    expect(some.status).toBe('50% of today’s goal');
    const ayah = home({ prefs: prefs({ goal: { kind: 'ayahs', n: 3 } }), items: [ayahs(378, 1)] })!;
    expect(ayah.ring).toEqual({ kind: 'arc', fraction: 1 / 3 });
    expect(ayah.status).toBe('1 of 3 ayahs today');
    expect(said({ prefs: prefs({ goal: { kind: 'minutes', n: 20 } }), items: [ayahs(378, 1, 12)] })).toBe('12 of 20 minutes today');
  });
  it('done: full', () => {
    const done = home({ prefs: prefs({ goal: { kind: 'pages', n: 1 } }), items: [whole(378)] })!;
    expect(done.ring).toEqual({ kind: 'arc', fraction: 1 });
    expect(done.status).toBe('1 page today, done');
    expect(said({ prefs: prefs({ goal: { kind: 'ayahs', n: 3 } }), items: [ayahs(378, 3)] })).toBe('3 ayahs today, done');
  });
  it('within a line of a goal in pages it is reached: an ayah’s end rarely falls on the half', () => {
    // Al-Mulk's page: its ayahs' shares, up to the first that comes within a line of the half.
    const page = 562;
    const n = ayahsOnPage(page).findIndex((_, i) => markedToday([ayahs(page, i + 1)], 'pages') >= 0.5 - 1 / 15) + 1;
    const share = markedToday([ayahs(page, n)], 'pages');
    expect(share).toBeLessThan(0.5);
    expect(home({ items: [ayahs(page, n)] })!.ring).toEqual({ kind: 'arc', fraction: 1 });
    expect(said({ items: [ayahs(page, n)] })).toBe('Half a page today, done');
    expect(home({ items: [ayahs(page, n - 1)] })!.ring).not.toEqual({ kind: 'arc', fraction: 1 });
  });
  it('over it, in words and with no +: full', () => {
    const over = home({ items: [whole(378)] })!;
    expect(over.ring).toEqual({ kind: 'arc', fraction: 1 });
    expect(over.status).toBe('1 page today, goal half a page');
    expect(said({ prefs: prefs({ goal: { kind: 'ayahs', n: 3 } }), items: [ayahs(378, 5)] })).toBe('5 ayahs today, goal 3 ayahs');
    expect(said({ prefs: prefs({ goal: { kind: 'pages', n: 1 } }), items: [whole(378, 379, 380)] })).toBe('3 pages today, goal 1 page');
  });
  it('a first ayah of a long goal is never drawn as nothing, nor almost all of one as all', () => {
    const little = home({ prefs: prefs({ goal: { kind: 'pages', n: 20 } }), items: [ayahs(378, 1)] })!;
    expect(little.ring.kind === 'arc' && little.ring.fraction).toBeGreaterThanOrEqual(0.02);
    expect(little.status).toMatch(/^[1-9]\d?% of/);
    expect(said({ prefs: prefs({ goal: { kind: 'minutes', n: 20 } }), items: [whole(378)] })).toBe('0 of 20 minutes today');
  });
  it('two adds in a day are one amount', () => {
    expect(said({ prefs: prefs({ goal: { kind: 'pages', n: 2 } }), items: [whole(378), whole(379)] })).toBe('2 pages today, done');
  });
});

describe('[HOME-11] a rest day', () => {
  // 4 December 2026 is a Friday.
  const friday = { today: '2026-12-04', lastDay: '2026-12-03', prefs: prefs({ rest: [5] }) };
  it('is dots, and says so; a day before it isn’t', () => {
    expect(home(friday)!.ring).toEqual({ kind: 'rest' });
    expect(said(friday)).toBe('Rest day for memorizing');
    expect(home({ ...friday, today: '2026-12-03', lastDay: '2026-12-02' })!.ring).toEqual({ kind: 'track' });
  });
  it('something marked on it counts as on any day', () => {
    expect(said({ ...friday, items: [whole(378)] })).toBe('1 page today, goal half a page');
  });
  it('is the days off that held then: changed since, they don’t reach back', () => {
    expect(home({ ...friday, prefs: prefs({ rest: [], past: [{ to: '2026-12-04', rest: [5], paused: false }] }) })!.ring).toEqual({ kind: 'rest' });
  });
  it('never says they left off long ago', () => {
    expect(said({ ...friday, lastDay: '2026-11-01' })).toBe('Rest day for memorizing');
  });
});

describe('[HOME-11] coming back', () => {
  it('from the third day away: where they left off, the page’s first words, Pick up', () => {
    const back = home({ lastDay: '2026-11-27' })!;
    expect([back.status, back.button]).toEqual(['Where you left off', 'Pick up']);
    expect(back.words).toBeTruthy();
    expect(home({ lastDay: '2026-11-28' })!.button).toBe('Memorize');
  });
  it('part-way down a page it has no first words: they aren’t where they left off', () => {
    expect(home({ lastDay: '2026-11-01', leftOff: at(378, 3) })!.words).toBeNull();
  });
  it('marked something today, or never, they aren’t coming back', () => {
    expect(home({ lastDay: MONDAY, items: [whole(378)] })!.button).toBe('Memorize');
    expect(home({ lastDay: null })!.button).toBe('Memorize');
  });
});

it('[HOME-11] VoiceOver hears the place and the status in one', () => {
  expect(plainText(home()!.spoken)).toBe('Memorizing: An-Naml, 2nd page. Half a page today');
});

it('[HOME-11] in Arabic', async () => {
  await i18n.changeLanguage('ar');
  expect(said()).toBe('نصف صفحة اليوم');
  expect(said({ items: [whole(378)] })).toBe('صفحة واحدة اليوم، والهدف نصف صفحة');
  expect(said({ prefs: prefs({ goal: { kind: 'ayahs', n: 3 } }), items: [ayahs(378, 1)] })).toBe('١ من ٣ آيات اليوم');
  expect(said({ prefs: prefs({ goal: { kind: 'pages', n: 2 } }), items: [whole(378)] })).toBe('٥٠٪ من هدف اليوم');
});
