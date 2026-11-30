// .github/scripts/dev-backend.sh and dev-backend.yml: what reaches Revisely Dev's backend is develop's head, once, and
// never an older commit over a newer one. A real git history and the real script; `gh`, `npm` and `npx` (firebase-tools)
// are stand-ins that answer from the environment and log what they were asked.
const { spawnSync, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const SCRIPT = path.join(ROOT, '.github/scripts/dev-backend.sh');
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

// GitHub: DEPLOYED is the newest deployment's commit; GH_FAILS: how many of its first reads fail; GH_KEEP=FAIL: the write does.
const FAKE_GH = `#!/bin/sh
printf 'gh %s\\n' "$*" >> "$LOG"
case "$*" in
  *statuses*) exit 0 ;;
  *"-X POST"*) cat >> "$LOG"; echo >> "$LOG"; [ "\${GH_KEEP:-}" = FAIL ] && exit 1; echo 77; exit 0 ;;
esac
n=$(cat "$COUNT" 2>/dev/null || echo 0); echo $((n + 1)) > "$COUNT"
[ "$n" -lt "\${GH_FAILS:-0}" ] && exit 1
printf '%s\\n' "$DEPLOYED"
`;
const FAKE_NPM = `#!/bin/sh
printf 'npm %s\\n' "$*" >> "$LOG"
`;
const FAKE_NPX = `#!/bin/sh
printf 'npx %s\\n' "$*" >> "$LOG"
[ "\${DEPLOY:-}" = FAIL ] && exit 1
exit 0
`;

describe('dev-backend.sh', () => {
  let dir;
  let bin;
  let repo;
  let log;
  const at = {};

  const commit = (name, files) => {
    for (const [file, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
      fs.writeFileSync(path.join(repo, file), text);
    }
    git(repo, 'add', '-A');
    git(repo, 'commit', '-q', '-m', name);
    at[name] = git(repo, 'rev-parse', 'HEAD');
  };

  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dev-backend-'));
    bin = path.join(dir, 'bin');
    log = path.join(dir, 'log');
    repo = path.join(dir, 'repo');
    fs.mkdirSync(bin);
    fs.mkdirSync(repo);
    for (const [name, text] of [['gh', FAKE_GH], ['npm', FAKE_NPM], ['npx', FAKE_NPX]]) fs.writeFileSync(path.join(bin, name), text, { mode: 0o755 });
    git(repo, 'init', '-q');
    git(repo, 'config', 'user.email', 'test@example.com');
    git(repo, 'config', 'user.name', 'Test');
    commit('first', {
      'functions/lib/index.js': 'exports.coach = { __endpoint: {} }; exports.helper = () => 1; exports.resetMyData = { __endpoint: {} };\n',
      'firestore.rules': 'rules 1\n',
      'tests/scenarios/package.json': JSON.stringify({ devDependencies: { 'firebase-tools': '15.34.1' } }),
      'src/app.ts': 'app 1\n',
    });
    commit('rules', { 'firestore.rules': 'rules 2\n' });
    commit('app', { 'src/app.ts': 'app 2\n' });
    commit('functions', { 'functions/src/a.ts': 'a\n' });
    git(repo, 'checkout', '-q', '--orphan', 'elsewhere');
    commit('elsewhere', { 'firestore.rules': 'other\n' });
  });
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  function run(mode, here, env = {}) {
    git(repo, 'checkout', '-q', '--force', at[here]);
    fs.rmSync(log, { force: true });
    fs.rmSync(path.join(dir, 'count'), { force: true });
    const r = spawnSync('sh', [SCRIPT, mode], {
      cwd: repo,
      encoding: 'utf8',
      env: {
        PATH: `${bin}:${process.env.PATH}`,
        LOG: log,
        COUNT: path.join(dir, 'count'),
        RETRY_SECONDS: '0',
        REPO: 'o/r',
        PROJECT: 'revisely-dev',
        RUN_URL: 'https://example.com/run',
        DEPLOYED: '',
        ...env,
      },
    });
    const said = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '';
    return { code: r.status, out: r.stdout, err: r.stderr, said, deployed: said.includes('firebase-tools'), kept: /"ref":"([0-9a-f]{40})"/.exec(said)?.[1] };
  }

  describe('deploy', () => {
    it('a late run for an older commit leaves a newer one on dev alone, by hand too', () => {
      for (const FORCE of ['', 'true']) {
        const r = run('deploy', 'rules', { DEPLOYED: at.functions, FORCE });
        expect([r.code, r.deployed, r.kept]).toEqual([0, false, undefined]);
        expect(r.out).toContain(`dev has ${at.functions}, newer than ${at.rules}`);
      }
    });

    it('what dev already has isn’t deployed again', () => {
      expect(run('deploy', 'functions', { DEPLOYED: at.functions }).deployed).toBe(false);
    });

    it('a change dev lacks is deployed, and the commit kept as dev’s', () => {
      const r = run('deploy', 'functions', { DEPLOYED: at.app });
      expect([r.code, r.deployed, r.kept]).toEqual([0, true, at.functions]);
      expect(r.said).toContain('"environment":"dev-backend"');
      expect(r.said).toContain('deployments/77/statuses');
    });

    it('a commit whose own push started no run goes out with the next one, which changed nothing of the backend', () => {
      // `rules` was never deployed (no run); the push of `app` finds it.
      const r = run('deploy', 'app', { DEPLOYED: at.first });
      expect([r.deployed, r.kept]).toEqual([true, at.app]);
    });

    it('changes outside the backend deploy nothing', () => {
      const r = run('deploy', 'app', { DEPLOYED: at.rules });
      expect([r.code, r.deployed]).toEqual([0, false]);
      expect(r.out).toContain('nothing of its backend changed');
    });

    it('by hand, the same commit goes out again', () => {
      expect(run('deploy', 'app', { DEPLOYED: at.app, FORCE: 'true' }).deployed).toBe(true);
      expect(run('deploy', 'app', { DEPLOYED: at.rules, FORCE: 'true' }).deployed).toBe(true);
    });

    it('deploys when nothing is kept yet, the commit kept is gone, or history was rewritten', () => {
      for (const DEPLOYED of ['', '0'.repeat(40), at.elsewhere]) expect(run('deploy', 'functions', { DEPLOYED }).deployed).toBe(true);
    });

    it('names each function of the source, deletes nothing, and goes to the dev project with the pinned firebase-tools', () => {
      const line = run('deploy', 'functions', { DEPLOYED: at.app }).said.split('\n').find((l) => l.startsWith('npx'));
      expect(line).toBe('npx -y firebase-tools@15.34.1 deploy --only firestore,storage,functions:coach,functions:resetMyData --project revisely-dev --non-interactive');
      expect(line).not.toContain('force');
    });

    it('never goes to production, nor to no project', () => {
      for (const PROJECT of ['revision-buddy-3a398', '']) {
        const r = run('deploy', 'functions', { DEPLOYED: at.app, PROJECT, FORCE: 'true' });
        expect([r.code, r.deployed]).toEqual([1, false]);
      }
    });

    it('a deploy that fails isn’t kept, so the next run does it', () => {
      const r = run('deploy', 'functions', { DEPLOYED: at.app, DEPLOY: 'FAIL' });
      expect(r.code).not.toBe(0);
      expect(r.kept).toBeUndefined();
    });

    it('GitHub failing to say what is on dev is asked again, then stops the run: it never guesses', () => {
      expect(run('deploy', 'functions', { DEPLOYED: at.app, GH_FAILS: '2' }).deployed).toBe(true);
      const r = run('deploy', 'functions', { DEPLOYED: at.app, GH_FAILS: '3' });
      expect([r.code, r.deployed]).toEqual([1, false]);
    });

    it('a deploy that is out stays a success when GitHub didn’t keep it, with a warning', () => {
      const r = run('deploy', 'functions', { DEPLOYED: at.app, GH_KEEP: 'FAIL' });
      expect([r.code, r.deployed]).toEqual([0, true]);
      expect(r.out).toContain('::warning');
    });
  });

  describe('check', () => {
    const check = (here, env) => {
      const r = run('check', here, env);
      expect([r.code, r.deployed, r.kept]).toEqual([0, false, undefined]);
      return r.out;
    };
    it('prints only its answer (it goes to GITHUB_OUTPUT), and deploys nothing', () => {
      expect(check('functions', { DEPLOYED: at.app })).toBe('needed=true\n');
      expect(check('app', { DEPLOYED: at.first })).toBe('needed=true\n');
      expect(check('app', { DEPLOYED: at.rules })).toBe('needed=false\n');
      expect(check('rules', { DEPLOYED: at.functions })).toBe('needed=false\n');
      expect(check('app', { DEPLOYED: at.rules, FORCE: 'true' })).toBe('needed=true\n');
      expect(check('functions', {})).toBe('needed=true\n');
    });
    it('leaves it to the deploy when GitHub can’t say', () => {
      expect(check('app', { DEPLOYED: at.rules, GH_FAILS: '3' })).toBe('needed=true\n');
    });
  });
});

