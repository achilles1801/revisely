import { shiftDay } from '../../dayKeys';
import { getPagesForJuz } from '../../quranData';
import { cutStretches } from '../../sunCut';
import { dialFits, dialRadius, labelWidth } from '../../sunLabels';
import { sunPoint, sunRadii, type SunFrame } from '../../sunView';
import { dayTimes, type TimeSources } from '../times';
import { dialWords, petalPath, timeDrawing } from '../turnDrawing';
import { litIn, timeViews } from '../turnView';
import { timeLabels } from '../words';

const TODAY = '2026-11-30';
const ago = (k: number) => shiftDay(TODAY, -k);
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const none: TimeSources = { revised: [], read: [], memorized: [], sessions: [] };
const J = getPagesForJuz;
const revised = (k: number, pages: number[], minutes: number | null = 40) => ({ day: ago(k), countsFor: ago(k), pages, minutes });
const SOURCES: TimeSources = { ...none, revised: [revised(0, J(25)), revised(1, J(26), 50), revised(3, J(27), null), revised(40, J(30), 30)], read: [{ day: ago(2), pages: range(293, 304), minutes: 36 }] };
const days = dayTimes(SOURCES, TODAY, ago(60));
const MEMORIZED = [...J(25), ...J(26), ...J(27), ...J(30)];
const views = (kind: 'revise' | 'read' | 'memorize', s = SOURCES, d = days) => timeViews(kind, s, d, MEMORIZED);
const frame = (size: number, mirrored = false): SunFrame => ({ size, ...sunRadii(size), mirrored });

describe('[ACT-59] what is turned', () => {
  it('each cut of each kind that has a time, and no other', () => {
    expect(views('revise').map((v) => v.cut)).toEqual(['day', 'juz', 'surah']);
    expect(views('read').map((v) => v.cut)).toEqual(['day', 'juz', 'surah']);
    expect(views('memorize')).toEqual([]);
    // One page read over is no part of the Qur\u2019an\u2019s time, but the day had it.
    const one = { ...none, read: [{ day: ago(1), pages: [5], minutes: 9 }] };
    expect(timeViews('read', one, dayTimes(one, TODAY, ago(5)), []).map((v) => v.cut)).toEqual(['day']);
  });
  it('the days are every day there is, today first, with a dot for one logged by hand', () => {
    const [day] = views('revise');
    expect(day.of).toHaveLength(61);
    expect([day.of[0], day.of[60].n]).toEqual([{ n: 0, minutes: 40 }, 60]);
    expect([...day.dots]).toEqual([3]);
    expect(day.said(3)).toEqual({ title: 'Friday 27 November', lines: ['Logged by hand, with no minutes'] });
    expect(day.said(0)!.lines).toEqual(['40 minutes revising', '20 pages']);
    expect([day.said(-1), day.said(99)]).toEqual([null, null]);
  });
  it('a juz never timed isn\u2019t there; one that is says its time and what it is of', () => {
    const juz = views('revise')[1];
    expect(juz.of).toEqual([{ n: 25, minutes: 40 }, { n: 26, minutes: 50 }, { n: 30, minutes: 30 }]);
    expect(juz.said(25)).toEqual({ title: 'Juz 25', lines: ['40 minutes to revise', '20 pages, timed on 1 day'] });
    expect([juz.said(27), juz.said(-1)]).toEqual([null, null]);
  });
  it('reading is of what was read: part of a juz says so', () => {
    expect(views('read')[1].said(15)!.lines[1]).toBe('9 of its 20 pages, timed on 1 day');
  });
  it('another cut lights the same part, and a day is none', () => {
    const [day, juz, surah] = views('revise');
    expect(litIn(juz, { cut: 'juz', unit: 26 })).toBe(26);
    expect(litIn(juz, { cut: 'juz', unit: 1 })).toBeNull();
    expect(litIn(surah, { cut: 'juz', unit: 30 })).toBe(78);
    expect(litIn(juz, { cut: 'surah', unit: 112 })).toBe(30);
    expect(litIn(day, { cut: 'juz', unit: 26 })).toBeNull();
    expect(litIn(day, { cut: 'page', unit: 0 })).toBe(0);
    expect([litIn(juz, { cut: 'page', unit: 0 }), litIn(juz, null)]).toEqual([null, null]);
  });
});

