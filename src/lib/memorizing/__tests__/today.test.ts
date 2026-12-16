import { i18n } from '../../../i18n';
import { ayahsOnPage } from '../../ayahKeys';
import { plainText } from '../../passages';
import { doneToday, memorizingToday, type TodaysItem } from '../today';
import type { MemorizingPrefs } from '../prefs';
import type { MemorizingSession } from '../session';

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
    expect(said({ prefs: prefs({ goal: { kind: 'minutes', n: 20 } }), items: [ayahs(378, 1, 12)] })).toBe('1 ayah memorized · 12 of 20 minutes today');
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
    const n = ayahsOnPage(page).findIndex((_, i) => doneToday([ayahs(page, i + 1)], 'pages') >= 0.5 - 1 / 15) + 1;
    const share = doneToday([ayahs(page, n)], 'pages');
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
    // With a goal of minutes, what was marked says itself (Majd, Dec 4 2026: "the home ring didn't update").
    expect(said({ prefs: prefs({ goal: { kind: 'minutes', n: 20 } }), items: [whole(378)] })).toBe('1 page memorized · 0 of 20 minutes today');
    expect(said({ prefs: prefs({ goal: { kind: 'minutes', n: 20 } }), items: [ayahs(378, 1)] })).toBe('1 ayah memorized · 0 of 20 minutes today');
  });
  it('two adds in a day are one amount', () => {
    expect(said({ prefs: prefs({ goal: { kind: 'pages', n: 2 } }), items: [whole(378), whole(379)] })).toBe('2 pages today, done');
  });
});

/** A session of `minutes` on screen, timed or not, that marked these ayahs. */
const session = (minutes: number, over: Partial<MemorizingSession> = {}): MemorizingSession => ({
  v: 1, id: `s${minutes}`, day: MONDAY, startedAt: 1, endedAt: 2, timedSecs: 0, heldSecs: minutes * 60, pages: [378], ayahs: [], recordings: [], takes: [], listened: null, ...over,
});
const timed = (minutes: number, over: Partial<MemorizingSession> = {}) => session(minutes, { timedSecs: minutes * 60, ...over });

describe('[HOME-11] [MEM-19] worked on, nothing marked', () => {
  it('is a thin line, whole, and says so; one or three sessions alike', () => {
    for (const sessions of [[session(4)], [session(4), session(9), session(30)]]) {
      const w = home({ sessions })!;
      expect(w.ring).toEqual({ kind: 'line', fraction: 1 });
      expect(w.status).toBe('Worked on today, nothing marked yet');
      expect(w.button).toBe('Memorize');
    }
  });
  it('something marked as well is what was marked', () => {
    expect(home({ sessions: [session(4)], items: [whole(378)] })!.ring).toEqual({ kind: 'arc', fraction: 1 });
    expect(said({ sessions: [session(4)], items: [whole(378)] })).toBe('1 page today, goal half a page');
  });
  it('on a day off, or coming back after weeks, it is worked on', () => {
    expect(said({ prefs: prefs({ rest: [1] }), sessions: [session(4)] })).toBe('Worked on today, nothing marked yet');
    expect(said({ lastDay: '2026-11-01', sessions: [session(4)] })).toBe('Worked on today, nothing marked yet');
    expect(home({ lastDay: '2026-11-01', sessions: [session(4)] })!.words).toBeNull();
  });
  it('undone since, what a session marked is worked on', () => {
    expect(said({ sessions: [session(4, { ayahs: ayahsOnPage(378) })] })).toBe('Worked on today, nothing marked yet');
  });
});

