/**
 * Copy one person's account from one Firebase project into their account on another (Revisely Dev → production), so
 * the other app opens as the first one does. The same sign-in (an email) is found in each project; the target keeps
 * who it is, and what it held before goes into a backup that restore-account.js puts back.
 *
 * Dry by default: it reads both accounts and prints what it would copy, drop and map, in counts and field names. Nothing
 * is written anywhere.
 *
 * With --yes:
 *   1. The source account is backed up (read only; reset-account.js's backup, checked). The copy is made from that
 *      backup, so what was copied stays on disk.
 *   2. The target account is backed up the same way, checked, before anything changes.
 *   3. The target's documents the source doesn't have go (a recording's record becomes a tombstone, as reset-account.js
 *      does, so a phone with its audio keeps it local-only). Its usage counters (stats) stay.
 *   4. Every other source document is written at the same path under the target's uid, the uid inside it changed too.
 *   5. The backed-up recordings' files are copied to the target's bucket, each checked by MD5 (a new download token).
 *   6. The user document last: the source's, with the target's own uid, email, name, photo, createdAt and previewTester,
 *      and a new `dataResetAt`, so the target's phones drop their offline copy and outbox (lib/offline/reset.ts) and load
 *      the new data.
 *   7. It reads the target again and checks every document and file against what it meant to write.
 *
 * Never copied: the source's identity and environment (previewTester, Premium and entitlements, usage counters and caps,
 * Revo's count, tester resets, push tokens, createdAt, email), all of which live outside users/<uid> or in USER_KEEP.
 * Revo's and the coach's settings (coachSettings, functions-written) give only TOP_LEVEL_FIELDS. A voice only Revisely
 * Dev plays (LAB_RECITERS) is dropped, so the store app shows its own default.
 *
 * Undo: GOOGLE_APPLICATION_CREDENTIALS=<target key> node scripts/restore-account.js <target backup> --exact --yes
 *
 * Run from the functions/ directory:
 *   node scripts/port-account.js <email> --from-key ~/secrets/revisely-dev-admin.json --to-key ~/secrets/revisely-admin.json
 *   ... --yes --from-uid <uid> --to-uid <uid>   # back up both, then copy (the uids the dry run printed)
 * Options: --out <dir> (default ~/secrets/backups), --from-bucket / --to-bucket (default <project>.firebasestorage.app),
 * --from-backup <dir> (copy from a backup of the source instead of reading it), and on the emulators --from-project and
 * --to-project in place of the keys.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const admin = require('firebase-admin');
const { Timestamp, GeoPoint } = require('firebase-admin/firestore');
const { encode, walk, md5, findAccount, summary, backup } = require('./reset-account');

const PROTECTED = ['applereview@revisely.app'];
/** What the target keeps of its own user document: who the account is, and what only an admin sets. */
const USER_KEEP = ['uid', 'email', 'displayName', 'photoURL', 'createdAt', 'previewTester'];
/** Set again here, never taken from the source. */
const USER_SET = ['dataResetAt', 'updatedAt'];
/** The target's own subcollections, never replaced: stats/usage is the digest's usage counter. */
const COLLECTIONS_KEPT = ['stats'];
/** Voices only Revisely Dev plays (src/lib/labReciters.ts, LAB_RECITERS): the store app plays its default under the name. */
const LAB_RECITERS = ['khedr'];
/** Top-level documents keyed by the account, and the fields of each that are the person's own choice. */
const TOP_LEVEL_FIELDS = { coachSettings: ['tafsirBooks'] };

function arg(name) {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
}

function decode(v, db) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map((x) => decode(x, db));
  switch (v.__type) {
    case 'timestamp':
      return new Timestamp(v.seconds, v.nanoseconds);
    case 'geopoint':
      return new GeoPoint(v.latitude, v.longitude);
    case 'ref':
      return db.doc(v.path);
    case 'bytes':
      return Buffer.from(v.base64, 'base64');
  }
  const out = {};
  for (const [k, x] of Object.entries(v)) out[k] = decode(x, db);
  return out;
}

