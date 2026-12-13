// Account deletion's lists (accountDeletion.ts, BEHAVIOUR.md ACCOUNT-1): what is outside users/{uid} can't be found by
// listing, so every top-level collection the functions or firestore.rules name must be in one of them. A new one fails here
// until someone says whether it holds anything by account, and whether that goes with the account.
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { ANONYMOUS, DELETED, FILES, KEPT, NOT_BY_ACCOUNT } from '../accountDeletion';

const SRC = join(__dirname, '..');

function sources(dir = SRC): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return e.name === '__tests__' ? [] : sources(p);
    return /\.ts$/.test(e.name) ? [p] : [];
  });
}

// `db.collection('x').doc().id` only makes an id: nothing is there.
const code = sources().map((file) => readFileSync(file, 'utf8').replace(/db\.collection\('\w+'\)\.doc\(\)\.id/g, "''"));

/** A collection named by a constant (`db.collection(CONSOLE_AUDIT)`): its value. */
function constant(name: string): string {
  const values = new Set(code.flatMap((s) => [...s.matchAll(new RegExp(`\\bconst ${name} = '([^']+)'`, 'g'))].map((m) => m[1])));
  if (values.size !== 1) throw new Error(`${name}: ${values.size} values`);
  return [...values][0];
}

/** The top-level collection each `db.collection(…)` and `db.doc(…)` names (a collection-group query names none). */
function inCode(): string[] {
  const out = new Set<string>();
  for (const s of code) {
    for (const [, first] of s.matchAll(/\b(?:db|adminDb)\s*\.(?:collection|doc)\(\s*(['`][A-Za-z_]\w*|`\$\{[A-Z_]+\}|[A-Z][A-Z_]+)/g)) {
      const name = first.replace(/^['`]|^\$\{/g, '');
      out.add(/^\$\{|^[A-Z][A-Z_]+$/.test(name) ? constant(name.replace(/[${}]/g, '')) : name);
    }
  }
  return [...out].sort();
}

/** The top-level collections firestore.rules names. */
function inRules(): string[] {
  const rules = readFileSync(join(SRC, '../../firestore.rules'), 'utf8').replace(/\/\/.*$/gm, '');
  return [...new Set([...rules.matchAll(/^ {4}match \/([A-Za-z]\w*)\//gm)].map((m) => m[1]))].sort();
}

it('[ACCOUNT-1] every top-level collection is deleted with the account, kept without who it was, kept for a reason, or holds nothing by account', () => {
  const lists = ['users', ...DELETED, ...ANONYMOUS, ...Object.keys(KEPT), ...NOT_BY_ACCOUNT];
  expect(inCode().length).toBeGreaterThan(20);
  expect(inRules().length).toBeGreaterThan(10);
  expect([...new Set([...inCode(), ...inRules()])].filter((name) => !lists.includes(name))).toEqual([]);
  // Each in one list only, and none there that nothing names any more (the checker names reciteLimits, in its own repository).
  expect(lists.filter((name, i) => lists.indexOf(name) !== i)).toEqual([]);
  expect(lists.filter((name) => ![...inCode(), ...inRules(), 'reciteLimits'].includes(name))).toEqual([]);
});

it('[ACCOUNT-1] every place in Storage with a folder for each account is deleted with it, a tester’s backups too', () => {
  const rules = readFileSync(join(SRC, '../../storage.rules'), 'utf8').replace(/\/\/.*$/gm, '');
  const folders = [...rules.matchAll(/^ {4}match \/([a-z-]+(?:\/[a-z-]+)?)\/\{/gm)].map((m) => m[1]);
  // The model, its pack and the lab reciters' verses are the app's own; of the backups, a tester's resets have a
  // folder for each account.
  const own = folders.filter((f) => !['models/recite', 'packs/recite', 'lab-reciters'].includes(f)).map((f) => (f === 'backups' ? 'backups/tester-resets' : f));
  expect(own.sort()).toEqual([...FILES].sort());
});
