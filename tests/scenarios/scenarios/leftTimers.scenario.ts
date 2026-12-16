// The suite's own: a timer a test file leaves pending dies with the file (harness/environment.js). Before Dec 10 2026
// one fired in the next file's time, in a torn-down module registry: the Recite speed check's 20 s wait after a take
// (src/lib/onDevice/speedCheck.ts) threw "import a file after the Jest environment has been torn down" in CI's shards.
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

it('a timeout and an interval a file leaves behind never run once the next file has started', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'left-timers-'));
  const mark = (name: string) => path.join(dir, name);
  fs.writeFileSync(
    path.join(dir, 'a.test.js'),
    `const fs = require('fs');
it('leaves a timeout and an interval behind', () => {
  setTimeout(() => fs.writeFileSync(${JSON.stringify(mark('timeout'))}, 'fired'), 300);
  setInterval(() => fs.writeFileSync(${JSON.stringify(mark('interval'))}, 'fired'), 300);
});
it('still has its own timers inside the file', () => new Promise((done) => setTimeout(done, 10)));
`,
  );
  // The next file runs long enough for both to have fired, in the same process.
  fs.writeFileSync(path.join(dir, 'b.test.js'), "it('runs on after the first file', () => new Promise((r) => setTimeout(r, 1500)));\n");
  const environment = path.resolve(__dirname, '../harness/environment.js');
  fs.writeFileSync(
    path.join(dir, 'jest.config.js'),
    `module.exports = { rootDir: ${JSON.stringify(dir)}, testEnvironment: ${JSON.stringify(environment)}, transform: {} };\n`,
  );
  const jest = require.resolve('jest/bin/jest', { paths: [path.resolve(__dirname, '../../..')] });
  const run = spawnSync(process.execPath, [jest, '--config', path.join(dir, 'jest.config.js'), '--runInBand', '--forceExit'], {
    cwd: dir,
    encoding: 'utf8',
    timeout: 60_000,
  });
  const fired = ['timeout', 'interval'].filter((name) => fs.existsSync(mark(name)));
  fs.rmSync(dir, { recursive: true, force: true });
  expect(run.stderr).toContain('Tests:       3 passed, 3 total');
  expect(fired).toEqual([]);
});