/** The source's uid, wherever it appears (values, keys, reference paths), as the target's. */
function remap(v, from, to) {
  if (typeof v === 'string') return v.split(from).join(to);
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map((x) => remap(x, from, to));
  const out = {};
  for (const [k, x] of Object.entries(v)) out[k.split(from).join(to)] = remap(x, from, to);
  return out;
}

/** Same JSON whatever the order of keys. */
function canonical(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  return `{${Object.keys(v)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`)
    .join(',')}}`;
}

/** 'sessions', 'revoChats/messages': the collections a path under an account goes through. */
function collectionOf(rel) {
  return rel
    .split('/')
    .filter((_, i) => i % 2 === 1)
    .join('/');
}

/** Field paths (no values) of strings that name the source project: what would still point at it after the copy. */
function pointsAt(v, needle, at, out) {
  if (typeof v === 'string') {
    if (v.includes(needle)) out.add(at);
  } else if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) pointsAt(x, needle, Array.isArray(v) ? `${at}[]` : `${at}.${k}`, out);
  }
  return out;
}

const tally = (list) => list.reduce((m, k) => ((m[k] = (m[k] ?? 0) + 1), m), {});

/**
 * What the copy writes, from a source snapshot ({ uid, project, docs, files }, docs encoded as reset-account.js's backup
 * holds them) onto the target's account as it is now ({ uid, docs }).
 */
function plan(src, tgt, now) {
  const D = src.uid;
  const P = tgt.uid;
  const root = `users/${D}`;
  const stamp = encode(now);
  const srcUser = src.docs.find((d) => d.path === root)?.data;
  const tgtUser = tgt.docs.find((d) => d.path === `users/${P}`)?.data;
  if (!srcUser) throw new Error('The source account has no user document. Nothing changed.');
  if (!tgtUser)
    throw new Error('The target account has no user document: sign in to its app once first. Nothing changed.');

  const docs = [];
  const kept = [];
  for (const d of src.docs) {
    if (d.path === root) continue;
    if (!d.path.startsWith(`${root}/`))
      throw new Error(`The source holds ${d.path}, outside its account. Nothing changed.`);
    const rel = d.path.slice(root.length);
    if (COLLECTIONS_KEPT.includes(collectionOf(rel).split('/')[0])) {
      kept.push(collectionOf(rel));
      continue;
    }
    docs.push({ path: `users/${P}${remap(rel, D, P)}`, data: remap(d.data, D, P) });
  }

  const mapped = [];
  const user = remap(srcUser, D, P);
  for (const k of [...USER_KEEP, ...USER_SET]) delete user[k];
  if (typeof user.reciter === 'string' && LAB_RECITERS.includes(user.reciter.split(':')[0])) {
    delete user.reciter;
    mapped.push('reciter: a voice only Revisely Dev plays, dropped (the store app shows its default)');
  }
  for (const k of USER_KEEP) if (k in tgtUser) user[k] = tgtUser[k];
  user.uid = P;
  user.updatedAt = stamp;
  user.dataResetAt = stamp;

  // The target's own documents the copy doesn't replace.
  const want = new Set(docs.map((d) => d.path));
  const remove = [];
  const tombstone = [];
  for (const d of tgt.docs) {
    if (d.path === `users/${P}` || want.has(d.path)) continue;
    const rel = d.path.slice(`users/${P}`.length);
    const col = collectionOf(rel);
    if (COLLECTIONS_KEPT.includes(col.split('/')[0])) continue;
    if (col === 'recordings') {
      if (d.data.deletedAt === undefined) tombstone.push(d.path);
    } else remove.push(d.path);
  }

  const files = src.files.map((f) => ({ ...f, to: remap(f.name, D, P) }));
  const stray = new Set();
  if (src.project) {
    pointsAt(user, src.project, 'user', stray);
    for (const d of docs) pointsAt(d.data, src.project, collectionOf(d.path.slice(`users/${P}`.length)), stray);
  }

  return {
    from: D,
    to: P,
    user,
    docs,
    files,
    remove,
    tombstone,
    counts: tally(docs.map((d) => collectionOf(d.path.slice(`users/${P}`.length)))),
    notCopied: tally(kept),
    userFields: Object.keys(user).sort(),
    /** The source user document's fields not taken from it: the target's own, set again, or dropped. */
    userNotTaken: Object.keys(srcUser)
      .filter((k) => !(k in user) || USER_KEEP.includes(k) || USER_SET.includes(k))
      .sort(),
    mapped,
    stray: [...stray].sort(),
  };
}

/** The live account as a snapshot: every document under users/<uid>, and its recordings' files (read on demand). */
async function snapshot(db, bucket, uid, project) {
  const docs = [];
  const userSnap = await db.doc(`users/${uid}`).get();
  if (userSnap.exists) docs.push({ path: `users/${uid}`, data: encode(userSnap.data()) });
  await walk(db.doc(`users/${uid}`), docs);
  const [listing] = await bucket.getFiles({ prefix: `recordings/${uid}/` });
  const files = listing.map((f) => ({
    name: f.name,
    size: Number(f.metadata.size),
    md5Hash: f.metadata.md5Hash,
    contentType: f.metadata.contentType,
    metadata: f.metadata.metadata ?? null,
  }));
  return { uid, project, docs, files, read: async (name) => (await bucket.file(name).download())[0] };
}

/** A backup made by reset-account.js (or by this script) as a snapshot. */
function fromBackup(dir) {
  const back = JSON.parse(fs.readFileSync(path.join(dir, 'firestore.json'), 'utf8'));
  const files = JSON.parse(fs.readFileSync(path.join(dir, 'storage.json'), 'utf8'));
  return {
    uid: back.uid,
    project: back.project,
    docs: back.docs,
    files,
    dir,
    read: async (name) => fs.readFileSync(path.join(dir, 'storage', name)),
  };
}

/** Top-level documents keyed by the account: the fields the copy carries over. */
async function topLevel(srcDb, D) {
  const out = {};
  for (const [col, fields] of Object.entries(TOP_LEVEL_FIELDS)) {
    const data = (await srcDb.doc(`${col}/${D}`).get()).data();
    const picked = Object.fromEntries(fields.filter((f) => data && f in data).map((f) => [f, encode(data[f])]));
    if (Object.keys(picked).length) out[col] = picked;
  }
  return out;
}

async function write(db, bucket, src, p, top) {
  const now = new Timestamp(p.user.dataResetAt.seconds, p.user.dataResetAt.nanoseconds);
  const writer = db.bulkWriter();
  writer.onWriteError((e) => e.failedAttempts < 5);
  for (const at of p.remove) writer.delete(db.doc(at));
  for (const at of p.tombstone) writer.set(db.doc(at), { deletedAt: now });
  for (const d of p.docs) writer.set(db.doc(d.path), decode(d.data, db));
  await writer.close();

  const [have] = await bucket.getFiles({ prefix: `recordings/${p.to}/` });
  const want = new Set(p.files.map((f) => f.to));
  for (const f of have) if (!want.has(f.name)) await f.delete();
  for (const f of p.files) {
    const body = await src.read(f.name);
    if (f.md5Hash && crypto.createHash('md5').update(body).digest('base64') !== f.md5Hash) {
      throw new Error(`${f.name} doesn't match its MD5; the user document is not written yet.`);
    }
    const { firebaseStorageDownloadTokens, ...meta } = f.metadata ?? {};
    await bucket.file(f.to).save(body, {
      resumable: false,
      contentType: f.contentType,
      metadata: {
        contentType: f.contentType,
        metadata: { ...meta, firebaseStorageDownloadTokens: crypto.randomUUID() },
      },
    });
  }

  for (const [col, fields] of Object.entries(top)) {
    await db.doc(`${col}/${p.to}`).set({ ...decode(fields, db), updatedAt: now }, { merge: true });
  }
  await db.doc(`users/${p.to}`).set(decode(p.user, db));
}

