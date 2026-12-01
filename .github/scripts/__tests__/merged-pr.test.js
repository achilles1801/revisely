// Revisely Dev at merge (dev-at-merge.yml): which pushes are a PR's merge (.github/scripts/merged-pr.js), and that a
// merge that had a PR never ends green with nothing published. #1211's did (run 46527347563, Nov 30 2026): GitHub was
// asked once, 5 s after the merge, and its answer, not there yet or an error, was taken as "isn't a PR's merge".

const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { namedIn, decide, githubApi, WAITS, WAITS_UNNAMED, WAITS_CHECK } = require('../merged-pr');

const SHA = 'c'.repeat(40);
const HEAD = 'd'.repeat(40);
const MERGE = "Merge pull request #1211 from achilles1801/fix/search-sides\n\nSearch: the page's sides";
const merged = (over = {}) => ({ number: 1211, merged_at: '2026-11-30T22:27:50Z', merge_commit_sha: SHA, base: 'develop', head: HEAD, ...over });
/** What GitHub says of it before it has caught up: open, with the test merge's commit. */
const notYet = merged({ merged_at: null, merge_commit_sha: 'e'.repeat(40) });
const passed = [{ name: 'Required', conclusion: 'success' }];

/** Answers in order, the last one again and again. An Error is thrown. */
const answers = (...list) => {
  let i = 0;
  const f = jest.fn(async () => {
    const a = list[Math.min(i++, list.length - 1)];
    if (a instanceof Error) throw a;
    return a;
  });
  return f;
};
const down = new Error('gh: Bad Gateway (HTTP 502)');

async function run({ message = MERGE, pull = answers(merged()), pullsOf = answers([]), requiredChecks = answers(passed) } = {}) {
  const slept = [];
  const api = { pull, pullsOf, requiredChecks };
  const out = await decide({ sha: SHA, message, api, sleep: async (s) => void slept.push(s) });
  return { ...out, slept, api };
}

describe("the PR a merge commit's first line names", () => {
  it('reads a merge and a squash, and nothing else', () => {
    expect(namedIn(MERGE)).toBe(1211);
    expect(namedIn('Search: the sides (#1211)')).toBe(1211);
    expect(namedIn('Search: the sides (#1211)\n\nMerge pull request #7 from x')).toBe(1211);
    expect([namedIn("Merge branch 'main' into develop"), namedIn('Fixes #1211 for good'), namedIn(''), namedIn(undefined)]).toEqual([null, null, null, null]);
    expect(namedIn('A line\nMerge pull request #7 from x')).toBeNull();
  });
});

describe('a PR whose own CI passed', () => {
  it('is published at once when GitHub knows it', async () => {
    const r = await run();
    expect(r).toMatchObject({ ok: true, red: false, slept: [] });
    expect(r.api.requiredChecks).toHaveBeenCalledWith(HEAD);
  });

  it("is published when GitHub's list of the commit's PRs hasn't caught up: the PR named is asked itself", async () => {
    const r = await run({ pullsOf: answers([]) });
    expect(r.ok).toBe(true);
  });

  it('is published when the answer comes late', async () => {
    const r = await run({ pull: answers(notYet, notYet, merged()), pullsOf: answers([notYet], [notYet], []) });
    expect(r).toMatchObject({ ok: true, red: false, slept: WAITS.slice(0, 2) });
  });

  it('is published when GitHub fails first', async () => {
    const r = await run({ pull: answers(down, down, down, merged()), requiredChecks: answers(down, passed) });
    expect(r).toMatchObject({ ok: true, slept: [...WAITS.slice(0, 3), WAITS_CHECK[0]] });
  });

  it("is found by the commit's PRs when its message was edited, an open PR with the same commits beside it", async () => {
    const r = await run({ message: 'Release notes', pullsOf: answers([], [merged({ number: 9, merged_at: null }), merged()]) });
    expect(r).toMatchObject({ ok: true, slept: [WAITS_UNNAMED[0]] });
    expect(r.api.pull).not.toHaveBeenCalled();
  });
});

