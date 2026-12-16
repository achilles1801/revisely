// A text that shrinks to fit (React Native's adjustsFontSizeToFit), for every one in the app: nothing else names that prop
// (__tests__/shrinkToFit.test).
//
// On an iPhone of three pixels a point, its box could come out a millionth of a point shorter than its line: a place in thirds of a
// point isn't exact in the layout's single precision (Yoga's PixelGrid.cpp, a text whose height is whole pixels). The line then
// never "fits", and with a fixed line height no smaller font helps, so iOS went down to its smallest, 4 points, whatever
// minimumFontScale says (NSTextStorage+FontScaling.m). It happened at 4 to 10% of the places in a screen's first 512 points, at the
// normal text size too (Nov 30 2026: Gaps' "2 days" on a Pro Max, and a board of 446 such texts, 25 of them). With a tenth of a
// point under the text its height isn't whole pixels, the box is rounded up, and the line always fits; given back by the margin, so
// nothing moves.
import { PixelRatio, Platform, StyleSheet, type StyleProp, type TextProps, type TextStyle } from 'react-native';

const UNDER = 0.1;
const points = (...values: unknown[]): number => (values.find((v) => typeof v === 'number') as number | undefined) ?? 0;

/** The style of a text that shrinks to fit: its own, with the tenth of a point under it where a phone needs it. */
export function roomToFit(style: StyleProp<TextStyle>): StyleProp<TextStyle> {
  if (Platform.OS !== 'ios' || PixelRatio.get() < 3) return style;
  const s = StyleSheet.flatten(style) ?? {};
  return [
    style,
    {
      paddingBottom: points(s.paddingBottom, s.paddingVertical, s.padding) + UNDER,
      marginBottom: points(s.marginBottom, s.marginVertical, s.margin) - UNDER,
    },
  ];
}

/** On a Text: `{...shrinkToFit(style)}` in place of its `style`, with its numberOfLines and minimumFontScale. */
export function shrinkToFit(style: StyleProp<TextStyle>): Pick<TextProps, 'adjustsFontSizeToFit' | 'style'> {
  return { adjustsFontSizeToFit: true, style: roomToFit(style) };
}