/** Problems (empty when none): every document and file the copy meant to write is there, as meant, and nothing else. */
async function verify(db, bucket, p) {
  const problems = [];
  const docs = [];
  const userSnap = await db.doc(`users/${p.to}`).get();
  if (userSnap.exists) docs.push({ path: `users/${p.to}`, data: encode(userSnap.data()) });
  await walk(db.doc(`users/${p.to}`), docs);
  const now = new Map(docs.map((d) => [d.path, d.data]));
  const expect = [{ path: `users/${p.to}`, data: p.user }, ...p.docs];
  let differ = 0;
  for (const d of expect) if (!now.has(d.path) || canonical(now.get(d.path)) !== canonical(d.data)) differ++;
  if (differ) problems.push(`${differ} documents not as copied`);
  const meant = new Set(expect.map((d) => d.path));
  const extra = docs.filter((d) => {
    if (meant.has(d.path)) return false;
    const col = collectionOf(d.path.slice(`users/${p.to}`.length));
    if (COLLECTIONS_KEPT.includes(col.split('/')[0])) return false;
    return !(col === 'recordings' && d.data.deletedAt !== undefined && Object.keys(d.data).length === 1);
  });
  if (extra.length)
    problems.push(
      `${extra.length} documents the source doesn't have (${Object.entries(
        tally(extra.map((d) => collectionOf(d.path.slice(`users/${p.to}`.length)))),
      )
        .map(([c, n]) => `${c} ${n}`)
        .join(', ')})`,
    );
  const [files] = await bucket.getFiles({ prefix: `recordings/${p.to}/` });
  const byName = new Map(files.map((f) => [f.name, f]));
  for (const f of p.files) {
    const there = byName.get(f.to);
    if (!there) problems.push(`no ${f.to}`);
    else if (f.md5Hash && there.metadata.md5Hash !== f.md5Hash) problems.push(`${f.to} differs`);
  }
  if (files.length !== p.files.length) problems.push(`${files.length} recording files, expected ${p.files.length}`);
  return problems;
}

