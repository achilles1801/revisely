// Probe only (branch probe/android-tabs-prof, never merged): React's profiling renderer (metro.config.js) reports
// each commit's render time; this logs the ones over 2 ms, the tab taps, the focus loads, and the JS thread's stalls.
import type { ProfilerOnRenderCallback } from 'react';

export const onProf: ProfilerOnRenderCallback = (id, phase, actual, base, start, commit) => {
  if (actual < 2) return;
  console.log(`PROF ${id} ${phase} ${actual.toFixed(1)} base ${base.toFixed(1)} at ${start.toFixed(0)} commit ${commit.toFixed(0)}`);
};

export function plog(what: string): void {
  console.log(`${what} at ${performance.now().toFixed(0)}`);
}

let watching = false;
export function startStallWatch(): void {
  if (watching) return;
  watching = true;
  let last = performance.now();
  setInterval(() => {
    const now = performance.now();
    const gap = now - last - 50;
    if (gap > 40) console.log(`PSTALL ${gap.toFixed(0)} from ${last.toFixed(0)}`);
    last = now;
  }, 50);
}
