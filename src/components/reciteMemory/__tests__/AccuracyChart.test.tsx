// The progress chart (RMEM-9): a step and a dot a take, and the labels under it as text beside the plot (react-native-svg
// cut the right one, "Toda", in flow 18's rm03).
import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { Circle, Path } from 'react-native-svg';
import { AccuracyChart, axisLabels, dotRadius, stepXs } from '../AccuracyChart';

jest.mock('../../../context/ThemeContext', () => {
  const { paletteV2 } = jest.requireActual('../../../theme/v2');
  return { useTheme: () => ({ palette: paletteV2(false, 'indigo'), isDark: false }) };
});

const MIN = 60_000;
const NOW = new Date(2026, 10, 15, 19, 30).getTime();
const at = (...a: [number, number, number, number, number]) => new Date(...a).getTime();
const all = { includeHiddenElements: true };

describe('axisLabels', () => {
  it('takes of today: their times, even in the same minute', () => {
    expect(axisLabels([NOW - 4 * MIN, NOW], NOW)).toEqual(['7:26 PM', '7:30 PM']);
    expect(axisLabels([NOW - 2000, NOW], NOW)).toEqual(['7:29 PM', '7:30 PM']);
    expect(axisLabels([NOW + 1000, NOW + 9000], NOW)).toEqual(['7:30 PM', '7:30 PM']);
  });

  it('takes of another day: its date with the first time', () => {
    expect(axisLabels([at(2026, 10, 12, 9, 0), at(2026, 10, 12, 22, 15)], NOW)).toEqual(['12 Nov, 9:00 AM', '10:15 PM']);
    expect(axisLabels([at(2025, 10, 12, 9, 0), at(2025, 10, 12, 10, 0)], NOW)).toEqual(['12 Nov 2025, 9:00 AM', '10:00 AM']);
  });

  it('takes over many days: their dates, today named, the year when it isn’t this one', () => {
    expect(axisLabels([at(2026, 10, 12, 9, 0), NOW - 5000], NOW)).toEqual(['12 Nov', 'Today']);
    expect(axisLabels([at(2026, 9, 30, 9, 0), at(2026, 10, 2, 9, 0)], NOW)).toEqual(['30 Oct', '2 Nov']);
    expect(axisLabels([at(2025, 10, 15, 9, 0), at(2026, 10, 14, 9, 0)], NOW)).toEqual(['15 Nov 2025', '14 Nov']);
  });

  it('two takes either side of midnight are two days, whatever is between them', () => {
    const now = at(2026, 10, 15, 0, 20);
    expect(axisLabels([at(2026, 10, 14, 23, 55), at(2026, 10, 15, 0, 5)], now)).toEqual(['14 Nov', 'Today']);
  });

  it('one take: one label', () => {
    expect(axisLabels([NOW - MIN], NOW)).toEqual(['7:29 PM', null]);
    expect(axisLabels([at(2026, 10, 12, 9, 0)], NOW)).toEqual(['12 Nov, 9:00 AM', null]);
  });
});

describe('stepXs and dotRadius', () => {
  it('one take in the middle, two at the ends, many a step apart', () => {
    expect(stepXs(1, 34, 352)).toEqual([193]);
    expect(stepXs(2, 34, 352)).toEqual([34, 352]);
    expect(stepXs(4, 34, 352)).toEqual([34, 140, 246, 352]);
  });

  it('no two dots of any number of takes touch on an SE, down to small beads', () => {
    for (const n of [2, 3, 6, 10, 20, 40]) {
      const xs = stepXs(n, 34, 335);
      const step = xs[1] - xs[0];
      expect(2 * dotRadius(step)).toBeLessThan(step);
      expect(Math.max(...xs)).toBe(335);
    }
    expect(dotRadius(1)).toBe(1.5);
  });
});

/** The chart's dots as drawn: where each is, oldest first. */
function dots(ats: number[], width = 343, accuracy: (i: number) => number = () => 0.985) {
  const view = render(<AccuracyChart points={ats.map((a, i) => ({ at: a, accuracy: accuracy(i) }))} width={width} now={NOW} />);
  const found = view.UNSAFE_queryAllByType(Circle).map((c) => ({ x: c.props.cx as number, y: c.props.cy as number, r: c.props.r as number }));
  return { view, dots: found, line: view.UNSAFE_queryAllByType(Path)[0]?.props.d as string | undefined };
}
const label = (id: 'from' | 'to') => screen.queryByTestId(`progress-chart-${id}`, all)?.props.children ?? null;

describe('AccuracyChart', () => {
  it('no takes: nothing is drawn', () => {
    expect(dots([]).view.toJSON()).toBeNull();
  });

  it('one take: its dot in the middle of the plot, its time under it', () => {
    const { dots: d } = dots([NOW - MIN]);
    expect(d).toHaveLength(1);
    expect(d[0].x).toBeCloseTo((34 + 335) / 2);
    expect([label('from'), label('to')]).toEqual(['7:29 PM', null]);
    expect(StyleSheet.flatten(screen.getByTestId('progress-chart-from', all).parent?.parent?.props.style)).toMatchObject({ justifyContent: 'center' });
  });

  // Board 17's account: An-Naml 23–24 twice, four minutes apart, drawn as one dot in an empty chart.
  it('two takes minutes apart: two dots at the ends of one line, their times under them', () => {
    const { dots: d, line } = dots([NOW - 4 * MIN, NOW]);
    expect(d.map((p) => p.x)).toEqual([34, 335]);
    expect(d[1].r).toBeGreaterThan(d[0].r);
    expect(line).toBe(`M34.0,${d[0].y.toFixed(1)} L335.0,${d[1].y.toFixed(1)}`);
    expect([label('from'), label('to')]).toEqual(['7:26 PM', '7:30 PM']);
  });

  it('takes over many days keep their dates', () => {
    dots([at(2026, 10, 2, 9, 0), at(2026, 10, 12, 9, 0), NOW - MIN]);
    expect([label('from'), label('to')]).toEqual(['2 Nov', 'Today']);
  });

  it.each([3, 6, 13, 40, 120])('%i takes of one evening: a dot each, in order, all inside the plot', (n) => {
    const { dots: d } = dots(Array.from({ length: n }, (_, i) => NOW - (n - i) * 1000), 343, (i) => (i % 2 ? 0.2 : 1));
    expect(d).toHaveLength(n);
    d.forEach((p, i) => {
      if (i > 0) expect(p.x).toBeGreaterThan(d[i - 1].x);
      expect(p.x).toBeGreaterThanOrEqual(34);
      expect(p.x).toBeLessThanOrEqual(335);
      expect(p.y).toBeGreaterThanOrEqual(10);
      expect(p.y).toBeLessThanOrEqual(122);
    });
  });

  it('the labels run left to right in Arabic too, under their dots (the plot isn’t mirrored)', () => {
    dots([NOW - 4 * MIN, NOW]);
    expect(StyleSheet.flatten(screen.getByTestId('progress-chart-from', all).parent?.parent?.props.style)).toMatchObject({ direction: 'ltr', justifyContent: 'space-between' });
  });
});
