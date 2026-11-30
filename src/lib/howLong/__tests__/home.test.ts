// HOME-13: how long, said in lines Home already has, from what this phone already holds.
import { i18n } from '../../../i18n';
import type { RevisionLog } from '../../../types';
import { memorizingToday } from '../../memorizing/today';
import { shiftDay } from '../../dayKeys';
import { todayLines } from '../../todayLines';
import { withLeft } from '../home';
import { fromLogs, fromReadings } from '../sources';
import { dayTimes, usual, usuals } from '../times';
import { goalTakes } from '../words';

const TODAY = '2026-11-30';
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const plain = (s: string) => s.replace(/\u00a0/g, ' ');
const PAGES = range(483, 502);
const lines = (done: number) => todayLines(done === 20 ? 'completed' : done > 0 ? 'partial' : 'not_started', PAGES, new Set(PAGES.slice(0, done)));
const at = (done: number, o: Partial<Parameters<typeof withLeft>[1]> = {}) => withLeft(lines(done), { left: 20 - done, started: done > 0, carriedIn: false, aPage: 2, ...o });

afterEach(async () => {
  await i18n.changeLanguage('en');
});

describe('[HOME-13] beside the juz', () => {
  it('before anything, how long today is; after some, how long is left', () => {
    expect(plain(at(0).brief)).toBe('to Al‑Ahqaf · Juz 25–26 · about 40 min');
    expect(plain(at(9).brief)).toBe('Juz 25–26 · about 20 min left');
    expect(plain(at(9).label)).toMatch(/about 20 min left$/);
  });
  it('is kept whole: a line breaks before it, never inside', () => {
    expect(at(9).brief).toContain('about\u00a020\u00a0min\u00a0left');
  });
  it('adds nothing but to that line: the place, the count and the button are as they were', () => {
    const { brief: _b, label: _l, ...rest } = at(9);
    const { brief: _c, label: _m, ...before } = lines(9);
    expect(rest).toEqual(before);
  });
  it('says nothing when it isn’t known, when today is done, resting or empty, or when the line says what comes first', () => {
    for (const o of [{ aPage: null }, { aPage: undefined }, { aPage: 0 }]) expect(at(9, o)).toEqual(lines(9));
    expect(at(20)).toEqual(lines(20));
    expect(at(0, { carriedIn: true })).toEqual(lines(0));
    // Begun, the line no longer says what came first.
    expect(plain(at(3, { carriedIn: true }).brief)).toContain('about 35 min left');
    const rest = todayLines('not_started', [], new Set(), 0, 0, undefined, 0, { memorized: true });
    expect(withLeft(rest, { left: 5, started: false, carriedIn: false, aPage: 2 })).toEqual(rest);
    const empty = todayLines('not_started', [], new Set());
    expect(withLeft(empty, { left: 5, started: false, carriedIn: false, aPage: 2 })).toEqual(empty);
  });
  it('in Arabic a comma stands before the number, and the digits are Arabic’s', async () => {
    await i18n.changeLanguage('ar');
    expect(plain(at(9).brief)).toBe('الأجزاء ٢٥–٢٦، بقي نحو ٢٠ د');
  });
});

describe('[HOME-13] from what this phone holds', () => {
  const log = (k: number, o: Partial<RevisionLog> = {}): RevisionLog =>
    ({ id: shiftDay(TODAY, -k), date: shiftDay(TODAY, -k), assignedPages: PAGES, pagesRevised: PAGES, pagesSkipped: [], weaknessUpdates: [], durationMinutes: 40, ...o }) as RevisionLog;
  it('the sessions: a day’s own pages and those revised ahead, in its minutes', () => {
    const ahead = { [shiftDay(TODAY, 1)]: [503, 504] };
    const [d] = dayTimes({ revised: fromLogs([log(0, { ahead, pagesRevised: [...PAGES, 503, 504] })]), read: [], memorized: [], sessions: [] }, TODAY, TODAY);
    expect(d.revise).toEqual({ minutes: 40, pages: 22 });
  });
  it('ten of them, and a page’s time is known; a session with no minutes is none', () => {
    const of = (logs: RevisionLog[]) => usuals(dayTimes({ revised: fromLogs(logs), read: [], memorized: [], sessions: [] }, TODAY, null)).revise.aPage;
    expect(of(range(0, 9).map((k) => log(k)))).toBe(2);
    expect(of(range(0, 8).map((k) => log(k)))).toBeNull();
    expect(of([...range(0, 8).map((k) => log(k)), log(9, { durationMinutes: null })])).toBeNull();
  });
  it('the readings, by the minute', () => {
    const read = fromReadings(range(0, 4).map((k) => ({ date: shiftDay(TODAY, -k), durationSeconds: 1210, pages: [1, 2, 3] })));
    expect(usual('read', dayTimes({ revised: [], read, memorized: [], sessions: [] }, TODAY, null))).toMatchObject({ aDay: 20 });
  });
});

describe('[HOME-13] beside the memorizing goal', () => {
  const now = (o: object = {}) =>
    memorizingToday({ prefs: { goal: { kind: 'pages', n: 0.5 }, rest: [], hidden: false, pausedOn: null, past: [] }, items: [], sessions: [], streak: null, leftOff: 18031 as never, lastDay: shiftDay(TODAY, -1), today: TODAY, takes: 24, ...o } as Parameters<typeof memorizingToday>[0])!;
  it('before anything is marked, what it usually takes', () => {
    expect(plain(now().status)).toBe('Half a page today · about 25 min');
    expect(plain(now().spoken)).toContain('about 25 min');
    expect(plain(now({ takes: null }).status)).toBe('Half a page today');
    expect(plain(now({ takes: undefined }).status)).toBe('Half a page today');
  });
  it('not once some is marked, on a rest day, on a break, or coming back', () => {
    for (const o of [
      { items: [{ day: TODAY, pages: [298], verses: [18031] }] },
      { prefs: { goal: { kind: 'pages', n: 0.5 }, rest: [1], hidden: false, pausedOn: null, past: [] } },
      { prefs: { goal: { kind: 'pages', n: 0.5 }, rest: [], hidden: false, pausedOn: TODAY, past: [] } },
      { lastDay: shiftDay(TODAY, -9) },
    ])
      expect(now(o).status).not.toContain('about');
  });
});

describe('[HOME-13] under the goal being chosen', () => {
  const m = { ...usual('memorize', []), aPage: 50, anAyah: 5 };
  it('an amount takes so long; a time comes to so much', () => {
    expect(goalTakes({ kind: 'pages', n: 0.5 }, m)).toBe('Half a page takes you about 25 minutes.');
    expect(goalTakes({ kind: 'ayahs', n: 3 }, m)).toBe('3 ayahs take you about 15 minutes.');
    expect([5, 10, 20, 30].map((n) => goalTakes({ kind: 'minutes', n }, m))).toEqual(['Usually about 2 lines.', 'Usually about a quarter of a page.', 'Usually about half a page.', 'Usually about half a page.']);
    expect(goalTakes({ kind: 'minutes', n: 480 }, m)).toBe('Usually about 9.5 pages.');
  });
  it('nothing until it is known', () => {
    const none = usual('memorize', []);
    for (const g of [{ kind: 'pages', n: 1 }, { kind: 'ayahs', n: 3 }, { kind: 'minutes', n: 20 }] as const) expect(goalTakes(g, none)).toBeNull();
  });
});
