/**
 * Majd's answers on the mistake checker, exported as a truth set for the lab (RECITE-39, Revisely Dev; Majd, Dec 6 2026:
 * "if improving our model to be better than tarteel is an option then why r we not doing that, there's no point in
 * waiting"). After a take he says of each mark Right (a real mistake) or Wrong (said right), and notes words it missed
 * with their kind; the app keeps the answers with the take's record (users/<uid>/reciteTakes/<id>, its `truth`). This
 * writes one line per answer, beside where the take's audio is kept, so the lab can score the checker on real
 * recitation: false marks an hour, misses an hour.
 *
 * His audio is for scoring and training only (Majd, Nov 26 2026): nobody listens to it. The lines carry an account's
 * uid, never a name or email. revisely-dev only.
 *
 * Run from functions/, with the dev project's key (or against the emulators, FIRESTORE_EMULATOR_HOST and
 * FIREBASE_STORAGE_EMULATOR_HOST set):
 *   export GOOGLE_APPLICATION_CREDENTIALS=~/secrets/revisely-dev-admin.json
 *   node scripts/recite-truth.js --uid <uid> [--uid <uid> …] [--out <file.jsonl>] [--no-audio]
 *   node scripts/recite-truth.js --all
 * The default --out is ~/revisely-mistake-lab/data/truth/truth.jsonl (written whole each run).
 *
 * Each line:
 *   {"uid", "record": the take's record id, "take": the checker's take that judged the word (a long recitation's link),
 *    "day", "level": words | strict, "hidden", "ranOn": phone | server | null, "takeFrom", "takeTo", "takeSecs",
 *    "w": the word (the app's numbering, QuranWords), "sura", "ayah", "word": its Uthmani text,
 *    "answer": right | wrong | missed,
 *    "mark": the checker's mark ({id, kind, sure, detail, heard, heardExact, slip, rule, t: [from, to] seconds into the
 *            take, said, corrected, unclear}) or null for a missed word,
 *    "missed": its kind (word | harakat | letter | skipped | tajweed) or null,
 *    "via": "grade" (his Right or Wrong, his Missed one here) or "not-a-mistake" (a mark he removed in a graded take that
 *           he didn't grade: read it as Wrong, less surely),
 *    "at": when he answered (ms), "audio": {"kept": "gs://…/<take>.wav" or null, "phone": the recording's id on his
 *    phone or null}}
 * Marks of a graded take with no answer are left out (unknown, not right). The summary at the end counts the takes, the
 * answers by kind, the graded minutes and the lines without kept audio.
 *
 * Kept audio: recite-tests/<uid>/<take>.wav in the project's bucket when the checker kept it under the take's own id (a
 * take checked on the server); else the kept take whose JSON names it (`result.take`, a take checked on the phone and
 * kept under the server's name), looked for among those kept the same day or so. "Help improve mistake detection" off,
 * or a take too long to keep: null.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const KEPT = 'recite-tests';
const NOT_TAKES = ['.dismiss-', '.undismiss-', '.part-'];
const DAY_MS = 24 * 3600 * 1000;
const DEFAULT_OUT = path.join(os.homedir(), 'revisely-mistake-lab', 'data', 'truth', 'truth.jsonl');

// ── The Qur'an's words, numbered as the app numbers them (src/lib/recite/quranWords.ts; as recite-labels.js reads them) ──
function loadWords(root = path.join(__dirname, '..', '..')) {
  const data = JSON.parse(fs.readFileSync(path.join(root, 'src/data/quranWords.dat'), 'utf8'));
  const src = fs.readFileSync(path.join(root, 'src/lib/quranData.ts'), 'utf8');
  const ayahs = [];
  const re = /^\s*(\d+): \{ nameDisplay: (['"])(.*?)\2, .*?ayahCount: (\d+) \}/gm;
  let m;
  while ((m = re.exec(src))) ayahs[+m[1]] = +m[4];
  const words = [];
  let s = 1;
  let a = 0;
  for (let v = 0; v < data.counts.length; v++) {
    a += 1;
    if (v > 0 && a > ayahs[s]) {
      s += 1;
      a = 1;
    }
    const u = data.uthmani[v].split(' ');
    for (let p = 0; p < data.counts[v]; p++) words.push({ t: (u[p] ?? '').replace(/ /g, ' '), s, a });
  }
  return words;
}

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** The checker take that judged word `w`: its link's in a chain (the last to start at or before it), else the take's. */
function takeOfWord(doc, w) {
  const links = Array.isArray(doc.links) ? doc.links.filter((l) => l && num(l.from) != null) : [];
  if (links.length < 2) return typeof doc.take === 'string' ? doc.take : null;
  let take = links[0].take ?? null;
  for (const l of links) if (l.from <= w) take = l.take ?? null;
  return take;
}

