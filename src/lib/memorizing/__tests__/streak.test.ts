// The memorizing streak (BEHAVIOUR.md MEM-18, Revisely Dev). 30 November 2026 was a Monday; Fridays are off here.
import { nextIsoDay } from '../../streak';
import { sinceBack, withBreak, withoutBreak, type MemorizingPrefs } from '../prefs';
import { memorizingStreak } from '../streak';

const PREFS: MemorizingPrefs = { goal: { kind: 'pages', n: 0.5 }, rest: [5], hidden: false, pausedOn: null, past: [] };
/** Days from 30 November, one letter each: m marked, w worked on, . nothing; the last letter is today. */
function streak(days: string, prefs = PREFS) {
  const marked = new Set<string>();
  const worked = new Set<string>();
  let day = '2026-11-30';
  let today = day;
  for (const d of days) {
    if (d === 'm') marked.add(day);
    if (d === 'w') worked.add(day);
    today = day;
    day = nextIsoDay(day);
  }
  return memorizingStreak(marked, worked, sinceBack(prefs, marked), today);
}

describe('[MEM-18] what each day does to it', () => {
  it('the board’s two weeks, day by day: only a marked day adds, worked on and off keep it, one empty day waits, two end it', () => {
    // Mon Tue Wed Thu Fri Sat Sun Mon Tue Wed Thu Fri Sat Sun
    const days = 'mwmm..mwm...mm';
    const each = [...days].map((_, i) => streak(days.slice(0, i + 1)).days);
    expect(each).toEqual([1, 1, 2, 3, 3, 3, 4, 4, 5, 5, 5, 0, 1, 2]);
    // Thursday's second empty day ends it once it is over: on Friday it has.
    expect(streak(days).longest).toBe(5);
  });
  it('nothing ever marked is none, worked on or not', () => {
    expect(streak('.')).toEqual({ days: 0, longest: 0, waiting: false });
    expect(streak('wwww')).toEqual({ days: 0, longest: 0, waiting: false });
  });
  it('today is never a day with nothing until it’s over', () => {
    expect(streak('mm.')).toEqual({ days: 2, longest: 2, waiting: false });
    expect(streak('mm..')).toEqual({ days: 2, longest: 2, waiting: true });
    // The second is over on Friday.
    expect(streak('mm...').days).toBe(0);
  });
  it('waits after one empty day, unless today is worked on, marked or off', () => {
    expect(streak('m..').waiting).toBe(true);
    expect(streak('m.w').waiting).toBe(false);
    expect(streak('m.m')).toEqual({ days: 2, longest: 2, waiting: false });
    // Thursday empty, today Friday, off.
    expect(streak('mmm..')).toEqual({ days: 3, longest: 3, waiting: false });
  });
  it('two empty days with only a day off between them are two in a row; a day worked on between them makes them one and one', () => {
    // Thursday and Saturday empty, Friday off; Sunday is today.
    expect(streak('mmm....').days).toBe(0);
    expect(streak('mmm.w..').days).toBe(3);
    expect(streak('mm.w.w.w').days).toBe(2);
  });
  it('a day off marked adds; three weeks of days off every Friday never end it', () => {
    expect(streak('mmmmm').days).toBe(5);
    expect(streak('mmmm.mmmmmm.mmmmmm.mm').days).toBe(18);
  });
  it('one, a few and the most there can be', () => {
    expect(streak('m')).toEqual({ days: 1, longest: 1, waiting: false });
    expect(streak('mmmm.mm'.padEnd(8, 'm'))).toEqual({ days: 7, longest: 7, waiting: false });
    expect(streak('m'.repeat(400))).toEqual({ days: 400, longest: 400, waiting: false });
  });
  it('the longest is kept through an end, and shorter ones after it', () => {
    expect(streak('mmmm.mm..' + '.mmm')).toMatchObject({ longest: 6 });
  });
});

describe('[MEM-18] on a break', () => {
  it('keeps it for as long as it lasts, and back, it goes on', () => {
    const on = withBreak(PREFS, '2026-12-03');
    expect(streak('mmm' + '.'.repeat(40), on)).toEqual({ days: 3, longest: 3, waiting: false });
    expect(streak('mmm' + '.'.repeat(40) + 'm', on)).toEqual({ days: 4, longest: 4, waiting: false });
    const back = withoutBreak(on, '2027-01-12');
    expect(streak('mmm' + '.'.repeat(41), back).days).toBe(3);
    // Back and nothing for two days: it ends as it would for anyone.
    expect(streak('mmm' + '.'.repeat(44), back).days).toBe(0);
  });
  it('a mark ended it: the empty days after that count, with nothing written', () => {
    const on = withBreak(PREFS, '2026-12-03');
    expect(streak('mmm......m', on).days).toBe(4);
    // Thursday empty; on Friday, off, it doesn't wait, and on Saturday it does.
    expect(streak('mmm......m..', on)).toMatchObject({ days: 4, waiting: false });
    expect(streak('mmm......m...', on)).toMatchObject({ days: 4, waiting: true });
    expect(streak('mmm......m....', on).days).toBe(0);
  });
  it('worked on during it, it goes on', () => {
    const on = withBreak(PREFS, '2026-12-03');
    expect(streak('mmm..w........', on).days).toBe(3);
  });
});
