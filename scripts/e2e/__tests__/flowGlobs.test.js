// The `flows` input of an E2E run by hand (scripts/e2e/flow-globs.sh, e2e.yml): a flow's name with or without .yaml, or a
// glob. On Dec 7 2026 two runs by hand were given '34-memorization-collect' without .yaml, and each spent 18 minutes on a
// macOS runner finding no such file.

const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.join(__dirname, '..', '..', '..');
const script = path.join(root, 'scripts/e2e/flow-globs.sh');

let dir;
beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flows-'));
  for (const f of ['06-offline.yaml', '11-surah-names.yaml', '34-memorization-collect.yaml', '34-memorization-hero.yaml']) {
    fs.writeFileSync(path.join(dir, f), '');
  }
});
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

const globs = (flows, flowsDir = dir) => spawnSync('bash', [script, flows], { encoding: 'utf8', env: { ...process.env, FLOWS_DIR: flowsDir } });

it('a flow’s name with or without .yaml, and globs, in the order given; each says what it runs', () => {
  expect(globs('34-memorization-collect').stdout.trim()).toBe('34-memorization-collect.yaml');
  expect(globs('34-memorization-collect.yaml').stdout.trim()).toBe('34-memorization-collect.yaml');
  expect(globs('11-* 06-*').stdout.trim()).toBe('11-* 06-*');
  const both = globs('34-memorization-* 06-offline');
  expect(both.status).toBe(0);
  expect(both.stdout.trim()).toBe('34-memorization-* 06-offline.yaml');
  expect(both.stderr).toContain("'34-memorization-*' runs 34-memorization-collect.yaml 34-memorization-hero.yaml");
});

it('a word that matches no flow fails at once, naming it and the flows it looks like', () => {
  const near = globs('34-memorization');
  expect(near.status).toBe(1);
  expect(near.stdout).toBe('');
  expect(near.stderr).toContain("::error::flows: '34-memorization' is no flow");
  expect(near.stderr).toContain('Like it: 34-memorization-collect.yaml 34-memorization-hero.yaml.');
  const none = globs('06-offline nope');
  expect(none.status).toBe(1);
  expect(none.stderr).toContain("'nope' is no flow");
  expect(none.stderr).not.toContain('Like it');
});

it('never expands a glob against the folder it runs in', () => {
  // Run from a folder holding a file the glob would match there: the flows folder decides.
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'cwd-'));
  fs.writeFileSync(path.join(cwd, '06-here.yaml'), '');
  const out = execFileSync('bash', [script, '06-*'], { cwd, encoding: 'utf8', env: { ...process.env, FLOWS_DIR: dir }, stdio: ['ignore', 'pipe', 'ignore'] });
  expect(out.trim()).toBe('06-*');
  fs.rmSync(cwd, { recursive: true, force: true });
});

it('the real flows: this repository’s names resolve', () => {
  const real = globs('34-memorization-collect 06-*', path.join(root, '.maestro/flows'));
  expect(real.status).toBe(0);
  expect(real.stdout.trim()).toBe('34-memorization-collect.yaml 06-*');
});

it('e2e.yml resolves `flows` through it, with the script and the flows in its sparse checkout', () => {
  const workflow = fs.readFileSync(path.join(root, '.github/workflows/e2e.yml'), 'utf8');
  expect(workflow).toContain('ONLY=$(bash scripts/e2e/flow-globs.sh "$ONLY")');
  const sparse = workflow.slice(workflow.indexOf('sparse-checkout: |'), workflow.indexOf('sparse-checkout-cone-mode'));
  expect(sparse).toContain('scripts/e2e/flow-globs.sh');
  expect(sparse).toContain('.maestro/flows/');
});