/** A stored mark as the lab reads it. */
function markOut(m) {
  const t = num(m.t0) != null && num(m.t1) != null ? [m.t0, m.t1] : null;
  const said = num(m.said0) != null && num(m.said1) != null ? [m.said0, m.said1] : null;
  const unclear = (m.kind === 'harakat' || m.kind === 'letter') && m.sure === 'likely' && m.corrected !== true;
  return {
    id: m.id,
    kind: m.kind,
    sure: m.sure ?? 'clear',
    detail: m.detail ?? null,
    heard: m.heard ?? null,
    heardExact: m.heardExact ?? null,
    slip: typeof m.slipExpected === 'string' ? { expected: m.slipExpected, heard: m.slipHeard ?? null } : null,
    rule: m.rule ?? null,
    t,
    said,
    corrected: m.corrected === true,
    unclear,
  };
}

/**
 * The lines of one take's record (its document as stored), without their audio: one per answer, and per mark removed with
 * Not a mistake and not graded. None for a take with no answers, or deleted.
 */
function truthLines(uid, id, doc, words) {
  if (!doc || doc.kind !== 'take' || doc.deleted === true || !doc.truth || typeof doc.truth !== 'object') return [];
  const answers = Array.isArray(doc.truth.marks) ? doc.truth.marks.filter((a) => a && typeof a.id === 'string' && (a.v === 'right' || a.v === 'wrong')) : [];
  const missed = Array.isArray(doc.truth.missed) ? doc.truth.missed.filter((x) => x && Number.isInteger(x.w) && typeof x.kind === 'string') : [];
  if (!answers.length && !missed.length) return [];
  const marks = new Map();
  for (const m of Array.isArray(doc.marks) ? doc.marks : []) if (m && typeof m.id === 'string') marks.set(m.id, m);
  const removed = new Map();
  for (const m of Array.isArray(doc.removed) ? doc.removed : []) if (m && typeof m.id === 'string') removed.set(m.id, m);
  const base = (w) => {
    const word = words[w] ?? null;
    return {
      uid,
      record: id,
      take: takeOfWord(doc, w),
      day: doc.day ?? null,
      level: doc.level === 'strict' ? 'strict' : 'words',
      hidden: doc.hidden === true,
      ranOn: doc.ranOn ?? null,
      takeFrom: doc.from,
      takeTo: doc.to,
      takeSecs: num(doc.secs),
      w,
      sura: word?.s ?? null,
      ayah: word?.a ?? null,
      word: word?.t ?? null,
    };
  };
  const out = [];
  const graded = new Set();
  for (const a of answers) {
    const m = marks.get(a.id) ?? removed.get(a.id);
    // An answer on a mark the record no longer has (a newer copy of the take): nothing to say what it was.
    if (!m || num(m.w) == null) continue;
    graded.add(a.id);
    out.push({ ...base(m.w), answer: a.v, mark: markOut(m), missed: null, via: 'grade', at: num(a.at) });
  }
  for (const x of missed) out.push({ ...base(x.w), answer: 'missed', mark: null, missed: x.kind, via: 'grade', at: num(x.at) });
  for (const [mid, m] of removed) {
    if (graded.has(mid) || num(m.w) == null) continue;
    out.push({ ...base(m.w), answer: 'wrong', mark: markOut(m), missed: null, via: 'not-a-mistake', at: null });
  }
  return out.sort((x, y) => x.w - y.w || (x.mark?.id ?? '').localeCompare(y.mark?.id ?? ''));
}

/** When a kept take's name says it was kept ("20261126-013026-903951…": UTC), in ms; null for another name. */
function keptNameTime(name) {
  const m = /(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})/.exec(path.basename(name));
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null;
}

