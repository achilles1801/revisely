// The mark of a day worked on (BEHAVIOUR.md MEM-19, Revisely Dev): a ring of dots, whole and even at every size it is drawn.
import React from 'react';
import { render } from '@testing-library/react-native';
import { DottedRing } from '../DottedRing';

it.each([[9, 1.5], [11, 1.6], [26, 2], [32.5, 2], [36, 2]])('[MEM-19] %d across, %d thick: a whole number of dots, none touching the next', (size, width) => {
  const { UNSAFE_root } = render(<DottedRing size={size} width={width} color="#624BD5" />);
  const circle = UNSAFE_root.findAll((n: any) => n.props.strokeDasharray != null && n.props.r != null)[0].props;
  const [dot, gap] = String(circle.strokeDasharray).split(/[ ,]+/).map(Number);
  const around = 2 * Math.PI * Number(circle.r);
  expect(around / (dot + gap)).toBeCloseTo(Math.round(around / (dot + gap)), 3);
  // A dot's round ends are half its width each way.
  expect(gap).toBeGreaterThan(width * 1.3);
  expect(Math.round(around / (dot + gap))).toBeGreaterThanOrEqual(6);
  expect(Number(circle.r) + width / 2).toBeCloseTo(size / 2, 5);
});
