/**
 * Makes Recite's pack for the phone (on-device-plan.md §6 and §13) and puts it on the dev backend: seals each part
 * with a new random key (functions/src/recitePack/format.ts), checks it opens again, uploads the sealed parts to the
 * private path packs/recite/<id>/, keeps the key in recitePackKeys/<id>, and last points recitePacks/current at it, so
 * the callable recitePack never answers for a pack that isn't all there.
 *
 * The dev backend, or production with --production (the store app's pack, from 1.0.5: Majd, Dec 15 2026, "on device
 * recite for 1.0.5 is the way"); a key for the other project is refused either way. A production pack names the store
 * app's App Check ids (--apps, required) and, unless --claim says otherwise, no claim: every signed-in account of the
 * store app may fetch it. Production is changed only on Majd's word.
 * A pack id is one key and one set of files, for good: a new model, table or engine data version is a new id.
 * The key and the plain files are never printed, logged or written anywhere.
 *
 * The usual way, one command from the functions/ directory, after `npm run build`:
 *   GOOGLE_APPLICATION_CREDENTIALS=~/secrets/revisely-dev-admin.json node scripts/recite-pack-make.js --lab [--dry]
 * It takes the lab's standard files (runs/mobile/models, golden/pack-dev029, golden/pack-strict), refuses a table that isn't
 * its manifest's or a model that isn't in the private checker/marks.json, and works the id out from the files' hashes:
 * a changed file is a new version, and the same files are "already current". Phones move to it at their next daily check.
 *
 * Or file by file:
 *   GOOGLE_APPLICATION_CREDENTIALS=~/secrets/revisely-dev-admin.json node scripts/recite-pack-make.js \
 *     --id v7m-1 \
 *     --core v7.graph.onnx=/models/v7m-any.graph.onnx,v7.weights.f16=/models/v7m-any.weights.f16,\
 *            v7.weights.json=/models/v7m-any.weights.json,v7.check=/pack/v7.check,words.rcwt=/pack/words.rcwt,\
 *            ayahs.bin=/pack/ayahs.bin,\
 *            norms.bin=/pack/norms.bin,stops.bin=/pack/stops.bin,lexicon.bin=/pack/lexicon.bin,\
 *            letters.bin=/pack/letters.bin,mel.bin=/pack/mel.bin,config.json=/pack/config.json,\
 *            manifest.json=/pack/manifest.json \
 *     --strict v5.graph.onnx=/models/v5m.graph.onnx,v5.weights.f16=/models/v5m.weights.f16,\
 *              v5.weights.json=/models/v5m.weights.json,v5.check=/pack/v5.check,strict.bin=/pack-strict/strict.bin \
 *     --apps 1:433792838929:ios:…,1:433792838929:android:… \
 *     --claim onDeviceBench
 *
 * Either way every table must be the one manifest.json names, and manifest.json travels in the core part: the engine
 * reports its version and content in rc_info.
 *
 * Only marked models leave the Mac: v7m-*, v9em-* and v5m.* (their hashes are in the private checker/marks.json). From pack-v4 the
 * phone's v5 is full precision, held as the words ear is: the signed 8-bit file computed something else on a real iPhone.
 *
 * The words ear goes under the v7.* names whichever ear it is (rc_open's names); the tables' config.json says which ear and
 * v7.check is that ear's own self-check. From pack-v6 the ear is v9e, Dev's server's (engine 0.2.3); pack-dev024 (engine 0.2.4)
 * also turns on Revisely Dev's new switches: fast final marks with the small check, heard for a replaced word, find again.
 * pack-dev025 (engine 0.2.5) adds Not clear for vowels only (RECITE_UNCLEAR_VOWELS); pack-dev026 (engine 0.2.6) the strict ear's
 * qalqalah bar at 2.0 (RECITE_QALQ_BAR), find again's newest right stretch (RECITE_FIND_TAIL) and seek frames (RECITE_SEEK_FRAME);
 * pack-dev026-la the same with look-alike names live (RECITE_LOOKALIKE_LIVE and its LA_* constants, checker 99c105b1);
 * pack-dev027 (engine 0.2.7) adds look-alike's stay (LA_STAY 20, LA_STAY_WORDS 16) and Strict's madd pause (engine.MADD_PAUSE); latch off;
 * pack-dev028 (engine 0.2.8) the held tail at 0.7 (P.held_tail, RECITE_HELD_TAIL: a held note in a hall isn't an extra word); its
 * manifest's version is its own name (pack-dev027's still read pack-dev026-la); pack-dev029 the same on develop's word list (words key
 * 436f22b1: the fast lock's letters in 5:52 and 11:13; nothing else moved), the store app's pack from 1.0.5 too.
 *
 *   --lab       the standard files, as above (--marks FILE: another marks.json, instead of the private repo's)
 *   --small     with --lab: a third part, `small`, the small check's two ears (fast, final marks; ~82 MB). An engine
 *               without the small check never opens it (the app's engine.ts), and the tables' config.json says whether
 *               the switches are on
 *   --dry       seal and check only: no credentials, nothing uploaded or written
 *   --hold      upload the pack and keep its key, and leave recitePacks/current where it is: no phone is offered it
 *   --make-current ID   point recitePacks/current at a pack uploaded with --hold, once its files are checked
 *   --about ID  with --lab: write what pack ID turns on (src/recitePack/about.ts) into its records, for a pack uploaded before
 *               the records kept it. The lab's files must make exactly that pack (RECITE_TABLES picks another tables folder).
 *   --host r2 ID        copy a pack's sealed parts from Storage to Cloudflare R2 (the `cf` CLI's own login uploads),
 *                       read each back through a link signed with the callable's read-only key (recitePacks/r2) and
 *                       check its sha256, then have phones download that pack from R2 (`host: 'r2'` on
 *                       recitePacks/current and its held record). Storage keeps its copy: the callable falls back to it.
 *   --host storage ID   back to Storage (R2's copies stay)
 *   --no-claim  any signed-in account of the listed apps (the default claim is onDeviceBench; production's is none)
 *   --production  production's backend (revision-buddy-3a398) with its admin key, for every command above; needs --apps
 */
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { PACK_ID, RCPK_FORMAT, KEY_BYTES, contentPackId, open, packContainer, seal, unpackContainer } = require('../lib/recitePack/format');
const { parseR2Settings, r2Url } = require('../lib/recitePack/r2');
const { aboutOf } = require('../lib/recitePack/about');

