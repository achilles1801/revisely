// The files a change holds (.github/scripts/changed-files.sh): GitHub's list, git's when GitHub refuses, and a failure
// the callers plan everything on. On Nov 30 2026 the Actions token's allowance ran out and every PR's "CI plan" failed in
// the step that lists its files. Git's list must never hold less than GitHub's: it was compared with it on 13 real PRs, a
// stack and a push (renames, over 100 files), and these are the cases it could go wrong in.
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { affected } = require('../affected-flows');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const SCRIPT = path.join(ROOT, '.github/scripts/changed-files.sh');

let dir;
let repo;
const git = (...args) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: repo, encoding: 'utf8' }).trim();
const write = (name, text) => {
  fs.mkdirSync(path.dirname(path.join(repo, name)), { recursive: true });
  fs.writeFileSync(path.join(repo, name), text);
};
const commit = (message) => {
  git('add', '-A');
  git('commit', '-q', '-m', message);
  return git('rev-parse', 'HEAD');
};

/** Runs the script with a `gh` that answers as given (`exit` 1: refused, after printing `prints`). */
function run(args, env, gh = { exit: 1, prints: '' }, url = `file://${repo}`) {
  const bin = fs.mkdtempSync(path.join(dir, 'bin-'));
  fs.writeFileSync(path.join(bin, 'out'), gh.prints);
  fs.writeFileSync(path.join(bin, 'gh'), `#!/bin/sh\ncat "${bin}/out"\nexit ${gh.exit}\n`, { mode: 0o755 });
  const r = spawnSync('bash', [SCRIPT, ...args], {
    encoding: 'utf8',
    env: { PATH: `${bin}:${process.env.PATH}`, HOME: dir, REPO: 'o/r', PR: '1', CHANGED_FILES_URL: url, ...env },
  });
  return { status: r.status, files: r.stdout.split('\n').filter(Boolean), raw: r.stdout, said: r.stderr };
}

let start;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'changed-files-'));
  repo = path.join(dir, 'repo');
  fs.mkdirSync(repo);
  git('init', '-q', '-b', 'develop');
  // As GitHub's: any commit can be asked for, and filtered.
  git('config', 'uploadpack.allowFilter', 'true');
  git('config', 'uploadpack.allowAnySHA1InWant', 'true');
  for (const f of ['src/a.ts', 'src/b.ts', 'src/moved.ts', 'src/movedAndChanged.ts', 'src/gone.ts', 'run.sh', 'docs/x.md']) write(f, `${f}\n`.repeat(30));
  start = commit('start');
  git('switch', '-q', '-c', 'pr');
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

it('GitHub answers: its list, as it is', () => {
  const r = run(['pr'], { BASE_SHA: start, HEAD_SHA: start }, { exit: 0, prints: 'src/a.ts\nsrc/b.ts\n' }, 'file:///nowhere');
  expect(r).toMatchObject({ status: 0, files: ['src/a.ts', 'src/b.ts'] });
});

it('GitHub refuses: git lists every kind of change, a rename by both names', () => {
  write('src/a.ts', 'changed');
  git('mv', 'src/moved.ts', 'src/to.ts');
  git('mv', 'src/movedAndChanged.ts', 'src/there.ts');
  fs.appendFileSync(path.join(repo, 'src/there.ts'), 'and more\n');
  fs.rmSync(path.join(repo, 'src/gone.ts'));
  fs.chmodSync(path.join(repo, 'run.sh'), 0o755);
  write('.maestro/flows/99 a space.yaml', 'x');
  write('docs/القرآن.md', 'x');
  const head = commit('change');
  const r = run(['pr'], { BASE_SHA: start, HEAD_SHA: head });
  expect(r.status).toBe(0);
  expect(r.files.sort()).toEqual(
    ['src/a.ts', 'src/moved.ts', 'src/to.ts', 'src/movedAndChanged.ts', 'src/there.ts', 'src/gone.ts', 'run.sh', '.maestro/flows/99 a space.yaml', 'docs/القرآن.md'].sort(),
  );
  expect(r.said).toContain('listed from git');
});

it('GitHub refuses on a later page: the first page’s files aren’t the list', () => {
  write('src/a.ts', 'changed');
  write('src/b.ts', 'changed');
  const head = commit('change');
  expect(run(['pr'], { BASE_SHA: start, HEAD_SHA: head }, { exit: 1, prints: 'src/a.ts\n' }).files).toEqual(['src/a.ts', 'src/b.ts']);
});

