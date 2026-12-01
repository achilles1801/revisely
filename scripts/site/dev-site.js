#!/usr/bin/env node
// What dev.revisely.app shows before revisely.app does (scripts/site/next/README.md).
//
//   docs/          revisely.app, as it is. A develop → main merge puts docs/ live, so nothing goes in it that isn't meant to.
//   scripts/site/next/   the pages as they will be: a file here stands in for the same one in docs/, on dev.revisely.app only.
//
// dev.revisely.app is served from scripts/site/.dev-site, docs/ with scripts/site/next/ over it, which wrangler.dev.jsonc builds with this before
// it deploys. revisely.app's config (wrangler.jsonc) serves docs/, so nothing in scripts/site/next/ is ever uploaded there.
//
//   node scripts/site/dev-site.js                  build scripts/site/.dev-site
//   node scripts/site/dev-site.js start <file…>    copy docs/<file> into scripts/site/next/ to change it there
//   node scripts/site/dev-site.js rebase <file…>   after bringing docs/'s own change into scripts/site/next/<file>: record what it stands on
//   node scripts/site/dev-site.js flip <file…>     it goes live with the next develop → main merge: docs/<file> becomes scripts/site/next/<file>
//   node scripts/site/dev-site.js live             docs/ changed on purpose: record it (scripts/site/next/live.json)
//
// worker/__tests__/siteNext.test.ts fails when docs/ isn't what scripts/site/next/live.json says, or a file here stands on an older one.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..', '..');
const DOCS = path.join(ROOT, 'docs');
const NEXT = path.join(__dirname, 'next');
const OUT = path.join(__dirname, '.dev-site');
/** What in scripts/site/next/ isn't a page: its notes and its records. */
const OWN = new Set(['README.md', 'base.json', 'live.json']);

/** Every file under a folder, by its path from it. A dot file (.DS_Store) is none of the site's. */
function filesIn(dir, from = '') {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(path.join(dir, from), { withFileTypes: true })
    .filter((e) => !e.name.startsWith('.'))
    .flatMap((e) => (e.isDirectory() ? filesIn(dir, path.posix.join(from, e.name)) : [path.posix.join(from, e.name)]))
    .sort();
}
const nextFiles = () => filesIn(NEXT).filter((f) => !OWN.has(f));
const docsFiles = () => filesIn(DOCS);
const hash = (file) => (fs.existsSync(file) ? crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 16) : null);
const docsHash = (f) => hash(path.join(DOCS, f));

const readJson = (name) => (fs.existsSync(path.join(NEXT, name)) ? JSON.parse(fs.readFileSync(path.join(NEXT, name), 'utf8')) : {});
const writeJson = (name, o) =>
  fs.writeFileSync(path.join(NEXT, name), `${JSON.stringify(Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1))), null, 2)}\n`);
/** scripts/site/next/<file> → the docs/<file> it was made from (null: a file docs/ doesn't have). */
const base = () => readJson('base.json');
/** docs/ as it is meant to be: every file, as revisely.app serves it after a merge. */
const live = () => readJson('live.json');

/** The file dev.revisely.app serves for docs/<file>: the one in scripts/site/next/, else docs/'s own. */
function onDev(file) {
  const over = path.join(NEXT, file.replace(/^docs\//, ''));
  return fs.existsSync(over) ? over : path.join(DOCS, file.replace(/^docs\//, ''));
}

/** docs/ with scripts/site/next/ over it, into `out` (made anew). */
function build(out = OUT) {
  fs.rmSync(out, { recursive: true, force: true });
  fs.cpSync(DOCS, out, { recursive: true });
  for (const f of nextFiles()) {
    fs.mkdirSync(path.dirname(path.join(out, f)), { recursive: true });
    fs.copyFileSync(path.join(NEXT, f), path.join(out, f));
  }
  return out;
}

/** What of docs/ isn't as live.json has it, and what of scripts/site/next/ stands on another docs/ file than it did. */
function problems() {
  const meant = live();
  const changed = [...new Set([...docsFiles(), ...Object.keys(meant)])].filter((f) => docsHash(f) !== (meant[f] ?? null)).sort();
  const on = base();
  const stale = nextFiles().filter((f) => !(f in on) || on[f] !== docsHash(f));
  const gone = Object.keys(on).filter((f) => !nextFiles().includes(f));
  const same = nextFiles().filter((f) => hash(path.join(NEXT, f)) === docsHash(f));
  return { changed, stale, gone, same };
}

function recordLive() {
  writeJson('live.json', Object.fromEntries(docsFiles().map((f) => [f, docsHash(f)])));
}

function main([command, ...files]) {
  const wanted = files.map((f) => f.replace(/^(docs|scripts\/site\/next)\//, ''));
  if (!command) {
    build();
    console.log(`scripts/site/.dev-site: docs/ with ${nextFiles().length} file(s) of scripts/site/next/ over it`);
  } else if (command === 'start' || command === 'rebase') {
    const on = base();
    for (const f of wanted) {
      const to = path.join(NEXT, f);
      if (command === 'start' && !fs.existsSync(to) && docsHash(f)) {
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.copyFileSync(path.join(DOCS, f), to);
      }
      if (!fs.existsSync(to)) throw new Error(`no scripts/site/next/${f}`);
      on[f] = docsHash(f);
    }
    writeJson('base.json', on);
  } else if (command === 'flip') {
    const on = base();
    for (const f of wanted) {
      const from = path.join(NEXT, f);
      if (!fs.existsSync(from)) throw new Error(`no scripts/site/next/${f}`);
      if (on[f] !== docsHash(f)) throw new Error(`docs/${f} has changed since scripts/site/next/${f} was made: bring that in and rebase it first`);
      fs.mkdirSync(path.dirname(path.join(DOCS, f)), { recursive: true });
      fs.renameSync(from, path.join(DOCS, f));
      delete on[f];
    }
    writeJson('base.json', on);
    recordLive();
  } else if (command === 'live') {
    recordLive();
  } else {
    throw new Error(`unknown: ${command}`);
  }
}

module.exports = { build, problems, nextFiles, docsFiles, onDev, DOCS, NEXT, OUT };
if (require.main === module) main(process.argv.slice(2));