/** The names recite-core's rc_open takes (recite_core.h). */
const CORE_NEEDS = ['v7.graph.onnx', 'v7.weights.f16', 'v7.weights.json', 'v7.check', 'words.rcwt', 'ayahs.bin', 'norms.bin',
  'stops.bin', 'lexicon.bin', 'letters.bin', 'mel.bin', 'config.json', 'manifest.json'];
const STRICT_NEEDS = ['v5.graph.onnx', 'v5.weights.f16', 'v5.weights.json', 'v5.check', 'strict.bin'];
/** The small check's two ears (fast, final marks; recite-core #108's small-v7 and small-v10b), each with its self-check. */
const SMALL_NEEDS = ['small-v7.graph.onnx', 'small-v7.weights.f16', 'small-v7.weights.json', 'small-v7.check',
  'small-v10b.graph.onnx', 'small-v10b.weights.f16', 'small-v10b.weights.json', 'small-v10b.check'];
const BLOB_NAMES = new Set([...CORE_NEEDS, ...STRICT_NEEDS, ...SMALL_NEEDS]);
/** The models whose fp16 weights the engine widens in place (each `<model>.weights.f16` with its `.weights.json`). */
const WIDENED = ['v7', 'v5', 'small-v7', 'small-v10b'];
/** The lab's tables. A pack folder is never remade in place: a new one sits beside the others under its own name. */
// engine 0.2.6: pack-dev025's switches (Dev 0.2.3's, protocol 10, the v9e ear, fast final marks with the small check: --small,
// heard for a replaced word, find again, Not clear for vowels only) plus the qalqalah bar at 2.0, find again's newest right
// stretch and seek frames (pack-dev025: engine 0.2.5; pack-dev024: engine 0.2.4; pack-v6: engine 0.2.3; pack-v5: engine 0.2.2, v7).
// engine 0.2.7: pack-dev026-la's (look-alike names live) plus look-alike's stay and Strict's madd pause; latch off.
const TABLES_FOLDER = 'golden/pack-dev029';
/** The words ear MODEL_FILES' v7.* files are: the tables' config.json must say the same (its env.RECITE_WORDS_EAR). */
const LAB_EAR = 'v9e';