/** Where a checker take's audio is kept, looked up once per take. */
function audioFinder(bucket, uid, bucketName) {
  let listing = null;
  const found = new Map();
  const jsons = new Map();
  const list = async () => {
    if (!listing) listing = bucket.getFiles({ prefix: `${KEPT}/${uid}/` }).then(([files]) => files.map((f) => f.name));
    return listing;
  };
  const readJson = async (name) => {
    if (!jsons.has(name)) {
      jsons.set(
        name,
        bucket
          .file(name)
          .download()
          .then(([b]) => JSON.parse(b.toString('utf8')))
          .catch(() => null),
      );
    }
    return jsons.get(name);
  };
  return async (take, near) => {
    if (!take) return null;
    if (!found.has(take)) {
      found.set(
        take,
        (async () => {
          const names = await list();
          const own = `${KEPT}/${uid}/${take}.wav`;
          if (names.includes(own)) return `gs://${bucketName}/${own}`;
          const candidates = names.filter((n) => {
            if (!n.endsWith('.json') || NOT_TAKES.some((x) => n.includes(x))) return false;
            const at = keptNameTime(n);
            return at != null && Math.abs(at - near) <= DAY_MS;
          });
          for (const n of candidates) {
            const j = await readJson(n);
            if (j && (j.result?.take === take || j.take === take)) {
              const wav = n.replace(/\.json$/, '.wav');
              return names.includes(wav) ? `gs://${bucketName}/${wav}` : null;
            }
          }
          return null;
        })(),
      );
    }
    return found.get(take);
  };
}

function args(argv) {
  const a = { uids: [], all: false, out: DEFAULT_OUT, audio: true };
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i];
    if (v === '--uid') a.uids.push(argv[++i]);
    else if (v === '--all') a.all = true;
    else if (v === '--out') a.out = argv[++i].replace(/^~(?=\/)/, os.homedir());
    else if (v === '--no-audio') a.audio = false;
    else throw new Error(`unknown argument ${v}`);
  }
  if (!a.all && a.uids.length === 0) throw new Error('say whose takes: --uid <uid> (any number), or --all');
  return a;
}

async function main() {
  const opts = args(process.argv.slice(2));
  const admin = require('firebase-admin');
  const emulator = !!process.env.FIRESTORE_EMULATOR_HOST;
  let project;
  if (emulator) project = process.env.GCLOUD_PROJECT || 'demo-revisely';
  else {
    const key = process.env.GOOGLE_APPLICATION_CREDENTIALS;
    if (!key) throw new Error('GOOGLE_APPLICATION_CREDENTIALS: the revisely-dev key (~/secrets/revisely-dev-admin.json)');
    project = JSON.parse(fs.readFileSync(key, 'utf8')).project_id;
    // His takes and their answers are kept in the dev project only; production has none to export.
    if (project !== 'revisely-dev') throw new Error(`revisely-dev only (this key is ${project})`);
  }
  const bucketName = process.env.TRUTH_BUCKET || (emulator ? `${project}.appspot.com` : 'revisely-dev.firebasestorage.app');
  admin.initializeApp({ projectId: project, storageBucket: bucketName });
  const db = admin.firestore();
  const bucket = admin.storage().bucket();
  const words = loadWords();

  const uids = opts.all ? (await db.collection('users').listDocuments()).map((d) => d.id) : opts.uids;
  const lines = [];
  let takes = 0;
  for (const uid of uids) {
    const snap = await db.collection(`users/${uid}/reciteTakes`).get();
    const audioOf = opts.audio ? audioFinder(bucket, uid, bucketName) : null;
    for (const d of snap.docs) {
      const doc = d.data();
      const mine = truthLines(uid, d.id, doc, words);
      if (!mine.length) continue;
      takes += 1;
      for (const line of mine) {
        const kept = audioOf ? await audioOf(line.take, num(doc.createdAt) ?? 0) : null;
        lines.push({ ...line, audio: { kept, phone: typeof doc.recordingId === 'string' ? doc.recordingId : null } });
      }
    }
  }
  fs.mkdirSync(path.dirname(opts.out), { recursive: true });
  fs.writeFileSync(opts.out, lines.map((l) => JSON.stringify(l)).join('\n') + (lines.length ? '\n' : ''));
  const count = (f) => lines.filter(f).length;
  const secs = new Map();
  for (const l of lines) secs.set(`${l.uid}/${l.record}`, l.takeSecs ?? 0);
  const minutes = [...secs.values()].reduce((x, y) => x + y, 0) / 60;
  console.log(
    [
      `${opts.out}: ${lines.length} lines from ${takes} graded takes (${minutes.toFixed(1)} min), ${uids.length} account(s)`,
      `  right ${count((l) => l.answer === 'right')}, wrong ${count((l) => l.answer === 'wrong' && l.via === 'grade')}, ` +
        `missed ${count((l) => l.answer === 'missed')}, not-a-mistake (ungraded) ${count((l) => l.via === 'not-a-mistake')}`,
      opts.audio ? `  without kept audio: ${count((l) => !l.audio.kept)}` : '  audio not looked up (--no-audio)',
    ].join('\n'),
  );
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}

module.exports = { truthLines, keptNameTime, takeOfWord, loadWords, audioFinder };
