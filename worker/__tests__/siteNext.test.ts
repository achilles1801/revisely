/**
 * @jest-environment node
 */
// What dev.revisely.app shows before revisely.app (scripts/site/next, scripts/site/dev-site.js; Majd, Dec 1 2026: "dev now, live when they
// say"). A develop → main merge puts docs/ live, so docs/ is what scripts/site/next/live.json says, file by file, and what the site will
// say next is in scripts/site/next/, which only dev.revisely.app's config serves.
import fs from 'fs';
import os from 'os';
import path from 'path';
import ts from 'typescript';

const ROOT = path.join(__dirname, '..', '..');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const site = require('../../scripts/site/dev-site.js') as {
  build(out?: string): string;
  problems(): Record<'changed' | 'stale' | 'gone' | 'same', string[]>;
  nextFiles(): string[];
  docsFiles(): string[];
};
type Config = {
  assets?: { directory?: string; run_worker_first?: boolean | string[] };
  build?: { command?: string };
  previews?: unknown;
};
function wrangler(file: string): Config {
  const { config, error } = ts.parseConfigFileTextToJson(file, fs.readFileSync(path.join(ROOT, file), 'utf8'));
  if (error) throw new Error(`${file}: ${ts.flattenDiagnosticMessageText(error.messageText, '\n')}`);
  return config;
}

let out = '';
beforeAll(() => {
  out = site.build(fs.mkdtempSync(path.join(os.tmpdir(), 'dev-site-')));
});
afterAll(() => fs.rmSync(out, { recursive: true, force: true }));
const read = (dir: string, f: string) => fs.readFileSync(path.join(ROOT, dir, f));

describe('what the site will say next', () => {
  it('only dev.revisely.app’s config serves it: revisely.app serves docs/, and builds nothing', () => {
    const prod = wrangler('wrangler.jsonc');
    const dev = wrangler('wrangler.dev.jsonc');
    expect(prod.assets?.directory).toBe('docs');
    expect(prod.build).toBeUndefined();
    expect(JSON.stringify(prod)).not.toMatch(/dev-site|site\/next/);
    expect(dev.assets?.directory).toBe('scripts/site/.dev-site');
    expect(dev.build?.command).toBe('node scripts/site/dev-site.js');
  });

  it('docs/ is exactly what is meant to be live: a develop → main merge changes nothing that isn’t in scripts/site/next/live.json', () => {
    // Failing? docs/ goes live with the next develop → main merge. Meant for dev first: put it in scripts/site/next/ (scripts/site/dev-site.js
    // start <file>). Meant to be live, on Majd's word: node scripts/site/dev-site.js live, and say so in the PR.
    expect(site.problems().changed).toEqual([]);
  });

  it('every file in it stands on docs/ as it is now, and differs from it', () => {
    // Failing? docs/<file> changed under it: bring that change into scripts/site/next/<file>, then dev-site.js rebase <file>.
    const { stale, gone, same } = site.problems();
    expect({ stale, gone, same }).toEqual({ stale: [], gone: [], same: [] });
  });

  it('dev.revisely.app is docs/ with it over: every other file as it is, its own in their place, and none of its records', () => {
    const built = new Set(
      fs
        .readdirSync(out, { recursive: true })
        .map(String)
        .filter((f) => fs.statSync(path.join(out, f)).isFile()),
    );
    const next = site.nextFiles();
    const all = new Set([...site.docsFiles(), ...next]);
    expect([...all].filter((f) => !built.has(f))).toEqual([]);
    expect([...built].filter((f) => !all.has(f) && !path.basename(f).startsWith('.'))).toEqual([]);
    for (const f of all)
      expect([
        f,
        read('.', path.relative(ROOT, path.join(out, f))).equals(
          read(next.includes(f) ? 'scripts/site/next' : 'docs', f),
        ),
      ]).toEqual([f, true]);
    for (const own of ['base.json', 'live.json', 'README.md']) expect(built.has(own)).toBe(false);
    // What its scripts import is there too.
    const missing = next
      .filter((f) => f.endsWith('.js'))
      .flatMap((f) =>
        [
          ...read('scripts/site/next', f)
            .toString()
            .matchAll(/\bfrom\s+['"](\.{1,2}\/[^'"]+)['"]/g),
        ].map((m) => path.posix.join(path.posix.dirname(f), m[1])),
      )
      .filter((f) => !built.has(f));
    expect(missing).toEqual([]);
  });
});