/** Revisely Dev's iOS and Android apps (handbook/dev-stack.md): the App Check ids a --lab pack is for. */
const DEV_APPS = ['1:433792838929:ios:854e01f457f27d29bbf0b0', '1:433792838929:android:5c8c71d0893a4fe3bbf0b0'];
/** Where the private repo keeps checker/marks.json, newest branch first. */
const MARK_REFS = ['origin/recite-core/main', 'origin/checker/teacher-speed', 'origin/main'];
const MODEL_FILES = {
  'v7.graph.onnx': 'v9em-any.graph.onnx',
  'v7.weights.f16': 'v9em-any.weights.f16',
  'v7.weights.json': 'v9em-any.weights.json',
  'v5.graph.onnx': 'v5m.graph.onnx',
  'v5.weights.f16': 'v5m.weights.f16',
  'v5.weights.json': 'v5m.weights.json',
  // the small check's ears (--small): v7m-server-r16 and v10bm-server-r16 apart (runs/mobile/apart.py), full precision
  'small-v7.graph.onnx': 'v7m-server.graph.onnx',
  'small-v7.weights.f16': 'v7m-server.weights.f16',
  'small-v7.weights.json': 'v7m-server.weights.json',
  'small-v10b.graph.onnx': 'v10bm-server.graph.onnx',
  'small-v10b.weights.f16': 'v10bm-server.weights.f16',
  'small-v10b.weights.json': 'v10bm-server.weights.json',
};
/** The small ears' self-checks: beside their models in runs/mobile/models (pack.check_file on the r16 files). */
const SMALL_CHECKS = { 'small-v7.check': 'v7m-server.check', 'small-v10b.check': 'v10bm-server.check' };

function fail(message) {
  console.error(`ERROR: ${message}`);
  process.exit(1);
}

function args(argv) {
  const out = { claim: 'onDeviceBench', claimSet: false, dry: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry') out.dry = true;
    else if (a === '--lab') out.lab = true;
    else if (a === '--small') out.small = true;
    else if (a === '--no-claim') {
      out.claim = null;
      out.claimSet = true;
    } else if (a === '--production') out.production = true;
    else if (a === '--hold') out.hold = true;
    else if (a === '--about') out.about = argv[++i];
    else if (a === '--make-current') {
      if (argv[i + 1] === undefined) fail(`${a} needs a pack id`);
      out.makeCurrent = argv[++i];
    } else if (a === '--host') {
      if (!['r2', 'storage'].includes(argv[i + 1]) || argv[i + 2] === undefined) fail('--host takes r2 or storage, then a pack id');
      out.host = argv[++i];
      out.hostId = argv[++i];
    } else if (['--id', '--core', '--strict', '--apps', '--claim', '--marks'].includes(a)) {
      if (argv[i + 1] === undefined) fail(`${a} needs a value`);
      out[a.slice(2)] = argv[++i];
      if (a === '--claim') out.claimSet = true;
    } else fail(`unknown argument ${a}`);
  }
  return out;
}

/** "name=path,name=path" → [{ name, path }], every name one rc_open knows and every file there. */
function blobList(spec) {
  return spec.split(',').map((item) => {
    const at = item.indexOf('=');
    if (at < 1) fail(`expected name=path, got ${item}`);
    const name = item.slice(0, at);
    const path = item.slice(at + 1);
    if (!BLOB_NAMES.has(name)) fail(`${name} isn't a blob the engine reads (${[...BLOB_NAMES].join(', ')})`);
    if (!fs.existsSync(path)) fail(`no file for ${name}`);
    return { name, path };
  });
}

const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');

