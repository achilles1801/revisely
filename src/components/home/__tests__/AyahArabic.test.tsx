// Today's ayah never clips its pause marks (HOME-7): in Amiri a mark reaches 1.815x the size above the baseline, past
// arabicFullV2's line, and a Text draws only inside its own box. The room it adds moves nothing.
import React from 'react';
import { Platform, StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { AyahArabic, pauseMarkRoom, sideRoom } from '../feed/AyahArabic';
import { HOME_AYAHS } from '../../../lib/homeAyah';
import { AMIRI_PAUSE_MARK_ABOVE, amiriRoom, arabicFullV2 } from '../../../theme/v2';

const SIZE = 16;
/** The room Home leaves above the ayah (both Homes' wrap). */
const WRAP_TOP = 24;

describe('[HOME-7] today’s ayah has room for its pause marks', () => {
  // Up to iPhone's largest accessibility size, as React Native gives it (3.571): 18 pt of the 24 above.
  it.each([0.8, 1, 1.35, 2, 3.1, 3.571])('text ×%s: the line alone would clip a mark, with the room it fits, inside the space above', (scale) => {
    const line = amiriRoom(SIZE * scale, (arabicFullV2(SIZE).lineHeight as number) * scale).above;
    const ink = AMIRI_PAUSE_MARK_ABOVE * SIZE * scale;
    expect(line).toBeLessThan(ink);
    expect(line + pauseMarkRoom(SIZE, scale)).toBeGreaterThanOrEqual(ink);
    expect(pauseMarkRoom(SIZE, scale)).toBeLessThanOrEqual(WRAP_TOP);
  });

  it('grows upwards by as much as it moves up, so nothing under it moves, and shows the ayah whole', () => {
    const ayah = HOME_AYAHS.find((a) => a.sura === 13)!;
    render(<AyahArabic text={ayah.arabic} size={SIZE} testID="ayah" />);
    const style = StyleSheet.flatten(screen.getByTestId('ayah').props.style) as { paddingTop: number; marginTop: number };
    expect(style.paddingTop).toBeGreaterThan(0);
    expect(style.marginTop).toBe(-style.paddingTop);
    expect(screen.getByTestId('ayah').props.children).toBe(ayah.arabic);
  });
});

describe('[WORD-3] an ayah has room at its sides for the marks and tails past its lines’ ends', () => {
  it.each([undefined, 2])('at any size it is given inside and pulled back, so the lines keep their width and place (cap %s)', (max) => {
    for (const size of [16, 20, 28]) {
      const { unmount } = render(<AyahArabic text="إِنَّ شَانِئَكَ هُوَ ٱلْأَبْتَرُ" size={size} max={max} style={{ textAlign: 'right' }} testID="ayah" />);
      const style = StyleSheet.flatten(screen.getByTestId('ayah').props.style) as Record<string, number>;
      expect(style.paddingHorizontal).toBe(sideRoom(size, 2, max));
      expect(style.marginHorizontal).toBe(-style.paddingHorizontal);
      unmount();
    }
  });

  it('not on Android, whose text view draws nothing over a side padding: its lines break as they did', () => {
    const os = jest.replaceProperty(Platform, 'OS', 'android');
    render(<AyahArabic text="إِنَّ شَانِئَكَ هُوَ ٱلْأَبْتَرُ" size={28} testID="ayah" />);
    const style = StyleSheet.flatten(screen.getByTestId('ayah').props.style) as Record<string, number>;
    expect([style.paddingHorizontal, style.marginHorizontal]).toEqual([undefined, undefined]);
    os.restore();
  });

  it('no more than the verse sheet’s gutter at its largest text', () => {
    expect(sideRoom(28, 3.571, 2)).toBeLessThanOrEqual(16);
  });
});
