// The native module of Recite on the phone (modules/recite-engine): the engine, the pack's reader and its self-check.
// Revisely Dev's builds and, once on-device Recite is released, the store app's (release/onDeviceRecite) load it; null
// otherwise, in builds from before it and in tests that don't mock it. The bench and Test Lab stay Revisely Dev's
// (benchRun's benchEngine).

import { onDeviceReciteOn } from '../release/onDeviceRecite';

export type EngineModule = typeof import('../../../modules/recite-engine');
export type NativeEngine = NonNullable<EngineModule['default']>;

export function engineModule(): NativeEngine | null {
  if (!onDeviceReciteOn()) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (require('../../../modules/recite-engine') as EngineModule).default ?? null;
  } catch {
    return null;
  }
}