describe('[HOME-11] [MEM-17] a goal in minutes', () => {
  const goal = prefs({ goal: { kind: 'minutes', n: 20 } });
  it('nothing yet, some of it, done and over, with nothing marked: the line goes as far', () => {
    expect(home({ prefs: goal })!.ring).toEqual({ kind: 'track' });
    expect(said({ prefs: goal })).toBe('20 minutes today');
    expect(home({ prefs: goal, sessions: [timed(12)] })!.ring).toEqual({ kind: 'line', fraction: 0.6 });
    expect(said({ prefs: goal, sessions: [timed(12)] })).toBe('12 of 20 minutes today');
    expect(home({ prefs: goal, sessions: [timed(12), timed(8)] })!.ring).toEqual({ kind: 'line', fraction: 1 });
    expect(said({ prefs: goal, sessions: [timed(12), timed(8)] })).toBe('20 minutes today, done');
    expect(said({ prefs: goal, sessions: [timed(12), timed(30)] })).toBe('42 minutes today, goal 20 minutes');
  });
  it('a timer’s time, or with no timer the time on the page', () => {
    expect(said({ prefs: goal, sessions: [session(12)] })).toBe('12 of 20 minutes today');
    expect(said({ prefs: goal, sessions: [timed(5, { heldSecs: 15 * 60 })] })).toBe('5 of 20 minutes today');
  });
  it('only a recording, no time at all, is worked on', () => {
    expect(said({ prefs: goal, sessions: [session(0, { recordings: ['r'] })] })).toBe('Worked on today, nothing marked yet');
  });
  it('a mark’s time is in the entry: it counts once, with what was worked on and given by hand beside it', () => {
    const marked = timed(12, { ayahs: ayahsOnPage(378).slice(0, 3) });
    // 12 of the session, in the entry.
    expect(said({ prefs: goal, items: [ayahs(378, 3, 12)], sessions: [marked] })).toBe('3 ayahs memorized · 12 of 20 minutes today');
    // 5 worked on beside it.
    expect(said({ prefs: goal, items: [ayahs(378, 3, 12)], sessions: [marked, timed(5)] })).toBe('3 ayahs memorized · 17 of 20 minutes today');
    // 4 given by hand too.
    expect(said({ prefs: goal, items: [ayahs(378, 3, 16)], sessions: [marked, timed(3)] })).toBe('3 ayahs memorized · 19 of 20 minutes today');
    // Marked with no timer: its time on the page was never in the entry.
    expect(said({ prefs: goal, items: [ayahs(378, 3)], sessions: [session(7, { ayahs: ayahsOnPage(378).slice(0, 3) })] })).toBe('3 ayahs memorized · 7 of 20 minutes today');
  });
  it('undone, deleted or edited, its time is neither lost nor counted twice', () => {
    const first = timed(12, { id: 'a', ayahs: ayahsOnPage(378).slice(0, 3) });
    const second = timed(6, { id: 'b', ayahs: ayahsOnPage(379).slice(0, 2) });
    // The second undone: the entry kept both times, the first's ayahs.
    expect(said({ prefs: goal, items: [ayahs(378, 3, 18)], sessions: [first, second] })).toBe('3 ayahs memorized · 18 of 20 minutes today');
    // The entry deleted.
    expect(said({ prefs: goal, items: [], sessions: [first, second] })).toBe('18 of 20 minutes today');
    // Its minutes edited down to 10.
    expect(said({ prefs: goal, items: [{ ...ayahs(378, 3, 10), pages: [378, 379], verses: [...ayahsOnPage(378).slice(0, 3), ...ayahsOnPage(379).slice(0, 2)] }], sessions: [first, second] })).toBe('5 ayahs memorized · 10 of 20 minutes today');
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

describe('[MEM-18] the streak on Home', () => {
  const streak = (days: number, waiting = false) => ({ days, longest: days, waiting });
  it('[HOME-16] the memorizing card’s goal line never says the days in a row (Majd, Dec 7 2026: "we don’t need to represent streaks in sentence format")', () => {
    const card = (over: Parameters<typeof home>[0]) => plainText(home(over)!.goalLine ?? '');
    expect(card({ streak: streak(3) })).toBe('Today’s goal: Half a page');
    expect(card({ streak: streak(400), items: [whole(378)] })).toBe('1 page today, goal half a page');
    expect(said({ streak: streak(3) })).toBe('Half a page today · 3 days in a row');
  });
  it('after today’s words, from two days; one, or none, says nothing', () => {
    expect(said({ streak: null })).toBe('Half a page today');
    expect(said({ streak: streak(0) })).toBe('Half a page today');
    expect(said({ streak: streak(1) })).toBe('Half a page today');
    expect(said({ streak: streak(2) })).toBe('Half a page today · 2 days in a row');
    expect(said({ streak: streak(400), items: [whole(378)] })).toBe('1 page today, goal half a page · 400 days in a row');
    expect(said({ streak: streak(8), sessions: [session(4)] })).toBe('Worked on today, nothing marked yet · 8 days in a row');
    expect(said({ streak: streak(8), prefs: prefs({ rest: [1] }) })).toBe('Rest day for memorizing · 8 days in a row');
  });
  it('is never broken inside: at large text a line breaks before it', () => {
    // The dot goes with it: a line never ends on the dot.
    const status = (days: number, waiting = false) => home({ streak: streak(days, waiting), items: waiting ? [] : [whole(378)] })!.status;
    expect(status(11).split(' ').pop()).toBe('·\u00a011\u00a0days\u00a0in\u00a0a\u00a0row');
    expect(status(10, true).split(' ').pop()).toMatch(/^·\u00a010\u00a0days,/);
  });
  it('waiting for today, from one day', () => {
    expect(said({ streak: streak(10, true) })).toBe('Half a page today · 10 days, waiting for today');
    expect(said({ streak: streak(1, true) })).toBe('Half a page today · 1 day, waiting for today');
  });
  it('coming back it says nothing of it', () => {
    expect(said({ streak: streak(10, true), lastDay: '2026-11-01' })).toBe('Where you left off');
  });
  it('on a break: dots, the days kept, and the button that ends it; whatever the day is', () => {
    const on = prefs({ pausedOn: '2026-11-20', past: [{ to: '2026-11-19', rest: [], paused: false }] });
    const b = home({ prefs: on, streak: streak(10), lastDay: '2026-11-19' })!;
    expect([b.ring, plainText(b.status), b.button, b.onBreak, b.words]).toEqual([{ kind: 'rest' }, 'On a break · 10 days kept', 'I’m back', true, null]);
    expect(said({ prefs: on })).toBe('On a break');
    expect(said({ prefs: on, streak: streak(1) })).toBe('On a break · 1 day kept');
    // Taken on a day already marked: on from now, with what was marked still in the ring.
    const marked = home({ prefs: on, items: [whole(378)], streak: streak(10) })!;
    expect([marked.ring, plainText(marked.status), marked.button]).toEqual([{ kind: 'arc', fraction: 1 }, 'On a break · 10 days kept', 'I’m back']);
    // Worked on during it, it says so, and the break goes on.
    const worked = home({ prefs: on, streak: streak(10), sessions: [session(4)] })!;
    expect([worked.ring, plainText(worked.status), worked.button]).toEqual([{ kind: 'line', fraction: 1 }, 'Worked on today, nothing marked yet · 10 days kept', 'I’m back']);
    expect(home({ prefs: prefs() })!.onBreak).toBe(false);
  });
  it('in Arabic, each number in its form', async () => {
    await i18n.changeLanguage('ar');
    // After a comma, not the dot: beside an Arabic-Indic number a dot reads as a zero ("· ٤" as ٤٠).
    const ends = (days: number, waiting = false) => {
      const words = said({ streak: streak(days, waiting) });
      expect(words.startsWith('نصف صفحة اليوم، ')).toBe(true);
      expect(words).not.toContain('·');
      return words.slice('نصف صفحة اليوم، '.length);
    };
    expect([ends(2), ends(3), ends(11)]).toEqual(['يومان متتاليان', '٣ أيام متتالية', '١١ يومًا متتاليًا']);
    expect([ends(1, true), ends(2, true)]).toEqual(['يوم واحد، بانتظار اليوم', 'يومان، بانتظار اليوم']);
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
