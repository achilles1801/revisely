// When the Ramadan theme's endless motion (the falling light, the lanterns' swing, the string lights' twinkle) stays
// still: with Reduce Motion, and always on Android (BEHAVIOUR.md THEME-1). On Android, Reanimated 4 commits the whole
// view tree for every frame of an animated style (its fast path, ANDROID_SYNCHRONOUSLY_UPDATE_UI_PROPS, is a native flag
// we don't set), so some 28 animations that never end made every screen slow: Majd's Nothing phone, the store app, the
// day the theme was turned on for everyone (Dec 18 2026: "INCREDIBLY slow and laggy almost unusable"). Still, it's
// drawn just the same.

import { Platform } from 'react-native';
import { useReduceMotion } from '../../design/motion';

export function useRamadanStill(): boolean {
  const reduceMotion = useReduceMotion();
  return reduceMotion || Platform.OS === 'android';
}
