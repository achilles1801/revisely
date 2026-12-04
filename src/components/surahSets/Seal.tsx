// A juz's seal (SEAL-2, SEAL-5): an eight-pointed star with the juz's number. Gold once the juz is whole; dashed gold for the one he is
// memorizing in (with none chosen, the one his picks would seal next), traced as far as it is memorized; an outline traced in gold as far round as the juz is memorized; else a faint outline. The Qur'an seal is
// sixteen points with «القرآن» in it.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Polygon, Stop } from 'react-native-svg';
import { useTheme } from '../../context/ThemeContext';
import { formatNumber } from '../../i18n';
import { SEAL_GOLD } from '../../theme/seal';
import { arabicV2 } from '../../theme/v2';
import { Text } from '../v2/Text';

export type SealState = 'gold' | 'next' | 'part' | 'off';
export const GOLD = SEAL_GOLD;

function star(c: number, r: number, k: number, inner: number): { points: string; length: number } {
  const pts: [number, number][] = [];
  for (let i = 0; i < 2 * k; i++) {
    const t = (Math.PI / k) * i - Math.PI / 2;
    const rr = i % 2 ? r * inner : r;
    pts.push([c + rr * Math.cos(t), c + rr * Math.sin(t)]);
  }
  let length = 0;
  pts.forEach(([x, y], i) => {
    const [nx, ny] = pts[(i + 1) % pts.length];
    length += Math.hypot(nx - x, ny - y);
  });
  return { points: pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' '), length };
}

const gradient = (id: string) => (
  <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
    <Stop offset="0" stopColor={GOLD.hi} />
    <Stop offset="0.35" stopColor={GOLD.mid} />
    <Stop offset="0.6" stopColor={GOLD.lo} />
    <Stop offset="1" stopColor={GOLD.top} />
  </LinearGradient>
);

export function Seal({ juz, size, state, frac = 0, testID }: { juz: number; size: number; state: SealState; frac?: number; testID?: string }) {
  const { palette, isDark } = useTheme();
  const c = size / 2;
  const { points, length } = star(c, c - 2, 8, 0.8);
  const inner = star(c, (c - 2) * 0.72, 8, 0.8).points;
  const id = `seal${juz}`;
  const gold = state === 'gold';
  const ink = gold ? GOLD.ink : state === 'next' ? (isDark ? GOLD.mid : GOLD.nextOnLight) : palette.secondary;
  return (
    <View style={{ width: size, height: size }} testID={testID}>
      <Svg width={size} height={size}>
        <Defs>{gradient(id)}</Defs>
        <Polygon
          points={points}
          fill={gold ? `url(#${id})` : isDark ? GOLD.face.dark : GOLD.face.light}
          stroke={gold ? GOLD.edge : state === 'next' ? GOLD.mid : palette.outline}
          strokeWidth={state === 'next' ? 1.4 : 1}
          strokeLinejoin="round"
          strokeDasharray={state === 'next' ? '3 3' : undefined}
        />
        {(state === 'part' || state === 'next') && frac > 0 ? (
          <Polygon points={points} fill="none" stroke={`url(#${id})`} strokeWidth={2.2} strokeLinejoin="round" strokeDasharray={`${(length * frac).toFixed(1)} ${length.toFixed(1)}`} />
        ) : null}
        {gold ? <Polygon points={inner} fill="none" stroke={GOLD.inkLine} strokeWidth={0.8} /> : null}
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
        <Text style={{ fontSize: size * 0.32, lineHeight: size * 0.4, fontWeight: '700', color: ink }} maxFontSizeMultiplier={1} allowFontScaling={false}>
          {formatNumber(juz)}
        </Text>
      </View>
    </View>
  );
}

export function QuranSeal({ size, on, testID }: { size: number; on: boolean; testID?: string }) {
  const { palette } = useTheme();
  const c = size / 2;
  const outer = star(c, c - 3, 16, 0.86).points;
  const inner = star(c, (c - 3) * 0.8, 8, 0.8).points;
  return (
    <View style={{ width: size, height: size }} testID={testID}>
      <Svg width={size} height={size}>
        <Defs>{gradient('quranSeal')}</Defs>
        <Polygon points={outer} fill={on ? 'url(#quranSeal)' : 'none'} stroke={on ? GOLD.edge : palette.outline} strokeWidth={1.2} strokeDasharray={on ? undefined : '4 4'} />
        <Polygon points={inner} fill={on ? GOLD.quranInner : 'none'} stroke={on ? GOLD.mid : palette.outline} strokeWidth={1.2} />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
        <Text style={[arabicV2(size * 0.17, 1), { color: on ? GOLD.top : palette.secondary }]} maxFontSizeMultiplier={1}>
          {'القرآن' /* i18n-ignore (the seal's own word, in both languages) */}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center' } });
