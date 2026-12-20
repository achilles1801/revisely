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

// Probe only (branch probe/android-tabs-hermes, never merged): Hermes' sampling profiler around each tab tap, through
// the Sentry native module the build already has. From the tap for WINDOW_MS, then summed here and logged: what the JS
// thread ran (self and inclusive samples by function, the heaviest stacks), for the busy part after the tap and for the
// quiet part before the next one.
const WINDOW_MS = 3600;
const BUSY_MS = 1800;
const QUIET_FROM_MS = 2400;
let profiling = false;
let continuous = false;
let taps = 0;

type Frame = { name?: string; category?: string; parent?: number; line?: string; column?: string };
type Sample = { ts: string; sf: number; tid?: string };

function nameOf(f: Frame | undefined): string {
  if (!f) return '?';
  const raw = f.name ?? '?';
  const paren = raw.indexOf('(');
  const fn = paren > 0 ? raw.slice(0, paren) : raw;
  // An anonymous function is told apart by where it is.
  if (fn === '' || fn === 'anonymous' || fn === '(anonymous)') return f.line || f.column ? `anon@${f.line ?? '?'}:${f.column ?? '?'}` : `anon@${raw.slice(-28)}`;
  return f.category && f.category !== 'JavaScript' ? `${fn}[${f.category}]` : fn;
}

