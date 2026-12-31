// Firestore's limbo scan, skipped at bundle time when nothing it reads has changed.
//
// A Firestore view (one per listener or query) keeps the documents it shows, the keys the server says match, and the
// keys "in limbo" (shown here but no longer confirmed by the server). Each time the sync engine has news, for ANY
// listener, it calls applyChanges on EVERY view, and applyChanges runs the limbo scan: every document of the view is
// looked up in the synced keys, by the path comparator. The SDK says so itself ("TODO(klimt): Do this incrementally so
// that it's not quadratic"). Revisely listens to the account's 604 pages, so each server answer to each query walks 604
// documents: 116-296 ms of the JavaScript thread on every return to Home or Activity, whatever the account holds
// (Hermes profile on CI's Android emulator, Dec 18 2026), and again on every write's acknowledgement.
//
// The scan reads three things: the view's documents, its synced keys and its limbo keys. All three are persistent
// structures: a change makes a new object, never edits one. So when all three are the very objects the last scan
// left, the scan would find the same limbo keys and report no change. The plugin keeps the scan under another name
// and puts that check in front of it. Nothing else of the SDK changes.
//
// tests/scenarios/properties/firestoreLimbo.property.ts runs the installed SDK's own scan beside the wrapped one over
// random histories, and fails when a Firestore upgrade reshapes the code so the plugin no longer finds it.
'use strict';

const { FIRESTORE_RN_FILE } = require('./firestoreCompare');

/** The scan as the plugin renames it, and the three objects the last scan left. */
const SCAN = '__reviselyLimboScan';
const SEEN = { docs: '__reviselyLimboDocs', synced: '__reviselyLimboSynced', limbo: '__reviselyLimboKeys' };
/** On globalThis: how often the scan ran and how often it was skipped, so a build can show the wrapper is in it. */
const COUNTS = '__reviselyLimbo';

/**
 * What the scan reads, from its own code: `this.current`, then `const e = this.<limbo>; this.<limbo> = …(),
 * this.<docs>.forEach(e => { this.<check>(e.key) && … })`, and in <check>, `!this.<synced>.has(e) && …`.
 * Null when a method isn't that scan.
 */
function limboScanShape(t, scan, methods) {
  if (scan.params.length !== 0) return null;
  const [guard, keep, ...rest] = scan.body.body;
  // if (!this.current) return [];
  if (
    !t.isIfStatement(guard) ||
    !t.isUnaryExpression(guard.test, { operator: '!' }) ||
    !t.isMemberExpression(guard.test.argument) ||
    !t.isThisExpression(guard.test.argument.object) ||
    !t.isIdentifier(guard.test.argument.property, { name: 'current' })
  ) return null;
  // const e = this.<limbo>;
  if (!t.isVariableDeclaration(keep) || keep.declarations.length !== 1) return null;
  const init = keep.declarations[0].init;
  if (!t.isMemberExpression(init) || !t.isThisExpression(init.object) || !t.isIdentifier(init.property)) return null;
  const limbo = init.property.name;
  let docs = null;
  let check = null;
  let reset = false;
  t.traverseFast(t.blockStatement(rest), (node) => {
    // this.<limbo> = <factory>()
    if (
      t.isAssignmentExpression(node) &&
      t.isMemberExpression(node.left) &&
      t.isThisExpression(node.left.object) &&
      t.isIdentifier(node.left.property, { name: limbo }) &&
      t.isCallExpression(node.right) &&
      node.right.arguments.length === 0
    ) reset = true;
    // this.<docs>.forEach(…)
    if (
      !docs &&
      t.isCallExpression(node) &&
      t.isMemberExpression(node.callee) &&
      t.isIdentifier(node.callee.property, { name: 'forEach' }) &&
      t.isMemberExpression(node.callee.object) &&
      t.isThisExpression(node.callee.object.object) &&
      t.isIdentifier(node.callee.object.property) &&
      node.callee.object.property.name !== limbo
    ) docs = node.callee.object.property.name;
    // this.<check>(e.key)
    if (
      !check &&
      t.isCallExpression(node) &&
      t.isMemberExpression(node.callee) &&
      t.isThisExpression(node.callee.object) &&
      t.isIdentifier(node.callee.property) &&
      node.arguments.length === 1 &&
      t.isMemberExpression(node.arguments[0]) &&
      t.isIdentifier(node.arguments[0].property, { name: 'key' })
    ) check = node.callee.property.name;
  });
  if (!reset || !docs || !check) return null;
  const checker = methods.find((m) => t.isIdentifier(m.key, { name: check }) && m.params.length === 1);
  if (!checker) return null;
  let synced = null;
  t.traverseFast(checker.body, (node) => {
    // this.<synced>.has(e)
    if (
      !synced &&
      t.isCallExpression(node) &&
      t.isMemberExpression(node.callee) &&
      t.isIdentifier(node.callee.property, { name: 'has' }) &&
      t.isMemberExpression(node.callee.object) &&
      t.isThisExpression(node.callee.object.object) &&
      t.isIdentifier(node.callee.object.property)
    ) synced = node.callee.object.property.name;
  });
  if (!synced || synced === docs || synced === limbo) return null;
  return { limbo, docs, synced, check };
}