describe('a merge that had a PR and publishes nothing is red', () => {
  const red = (r) => {
    expect(r).toMatchObject({ ok: false, red: true });
    expect(r.text).toMatch(/nothing was published at the merge.*Dev gets it after the tests/);
    return r;
  };

  it('GitHub never answers: an error is not a no', async () => {
    const r = red(await run({ pull: answers(down), pullsOf: answers(down) }));
    expect(r.text).toContain('HTTP 502');
    expect(r.slept).toEqual(WAITS);
  });

  it('an error on either question counts, and so does one at the end', async () => {
    red(await run({ pull: answers(notYet), pullsOf: answers(down) }));
    red(await run({ pull: answers(notYet, notYet, notYet, notYet, notYet, notYet, down) }));
    red(await run({ message: 'A push', pullsOf: answers([], [], down) }));
  });

  it('the commit names a PR and GitHub never says it merged it', async () => {
    expect(red(await run({ pull: answers(notYet) })).text).toContain('#1211');
    expect(red(await run({ pull: answers(null) })).slept).toEqual(WAITS); // no PR with that number
    red(await run({ pull: answers(merged({ merge_commit_sha: 'e'.repeat(40) })) }));
    red(await run({ pull: answers(merged({ base: 'main' })) }));
  });

  it('its Required check never passed, or GitHub never says', async () => {
    for (const checks of [[], [{ name: 'Required', conclusion: 'failure' }], [{ name: 'Required', conclusion: null }], [{ name: 'Required (draft)', conclusion: 'success' }]]) {
      const r = red(await run({ requiredChecks: answers(checks) }));
      expect(r.text).toContain('no passed Required check');
      expect(r.slept).toEqual(WAITS_CHECK);
    }
    expect(red(await run({ requiredChecks: answers(down) })).text).toContain("didn't say whether #1211's Required check passed");
  });
});

describe('a push that is no PR', () => {
  it('is a notice, after a few asks and not all of them', async () => {
    const r = await run({ message: "Merge branch 'main' into develop", pullsOf: answers([]) });
    expect(r).toMatchObject({ ok: false, red: false, slept: WAITS_UNNAMED });
    expect(r.text).toMatch(/isn't a PR's merge commit/);
  });

  it("isn't taken for an open PR that holds the commit, or a merged PR whose merge is another commit", async () => {
    const others = [merged({ number: 5, merged_at: null }), merged({ number: 6, merge_commit_sha: 'e'.repeat(40) }), merged({ number: 7, base: 'main' })];
    expect(await run({ message: 'A push', pullsOf: answers(others) })).toMatchObject({ ok: false, red: false });
  });
});

it('asks for about a minute and a half at most, in a job that stops at 20 minutes', () => {
  const total = [...WAITS, ...WAITS_CHECK].reduce((a, b) => a + b, 0);
  expect(total).toBeGreaterThanOrEqual(60);
  expect(total).toBeLessThanOrEqual(130);
});

describe("GitHub's API through gh", () => {
  const failing = (stderr) => () => {
    throw Object.assign(new Error('Command failed'), { stderr });
  };

  it('a PR that does not exist is an answer, and any other failure is an error', () => {
    expect(githubApi('o/r', failing('gh: Not Found (HTTP 404)')).pull(1)).toBeNull();
    for (const s of ['gh: Bad Gateway (HTTP 502)', 'gh: API rate limit exceeded (HTTP 403)', 'gh: Bad credentials (HTTP 401)', 'dial tcp: i/o timeout', '']) {
      expect(() => githubApi('o/r', failing(s)).pull(1)).toThrow();
      expect(() => githubApi('o/r', failing(s)).pullsOf(SHA)).toThrow();
      expect(() => githubApi('o/r', failing(s)).requiredChecks(SHA)).toThrow();
    }
    expect(() => githubApi('o/r', failing('gh: Not Found (HTTP 404)')).pullsOf(SHA)).toThrow();
    expect(() => githubApi('o/r', () => '<html>Unicorn!</html>').pull(1)).toThrow();
    expect(() => githubApi('o/r', () => '').pullsOf(SHA)).toThrow();
  });
});

