// A link on iOS is judged by whether the app got it (.maestro/scripts/ios-bin/xcrun). `simctl openurl` fails when
// SpringBoard hasn't answered in 10 s, and Maestro ends the flow on that though the link arrives moments later: 31-mark-card
// turned the nightly red on Dec 30 2026 with both links in the app's log, 13 and 11 s after they were sent.
//
// The wrapper runs here in front of a stand-in simctl; the last part runs run.sh, for what Maestro finds on its PATH.

const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.join(__dirname, '..', '..', '..');
const SHIM = path.join(root, '.maestro', 'scripts', 'ios-bin', 'xcrun');
const LINK = 'revisely://e2e/mark-card?on=cards';
const TIMED_OUT = `An error was encountered processing the command (domain=NSPOSIXErrorDomain, code=60):
The operation couldn’t be completed. Operation timed out`;

let dir;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-links-'));
  fs.mkdirSync(path.join(dir, 'app', 'Documents'), { recursive: true });
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const at = (agoS) => new Date(Date.now() - agoS * 1000).toISOString().slice(11, 23);
/** A line of the app's log (src/lib/e2e/log.ts), written `agoS` seconds ago. */
const appLog = (text, agoS = 0) =>
  fs.appendFileSync(
    path.join(dir, 'app', 'Documents', 'e2e-log.txt'),
    `${at(agoS)} [app 2026-11-03T12:00Z] log ${text}\n`,
  );

/** The real xcrun's stand-in: `openurl` ends as told, everything is recorded. */
function real({ says = '', status = 0 } = {}) {
  const file = path.join(dir, 'real-xcrun');
  fs.writeFileSync(path.join(dir, 'says'), says);
  fs.writeFileSync(
    file,
    `#!/usr/bin/env bash
printf '%s|' "$@" >> "${dir}/calls"; echo "TZ=\${SIMCTL_CHILD_TZ:-}" >> "${dir}/calls"
case "$2" in
  openurl) cat "${dir}/says" >&2; exit ${status} ;;
  get_app_container) echo "${dir}/app" ;;
  fails) exit 7 ;;
  *) echo "out of $2" ;;
esac
`,
    { mode: 0o755 },
  );
  return {
    ...process.env,
    E2E_XCRUN: file,
    E2E_LATE_LINKS: path.join(dir, 'late'),
    // The wrapper counts simctl's own 10 s, which the stand-in doesn't spend: 5 s in all.
    E2E_LINK_LIMIT: '-5',
    SIMCTL_CHILD_TZ: 'Asia/Kathmandu',
  };
}
const calls = () => fs.readFileSync(path.join(dir, 'calls'), 'utf8').trim().split('\n');
const late = () => (fs.existsSync(path.join(dir, 'late')) ? fs.readFileSync(path.join(dir, 'late'), 'utf8') : '');
const open = (env) => spawnSync(SHIM, ['simctl', 'openurl', 'UDID', LINK], { env, encoding: 'utf8' });

test('everything but a link goes to the real xcrun as it is: arguments, environment, output and status', () => {
  const env = real();
  const launch = spawnSync(SHIM, ['simctl', 'launch', 'UDID', 'com.revisionbuddy.app', '-e2eClock', 'a b'], {
    env,
    encoding: 'utf8',
  });
  expect(launch.stdout).toBe('out of launch\n');
  expect(spawnSync(SHIM, ['simctl', 'fails'], { env }).status).toBe(7);
  expect(calls()).toEqual([
    'simctl|launch|UDID|com.revisionbuddy.app|-e2eClock|a b|TZ=Asia/Kathmandu',
    'simctl|fails|TZ=Asia/Kathmandu',
  ]);
});

test('a link that opens is done at once, without asking the app', () => {
  expect(open(real()).status).toBe(0);
  expect(calls()).toHaveLength(1);
  expect(late()).toBe('');
});

test('any other error is the link’s failure, at once', () => {
  const r = open(real({ says: 'No devices are booted.', status: 149 }));
  expect(r.status).toBe(149);
  expect(r.stderr).toContain('No devices are booted.');
  expect(calls()).toHaveLength(1);
});