/** The scan's name in a class: the method applyChanges calls as `… ? this.<scan>() : []`. */
function scanCalledByApplyChanges(t, methods) {
  const apply = methods.find((m) => t.isIdentifier(m.key, { name: 'applyChanges' }) && m.params.length === 4);
  if (!apply) return null;
  let name = null;
  t.traverseFast(apply.body, (node) => {
    if (
      !name &&
      t.isConditionalExpression(node) &&
      t.isCallExpression(node.consequent) &&
      node.consequent.arguments.length === 0 &&
      t.isMemberExpression(node.consequent.callee) &&
      t.isThisExpression(node.consequent.callee.object) &&
      t.isIdentifier(node.consequent.callee.property) &&
      t.isArrayExpression(node.alternate) &&
      node.alternate.elements.length === 0
    ) name = node.consequent.callee.property.name;
  });
  return name;
}

/** The method put in the scan's place: the same answer without the walk when nothing it reads has changed. */
function wrapperSource(name, shape) {
  return `class X { ${name}() {
    if (!this.current) return [];
    const count = globalThis.${COUNTS} || (globalThis.${COUNTS} = { scans: 0, skips: 0 });
    if (this.${SEEN.docs} === this.${shape.docs} && this.${SEEN.synced} === this.${shape.synced} && this.${SEEN.limbo} === this.${shape.limbo}) {
      count.skips++;
      return [];
    }
    count.scans++;
    const changes = this.${SCAN}();
    this.${SEEN.docs} = this.${shape.docs};
    this.${SEEN.synced} = this.${shape.synced};
    this.${SEEN.limbo} = this.${shape.limbo};
    return changes;
  } }`;
}

/** A Babel plugin: in the view's class, the limbo scan is renamed and a wrapper with its old name checks first. */
function firestoreLimboPlugin({ template, types: t }) {
  return {
    name: 'revisely-firestore-limbo',
    visitor: {
      Class(path, state) {
        const methods = path.node.body.body.filter((m) => t.isClassMethod(m) && m.kind === 'method' && !m.static && !m.computed);
        const name = scanCalledByApplyChanges(t, methods);
        if (!name) return;
        const scan = methods.find((m) => t.isIdentifier(m.key, { name }));
        const shape = scan && limboScanShape(t, scan, methods);
        if (!shape) return;
        const wrapper = template.statement.ast(wrapperSource(name, shape)).body.body[0];
        scan.key = t.identifier(SCAN);
        path.node.body.body.push(wrapper);
        state.file.metadata.firestoreLimboWrapped = (state.file.metadata.firestoreLimboWrapped || 0) + 1;
        state.file.metadata.firestoreLimboShape = { name, ...shape };
      },
    },
  };
}

module.exports = { FIRESTORE_RN_FILE, SCAN, SEEN, COUNTS, firestoreLimboPlugin, limboScanShape, scanCalledByApplyChanges, wrapperSource };