function readManifest(file) {
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    fail(`${file} isn't a readable manifest`);
  }
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) fail(`${file} isn't a manifest`);
  return manifest;
}

/** A table must be the file the manifest names. Models have their marks, strict.bin isn't listed, and the manifest can't vouch for itself. */
function checkTable(manifest, from, name, data) {
  if (MODEL_FILES[name] || SMALL_CHECKS[name] || name === 'strict.bin' || name === 'manifest.json') return;
  const row = manifest[name];
  if (!row || row.sha256 !== sha256(data) || row.bytes !== data.length) fail(`${name} isn't the file ${from} names`);
}

/** Every file with an ownership mark, as "name sha256" (checker/marks.json: [{ files: { name: sha256 } }]). */
function markedFiles(file) {
  const texts = [];
  if (file) texts.push(fs.readFileSync(file, 'utf8'));
  else {
    const repo = path.join(os.homedir(), 'revisely-internal');
    try {
      execFileSync('git', ['-C', repo, 'fetch', '-q', 'origin'], { stdio: 'ignore' });
    } catch {
      // offline: the refs as they are
    }
    for (const ref of MARK_REFS) {
      try {
        texts.push(execFileSync('git', ['-C', repo, 'show', `${ref}:checker/marks.json`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
      } catch {
        // this branch doesn't have it
      }
    }
  }
  if (texts.length === 0) fail('no checker/marks.json to check the models against (--marks FILE)');
  const out = new Set();
  for (const text of texts) {
    for (const entry of JSON.parse(text)) {
      for (const [name, hash] of Object.entries(entry.files ?? {})) out.add(`${name} ${hash}`);
    }
  }
  return out;
}

/** The lab's standard files, each checked: tables against their manifest, models against the marks. small: the small part too. */
function labParts(marksFile, small) {
  const lab = process.env.RECITE_LAB || path.join(os.homedir(), 'revisely-mistake-lab');
  const models = path.join(lab, 'runs/mobile/models');
  const tables = path.join(lab, process.env.RECITE_TABLES || TABLES_FOLDER);
  if (!fs.existsSync(path.join(tables, 'manifest.json'))) fail(`no ${TABLES_FOLDER}/manifest.json`);
  const where = (name) => {
    if (MODEL_FILES[name]) return path.join(models, MODEL_FILES[name]);
    if (SMALL_CHECKS[name]) return path.join(models, SMALL_CHECKS[name]);
    return name === 'strict.bin' ? path.join(lab, 'golden/pack-strict/strict.bin') : path.join(tables, name);
  };
  const manifest = readManifest(path.join(tables, 'manifest.json'));
  // one ear's model with another ear's tables would open and judge with the other ear's bars
  let ear;
  try {
    ear = JSON.parse(fs.readFileSync(path.join(tables, 'config.json'), 'utf8')).env?.RECITE_WORDS_EAR;
  } catch {
    fail(`${TABLES_FOLDER}/config.json isn't readable`);
  }
  if (ear !== LAB_EAR) fail(`${TABLES_FOLDER} is for the ${ear} ear, and the models are ${LAB_EAR}'s`);
  const marked = markedFiles(marksFile);
  const hashes = [];
  const part = (name, needs) =>
    needs.map((blob) => {
      const file = where(blob);
      if (!fs.existsSync(file)) fail(`no file for ${blob}`);
      const data = fs.readFileSync(file);
      const hash = sha256(data);
      if (MODEL_FILES[blob]) {
        if (!marked.has(`${MODEL_FILES[blob]} ${hash}`)) fail(`${MODEL_FILES[blob]} isn't a marked model (checker/marks.json): it stays on the Mac`);
      } else {
        checkTable(manifest, `${TABLES_FOLDER}/manifest.json`, blob, data);
      }
      hashes.push({ part: name, name: blob, sha256: hash });
      return { name: blob, path: file };
    });
  return { core: part('core', CORE_NEEDS), strict: part('strict', STRICT_NEEDS), small: small ? part('small', SMALL_NEEDS) : null, hashes };
}

/** One part sealed, and opened again with the key before anything leaves this machine. */
function makePart(packId, part, list, key) {
  const blobs = list.map(({ name, path }) => ({ name, data: fs.readFileSync(path) }));
  for (const model of WIDENED) {
    const weights = blobs.find((b) => b.name === `${model}.weights.f16`);
    if (!weights) continue;
    // the engine widens them in place: the phone's buffer for them is the fp32 size (recite_core.h)
    const table = blobs.find((b) => b.name === `${model}.weights.json`);
    if (!table) fail(`${model}.weights.f16 without ${model}.weights.json`);
    const layout = JSON.parse(table.data.toString('utf8'));
    if (!Number.isSafeInteger(layout.fp32_bytes) || layout.fp32_bytes < weights.data.length) fail(`${model}.weights.json: fp32_bytes`);
    weights.room = layout.fp32_bytes;
  }
  const sealed = seal(packContainer(blobs), key, { packId, part });
  const back = unpackContainer(open(sealed, key, { packId, part }));
  if (back.length !== blobs.length || back.some((b, i) => b.name !== blobs[i].name || !b.data.equals(blobs[i].data))) {
    fail(`${part} didn't open back to its files`);
  }
  const info = { path: `packs/recite/${packId}/${part}.rcpk`, bytes: sealed.length, sha256: sha256(sealed) };
  console.log(`${part}: ${blobs.map((b) => `${b.name} ${(b.data.length / 1e6).toFixed(1)} MB`).join(', ')} → ${(sealed.length / 1e6).toFixed(1)} MB sealed`);
  return { sealed, info };
}

/** --production: production's backend instead of the dev one (main sets it from the arguments). */
let PRODUCTION = false;
const PROJECTS = { dev: 'revisely-dev', production: 'revision-buddy-3a398' };

/** The backend from the admin key: the dev project, or production with --production. Refuses a key for the other. */
function backend() {
  const want = PRODUCTION ? PROJECTS.production : PROJECTS.dev;
  const keyFile = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (!keyFile) fail(`Set GOOGLE_APPLICATION_CREDENTIALS to the ${want} project's service account JSON path.`);
  const project = JSON.parse(fs.readFileSync(keyFile, 'utf8')).project_id;
  if (project !== want) {
    fail(PRODUCTION ? `--production needs production's admin key; this key is for ${project}.`
      : `Without --production the pack goes to the dev backend only; this key is for ${project}.`);
  }
  const admin = require('firebase-admin');
  admin.initializeApp({ storageBucket: `${want}.firebasestorage.app` });
  return { admin, db: admin.firestore() };
}

/** What a pack turns on (about.ts), from its core part's own config.json and manifest.json; made: the day, UTC. */
function aboutOfCore(core, made) {
  const read = (name) => JSON.parse(fs.readFileSync(core.find((b) => b.name === name).path, 'utf8'));
  return aboutOf(read('config.json'), read('manifest.json'), made);
}

/** --about: what an uploaded pack turns on, into its held record and recitePacks/current when it is that pack. */
async function writeAbout(db, id, about) {
  const held = db.doc(heldDoc(id));
  const current = db.doc('recitePacks/current');
  let wrote = 0;
  if ((await held.get()).exists) {
    await held.update({ about });
    wrote++;
  }
  if ((await current.get()).data()?.packId === id) {
    await current.update({ about });
    wrote++;
  }
  if (!wrote) fail(`${id} has no record to write to`);
  console.log(`${id}: about written (${about.name}, ${about.made}; on: ${about.features.filter((f) => f.on).map((f) => f.key).join(', ')})`);
}

/** recitePacks/held-<id>: what recitePacks/current will say for a pack uploaded with --hold. Closed to clients, as they all are. */
const heldDoc = (id) => `recitePacks/held-${id}`;

/** Points recitePacks/current at a held pack, after checking its key and its uploaded files are all there. */
async function makeCurrent(id) {
  if (!PACK_ID.test(id)) fail('--make-current: not a pack id');
  const { admin, db } = backend();
  const held = (await db.doc(heldDoc(id)).get()).data();
  if (!held || held.packId !== id) fail(`${id} isn't a held pack`);
  if (!(await db.doc(`recitePackKeys/${id}`).get()).exists) fail(`${id} has no key`);
  for (const info of Object.values(held.parts)) {
    const file = admin.storage().bucket().file(info.path);
    const [there] = await file.exists();
    if (!there) fail(`${info.path} isn't there`);
    const [meta] = await file.getMetadata();
    if (Number(meta.size) !== info.bytes) fail(`${info.path} is the wrong size`);
  }
  await db.doc('recitePacks/current').set({ ...held, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
  console.log(`recitePacks/current → ${id}`);
}

/** The pack's records: recitePacks/current when it is that pack, and its held record when it has one. */
async function packRecords(db, id) {
  const refs = [];
  const current = db.doc('recitePacks/current');
  if ((await current.get()).data()?.packId === id) refs.push(current);
  const held = db.doc(heldDoc(id));
  if ((await held.get()).exists) refs.push(held);
  return refs;
}

/** --host: where phones download pack `id` from. To R2, its parts are copied there and checked first. */
async function setHost(host, id) {
  if (!PACK_ID.test(id)) fail('--host: not a pack id');
  const { admin, db } = backend();
  const refs = await packRecords(db, id);
  if (refs.length === 0) fail(`${id} is neither the current pack nor a held one`);
  if (host === 'r2') {
    const r2 = parseR2Settings((await db.doc('recitePacks/r2').get()).data());
    if (!r2) fail('recitePacks/r2 (the callable\'s read-only R2 key) is missing or malformed: phones would get Storage links');
    const { parts } = (await refs[0].get()).data();
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'recite-pack-r2-'));
    try {
      for (const info of Object.values(parts)) {
        const [data] = await admin.storage().bucket().file(info.path).download();
        if (data.length !== info.bytes || sha256(data) !== info.sha256) fail(`${info.path} in Storage isn't the file the pack names`);
        const file = path.join(tmp, 'part');
        fs.writeFileSync(file, data);
        execFileSync('cf', ['r2', 'buckets', 'objects', 'upload', info.path, '--bucket-name', r2.bucket, '--file', file,
          '--content-type', 'application/octet-stream', '--quiet'], {
          stdio: ['ignore', 'ignore', 'inherit'],
          env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: r2.account },
        });
        const res = await fetch(r2Url(r2, info.path, Date.now() + 15 * 60_000, Date.now()));
        const back = Buffer.from(await res.arrayBuffer());
        if (!res.ok || back.length !== info.bytes || sha256(back) !== info.sha256) {
          fail(`${info.path} didn't come back from R2 through the callable's key (${res.status})`);
        }
        console.log(`R2: ${info.path} (${info.bytes} bytes, read back through the callable's key, sha256 checked)`);
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
  for (const ref of refs) await ref.update({ host, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
  console.log(`${id}: phones download it from ${host === 'r2' ? 'R2' : 'Storage'} (${refs.map((r) => r.path).join(', ')})`);
}

async function main() {
  const o = args(process.argv.slice(2));
  PRODUCTION = o.production === true;
  if (PRODUCTION && !o.claimSet) o.claim = null;
  // A production pack is for the store app: its App Check ids are named, never Revisely Dev's by default.
  if (PRODUCTION && !o.host && !o.makeCurrent && !o.apps) fail("--production needs --apps: the store app's App Check app ids");
  if (o.host) {
    if (o.lab || o.hold || o.dry || o.core || o.makeCurrent) fail('--host takes only r2 or storage and the pack id');
    await setHost(o.host, o.hostId);
    return;
  }
  if (o.makeCurrent) {
    if (o.lab || o.hold || o.dry || o.core) fail('--make-current takes only the pack id');
    await makeCurrent(o.makeCurrent);
    return;
  }
  if (o.small && !o.lab) fail('--small goes with --lab');
  const lab = o.lab ? labParts(o.marks, o.small) : null;
  if (lab) {
    o.id = contentPackId(lab.hashes, `${LAB_EAR}m`);
    o.apps = o.apps ?? DEV_APPS.join(',');
    console.log(`pack id: ${o.id}`);
  }
  if (o.about) {
    if (!lab || o.hold || o.dry) fail('--about goes with --lab alone');
    if (o.about !== o.id) fail(`the lab's files make ${o.id}, not ${o.about}: RECITE_TABLES picks the tables folder`);
    const { db } = backend();
    const held = (await db.doc(heldDoc(o.id)).get()).data();
    const made = (held?.updatedAt?.toDate?.() ?? new Date()).toISOString().slice(0, 10);
    await writeAbout(db, o.id, aboutOfCore(lab.core, made));
    return;
  }
  if (!o.id || !PACK_ID.test(o.id)) fail('--id: lower-case letters, digits, dots and dashes');
  if (!lab && !o.core) fail('--core is required');
  const core = lab ? lab.core : blobList(o.core);
  const missing = CORE_NEEDS.filter((n) => !core.some((b) => b.name === n));
  if (missing.length) fail(`--core is missing ${missing.join(', ')}`);
  const strict = lab ? lab.strict : o.strict ? blobList(o.strict) : null;
  const strictMissing = strict ? STRICT_NEEDS.filter((n) => !strict.some((b) => b.name === n)) : [];
  if (strictMissing.length) fail(`--strict is missing ${strictMissing.join(', ')}`);
  if (!lab) {
    const manifest = readManifest(core.find((b) => b.name === 'manifest.json').path);
    for (const b of [...core, ...(strict ?? [])]) checkTable(manifest, 'the given manifest.json', b.name, fs.readFileSync(b.path));
  }
  const apps = (o.apps ?? '').split(',').filter(Boolean);
  if (!o.dry && apps.length === 0) fail('--apps: the App Check app ids that may fetch it');

  let admin;
  let db;
  if (!o.dry) {
    ({ admin, db } = backend());
    if ((await db.doc(`recitePackKeys/${o.id}`).get()).exists) {
      if (lab && (await db.doc('recitePacks/current').get()).data()?.packId === o.id) {
        console.log(`${o.id} is already the current pack: nothing to do.`);
        return;
      }
      fail(`pack ${o.id} already exists: a version is never overwritten`);
    }
  }

  const key = crypto.randomBytes(KEY_BYTES);
  const parts = { core: makePart(o.id, 'core', core, key) };
  if (strict) parts.strict = makePart(o.id, 'strict', strict, key);
  if (lab?.small) parts.small = makePart(o.id, 'small', lab.small, key);
  if (o.dry) {
    console.log('Dry run: sealed and checked; nothing uploaded or written.');
    return;
  }

  const bucket = admin.storage().bucket();
  for (const { sealed, info } of Object.values(parts)) {
    // Create-only: a name is one file, for good.
    await bucket.file(info.path).save(sealed, {
      resumable: true,
      contentType: 'application/octet-stream',
      preconditionOpts: { ifGenerationMatch: 0 },
    });
    const [meta] = await bucket.file(info.path).getMetadata();
    if (Number(meta.size) !== info.bytes) fail(`${info.path} uploaded at the wrong size`);
    console.log(`uploaded ${info.path}`);
  }
  await db.doc(`recitePackKeys/${o.id}`).create({ key: key.toString('base64'), createdAt: admin.firestore.FieldValue.serverTimestamp() });
  const record = {
    packId: o.id,
    format: RCPK_FORMAT,
    parts: Object.fromEntries(Object.entries(parts).map(([name, p]) => [name, p.info])),
    apps,
    claim: o.claim,
    dailyCalls: 6,
    dailyKeys: 3,
    about: aboutOfCore(core, new Date().toISOString().slice(0, 10)),
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
  if (o.hold) {
    await db.doc(heldDoc(o.id)).create(record);
    const current = (await db.doc('recitePacks/current').get()).data()?.packId;
    console.log(`held: ${o.id}. recitePacks/current stays on ${current ?? 'nothing'}; --make-current ${o.id} moves it.`);
    return;
  }
  await db.doc('recitePacks/current').set(record);
  console.log(`recitePacks/current → ${o.id} (${apps.length} apps, claim: ${o.claim ?? 'none'})`);
}

main().catch((err) => fail(err.message));
