// The mark of a day worked on with nothing marked (MEM-19, Revisely Dev; Majd, Nov 30 2026: "its own thing like maybe a different
// color or something"): a ring of dots, the break's dots on Home, wherever it is drawn (the timeline, the week, the calendar and its
// key, the day). A whole ring read as a revision's, nearly done.

import React from 'react';
import Svg, { Circle } from 'react-native-svg';

/** Between two dots' middles, in strokes. */
const STEP = 2;

export function DottedRing({ size, color, width = 2, testID }: { size: number; color: string; width?: number; testID?: string }) {
  const r = (size - width) / 2;
  const around = 2 * Math.PI * r;
  // A whole number of dots, so the last is as far from the first as from the one before.
  const dots = Math.max(6, Math.round(around / (width * STEP)));
  return (
    <Svg width={size} height={size} testID={testID}>
      <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeDasharray={`0.1 ${around / dots - 0.1}`} />
    </Svg>
  );
}
