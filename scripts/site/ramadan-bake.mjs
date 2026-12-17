// The Ramadan theme written into the site's pages (Majd, Dec 17 2026: "u can turn on the ramadan thing now").
//
// revisely.app serves its pages straight from docs/, with no Worker in front of them: a Worker there would answer
// with an error page if the account ever passed the free plan's 100,000 requests a day, where a static page can't
// fail. So the pages carry the theme in their HTML, exactly as worker/ramadan.ts's dressForRamadan dresses them on
// dev.revisely.app (worker/__tests__/ramadanTheme.test.ts holds them to it), and docs/assets/ramadan.js moves the
// phases on in the visitor's browser and takes the theme off after Eid's third day, with no deploy.
//
//   node scripts/site/ramadan-bake.mjs     dress every page in docs/ and scripts/site/next/ (not /record) for the
//                                          dates in wrangler.dev.jsonc (RAMADAN_START, RAMADAN_EID), on today's phase
//
// Run it again when the dates are corrected after the moon sighting (change them in wrangler.dev.jsonc first). Run
// after Eid's third day, it takes the theme out of the pages again (dressForRamadan dresses nothing once it's over).
// Then `node scripts/site/dev-site.js live` (and `rebase` for the files in scripts/site/next/).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { dressForRamadan, dressesPath, ramadanDates, ramadanPhase, undressForRamadan } = await import(
  path.join(ROOT, 'worker', 'ramadan.ts')
);

/** The dates dev.revisely.app's worker uses: the one place they're set. */
export function bakedDates() {
  const config = fs.readFileSync(path.join(ROOT, 'wrangler.dev.jsonc'), 'utf8');
  const v = (k) => new RegExp(`"${k}":\\s*"([^"]*)"`).exec(config)?.[1];
  return ramadanDates({ RAMADAN_START: v('RAMADAN_START'), RAMADAN_EID: v('RAMADAN_EID') });
}

/** Every HTML page under a folder, with the path it's served at. */
function pages(dir) {
  const out = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f);
      else if (e.name.endsWith('.html')) out.push({ file: f, at: '/' + path.relative(dir, f).replace(/index\.html$/, '') });
    }
  };
  walk(dir);
  return out;
}

const dates = bakedDates();
if (!dates.start || !dates.eid) throw new Error('wrangler.dev.jsonc has no RAMADAN_START and RAMADAN_EID');
const now = Date.now();
const phase = ramadanPhase(now, dates);
let changed = 0;
for (const dir of ['docs', 'scripts/site/next']) {
  for (const { file, at } of pages(path.join(ROOT, dir))) {
    if (!dressesPath(at)) continue;
    const html = fs.readFileSync(file, 'utf8');
    const plain = undressForRamadan(html);
    const next = dressForRamadan(plain, { phase, dates, now });
    if (next !== html) {
      fs.writeFileSync(file, next);
      changed += 1;
      console.log(`${path.relative(ROOT, file)}: ${next === plain ? 'plain again' : `dressed (${phase})`}`);
    }
  }
}
console.log(`${changed} page(s) changed; dates ${dates.start} to ${dates.eid}, phase ${phase}`);