describe('[ACT-59] its drawing', () => {
  const numbers = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  it.each([236, 402, 440])('in a box of %s: everything inside it, both ways round, at every text size', (size) => {
    for (const mirrored of [false, true])
      for (const scale of [1, 1.25])
        for (const view of [...views('revise'), ...views('read')]) {
          const d = timeDrawing(view, frame(size, mirrored), TODAY, scale);
          for (const path of [d.petals, d.dots, ...d.behind, ...d.lit]) for (const n of numbers(path)) expect(n >= -size && n <= size && Number.isFinite(n)).toBe(true);
          expect(d.behind).toHaveLength(view.of.length);
          expect(d.lit.map((x) => x !== '')).toEqual(view.of.map((o) => o.minutes > 0));
          for (const l of d.rest) {
            expect(l.width).toBe(labelWidth(l.text, 11 * scale));
            expect(Math.abs(l.x - size / 2) + l.width / 2).toBeLessThanOrEqual(size / 2);
            expect(Math.abs(l.y - size / 2)).toBeLessThanOrEqual(size / 2);
          }
          d.ends.slice(1).forEach((e, i) => expect(e.from).toBeGreaterThanOrEqual(d.ends[i].to - 1e-9));
          expect(new Set(cutStretches(d.layout).index.filter((i) => i >= 0)).size).toBe(view.of.length);
        }
  });
  it('in Arabic it goes round the other way', () => {
    const [day] = views('revise');
    const first = (m: boolean) => numbers(timeDrawing(day, frame(400, m), TODAY, 1).behind[0])[0];
    expect(first(false) + first(true)).toBeCloseTo(400, 0);
  });
  it('round it, the juz they are in, the first by name; by day, where a month begins, and today by the mark', () => {
    const [day, juz, surah] = views('revise');
    expect(dialWords(juz, TODAY).map((w) => w.text)).toEqual(['25', '30', '26']);
    expect(dialWords(surah, TODAY).map((w) => w.juz)).toContain(30);
    expect(dialWords(day, TODAY).map((w) => w.text)).toEqual(['Nov']);
    expect(timeDrawing(day, frame(440), TODAY, 1).rest.map((l) => l.text)).toEqual(['Today', '50 min']);
    // A day's own place, whichever way round: the first of November.
    expect(day.of[dialWords(day, TODAY)[0].i].n).toBe(29);
    expect(timeDrawing(juz, frame(400), TODAY, 1).dial.map((l) => l.text)).toContain('Juz 25');
    expect(dialWords({ cut: 'juz', of: [] }, TODAY)).toEqual([]);
  });
  it('no two of its numbers on one another, nor outside the box wherever it is turned to show them', () => {
    const all = timeDrawing({ ...views('revise')[1], of: range(1, 30).map((n) => ({ n, minutes: 10 + n })) }, frame(440), TODAY, 1);
    expect(all.dial.length).toBeGreaterThanOrEqual(6);
    const turns = [...all.dial].map((l) => l.turn).sort((a, b) => a - b);
    turns.slice(1).forEach((x, i) => expect(x - turns[i]).toBeGreaterThan(0.06));
    for (const l of all.dial) expect(range(0, 23).some((k) => dialFits(l, 440, k / 24))).toBe(true);
  });
  it('with Reduce Motion there is no mark, and the numbers that gave way to it are there: nothing is written over them', () => {
    const at = (size: number, l: { turn: number; near: number; width: number; height: number }) => ({ ...sunPoint(frame(size), dialRadius(l as never, 0), l.turn), width: l.width, height: l.height });
    const month = { ...views('revise')[0], of: range(0, 55).map((n) => ({ n, minutes: n === 3 ? 70 : 20 })) };
    for (const size of [236, 364, 420]) {
      for (const view of [month, ...views('revise'), { ...views('revise')[1], of: range(1, 30).map((n) => ({ n, minutes: n === 15 ? 60 : 20 })) }]) {
        const d = timeDrawing(view, frame(size), '2026-11-03', 1.25, false);
        const all = [...d.dial.filter((l) => dialFits(l, size, 0)).map((l) => at(size, l)), ...d.rest.map((l) => ({ x: l.x, y: l.y, width: l.width, height: 11 * 1.25 }))];
        all.forEach((a, i) => all.slice(i + 1).forEach((b) => expect(Math.abs(a.x - b.x) >= (a.width + b.width) / 2 || Math.abs(a.y - b.y) >= (a.height + b.height) / 2).toBe(true)));
      }
    }
  });
  it('a month that has just begun isn’t written beside Today', () => {
    const of = (today: string) => dialWords({ cut: 'day', of: range(0, 59).map((n) => ({ n, minutes: 10 })) }, today).map((w) => w.text);
    expect(of('2026-11-03')).toEqual(['Oct']);
    expect(of('2026-11-20')).toEqual(['Nov', 'Oct']);
  });
  it('nothing is written over the mark, nor over another word', () => {
    const boxes = (d: ReturnType<typeof timeDrawing>, height: number) => d.rest.map((l) => ({ x: l.x, y: l.y, width: l.width, height }));
    for (const size of [364, 402, 440]) {
      for (const of of [[{ n: 25, minutes: 40 }], range(1, 3).map((n) => ({ n, minutes: n === 2 ? 60 : 20 })), range(1, 30).map((n) => ({ n, minutes: n === 15 ? 60 : 20 }))]) {
        for (const view of [{ ...views('revise')[1], of }, { ...views('revise')[0], of: of.map((o, k) => ({ ...o, n: k, minutes: k === 0 ? 90 : 20 })) }]) {
          const all = [...boxes(timeDrawing(view, frame(size), TODAY, 1.25), 11 * 1.25), { x: size / 2, y: size / 2 + sunRadii(size).outer + (size >= 400 ? 18 : 12), width: 2.5, height: size >= 400 ? 12 : 8 }];
          all.forEach((a, i) => all.slice(i + 1).forEach((b) => expect(Math.abs(a.x - b.x) >= (a.width + b.width) / 2 || Math.abs(a.y - b.y) >= (a.height + b.height) / 2).toBe(true)));
        }
      }
    }
  });
  it('the longest says how long it is, so a length means something', () => {
    expect(timeDrawing(views('revise')[1], frame(440), TODAY, 1).rest.map((l) => l.text)).toEqual(['50 min']);
  });
  it('over the hour it says the minutes by name, "1 h 5 min", and where that has no room "65 min"; never "1 h 5"', () => {
    const said = new Set<string | undefined>();
    for (const size of [236, 364, 402, 440])
      for (let k = 1; k <= 30; k++) {
        const of = range(1, 30).map((n) => ({ n, minutes: n === k ? 65 : 20 }));
        said.add(timeDrawing({ ...views('revise')[1], of }, frame(size), TODAY, 1.25).rest.find((l) => l.key === 'longest')?.text);
      }
    expect([...said].filter((x) => x != null).sort()).toEqual(['1 h 5 min', '65 min']);
    expect(timeLabels(60)).toEqual(['1 h', '60 min']);
    expect(timeLabels(40)).toEqual(['40 min']);
  });
  it('one alone, and a day alone, are drawn', () => {
    const one = timeDrawing({ ...views('revise')[1], of: [{ n: 25, minutes: 40 }] }, frame(236), TODAY, 1);
    // Alone it is at the mark, and what it takes is said under it: no label is written over the mark.
    expect([one.lit.length, one.petals !== '', one.rest.length]).toEqual([1, true, 0]);
  });
  it('a petal is drawn from the rim out, and not at all with no length or no width', () => {
    const f = frame(400);
    expect(petalPath(f, { from: 0, to: 0.1 }, 40, 90)).toMatch(/^M.*Z$/);
    expect([petalPath(f, { from: 0, to: 0.1 }, 40, 40), petalPath(f, { from: 0.2, to: 0.2 }, 40, 90)]).toEqual(['', '']);
  });
});
