// What the phone does with a text size that isn't the normal one, where that isn't simply drawing it larger.

import { useSyncExternalStore } from 'react';
import { Dimensions, PixelRatio, Platform } from 'react-native';

/**
 * iOS at three pixels a point, at a text size other than the normal one, where a text's height is seldom a whole number of
 * points: a height in thirds isn't exact in the layout's arithmetic, and past 512 points it can come out a pixel short
 * (Yoga's PixelGrid.cpp floors a text's end when its height is a whole number of pixels, and 1462.9998 isn't 1463). The last
 * line then doesn't fit by that pixel, and iOS draws what it held over the line before: on Home at the largest text 2:201
 * had no "al-akhirati hasanah" (found Nov 30 2026).
 */
export const losesAPixel = (): boolean => Platform.OS === 'ios' && PixelRatio.get() >= 3 && Math.abs(PixelRatio.getFontScale() - 1) > 0.001;

const onTextSize = (changed: () => void): (() => void) => {
  const sub = Dimensions.addEventListener('change', changed);
  return () => sub.remove();
};

/**
 * The phone's text size, kept up with while the app runs. ThemeProvider asks for it, so that everything drawn with the theme is
 * drawn again when it changes: iOS lays text out at its new size by itself, with the styles of the old one.
 */
export const useFontScale = (): number => useSyncExternalStore(onTextSize, () => PixelRatio.getFontScale());
