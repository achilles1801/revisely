// Firestore's limbo scan as the app ships it (metro/firestoreLimbo.js, BEHAVIOUR.md SYNC-10): the bundle keeps the
// installed scan under another name and answers without it when the three objects it reads are the ones the last scan
// left. The wrapped scan must give the installed one's answer after every history of changes. Both are built here from
// the installed React Native build's own code (the scan and the check it calls), so a Firestore upgrade that renames or
// reshapes them fails here, rather than shipping without the wrapper or with a wrong one.

import fc from 'fast-check';
import fs from 'fs';
import path from 'path';
import { runs } from './fixtures';

/* eslint-disable @typescript-eslint/no-require-imports */
const babel = require('@babel/core') as typeof import('@babel/core');
const { FIRESTORE_RN_FILE, SCAN, firestoreLimboPlugin } = require('../../../metro/firestoreLimbo') as {
  FIRESTORE_RN_FILE: RegExp;
  SCAN: string;
  firestoreLimboPlugin: babel.PluginItem;
};
/* eslint-enable @typescript-eslint/no-require-imports */

type Shape = { name: string; limbo: string; docs: string; synced: string; check: string };
type Doc = { key: string; hasLocalMutations: boolean };
type Change = ['added' | 'removed', string];

const root = path.resolve(__dirname, '../../..');
const dist = path.join(path.dirname(require.resolve('@firebase/firestore/package.json', { paths: [root] })), 'dist');
const rnFiles = fs.readdirSync(dist).filter((f) => f.endsWith('.rn.js')).map((f) => path.join(dist, f));

/** Each React Native file as the plugin leaves it, with what it found there. */
const shipped = rnFiles.map((file) => {
  const out = babel.transformSync(fs.readFileSync(file, 'utf8'), {
    babelrc: false,
    configFile: false,
    sourceType: 'module',
    compact: false,
    plugins: [firestoreLimboPlugin],
  })!;
  const meta = out.metadata as unknown as { firestoreLimboWrapped?: number; firestoreLimboShape?: Shape };
  return { file, code: out.code!, wrapped: meta.firestoreLimboWrapped ?? 0, shape: meta.firestoreLimboShape };
});
const found = shipped.filter((f) => f.wrapped > 0);

// --- Persistent sets, as Firestore's SortedSet and DocumentSet are: a change makes a new object, never edits one.
let walks = 0;
class Keys {
  constructor(readonly keys: ReadonlySet<string> = new Set()) {}
  get size() {
    return this.keys.size;
  }
  has(k: string) {
    return this.keys.has(k);
  }
  add(k: string) {
    return new Keys(new Set([...this.keys, k]));
  }
  delete(k: string) {
    return new Keys(new Set([...this.keys].filter((x) => x !== k)));
  }
  forEach(cb: (k: string) => void) {
    [...this.keys].sort().forEach((k) => cb(k));
  }
}
const EMPTY_KEYS = new Keys();
class Docs {
  constructor(readonly docs: ReadonlyMap<string, Doc> = new Map()) {}
  has(k: string) {
    return this.docs.has(k);
  }
  get(k: string) {
    return this.docs.get(k) ?? null;
  }
  forEach(cb: (d: Doc) => void) {
    walks++;
    [...this.docs.values()].sort((a, b) => (a.key < b.key ? -1 : 1)).forEach((d) => cb(d));
  }
  with(d: Doc) {
    return new Docs(new Map([...this.docs, [d.key, d]]));
  }
  without(k: string) {
    return new Docs(new Map([...this.docs].filter(([x]) => x !== k)));
  }
}
class Removed {
  constructor(readonly key: string) {}
}
class Added {
  constructor(readonly key: string) {}
}