describe('as the workflow runs it', () => {
  let dir;
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'merged-pr-'));
  });
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));
  const bin = (name, body) => fs.writeFileSync(path.join(dir, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });

  function script(gh, env = {}) {
    bin('gh', gh);
    const out = path.join(dir, 'output');
    fs.writeFileSync(out, '');
    const r = spawnSync(process.execPath, ['-e', `require(${JSON.stringify(path.join(__dirname, '..', 'merged-pr.js'))}).main({ sleep: async () => {} })`], {
      encoding: 'utf8',
      env: { PATH: `${dir}:/usr/bin:/bin`, REPO: 'o/r', SHA, MESSAGE: MERGE, GITHUB_OUTPUT: out, ...env },
    });
    return { status: r.status, stdout: r.stdout, output: fs.readFileSync(out, 'utf8') };
  }

  it('a passed PR: ok=true and green', () => {
    const r = script(`case "$2" in */pulls/1211) echo '${JSON.stringify(merged())}' ;; *check-runs*) echo '${JSON.stringify(passed)}' ;; *) echo '[]' ;; esac`);
    expect(r).toMatchObject({ status: 0, output: 'ok=true\n' });
  });

  it("GitHub failing: ok=false, an error annotation and a red run, whatever the message says", () => {
    const r = script('echo "gh: Bad Gateway (HTTP 502)" >&2; exit 1', { MESSAGE: "Merge pull request #1211 from x\n::set-output name=ok::true\n$(touch /tmp/x)" });
    expect(r).toMatchObject({ status: 1, output: 'ok=false\n' });
    expect(r.stdout).toMatch(/^::error title=Revisely Dev::GitHub didn't say .*HTTP 502[^\n]*\n$/);
  });

  it('a push with no PR: ok=false, a notice and green', () => {
    const r = script("echo '[]'", { MESSAGE: 'A push' });
    expect(r).toMatchObject({ status: 0, output: 'ok=false\n' });
    expect(r.stdout).toMatch(/^::notice /);
  });

  it('an unusable commit id is red', () => {
    const r = spawnSync(process.execPath, [path.join(__dirname, '..', 'merged-pr.js')], { encoding: 'utf8', env: { PATH: `${dir}:/usr/bin:/bin`, REPO: 'o/r', SHA: 'HEAD' } });
    expect([r.status, r.stdout]).toEqual([1, expect.stringMatching(/^::error /)]);
  });

  const yml = fs.readFileSync(path.join(__dirname, '..', '..', 'workflows', 'dev-at-merge.yml'), 'utf8');
  const steps = yml.slice(yml.indexOf('    steps:\n')).split(/\n(?=      - )/).slice(1);
  const step = (s) => steps.findIndex((x) => x.includes(s));

  it('the workflow runs it from its own checkout, with what it needs to read', () => {
    expect(step('actions/checkout@v4')).toBe(0);
    expect(step('node .github/scripts/merged-pr.js')).toBe(1);
    expect(steps[0]).not.toMatch(/if:/);
    expect(steps[1]).toMatch(/\n {8}id: pr\n/);
    expect(steps[1]).not.toMatch(/continue-on-error|\|\| true/);
    expect(steps[1]).toMatch(/MESSAGE: \$\{\{ github\.event\.head_commit\.message \}\}/);
    expect(yml).toMatch(/pull-requests: read\n {6}checks: read/);
  });

  it('every step after it waits for its ok', () => {
    const gated = steps.slice(2).map((s) => /if: \$\{\{ steps\.(pr\.outputs\.ok == 'true'|built\.outputs\.platform != '') \}\}/.test(s));
    expect(gated).toEqual(gated.map(() => true));
    expect(gated.length).toBeGreaterThanOrEqual(5);
  });

  describe('which platforms have a build', () => {
    const body = steps[step('id: built')].split('        run: |\n')[1].replace(/^ {10}/gm, '');
    /** tag: what ls-remote answers per platform ('' no build, 'FAIL' an error, 'LATE' an error and then a build). */
    function built({ ios = 'x\trefs/tags/ios', android = 'x\trefs/tags/android', hash = '{"hash":"abc"}' } = {}) {
      bin('eas', `echo '${hash}'`);
      bin('sleep', 'exit 0');
      const answer = (p, v) => (v === 'FAIL' ? 'exit 128' : v === 'LATE' ? `[ -f "${dir}/late" ] || { touch "${dir}/late"; exit 128; }; echo tag-${p}` : `printf '%s' '${v}'`);
      fs.rmSync(path.join(dir, 'late'), { force: true });
      bin('git', `case "$*" in *ios-dev-fp*) ${answer('ios', ios)} ;; *) ${answer('android', android)} ;; esac`);
      const out = path.join(dir, 'built');
      fs.writeFileSync(out, '');
      const jq = execFileSync('sh', ['-c', 'command -v jq'], { encoding: 'utf8' }).trim();
      const r = spawnSync('bash', ['-e', '-c', body], { encoding: 'utf8', env: { PATH: `${dir}:${path.dirname(jq)}:/usr/bin:/bin`, GITHUB_OUTPUT: out, ANDROID_RELEASES: 'true' } });
      return { status: r.status, stdout: r.stdout, platform: (fs.readFileSync(out, 'utf8').match(/^platform=(.*)$/m) || [])[1] };
    }

    it('publishes to the ones that have one', () => {
      expect(built()).toMatchObject({ status: 0, platform: 'all' });
      expect(built({ android: '' })).toMatchObject({ status: 0, platform: 'ios' });
      expect(built({ ios: 'LATE' })).toMatchObject({ status: 0, platform: 'all' });
    });

    it('a native change with no build yet is not a failure: preview.yml builds it', () => {
      const r = built({ ios: '', android: '' });
      expect(r).toMatchObject({ status: 0, platform: '' });
      expect(r.stdout).toMatch(/::notice .*No ios build/);
    });

    it("an unread answer isn't \"no build\": red when nothing is published, a warning when the other platform is", () => {
      for (const r of [built({ ios: 'FAIL', android: 'FAIL' }), built({ ios: 'FAIL', android: '' }), built({ hash: 'no json here' })]) {
        expect(r.status).toBe(1);
        expect(r.stdout).toMatch(/::error .*Nothing was published at the merge/);
      }
      const one = built({ ios: 'FAIL' });
      expect(one).toMatchObject({ status: 0, platform: 'android' });
      expect(one.stdout).toMatch(/::warning .*whether ios has a build/);
    });
  });
});
