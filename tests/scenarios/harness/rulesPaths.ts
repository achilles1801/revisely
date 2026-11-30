// The paths firestore.rules names, as written there with every variable as {}: `users/{}/journal/{}/entries/{}`. For tests
// that must hear of a collection the rules gain (deleteAccount, ACCOUNT-1).
import { readFileSync } from 'fs';
import { join } from 'path';

/** Every `match` path of `rules` under the database's documents, nested ones joined to the match they are in. */
export function matchPaths(rules: string): string[] {
  // Comments and strings may hold braces of their own.
  const code = rules.replace(/\/\/.*$/gm, '').replace(/'[^'\n]*'/g, "''");
  const open: (string | null)[] = [];
  const out: string[] = [];
  for (const [token, path] of code.matchAll(/\bmatch\s+(\/\S+)\s*\{|[{}]/g)) {
    if (path) {
      const whole = open.filter((p): p is string => p !== null).join('') + path.replace(/\{[^}]*\}/g, '{}');
      open.push(path.replace(/\{[^}]*\}/g, '{}'));
      const under = whole.split('/documents/')[1];
      if (under) out.push(under);
    } else if (token === '{') open.push(null);
    else open.pop();
  }
  if (open.length) throw new Error('firestore.rules: braces left open');
  return out;
}

/** What the rules name under an account: `pages/{}`, `journal/{}/entries/{}`, … */
export function rulesUnderUsers(): string[] {
  const rules = readFileSync(join(__dirname, '../../../firestore.rules'), 'utf8');
  return matchPaths(rules)
    .filter((p) => p.startsWith('users/{}/'))
    .map((p) => p.slice('users/{}/'.length))
    .sort();
}