function summarize(label: string, samples: Sample[], frames: Record<string, Frame>, stepMs: number): void {
  const self = new Map<string, number>();
  const incl = new Map<string, number>();
  const stacks = new Map<string, number>();
  let idle = 0;
  for (const s of samples) {
    const chain: string[] = [];
    let id: number | undefined = s.sf;
    let guard = 0;
    while (id != null && frames[String(id)] && guard++ < 400) {
      chain.push(nameOf(frames[String(id)]));
      id = frames[String(id)].parent;
    }
    const leaf = chain[0] ?? '?';
    if (chain.length <= 1 || leaf.startsWith('[root]') || chain.includes('probeWindow')) {
      idle++;
      continue;
    }
    self.set(leaf, (self.get(leaf) ?? 0) + 1);
    for (const n of new Set(chain)) incl.set(n, (incl.get(n) ?? 0) + 1);
    const key = chain.slice(0, 14).reverse().join('>');
    stacks.set(key, (stacks.get(key) ?? 0) + 1);
  }
  const top = (m: Map<string, number>, n: number) =>
    [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k}=${Math.round(v * stepMs)}`);
  const busy = samples.length - idle;
  console.log(`PHOT ${label} samples ${samples.length} busy ${busy} busyMs ${Math.round(busy * stepMs)} stepMs ${stepMs.toFixed(1)}`);
  if (continuous && busy * stepMs < 25) return;
  const lines = (tag: string, items: string[], per: number) => {
    for (let i = 0; i < items.length; i += per) console.log(`PHOT ${label} ${tag} ${items.slice(i, i + per).join(' | ')}`);
  };
  lines('SELF', top(self, 40), 8);
  lines('INCL', top(incl, 80), 8);
  for (const [k, v] of [...stacks].sort((a, b) => b[1] - a[1]).slice(0, 14)) {
    console.log(`PHOT ${label} STACK ${Math.round(v * stepMs)} ${k}`.slice(0, 900));
  }
}

/** A tab was tapped: profile the JS thread from here. */
export function profileTap(tab: string): void {
  if (profiling || continuous) return;
  let native: { startProfiling?: (platform: boolean) => { started?: boolean; error?: string }; stopProfiling?: () => { profile?: string; error?: string } } | undefined;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    native = require('@sentry/react-native/dist/js/wrapper').getRNSentryModule();
  } catch (err) {
    console.log(`PHOT no module ${String(err)}`);
    return;
  }
  if (!native?.startProfiling || !native.stopProfiling) {
    console.log('PHOT no profiler');
    return;
  }
  const n = ++taps;
  const started = native.startProfiling(false);
  if (!started?.started) {
    console.log(`PHOT start failed ${started?.error ?? ''}`);
    return;
  }
  profiling = true;
  const t0 = performance.now();
  setTimeout(() => {
    try {
      const out = native!.stopProfiling!();
      const took = performance.now() - t0;
      if (!out?.profile) {
        console.log(`PHOT stop failed ${out?.error ?? ''}`);
        return;
      }
      const parsed = JSON.parse(out.profile) as { samples?: Sample[]; stackFrames?: Record<string, Frame> };
      const all = parsed.samples ?? [];
      const frames = parsed.stackFrames ?? {};
      // The JS thread: the one with the most samples.
      const byTid = new Map<string, number>();
      for (const s of all) byTid.set(s.tid ?? '', (byTid.get(s.tid ?? '') ?? 0) + 1);
      const tid = [...byTid].sort((a, b) => b[1] - a[1])[0]?.[0];
      const mine = all.filter((s) => (s.tid ?? '') === tid);
      if (mine.length < 2) {
        console.log(`PHOT ${n}:${tab} no samples (${all.length})`);
        return;
      }
      const first = Number(mine[0].ts);
      const last = Number(mine[mine.length - 1].ts);
      const stepMs = (last - first) / 1000 / (mine.length - 1);
      const rel = (s: Sample) => (Number(s.ts) - first) / 1000;
      console.log(`PHOT ${n}:${tab} window ${took.toFixed(0)}ms span ${((last - first) / 1000).toFixed(0)}ms threads ${byTid.size} at ${t0.toFixed(0)}`);
      summarize(`${n}:${tab}:busy`, mine.filter((s) => rel(s) < BUSY_MS), frames, stepMs);
      summarize(`${n}:${tab}:quiet`, mine.filter((s) => rel(s) >= QUIET_FROM_MS), frames, stepMs);
    } catch (err) {
      console.log(`PHOT failed ${String(err)}`);
    } finally {
      profiling = false;
    }
  }, WINDOW_MS);
}

// Probe only (branch probe/android-taps): the same profile, all the time, in 2 s windows (a tap inside a sheet has no
// tab press to start from). Each window's samples are placed on performance.now's clock, so the logcat line's own time
// places them against the flow's taps.
const EVERY_MS = 2000;
export function startContinuousProfile(): void {
  if (continuous) return;
  let native: { startProfiling?: (platform: boolean) => { started?: boolean; error?: string }; stopProfiling?: () => { profile?: string; error?: string } } | undefined;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    native = require('@sentry/react-native/dist/js/wrapper').getRNSentryModule();
  } catch (err) {
    console.log(`PHOT no module ${String(err)}`);
    return;
  }
  if (!native?.startProfiling || !native.stopProfiling) {
    console.log('PHOT no profiler');
    return;
  }
  continuous = true;
  native.startProfiling(false);
  let lastEnd = performance.now();
  let n = 0;
  setInterval(function probeWindow() {
    try {
      const out = native!.stopProfiling!();
      const now = performance.now();
      native!.startProfiling!(false);
      if (!out?.profile) return;
      const parsed = JSON.parse(out.profile) as { samples?: Sample[]; stackFrames?: Record<string, Frame> };
      const all = parsed.samples ?? [];
      const frames = parsed.stackFrames ?? {};
      const byTid = new Map<string, number>();
      for (const s of all) byTid.set(s.tid ?? '', (byTid.get(s.tid ?? '') ?? 0) + 1);
      const tid = [...byTid].sort((a, b) => b[1] - a[1])[0]?.[0];
      const mine = all.filter((s) => (s.tid ?? '') === tid);
      const from = lastEnd;
      lastEnd = now;
      if (mine.length < 2) return;
      const first = Number(mine[0].ts);
      const last = Number(mine[mine.length - 1].ts);
      const stepMs = (last - first) / 1000 / (mine.length - 1);
      const at = (s: Sample) => now - (last - Number(s.ts)) / 1000;
      const kept = mine.filter((s) => at(s) > from);
      const w = ++n;
      console.log(`PHOT w${w} from ${from.toFixed(0)} to ${now.toFixed(0)} samples ${kept.length} of ${mine.length} stepMs ${stepMs.toFixed(1)} took ${(performance.now() - now).toFixed(0)}`);
      summarize(`w${w}`, kept, frames, stepMs);
    } catch (err) {
      console.log(`PHOT failed ${String(err)}`);
    }
  }, EVERY_MS);
}