/** The view's class, cut down to the scan and its check, from `code` (the installed file, or as shipped). */
function viewClass(code: string, shape: Shape, wrapped: boolean): new () => Record<string, unknown> {
  const ast = babel.parseSync(code, { babelrc: false, configFile: false, sourceType: 'module' })!;
  const want = wrapped ? [shape.name, SCAN, shape.check] : [shape.name, shape.check];
  let methods: string[] | null = null;
  let factory = '';
  const made: string[] = [];
  babel.traverse(ast, {
    Class(p) {
      const body = p.node.body.body.filter((m): m is babel.types.ClassMethod => m.type === 'ClassMethod' && m.key.type === 'Identifier');
      const names = body.map((m) => (m.key as babel.types.Identifier).name);
      if (methods || !names.includes('applyChanges') || !want.every((n) => names.includes(n))) return;
      methods = want.map((n) => code.slice(body[names.indexOf(n)].start!, body[names.indexOf(n)].end!));
      // What the scan takes from the module: the empty key set's factory, and the two kinds of limbo change.
      const scan = body[names.indexOf(wrapped ? SCAN : shape.name)];
      babel.traverse(
        scan,
        {
          AssignmentExpression(a) {
            const { left, right } = a.node;
            if (left.type === 'MemberExpression' && left.property.type === 'Identifier' && left.property.name === shape.limbo && right.type === 'CallExpression' && right.callee.type === 'Identifier') factory = right.callee.name;
          },
          NewExpression(n) {
            if (n.node.callee.type === 'Identifier') made.push(n.node.callee.name);
          },
        },
        p.scope,
        p,
      );
    },
  });
  if (!methods || !factory || made.length !== 2) throw new Error(`the limbo scan was not found as expected (${factory}, ${made.join(',')})`);
  // The scan lists what left limbo first, then what joined it.
  const build = new Function(factory, made[0], made[1], `return class View { ${(methods as string[]).join('\n')} };`);
  return build(() => EMPTY_KEYS, Removed, Added);
}

const changesOf = (out: unknown): Change[] =>
  (out as (Removed | Added)[]).map((c) => [c instanceof Added ? 'added' : 'removed', c.key] as Change).sort((a, b) => (a.join() < b.join() ? -1 : 1));

type Step =
  | { kind: 'scan' }
  | { kind: 'doc'; key: string; local: boolean }
  | { kind: 'sameDoc'; key: string }
  | { kind: 'dropDoc'; key: string }
  | { kind: 'sync'; key: string }
  | { kind: 'unsync'; key: string }
  | { kind: 'current'; on: boolean }
  | { kind: 'reset' };

const keys = fc.constantFrom('p001', 'p002', 'p003', 'p004', 'p005', 'p006');
const steps = fc.array(
  fc.oneof(
    { weight: 6, arbitrary: fc.constant<Step>({ kind: 'scan' }) },
    { weight: 3, arbitrary: fc.record({ kind: fc.constant('doc' as const), key: keys, local: fc.boolean() }) },
    { weight: 1, arbitrary: fc.record({ kind: fc.constant('sameDoc' as const), key: keys }) },
    { weight: 2, arbitrary: fc.record({ kind: fc.constant('dropDoc' as const), key: keys }) },
    { weight: 3, arbitrary: fc.record({ kind: fc.constant('sync' as const), key: keys }) },
    { weight: 2, arbitrary: fc.record({ kind: fc.constant('unsync' as const), key: keys }) },
    { weight: 2, arbitrary: fc.record({ kind: fc.constant('current' as const), on: fc.boolean() }) },
    { weight: 1, arbitrary: fc.constant<Step>({ kind: 'reset' }) },
  ),
  // Long histories: a wrong answer needs a scan, then a change to one thing the scan reads alone, then a scan.
  { minLength: 20, maxLength: 80, size: 'max' },
);