function app(side) {
  const key = arg(`--${side}-key`);
  let projectId = arg(`--${side}-project`);
  let credential;
  if (key) {
    const json = JSON.parse(fs.readFileSync(key.replace(/^~/, os.homedir()), 'utf8'));
    projectId = projectId ?? json.project_id;
    credential = admin.credential.cert(json);
  }
  if (!projectId) throw new Error(`Give --${side}-key (or, on the emulators, --${side}-project).`);
  if (!credential && !process.env.FIRESTORE_EMULATOR_HOST)
    throw new Error(`--${side}-project is for the emulators: give --${side}-key.`);
  const a = admin.initializeApp(
    {
      projectId,
      ...(credential && { credential }),
      storageBucket: arg(`--${side}-bucket`) ?? `${projectId}.firebasestorage.app`,
    },
    side,
  );
  return { projectId, db: a.firestore(), bucket: a.storage().bucket(), auth: a.auth() };
}

function explain(p, src, tgtSummary) {
  const lines = [];
  lines.push(
    `Copies: ${Object.entries(p.counts)
      .map(([c, n]) => `${c} ${n}`)
      .join(
        ', ',
      )}; ${p.files.length} recording files (${(p.files.reduce((s, f) => s + (f.size ?? 0), 0) / 1e6).toFixed(1)} MB)`,
  );
  lines.push(
    `User document: ${p.userFields.length} fields; the target keeps its own ${USER_KEEP.join(', ')}; new dataResetAt`,
  );
  lines.push(`Not taken from the source's user document: ${p.userNotTaken.join(', ')}`);
  if (p.mapped.length) lines.push(`Mapped: ${p.mapped.join('; ')}`);
  if (Object.keys(p.notCopied).length)
    lines.push(
      `Not copied (the target keeps its own): ${Object.entries(p.notCopied)
        .map(([c, n]) => `${c} ${n}`)
        .join(', ')}`,
    );
  lines.push(
    `The target's own that go: ${p.remove.length} documents (${
      Object.entries(tally(p.remove.map((x) => collectionOf(x.slice(`users/${p.to}`.length)))))
        .map(([c, n]) => `${c} ${n}`)
        .join(', ') || 'none'
    }), ${p.tombstone.length} recordings → tombstones`,
  );
  if (tgtSummary)
    lines.push(
      `The target holds now: ${JSON.stringify(tgtSummary.counts)} | ${tgtSummary.files.length} recording files`,
    );
  lines.push(
    p.stray.length
      ? `⚠ Still naming ${src.project} after the copy: ${p.stray.join(', ')}`
      : `Nothing copied names ${src.project}.`,
  );
  return lines.join('\n');
}

