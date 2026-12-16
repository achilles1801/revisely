import { FOLD, hillAt, hillPoints, LEAST_HILL, restingStop, scrubLine, SLOT, stopAt, stopCentre, type ScrubItem, type ScrubStop } from '../scrubLine';
import { ayahCount, ayahKey } from '../../ayahKeys';

// Al-Isra 17:1–5 are on page 282; page 377 holds 13 ayahs and 378 nine (the app's page data).
const ayahs = (day: string, sura: number, from: number, to: number): ScrubItem => ({
  day,
  pages: [],
  verses: Array.from({ length: to - from + 1 }, (_, i) => ayahKey(sura, from + i)),
});
const page = (day: string, ...pages: number[]): ScrubItem => ({ day, pages });
const shape = (s: ScrubStop) =>
  s.kind === 'gap' ? `gap ${s.first.slice(5)}..${s.last.slice(5)} ${s.days}d` : `${s.day.slice(5)} ${s.ayahs.length}a${s.worked ? ' worked' : ''}${s.finished.length ? ` finished ${s.finished.join(',')}` : ''}`;

describe('the line of memorizing', () => {
  it('nothing at all: today alone, flat', () => {
    const line = scrubLine([], '2026-12-06');
    expect(line.stops.map(shape)).toEqual(['12-06 0a']);
    expect(line.total).toBe(SLOT);
    expect(line.months).toEqual([{ key: '2026-12', stop: 0 }]);
    expect(hillAt(SLOT / 2, line.starts, line.widths, line.heights)).toBe(0);
  });

  it('a few days: every day from the first to today is a stop, the empty ones too', () => {
    const line = scrubLine([ayahs('2026-12-04', 17, 1, 5)], '2026-12-06');
    expect(line.stops.map(shape)).toEqual(['12-04 5a', '12-05 0a', '12-06 0a']);
    expect(line.starts).toEqual([0, SLOT, 2 * SLOT]);
    expect(line.heights[0]).toBeGreaterThan(0);
    expect(line.heights.slice(1)).toEqual([0, 0]);
  });

  it('five days or more with nothing fold into one stop; four stay days', () => {
    const items = [page('2026-11-03', 377), page('2026-11-25', 378), ayahs('2026-11-30', 17, 1, 5)];
    const line = scrubLine(items, '2026-12-01');
    expect(line.stops.map(shape)).toEqual(['11-03 13a', 'gap 11-04..11-24 21d', '11-25 9a', '11-26 0a', '11-27 0a', '11-28 0a', '11-29 0a', '11-30 5a', '12-01 0a']);
    expect(line.widths[1]).toBe(FOLD);
    expect(line.total).toBe(8 * SLOT + FOLD);
    // The months, oldest first, each with its last stop.
    expect(line.months).toEqual([
      { key: '2026-11', stop: 7 },
      { key: '2026-12', stop: 8 },
    ]);
  });

  it('today is always the last stop, after a break too', () => {
    const line = scrubLine([page('2026-11-03', 377)], '2026-12-01');
    expect(line.stops.map(shape)).toEqual(['11-03 13a', 'gap 11-04..11-30 27d', '12-01 0a']);
  });

  it('a day worked on with nothing marked is a stop of its own (MEM-19); a day after today is left out', () => {
    const line = scrubLine([page('2026-12-09', 380)], '2026-12-05', [{ day: '2026-11-18' }]);
    expect(line.stops.map(shape)).toEqual(['11-18 0a worked', 'gap 11-19..12-04 16d', '12-05 0a']);
  });

  it('two items on one day are one stop, their ayahs once', () => {
    const line = scrubLine([ayahs('2026-12-03', 17, 1, 3), ayahs('2026-12-03', 17, 3, 5)], '2026-12-03');
    expect(line.stops.map(shape)).toEqual(['12-03 5a']);
  });

  it('a surah is finished the latest day one of its ayahs was marked, once all of it is memorized', () => {
    const n = ayahCount(112);
    const items = [ayahs('2026-12-01', 112, 1, 2), ayahs('2026-12-03', 112, 3, n)];
    expect(scrubLine(items, '2026-12-04').stops.map(shape)).toEqual(['12-01 2a', '12-02 0a', `12-03 ${n - 2}a finished 112`, '12-04 0a']);
    // Not all of it: no day is its last.
    expect(scrubLine([ayahs('2026-12-01', 112, 1, 2)], '2026-12-01').stops.map(shape)).toEqual(['12-01 2a']);
    // The account says what is memorized now: the rest of the surah, from before these entries, counts.
    const all = Array.from({ length: n }, (_, i) => ayahKey(112, i + 1));
    expect(scrubLine([ayahs('2026-12-01', 112, 1, 2)], '2026-12-01', [], all).stops.map(shape)).toEqual(['12-01 2a finished 112']);
  });

  it('one ayah still stands; one day of very much does not flatten the others', () => {
    const one = scrubLine([ayahs('2026-12-03', 17, 1, 1)], '2026-12-03');
    expect(one.heights[0]).toBeGreaterThanOrEqual(LEAST_HILL);
    expect(one.heights[0]).toBeLessThan(0.5);
    // Forty pages on one day among days of a page: that day is a full hill, a usual day still two thirds of one.
    const big = scrubLine([page('2026-12-01', 377), page('2026-12-02', 378), page('2026-12-03', ...Array.from({ length: 40 }, (_, i) => 400 + i)), page('2026-12-04', 379)], '2026-12-04');
    expect(big.heights[2]).toBe(1);
    expect(big.heights[0]).toBeCloseTo(2 / 3);
  });
});

describe('places along the line', () => {
  const line = scrubLine([page('2026-11-03', 377), page('2026-11-25', 378)], '2026-11-26');
  // 11-03 | gap | 11-25 | 11-26

  it('the stop at a place: the first before the line, the last past it', () => {
    expect(stopAt(-50, line.starts)).toBe(0);
    expect(stopAt(0, line.starts)).toBe(0);
    expect(stopAt(SLOT - 0.5, line.starts)).toBe(0);
    expect(stopAt(SLOT, line.starts)).toBe(1);
    expect(stopAt(SLOT + FOLD, line.starts)).toBe(2);
    expect(stopAt(9999, line.starts)).toBe(3);
  });

  it('a hill is highest over the middle of its day and on the ground at its edges; a break is flat', () => {
    const top = hillAt(stopCentre(line.stops[0]), line.starts, line.widths, line.heights);
    expect(top).toBeCloseTo(line.heights[0]);
    expect(hillAt(0, line.starts, line.widths, line.heights)).toBe(0);
    expect(hillAt(SLOT / 4, line.starts, line.widths, line.heights)).toBeCloseTo(top / 2);
    expect(hillAt(stopCentre(line.stops[1]), line.starts, line.widths, line.heights)).toBe(0);
  });

  it('let go, the line rests on the stop its speed carries it to, never past an end', () => {
    expect(restingStop(stopCentre(line.stops[2]), 0, line.starts, line.total)).toBe(2);
    expect(restingStop(stopCentre(line.stops[2]), -600, line.starts, line.total)).toBe(1);
    expect(restingStop(stopCentre(line.stops[2]), -99999, line.starts, line.total)).toBe(0);
    expect(restingStop(stopCentre(line.stops[2]), 99999, line.starts, line.total)).toBe(3);
  });

  it("a hill's outline starts and ends on the ground", () => {
    const d = hillPoints(10, 44, 50, 150, 4);
    expect(d.startsWith('M10.0 150.0')).toBe(true);
    expect(d.endsWith('L54.0 150.0')).toBe(true);
    expect(d).toContain('L32.0 100.0');
  });
});
