// What the emulators were doing when a wait ran out (Phone.until), in the log at that moment: whether each answers, and the
// Firestore emulator's memory and threads. On Dec 1 2026 it answered nobody for two minutes in a second run, three tests timed
// out, and nothing said why (run 46542551472; scenario-flakes.md, 14).
import { execFileSync } from 'child_process';
import { writeSync } from 'fs';
import os from 'os';

/** A command's output, or null when it couldn't run, failed or took longer than `ms`. */
export type Run = (command: string, args: string[], ms: number) => string | null;

const run: Run = (command, args, ms) => {
  try {
    return execFileSync(command, args, { encoding: 'utf8', timeout: ms, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
};

/** A frame a stack is cut at, and as many groups of threads as are worth reading. */
const FRAMES = 14;
const GROUPS = 40;

/** jcmd's Thread.print, with the threads that are doing the same thing together: "3 threads: RUNNABLE", one's name, its stack. */
export function groupThreads(dump: string): string {
  const groups = new Map<string, string[]>();
  for (const block of dump.split(/\n\s*\n/)) {
    const name = /^"([^"]+)"/.exec(block.trim())?.[1];
    const state = /java\.lang\.Thread\.State: (\S+)/.exec(block)?.[1];
    if (!name || !state) continue;
    const stack = block
      .split('\n')
      .filter((l) => /^\s+(at |- (waiting|locked|parking|blocked))/.test(l))
      .map((l) => l.trim().replace(/<0x[0-9a-f]+>/g, '<…>'))
      .slice(0, FRAMES);
    const key = [state, ...stack].join('\n    ');
    groups.set(key, [...(groups.get(key) ?? []), name]);
  }
  const all = [...groups];
  // What is running or held up first: a thread waiting for work says nothing.
  const rank = ([key]: [string, string[]]) => (key.startsWith('BLOCKED') ? 0 : key.startsWith('RUNNABLE') ? 1 : 2);
  const shown = all.sort((a, b) => rank(a) - rank(b) || b[1].length - a[1].length).slice(0, GROUPS);
  const left = all.length - shown.length;
  return [
    ...shown.map(([key, names]) => `  ${names.length} thread${names.length === 1 ? '' : 's'} (${names[0]}): ${key}`),
    ...(left > 0 ? [`  and ${left} more groups`] : []),
    /Found .* deadlock/.exec(dump)?.[0] ?? '  no deadlock found by Java',
  ].join('\n');
}

const port = (host: string | undefined) => host?.split(':')[1];

export function emulatorState(exec: Run = run): string {
  const lines: string[] = [`load ${os.loadavg().map((n) => n.toFixed(1)).join(' ')} on ${os.cpus().length} processors, ${Math.round(os.freemem() / 1e6)} MB free`];
  const hosts: [string, string | undefined][] = [
    ['Firestore', process.env.FIRESTORE_EMULATOR_HOST],
    ['Auth', process.env.FIREBASE_AUTH_EMULATOR_HOST],
    ['Functions', process.env.REVISELY_FUNCTIONS_EMULATOR],
  ];
  for (const [name, host] of hosts) {
    if (!host) continue;
    const answer = exec('curl', ['-s', '-o', '/dev/null', '-m', '5', '-w', '%{http_code} in %{time_total} s', `http://${host}/`], 7_000);
    lines.push(`${name} emulator: ${answer ? `answers (${answer})` : 'no answer in 5 s'}`);
  }
  const pid = exec('pgrep', ['-f', `cloud-firestore-emulator.*--port[= ]${port(process.env.FIRESTORE_EMULATOR_HOST) ?? ''}`], 5_000)?.trim().split('\n')[0];
  if (!pid) return [...lines, 'the Firestore emulator’s process was not found'].join('\n');
  // Each asks Java itself: one that doesn't answer is busy collecting garbage, or stopped whole.
  const heap = exec('jcmd', [pid, 'GC.heap_info'], 10_000);
  lines.push(`its memory: ${heap ? heap.trim().split('\n').slice(1).map((l) => l.trim()).join('; ') : 'Java did not answer in 10 s'}`);
  const gc = exec('jstat', ['-gcutil', pid], 10_000);
  lines.push(`its garbage collection: ${gc ? gc.trim().split('\n').map((l) => l.trim().replace(/\s+/g, ' ')).join(' | ') : 'not read'}`);
  const threads = exec('jcmd', [pid, 'Thread.print', '-l'], 15_000);
  lines.push(threads ? `its threads:\n${groupThreads(threads)}` : 'its threads: Java did not answer in 15 s');
  return lines.join('\n');
}

/** At most this many times in a test file: a stall fails one test after another, and the first ones say it. */
const TIMES = 2;

/** Writes it to the log now, whatever Jest keeps for later. Never fails, and never the reason a test does. */
export function sayEmulatorState(what: string, say: (text: string) => void = (text) => void writeSync(2, text)): void {
  const g = globalThis as { __emulatorStateSaid?: number };
  if ((g.__emulatorStateSaid ?? 0) >= TIMES) return;
  g.__emulatorStateSaid = (g.__emulatorStateSaid ?? 0) + 1;
  try {
    say(`\n── Waited in vain for ${what}; the emulators:\n${emulatorState()}\n──\n`);
  } catch {
    // Only a note.
  }
}