describe('dev-backend.yml', () => {
  const text = fs.readFileSync(path.join(ROOT, '.github/workflows/dev-backend.yml'), 'utf8');
  const check = text.slice(text.indexOf('\n  check:'), text.indexOf('\n  deploy:'));
  const deploy = text.slice(text.indexOf('\n  deploy:'));

  it('looks on every push to develop: no list of paths a missed push could be outside of', () => {
    expect(text).toContain("on:\n  push:\n    branches: [develop]\n  workflow_dispatch:\n");
    expect(text).not.toMatch(/\n\s+paths(-ignore)?:/);
  });

  it('both jobs take develop’s head with its history, not the push’s commit', () => {
    for (const job of [check, deploy]) expect(job).toMatch(/actions\/checkout@v4\n\s+with:\n\s+ref: develop\n\s+fetch-depth: 0\n/);
  });

  it('only the deploy holds the group, and runs one at a time; only it can sign in or write', () => {
    expect(text.match(/\nconcurrency:/)).toBeNull();
    expect(check).not.toMatch(/concurrency|id-token|: write/);
    expect(deploy).toMatch(/concurrency:\n\s+group: dev-backend\n\s+cancel-in-progress: false/);
    expect(deploy).toContain("needs.check.outputs.needed == 'true'");
    expect(text).not.toContain('contents: write');
  });

  it('forces only by hand', () => {
    expect(text.match(/FORCE: .*/g)).toEqual(Array(2).fill("FORCE: ${{ github.event_name == 'workflow_dispatch' }}"));
  });
});