test('simctl gave up and the app gets the link a moment later: it opened, sent once, and the run says it was late', async () => {
  const child = spawn(SHIM, ['simctl', 'openurl', 'UDID', LINK], { env: real({ says: TIMED_OUT, status: 60 }) });
  const ended = new Promise((resolve) => child.on('close', resolve));
  await new Promise((r) => setTimeout(r, 700));
  expect(child.exitCode).toBeNull();
  appLog(`[e2e] link ${LINK}`);
  expect(await ended).toBe(0);
  expect(late()).toMatch(/^revisely:\/\/e2e\/mark-card\?on=cards reached the app after \d+ s/);
  expect(calls().filter((c) => c.includes('openurl'))).toHaveLength(1);
});

test.each([
  ['nothing', () => undefined],
  ['the same link from earlier in the flow', () => appLog(`[e2e] link ${LINK}`, 90)],
  ['another link', () => appLog('[e2e] link revisely://e2e/mark-card?on=cards2')],
  ['the link in another line', () => appLog(`[e2e] link ${LINK} was not taken`)],
])('simctl gave up and the app’s log has %s: the link failed, with simctl’s own error', (_, before) => {
  const env = { ...real({ says: TIMED_OUT, status: 60 }), E2E_LINK_LIMIT: '-9' };
  before();
  const r = open(env);
  expect(r.status).toBe(60);
  expect(r.stderr).toContain('Operation timed out');
  expect(r.stderr).toContain(`The app never got ${LINK}`);
  expect(late()).toBe('');
});

describe('run.sh', () => {
  function run(platform) {
    const tools = path.join(dir, 'tools');
    fs.mkdirSync(tools);
    fs.writeFileSync(path.join(dir, 'app', 'Documents', 'e2e-log.txt'), 'what the app said\n');
    const tool = (name, body) =>
      fs.writeFileSync(path.join(tools, name), `#!/usr/bin/env bash\n${body}\n`, { mode: 0o755 });
    // Maestro: which xcrun it would run, and a link that came late.
    tool(
      'maestro',
      `echo "$(command -v xcrun) \${E2E_XCRUN:-none}" >> "${dir}/found"\n[ -n "\${E2E_LATE_LINKS:-}" ] && echo "a link was late" >> "$E2E_LATE_LINKS"\nexit 0`,
    );
    tool('xcrun', `[ "$2" = get_app_container ] && echo "${dir}/app"\nexit 0`);
    tool(
      'adb',
      'case "$*" in *getprop*) echo America/Chicago ;; *ReactNativeJS*) echo "what the app said" ;; esac\nexit 0',
    );
    tool('curl', 'exit 0');
    const flow = path.join(dir, 'a.yaml');
    fs.writeFileSync(flow, 'appId: com.revisionbuddy.app\n---\n- launchApp\n');
    const env = {
      ...process.env,
      PATH: `${tools}:${process.env.PATH}`,
      MAESTRO: path.join(tools, 'maestro'),
      E2E_DEVICE: 'test-device',
    };
    Object.assign(env, {
      E2E_OUTPUT: path.join(dir, 'out'),
      E2E_CRASH_REPORTS: path.join(dir, 'none'),
      E2E_CRASH_WAIT: '0',
    });
    for (const k of ['CI', 'GITHUB_ACTIONS', 'GITHUB_STEP_SUMMARY', 'E2E_REPEAT', 'E2E_RETRIES']) delete env[k];
    const r = spawnSync('bash', [path.join(root, '.maestro', 'run.sh'), platform, flow], { env, encoding: 'utf8' });
    return {
      status: r.status,
      said: r.stdout,
      found: fs.readFileSync(path.join(dir, 'found'), 'utf8').trim().split('\n'),
      tools,
      log: fs.readFileSync(path.join(dir, 'out', platform, 'a', 'app.log'), 'utf8'),
    };
  }

  test('on iOS Maestro finds the wrapper, which knows the real xcrun, in the warm-up and in each flow', () => {
    const r = run('ios');
    expect(r.status).toBe(0);
    expect(r.found).toEqual([`${SHIM} ${r.tools}/xcrun`, `${SHIM} ${r.tools}/xcrun`]);
    expect(r.said).toContain('a link was late');
    // Kept for a flow that passed too: one of its screenshots can still differ.
    expect(r.log).toBe('what the app said\n');
  });

  test('on Android it finds what is there', () => {
    const r = run('android');
    expect(r.status).toBe(0);
    expect(r.found.every((f) => f === `${r.tools}/xcrun none`)).toBe(true);
    expect(r.log).toBe('what the app said\n');
  });
});
