// A Jest reporter that names what was running when a scenario run stops moving or runs out of time, instead of
// GitHub's kill at the job's limit, which names nothing (Dec 10 2026: shard 3 of #1404 was cancelled at 30 minutes
// three seconds after its last file passed, and the log couldn't say whether a test hung or the shard was just long).
// It runs in Jest's main process, so it still sees a worker whose event loop is stuck, where Jest's own testTimeout
// can't fire. Every 15 s it fails the run (exit 1, with each running file and its test) when:
// - one test, or the gap between a file's tests (its setup, a hook), has gone CASE_LIMIT_S without finishing: Jest's
//   own timeout (testTimeout, 180 s) would have failed a test that was only waiting, so this one is stuck;
// - the clock passes REVISELY_SCENARIO_DEADLINE (epoch seconds; scenarios.yml sets it 90 s before the job's limit).
// SIGINT and SIGTERM (a cancelled job) print the same list before Jest goes.
const { execFileSync } = require('child_process');
const path = require('path');

const CASE_LIMIT_S = Number(process.env.REVISELY_SCENARIO_CASE_LIMIT_S) || 420;
const TICK_MS = Number(process.env.REVISELY_SCENARIO_TICK_MS) || 15_000;

/** The processes `pid` started (Jest's workers; the emulators belong to scripts/emulators.sh, not to Jest). */
function children(pid) {
  try {
    return execFileSync('pgrep', ['-P', String(pid)], { encoding: 'utf8' }).split('\n').filter(Boolean).map(Number);
  } catch {
    return []; // none (pgrep exits 1)
  }
}

/** Seconds since `ms`, whole. */
const since = (ms, now) => Math.round((now - ms) / 1000);

/** What each running file is doing, one line each: its test (or "between tests"), and for how long. */
function describe(files, now, root) {
  return [...files.entries()].map(([file, f]) => {
    const where = path.relative(root, file);
    const what = f.test ? `› ${f.test}` : '(between tests: its setup, a hook, or the end)';
    return `${where} ${what}: ${since(f.test ? f.testSince : f.idleSince, now)} s on this, ${since(f.fileSince, now)} s in the file`;
  });
}

/** The reason to stop now, or null: a test (or a gap between tests) stuck past the limit, or the deadline passed. */
function verdict(files, now, deadline, limit = CASE_LIMIT_S) {
  for (const [file, f] of files) {
    const s = since(f.test ? f.testSince : f.idleSince, now);
    if (s > limit) return `${path.basename(file)} ${f.test ? `› ${f.test}` : 'between tests'} has not moved for ${s} s`;
  }
  if (deadline && now / 1000 > deadline) return 'is out of time: the job’s limit is 90 s away';
  return null;
}

class Watchdog {
  constructor(globalConfig) {
    this.root = globalConfig.rootDir;
    this.files = new Map();
    this.deadline = Number(process.env.REVISELY_SCENARIO_DEADLINE) || 0;
  }

  onRunStart() {
    this.started = Date.now();
    this.timer = setInterval(() => this.check(), TICK_MS);
    this.timer.unref();
    // Printed, then the signal again: `once` has taken this listener off, so the process goes as it would have.
    this.onSignal = (signal) => {
      this.print(`was stopped (${signal})`);
      process.kill(process.pid, signal);
    };
    process.once('SIGINT', this.onSignal);
    process.once('SIGTERM', this.onSignal);
  }

  onTestFileStart(test) {
    const now = Date.now();
    this.files.set(test.path, { fileSince: now, idleSince: now, test: null, testSince: 0 });
  }

  onTestCaseStart(test, info) {
    const f = this.files.get(test.path);
    if (f) Object.assign(f, { test: info.fullName, testSince: Date.now() });
  }

  onTestCaseResult(test) {
    const f = this.files.get(test.path);
    if (f) Object.assign(f, { test: null, idleSince: Date.now() });
  }

  onTestFileResult(test) {
    this.files.delete(test.path);
  }

  onRunComplete() {
    clearInterval(this.timer);
    process.off('SIGINT', this.onSignal);
    process.off('SIGTERM', this.onSignal);
  }

  print(why) {
    const now = Date.now();
    const lines = describe(this.files, now, this.root);
    console.error(`::error title=Scenario run ${why}::After ${Math.round((now - this.started) / 60_000)} min. Running: ${lines.join(' | ') || 'nothing'}`);
    console.error(['', `Scenario watchdog: the run ${why}. Still running:`, ...lines.map((l) => `  ${l}`), ''].join('\n'));
  }

  check() {
    const why = verdict(this.files, Date.now(), this.deadline);
    if (!why) return;
    this.print(why);
    // Jest's workers first: a stuck one outlives this process otherwise, spinning (found by its test, Dec 10 2026).
    for (const pid of children(process.pid)) {
      try {
        process.kill(pid, 'SIGKILL');
      } catch {
        // already gone
      }
    }
    process.exit(1);
  }
}

module.exports = Watchdog;
module.exports.verdict = verdict;
module.exports.describe = describe;
