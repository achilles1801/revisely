// scripts/emulators.sh gives each run's emulators a temporary folder of their own, and the command run beside them the caller's.
// The Storage emulator keeps its files under TMPDIR whatever its ports, and empties that folder when it stops: one session's run
// ending crashed another's (Nov 30 2026, seen on demand with two runs). A `firebase` standing in for the CLI says what it was given.
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

let dir;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emulators-temp-'));
  fs.mkdirSync(path.join(dir, 'root/scripts'), { recursive: true });
  fs.copyFileSync(path.join(__dirname, '..', 'emulators.sh'), path.join(dir, 'root/scripts/emulators.sh'));
  fs.writeFileSync(
    path.join(dir, 'firebase'),
    '#!/bin/bash\necho "emulators $TMPDIR"\nif [ "$1" = emulators:exec ]; then /bin/sh -c "${@: -1}"; fi\n',
    { mode: 0o755 },
  );
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

/** What the emulators and the command each had as TMPDIR. */
function run(mode, tmp, port) {
  const env = { ...process.env, PATH: `${dir}:${process.env.PATH}`, REVISELY_EMU_PORT_BASE: String(port), REVISELY_EMU_LOCK_DIR: dir };
  delete env.TMPDIR;
  if (tmp !== undefined) env.TMPDIR = tmp;
  const args = [path.join(dir, 'root/scripts/emulators.sh'), mode, 'storage,firestore', 'demo-revisely'];
  if (mode === 'exec') args.push('echo "command ${TMPDIR-unset} in $PWD"');
  const r = spawnSync('bash', args, { encoding: 'utf8', env, cwd: dir });
  const of = (who) => (r.stdout.match(new RegExp(`^${who} (.*)$`, 'm')) ?? [])[1];
  return { status: r.status, emulators: of('emulators'), command: of('command'), said: r.stderr };
}

it('a folder of the run’s own for the emulators, another for each run, and the caller’s for the command', () => {
  const mine = path.join(dir, "a folder's own");
  fs.mkdirSync(mine);
  const a = run('exec', mine, 47110);
  const b = run('exec', mine, 47110);
  for (const r of [a, b]) {
    expect({ status: r.status, said: r.said }).toMatchObject({ status: 0 });
    expect(r.emulators).not.toBe(mine);
    expect(fs.existsSync(path.join(r.emulators, 'firebase.json'))).toBe(true);
    // Where it was called from, with the caller's TMPDIR: Jest's cache is under it.
    expect(r.command).toBe(`${mine} in ${fs.realpathSync(dir)}`);
  }
  expect(a.emulators).not.toBe(b.emulators);
});

it('no TMPDIR: none for the command either; and emulators started on their own have their folder too', () => {
  expect(run('exec', undefined, 47120).command).toBe(`unset in ${fs.realpathSync(dir)}`);
  const started = run('start', '/tmp', 47120);
  expect(started.emulators).toMatch(/./);
  expect(started.emulators).not.toBe('/tmp');
});

it('short enough for the functions emulator’s sockets (103 characters)', () => {
  const { emulators } = run('exec', undefined, 47130);
  expect(`${emulators}/fire_emu_0123456789abcdef.sock`.length).toBeLessThanOrEqual(103);
});
