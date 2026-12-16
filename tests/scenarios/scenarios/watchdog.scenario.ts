// The suite's own: a run that stops moving, or nears CI's limit, fails naming each running file and its test
// (harness/watchdog.js), where GitHub's kill at the job's limit named nothing (Dec 10 2026, shard 3 of #1404).
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const { verdict, describe: running } = require('../harness/watchdog') as {
  verdict: (files: Map<string, Running>, now: number, deadline: number, limit?: number) => string | null;
  describe: (files: Map<string, Running>, now: number, root: string) => string[];
};

interface Running {
  fileSince: number;
  idleSince: number;
  test: string | null;
  testSince: number;
}

const NOW = 1_800_000_000_000;
const ago = (s: number) => NOW - s * 1000;
const file = (r: Partial<Running>): Running => ({ fileSince: ago(500), idleSince: ago(500), test: null, testSince: 0, ...r });

it('a test past the limit is named, with its file; one inside it, or a run before its deadline, goes on', () => {
  const files = new Map([
    ['/repo/tests/scenarios/scenarios/a.scenario.tsx', file({ test: 'A › marks the page', testSince: ago(400) })],
    ['/repo/tests/scenarios/scenarios/b.scenario.tsx', file({ idleSince: ago(30) })],
  ]);
  expect(verdict(files, NOW, 0, 420)).toBeNull();
  expect(verdict(files, NOW, NOW / 1000 + 60, 420)).toBeNull();
  expect(verdict(files, NOW, 0, 390)).toBe('a.scenario.tsx › A › marks the page has not moved for 400 s');
  expect(running(files, NOW, '/repo')).toEqual([
    'tests/scenarios/scenarios/a.scenario.tsx › A › marks the page: 400 s on this, 500 s in the file',
    'tests/scenarios/scenarios/b.scenario.tsx (between tests: its setup, a hook, or the end): 30 s on this, 500 s in the file',
  ]);
});

it('a file stuck between its tests (its setup, a hook) is named too; past the deadline the run is out of time', () => {
  expect(verdict(new Map([['/r/c.scenario.tsx', file({ idleSince: ago(430) })]]), NOW, 0, 420)).toBe('c.scenario.tsx between tests has not moved for 430 s');
  expect(verdict(new Map([['/r/d.scenario.tsx', file({ idleSince: ago(5) })]]), NOW, NOW / 1000 - 1, 420)).toBe('is out of time: the job’s limit is 90 s away');
  expect(verdict(new Map(), NOW, 0)).toBeNull();
});

it('a real Jest run whose test blocks its worker fails within seconds, naming the file and the test', () => {
  // A worker stuck in a loop: Jest's own timeout can't fire there, only the main process can see it.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'watchdog-'));
  const pidFile = path.join(dir, 'worker.pid');
  fs.writeFileSync(
    path.join(dir, 'stuck.test.js'),
    `it('waits for a page that never turns', () => { require('fs').writeFileSync(${JSON.stringify(pidFile)}, String(process.pid)); for (;;) {} });\n`,
  );
  fs.writeFileSync(path.join(dir, 'quick.test.js'), "it('passes', () => expect(1).toBe(1));\n");
  const watchdog = path.resolve(__dirname, '../harness/watchdog.js');
  fs.writeFileSync(
    path.join(dir, 'jest.config.js'),
    `module.exports = { rootDir: ${JSON.stringify(dir)}, testEnvironment: 'node', transform: {}, reporters: ['default', ${JSON.stringify(watchdog)}] };\n`,
  );
  const jest = require.resolve('jest/bin/jest', { paths: [path.resolve(__dirname, '../../..')] });
  const started = Date.now();
  const run = spawnSync(process.execPath, [jest, '--config', path.join(dir, 'jest.config.js'), '--maxWorkers=2'], {
    cwd: dir,
    encoding: 'utf8',
    timeout: 60_000,
    env: { ...process.env, REVISELY_SCENARIO_CASE_LIMIT_S: '2', REVISELY_SCENARIO_TICK_MS: '500', REVISELY_SCENARIO_DEADLINE: '' },
  });
  const worker = Number(fs.readFileSync(pidFile, 'utf8'));
  fs.rmSync(dir, { recursive: true, force: true });
  // The stuck worker went with the run: left behind, it would spin on after the shard.
  const alive = (pid: number) => {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  };
  // Up to 2 s for the system to reap it (a killed orphan answers until then).
  const until = Date.now() + 2000;
  while (alive(worker) && Date.now() < until) spawnSync('sleep', ['0.1']);
  const leftBehind = alive(worker);
  if (leftBehind) process.kill(worker, 'SIGKILL');
  expect(leftBehind).toBe(false);
  expect(run.status).toBe(1);
  expect(Date.now() - started).toBeLessThan(30_000);
  expect(run.stderr).toContain('::error title=Scenario run stuck.test.js › waits for a page that never turns has not moved for');
  expect(run.stderr).toMatch(/Still running:\n {2}stuck\.test\.js › waits for a page that never turns: \d+ s on this/);
});
