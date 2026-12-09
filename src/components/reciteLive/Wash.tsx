import React from 'react';
import { View } from 'react-native';
import type { Rect } from '../../lib/ayahBounds';
import { underOf, washOf } from '../../lib/reciteLive/wash';

/**
 * A highlight on a mushaf page, drawn as a soft pastel wash (lib/reciteLive/wash): a pill-shaped core in `colour`, its
 * edge fading out all round (a box shadow of the same colour, spread a little and blurred, so it fades smoothly from
 * the middle and neighbouring washes merge into one), no outline. Behind the ink it leaves the ink as it is; over a
 * hidden page's cover it marks the cover. `box` is the highlight's box in bounds space; `scale` the page's. `under`: a
 * Not clear's soft line under the word instead (RECITE-41, lib/reciteLive/wash's `underOf`).
 */
export function Wash({
  box,
  scale,
  colour,
  opacity,
  under = false,
  testID,
}: {
  box: Rect;
  scale: number;
  colour: string;
  opacity?: number;
  under?: boolean;
  testID?: string;
}) {
  const { core, spread, soft } = under ? underOf(box) : washOf(box);
  const height = (core.y1 - core.y0) * scale;
  return (
    <View
      testID={testID}
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: core.x0 * scale,
        top: core.y0 * scale,
        width: (core.x1 - core.x0) * scale,
        height,
        borderRadius: height / 2,
        backgroundColor: colour,
        boxShadow: [{ offsetX: 0, offsetY: 0, blurRadius: soft * scale, spreadDistance: spread * scale, color: colour }],
        ...(opacity == null ? null : { opacity }),
      }}
    />
  );
}