it('the branch’s own change: not what develop gained meanwhile, merged into it or not', () => {
  write('src/a.ts', 'changed');
  commit('change');
  git('switch', '-q', 'develop');
  write('src/b.ts', 'on develop');
  const merged = commit('develop moves');
  git('switch', '-q', 'pr');
  git('merge', '-q', '--no-edit', 'develop');
  const head = git('rev-parse', 'HEAD');
  git('switch', '-q', 'develop');
  write('docs/x.md', 'later still');
  const tip = commit('develop moves again');
  expect(run(['pr'], { BASE_SHA: merged, HEAD_SHA: head }).files).toEqual(['src/a.ts']);
  expect(run(['pr'], { BASE_SHA: tip, HEAD_SHA: head }).files).toEqual(['src/a.ts']);
  // A base from before the merge (an old payload): more, never less.
  expect(run(['pr'], { BASE_SHA: start, HEAD_SHA: head }).files).toEqual(['src/a.ts', 'src/b.ts']);
});

it('two branches merged into each other have two merge bases: the change from each counts', () => {
  write('src/a.ts', 'on the PR');
  const a = commit('a');
  git('switch', '-q', 'develop');
  write('src/b.ts', 'on develop');
  const b = commit('b');
  git('merge', '-q', '--no-edit', a);
  const base = git('rev-parse', 'HEAD');
  git('switch', '-q', 'pr');
  git('merge', '-q', '--no-edit', b);
  write('docs/x.md', 'then');
  const head = commit('then');
  expect(git('merge-base', '--all', base, head).split('\n')).toHaveLength(2);
  expect(run(['pr'], { BASE_SHA: base, HEAD_SHA: head }).files).toEqual(['docs/x.md', 'src/a.ts', 'src/b.ts']);
});

it('a stack’s whole change, from the stack’s base; a push, between its two commits', () => {
  write('src/a.ts', 'lower layer');
  const lower = commit('lower');
  write('src/b.ts', 'top layer');
  const top = commit('top');
  expect(run(['pr'], { BASE_SHA: lower, HEAD_SHA: top, STACK_BASE_SHA: start }).files).toEqual(['src/a.ts', 'src/b.ts']);
  expect(run(['pr'], { BASE_SHA: lower, HEAD_SHA: top, STACK_BASE_SHA: '' }).files).toEqual(['src/b.ts']);
  expect(run(['compare', lower, top], {}).files).toEqual(['src/b.ts']);
});

it('a change that changes nothing lists nothing, not an empty name', () => {
  expect(run(['pr'], { BASE_SHA: start, HEAD_SHA: start })).toMatchObject({ status: 0, raw: '' });
  expect(run(['pr'], { BASE_SHA: start, HEAD_SHA: start }, { exit: 0, prints: '' })).toMatchObject({ status: 0, raw: '' });
});

it.each([
  ['the repository can’t be reached', () => ({ url: 'file:///nowhere' })],
  ['the commit isn’t there', () => ({ head: 'f'.repeat(40) })],
])('neither (%s): it fails with nothing listed', (_, how) => {
  const { url, head = start } = how();
  const r = run(['pr'], { BASE_SHA: start, HEAD_SHA: head }, { exit: 1, prints: 'src/a.ts\n' }, url);
  expect(r.status).toBe(1);
  expect(r.raw).toBe('');
  expect(r.said).toContain('everything runs');
});

describe('the callers', () => {
  const text = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

  it('ci.yml’s plan and e2e.yml’s changes list files only through the script, and plan everything when it fails', () => {
    const ci = text('.github/workflows/ci.yml');
    const e2e = text('.github/workflows/e2e.yml');
    for (const w of [ci, e2e]) expect(w).not.toMatch(/gh api[^\n]*(\/files"|\/compare\/)/);
    expect(ci).toContain('files=$(bash .github/scripts/changed-files.sh pr) || files=$(git ls-files)');
    expect(e2e.match(/changed-files\.sh (pr|compare "\$since" "\$AFTER") > "\$files" \|\| everything /g)).toHaveLength(2);
    expect(e2e).toContain('.github/scripts/changed-files.sh\n          sparse-checkout-cone-mode: false');
  });

  it('every file as the list plans every flow on both platforms and the scenarios', () => {
    const all = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n');
    const plan = affected(all);
    const flows = fs.readdirSync(path.join(ROOT, '.maestro/flows')).filter((f) => f.endsWith('.yaml'));
    expect(plan.flows).toBe('all');
    expect(plan.ios).toHaveLength(flows.length);
    expect(plan.scenarios).toBe(true);
    expect(execFileSync('node', [path.join(ROOT, '.github/scripts/scenarios-needed.js')], { input: all.join('\n'), encoding: 'utf8' }).trim()).toBe('true');
  });

  it('the flake report runs on PRs for its own code only: a day of it spent the allowance every workflow shares', () => {
    const w = text('.github/workflows/e2e-flakes.yml');
    const paths = w.slice(w.indexOf('    paths:\n'), w.indexOf('\npermissions:')).match(/- (\S+)/g);
    expect(paths).toEqual(['- scripts/e2e/flakes.js', '- scripts/ci/**', '- .github/workflows/e2e-flakes.yml']);
    expect(w.match(/DAYS: .*/g)).toEqual(Array(2).fill("DAYS: ${{ github.event_name == 'pull_request' && '0.04' || inputs.days || '7' }}"));
  });
});
