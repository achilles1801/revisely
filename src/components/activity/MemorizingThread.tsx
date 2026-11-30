// The timeline's one line (MEM-14, Revisely Dev), drawn behind its blocks (lib/memorizing/thread). It draws itself up to today once,
// as the page opens; with Reduce Motion it is simply there.

import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../../context/ThemeContext';
import { useReduceMotion } from '../../design/motion';
import { LOOSE, THICK, THIN, THREAD_WIDTH, type ThreadPart } from '../../lib/memorizing/thread';

const DRAW_MS = 650;

export function MemorizingThread({ parts, height }: { parts: readonly ThreadPart[]; height: number }) {
  const { palette } = useTheme();
  const reduce = useReduceMotion();
  // 1: not drawn; 0: all of it. A window that comes up from the bottom, its inside held still.
  const left = useRef(new Animated.Value(1)).current;
  const drawn = useRef(false);
  const ready = parts.length > 0 && height > 0;
  useEffect(() => {
    if (!ready) return;
    // Known a moment after the first frame: it stops a drawing that has begun.
    if (reduce) {
      drawn.current = true;
      left.stopAnimation();
      left.setValue(0);
      return;
    }
    if (drawn.current) return;
    drawn.current = true;
    Animated.timing(left, { toValue: 0, duration: DRAW_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [ready, reduce, left]);
  if (!ready) return null;
  const down = left.interpolate({ inputRange: [0, 1], outputRange: [0, height] });
  const up = left.interpolate({ inputRange: [0, 1], outputRange: [0, -height] });
  return (
    <View style={[styles.column, { height }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="memorizing-thread">
      <Animated.View style={[styles.window, { height, transform: [{ translateY: down }] }]}>
        <Animated.View style={{ transform: [{ translateY: up }] }}>
          <Svg width={THREAD_WIDTH} height={height}>
            {parts.map((p) => (
              <Path
                key={p.key}
                d={p.path}
                fill={p.kind === 'dot' ? palette.done : 'none'}
                stroke={p.kind === 'loose' ? palette.secondary : p.kind === 'ring' ? palette.accentText : palette.done}
                strokeWidth={p.kind === 'whole' ? THICK : p.kind === 'join' ? THIN : LOOSE}
                strokeLinecap="round"
                // Worked on is dotted as its days are; a break is looser.
                strokeDasharray={p.kind === 'loose' ? '0.1 5' : p.kind === 'hollow' ? '0.1 4' : undefined}
                testID={`thread-${p.kind}-${p.key}`}
              />
            ))}
          </Svg>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  column: { position: 'absolute', start: 0, top: 0, width: THREAD_WIDTH, overflow: 'hidden' },
  window: { overflow: 'hidden' },
});