describe("Firestore's limbo scan, as shipped", () => {
  it('[SYNC-10] is wrapped in exactly one class of Firestore’s React Native build, the one whose applyChanges calls it', () => {
    expect(rnFiles.length).toBeGreaterThan(0);
    expect(rnFiles.every((f) => FIRESTORE_RN_FILE.test(f))).toBe(true);
    expect(found).toHaveLength(1);
    expect(found[0].wrapped).toBe(1);
    const { shape, code } = found[0];
    expect(new Set([shape!.limbo, shape!.docs, shape!.synced]).size).toBe(3);
    // The scan itself is still there, whole, under its new name; the wrapper has its old one.
    expect(code).toContain(`${SCAN}() {`);
    expect(code).toContain(`this.${SCAN}()`);
    expect(code).toContain(`applyChanges(`);
  });

  it('[SYNC-10] answers as the installed scan does after every history of changes, and keeps the same keys in limbo', () => {
    const { file, code, shape } = found[0];
    const Installed = viewClass(fs.readFileSync(file, 'utf8'), shape!, false);
    const Shipped = viewClass(code, shape!, true);
    fc.assert(
      fc.property(steps, (history) => {
        const views = [new Installed(), new Shipped()];
        for (const v of views) Object.assign(v, { current: false, [shape!.docs]: new Docs(), [shape!.synced]: EMPTY_KEYS, [shape!.limbo]: EMPTY_KEYS });
        for (const step of history) {
          const answers = views.map((v) => {
            const docs = v[shape!.docs] as Docs;
            const synced = v[shape!.synced] as Keys;
            if (step.kind === 'doc') v[shape!.docs] = docs.with({ key: step.key, hasLocalMutations: step.local });
            // The same document in a new set: nothing the scan reads differs, only the object.
            else if (step.kind === 'sameDoc') v[shape!.docs] = docs.get(step.key) ? docs.with({ ...docs.get(step.key)! }) : docs;
            else if (step.kind === 'dropDoc') v[shape!.docs] = docs.without(step.key);
            else if (step.kind === 'sync') v[shape!.synced] = synced.add(step.key);
            else if (step.kind === 'unsync') v[shape!.synced] = synced.delete(step.key);
            else if (step.kind === 'current') v.current = step.on;
            // As the view's reset from the local store does (multi-tab): the limbo keys emptied. The hardest case for the
            // wrapper: the documents and the synced keys are the objects they were.
            else if (step.kind === 'reset') v[shape!.limbo] = EMPTY_KEYS;
            else return changesOf((v[shape!.name] as () => unknown).call(v));
            return null;
          });
          expect(answers[1]).toEqual(answers[0]);
          expect([...(views[1][shape!.limbo] as Keys).keys].sort()).toEqual([...(views[0][shape!.limbo] as Keys).keys].sort());
        }
      }),
      { numRuns: runs(1500) },
    );
  });

  it('[SYNC-10] news for another listener walks none of this one’s documents; a change to it walks them once', () => {
    const { code, shape } = found[0];
    const Shipped = viewClass(code, shape!, true);
    const view = new Shipped();
    // The account's 604 pages, all confirmed by the server.
    let docs = new Docs();
    let synced = EMPTY_KEYS;
    for (let p = 1; p <= 604; p++) {
      docs = docs.with({ key: `p${String(p).padStart(3, '0')}`, hasLocalMutations: false });
      synced = synced.add(`p${String(p).padStart(3, '0')}`);
    }
    Object.assign(view, { current: true, [shape!.docs]: docs, [shape!.synced]: synced, [shape!.limbo]: EMPTY_KEYS });
    const scan = () => changesOf((view[shape!.name] as () => unknown).call(view));
    walks = 0;
    expect(scan()).toEqual([]);
    expect(walks).toBe(1);
    // Seven queries answered as Activity comes into view, each with news for its own listener only.
    for (let i = 0; i < 7; i++) expect(scan()).toEqual([]);
    expect(walks).toBe(1);
    // A page revised on this phone: its document is new, the view's set is new, and the scan runs.
    view[shape!.docs] = docs.with({ key: 'p050', hasLocalMutations: true });
    expect(scan()).toEqual([]);
    expect(walks).toBe(2);
    // The server drops a page it had confirmed (deleted elsewhere): it is in limbo, found at once.
    view[shape!.synced] = synced.delete('p007');
    expect(scan()).toEqual([['added', 'p007']]);
    expect(walks).toBe(3);
  });
});
