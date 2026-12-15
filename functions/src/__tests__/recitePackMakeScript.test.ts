/**
 * Which backend Recite's pack maker writes to (functions/scripts/recite-pack-make.js; ONDEV-2): the dev project, or
 * production with --production (the store app's pack, 1.0.5). A key for the other project is refused before anything is
 * read or written, and a production pack must name the store app's App Check ids. The script, run as it is run.
 */
import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

const SCRIPT = path.join(__dirname, '..', '..', 'scripts', 'recite-pack-make.js');
let dir: string;

/** A service account file for a project: only its project_id is read before the refusal. */
function key(project: string): string {
  const file = path.join(dir, `${project}.json`);
  fs.writeFileSync(file, JSON.stringify({ project_id: project }));
  return file;
}

function run(args: string[], credentials: string) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH, HOME: dir, GOOGLE_APPLICATION_CREDENTIALS: credentials },
  });
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'recite-pack-make-'));
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('recite-pack-make.js: the dev backend, or production with --production', () => {
  it('[ONDEV-2] refuses production’s key without --production', () => {
    const r = run(['--make-current', 'v9em-0123456789ab'], key('revision-buddy-3a398'));
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('Without --production the pack goes to the dev backend only');
  });

  it('[ONDEV-2] refuses the dev key with --production, for every command', () => {
    for (const args of [['--make-current', 'v9em-0123456789ab'], ['--host', 'storage', 'v9em-0123456789ab']]) {
      const r = run(['--production', ...args], key('revisely-dev'));
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("--production needs production's admin key");
    }
  });

  it('[ONDEV-2] a production pack names the store app’s App Check ids', () => {
    // The check comes before any file is read, the lab's included.
    for (const args of [['--lab'], ['--id', 'v9em-0123456789ab', '--core', 'config.json=/nowhere/config.json']]) {
      const r = run(['--production', ...args], key('revision-buddy-3a398'));
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("--production needs --apps: the store app's App Check app ids");
    }
  });
});