async function main() {
  const email = process.argv[2];
  if (!email || email.startsWith('--')) {
    console.error(
      'Usage: node scripts/port-account.js <email> --from-key <key> --to-key <key> [--yes --from-uid <uid> --to-uid <uid>]',
    );
    process.exit(1);
  }
  if (PROTECTED.includes(email.toLowerCase()))
    throw new Error(`${email} is the App Review account; it must not be changed.`);
  const yes = process.argv.includes('--yes');
  const fromBackupDir = arg('--from-backup');
  const to = app('to');
  const from = fromBackupDir ? null : app('from');
  if (from && from.projectId === to.projectId)
    throw new Error('The source and the target are the same project. Nothing changed.');

  const tgtUser = await findAccount(email, to.auth);
  const P = tgtUser.uid;
  let src = fromBackupDir ? fromBackup(fromBackupDir) : null;
  const D = src ? src.uid : (await findAccount(email, from.auth)).uid;
  if (src && src.project === to.projectId) throw new Error('The backup is of the target project. Nothing changed.');
  console.log(`From: ${src?.project ?? from.projectId} ${D}${src ? ` (backup ${src.dir})` : ''}`);
  console.log(`To:   ${to.projectId} ${P} (${tgtUser.providerData.map((x) => x.providerId).join(', ')})`);

  if (!src) src = await snapshot(from.db, from.bucket, D, from.projectId);
  const top = from ? await topLevel(from.db, D) : {};
  const tgtNow = await snapshot(to.db, to.bucket, P, to.projectId);
  const p = plan(src, tgtNow, Timestamp.now());
  console.log(explain(p, src, await summary(to.db, to.bucket, P)));
  if (Object.keys(top).length)
    console.log(
      `Settings outside the account: ${Object.entries(top)
        .map(([c, f]) => `${c}.${Object.keys(f).join(',')}`)
        .join('; ')}`,
    );

  if (!yes) {
    console.log(
      'Dry run: nothing backed up or changed. Add --yes --from-uid <uid> --to-uid <uid> to back up both and copy.',
    );
    return;
  }
  if (arg('--to-uid') !== P || arg('--from-uid') !== D) {
    throw new Error('--yes needs --from-uid and --to-uid, the uids printed above. Nothing changed.');
  }
  if (p.stray.length) throw new Error(`What would be copied still names ${src.project}. Nothing changed.`);

  const out = (arg('--out') ?? path.join(os.homedir(), 'secrets', 'backups')).replace(/^~/, os.homedir());
  if (from) {
    const b = await backup(from.db, from.bucket, D, out, from.projectId);
    console.log(`Source backed up (read only): ${b.docs} documents, ${b.files} files → ${b.dir}`);
    src = fromBackup(b.dir);
  }
  const t = await backup(to.db, to.bucket, P, out, to.projectId);
  console.log(`Target backed up: ${t.docs} documents, ${t.files} files → ${t.dir}`);

  // From the source's backup, so what is copied is what is on disk; the plan again, on the target as backed up.
  const target = fromBackup(t.dir);
  const final = plan(src, { uid: P, docs: target.docs }, Timestamp.now());
  fs.writeFileSync(
    path.join(t.dir, 'port.json'),
    JSON.stringify(
      {
        from: { project: src.project, uid: D, backup: src.dir },
        to: { project: to.projectId, uid: P },
        at: new Date().toISOString(),
        counts: final.counts,
        files: final.files.length,
        removed: final.remove.length,
        tombstoned: final.tombstone.length,
        mapped: final.mapped,
        undo: `node scripts/restore-account.js ${t.dir} --exact --yes`,
      },
      null,
      1,
    ),
    { mode: 0o600 },
  );

  await write(to.db, to.bucket, src, final, top);
  const problems = await verify(to.db, to.bucket, final);
  console.log(
    problems.length
      ? `⚠ After the copy: ${problems.join('; ')}`
      : `✓ Copied and checked: ${final.docs.length + 1} documents, ${final.files.length} files`,
  );
  console.log(`Undo: node scripts/restore-account.js ${t.dir} --exact --yes (with the target's key)`);
  if (problems.length) process.exit(2);
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}

module.exports = { plan, remap, canonical, collectionOf, USER_KEEP, LAB_RECITERS, TOP_LEVEL_FIELDS };
