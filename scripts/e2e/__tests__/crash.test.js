// Crash reports of the iOS app (.maestro/run.sh): until Nov 29 2026 none was kept, so an app that crashed and whose flow
// passed on the retry left only a warning about a screen that wasn't there.
//
// run.sh runs here against a stand-in maestro that "crashes" by writing a report as macOS does.

const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const RUN = path.join(__dirname, '..', '..', '..', '.maestro', 'run.sh');
const ASKED = 'UIKitApplication:com.revisionbuddy.app[1234][rb-legacy]';

/** Runs one flow that fails its first attempt and passes its second; `maestro` is what the first attempt does besides. */
function run({ crashes = false, running = false, platform = 'ios' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-crash-'));
  const reports = path.join(dir, 'reports');
  fs.mkdirSync(reports);
  // A report from before the run, on a developer's Mac.
  const old = path.join(reports, 'Revisely-2020-01-01-000000.ips');
  fs.writeFileSync(old, 'old');
  fs.utimesSync(old, 1577836800, 1577836800);
  const fake = path.join(dir, 'maestro');
  fs.writeFileSync(
    fake,
    `#!/usr/bin/env bash
case "$*" in *warm-up.yaml*) exit 0 ;; esac
[ -e "${dir}/tried" ] && exit 0
touch "${dir}/tried"
${crashes ? `echo report > "${reports}/Revisely-2026-11-29-111657.ips"; echo other > "${reports}/Safari-2026-11-29-111657.ips"` : ''}
exit 1
`,
    { mode: 0o755 },
  );
  fs.writeFileSync(path.join(dir, 'curl'), '#!/usr/bin/env bash\nexit 0\n', { mode: 0o755 });
  fs.writeFileSync(path.join(dir, 'adb'), '#!/usr/bin/env bash\nexit 0\n', { mode: 0o755 });
  fs.writeFileSync(
    path.join(dir, 'xcrun'),
    `#!/usr/bin/env bash\ncase "$*" in *launchctl*) ${running ? `echo "1 0 ${ASKED}"` : 'true'} ;; esac\nexit 0\n`,
    { mode: 0o755 },
  );
  const flow = path.join(dir, '99-flow.yaml');
  fs.writeFileSync(flow, 'appId: com.revisionbuddy.app\n---\n- launchApp\n');
  const env = { ...process.env, MAESTRO: fake, E2E_DEVICE: 'test-device', E2E_OUTPUT: path.join(dir, 'out'), E2E_RETRIES: '1' };
  env.E2E_CRASH_REPORTS = reports;
  env.E2E_CRASH_WAIT = '0';
  env.PATH = `${dir}:${env.PATH}`;
  env.GITHUB_ACTIONS = 'true';
  delete env.CI;
  delete env.GITHUB_STEP_SUMMARY;
  delete env.E2E_REPEAT;
  const started = Date.now();
  const { stdout, status } = spawnSync('bash', [RUN, platform, flow], { env, encoding: 'utf8' });
  const list = (d) => (fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.ips')) : []);
  const out = path.join(dir, 'out', platform);
  const result = {
    stdout,
    status,
    attempt: list(path.join(out, '99-flow')),
    all: list(path.join(out, 'crashes')),
    kept: fs.existsSync(path.join(out, 'crashes', 'attempt-failed')),
    ms: Date.now() - started,
  };
  fs.rmSync(dir, { recursive: true, force: true });
  return result;
}

describe('the app’s crash reports', () => {
  it('are kept with the attempt and named, though the flow passed on its retry', () => {
    const r = run({ crashes: true });
    expect(r.status).toBe(0);
    expect(r.attempt).toEqual(['Revisely-2026-11-29-111657.ips']);
    expect(r.all).toEqual(['Revisely-2026-11-29-111657.ips']);
    expect(r.kept).toBe(true);
    expect(r.stdout).toContain("the app wasn't running when this attempt failed");
    expect(r.stdout).toContain('::warning title=E2E ios: the app crashed::1 crash report(s)');
  });

  it('none when nothing crashed: a report from before the run is not this run’s', () => {
    const r = run({ running: true });
    expect([r.attempt, r.all, r.kept]).toEqual([[], [], false]);
    expect(r.stdout).not.toContain('crashed');
    expect(r.stdout).not.toContain("wasn't running");
  });

  it('a report written after its attempt was saved is still kept at the end', () => {
    const r = run({ crashes: true, running: true });
    expect([r.attempt, r.all]).toEqual([[], ['Revisely-2026-11-29-111657.ips']]);
  });

  it('Android keeps its own log, no reports', () => {
    const r = run({ crashes: true, platform: 'android' });
    expect([r.attempt, r.all]).toEqual([[], []]);
  });
});
