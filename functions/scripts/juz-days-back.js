/**
 * Put one account's automatic juz a day back as it was before it moved to the mushaf's own ajzaʼ (BEHAVIOUR.md SCHED-2), in
 * one write: `juzDays: null`, its schedule's start, and today's pages held for today. It isn't moved again by itself.
 *
 * Worked out by the app's own code (src/lib/juzSwitch, backFromMushafJuz), so today stays as it is and no page is missed. The
 * days are the user's, so their time zone is needed: the start is kept as noon there. If today can't be held (missed pages
 * were added to it), nothing is changed: run it again the next day.
 *
 * Run from the functions/ directory, with the app's packages installed at the root:
 *   GOOGLE_APPLICATION_CREDENTIALS=~/secrets/revisely-admin.json \
 *     node scripts/juz-days-back.js <email> --zone Europe/London         # what it would do, no writes
 *   ... node scripts/juz-days-back.js <email> --zone Europe/London --yes # the write
 * Options: --day YYYY-MM-DD, the user's revision day, when it isn't the date there now (after midnight, before their Fajr).
 */
const path = require('path');
const Module = require('module');

const ROOT = path.resolve(__dirname, '../..');

/** The app's undo in Node: its TypeScript as it is, without the phone (the words it never says, the log). */
function appUndo() {
  require(path.join(ROOT, 'node_modules/sucrase/register/ts'));
  const load = Module._load;
  Module._load = function (id, ...rest) {
    if (/(^|\/)i18n$/.test(id)) return { t: (key) => key };
    if (/(^|\/)logger$/.test(id)) return { logger: { log() {}, warn: console.warn, error: console.error } };
    if (/^(react-native|expo|@react-native|@expo|@sentry)([-/]|$)/.test(id)) return { __esModule: true, Platform: { OS: 'ios', select: (o) => o.ios }, default: { getItem: async () => null, setItem: async () => {} } };
    return load.call(this, id, ...rest);
  };
  try {
    return {
      ...require(path.join(ROOT, 'src/lib/juzSwitch.ts')),
      ...require(path.join(ROOT, 'src/lib/memorizedAyahs.ts')),
      ...require(path.join(ROOT, 'src/lib/algorithm.ts')),
    };
  } finally {
    Module._load = load;
  }
}

/** Puts the account back; `write` false: only says what it would write. TZ is the user's zone already. */
async function putBack(db, uid, day, write) {
  const app = appUndo();
  const ref = db.doc(`users/${uid}`);
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return db.runTransaction(async (tx) => {
    const [snap, pageSnap] = [await tx.get(ref), await tx.get(ref.collection('pages'))];
    if (!snap.exists) throw new Error('No such account.');
    const doc = snap.data();
    if (!doc.juzDays) return { done: false, why: doc.juzDays === null ? 'It was put back already.' : 'It was never moved.' };
    const user = {
      id: uid,
      createdAt: doc.createdAt.toDate().toISOString(),
      scheduleAnchorDate: doc.scheduleAnchorDate ?? doc.createdAt.toDate().toISOString(),
      scheduleShiftPages: doc.scheduleShiftPages,
      scheduleMode: doc.scheduleMode ?? 'pages',
      dailyJuzCount: doc.dailyJuzCount ?? 1,
      dailyPageCapacity: doc.dailyPageCapacity || 20,
      customPlan: doc.customPlan ?? undefined,
      carryOver: doc.carryOver ?? null,
      carryOverMode: doc.carryOverMode,
      juzDays: doc.juzDays,
    };
    const pages = pageSnap.docs
      .map((p) => p.data())
      .map((p) => ({ pageNumber: p.pageNumber, status: p.status === 'learning' ? 'in_progress' : p.status, ...(p.status === 'learning' && Array.isArray(p.verses) ? { verses: p.verses } : {}) }))
      .sort((a, b) => a.pageNumber - b.pageNumber);
    const memorized = app.revisablePages(pages);
    const move = app.backFromMushafJuz(user, date, memorized);
    if (!move) return { done: false, why: 'Missed pages were added to today, so today can’t be kept as it is. Run it again tomorrow.' };
    const days = (u) => [0, 1, 2].map((n) => app.getPagesForDay(u, new Date(y, m - 1, d + n), memorized));
    if (write) tx.update(ref, { ...move, updatedAt: new Date() });
    return { done: write, write: move, before: days(user), after: days({ ...user, ...move }) };
  });
}

module.exports = { putBack };

if (require.main === module) {
  const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
  const email = process.argv[2];
  const zone = arg('--zone');
  if (!email || email.startsWith('--') || !zone) {
    console.error('Usage: node scripts/juz-days-back.js <email> --zone <Area/City> [--day YYYY-MM-DD] [--yes]');
    process.exit(2);
  }
  const day = arg('--day') ?? new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(new Date());
  process.env.TZ = zone;
  const admin = require('firebase-admin');
  admin.initializeApp();
  (async () => {
    const { uid } = await admin.auth().getUserByEmail(email);
    const out = await putBack(admin.firestore(), uid, day, process.argv.includes('--yes'));
    const line = (pages) => (pages.length ? `${pages[0]} to ${pages[pages.length - 1]} (${pages.length})` : 'none');
    if (out.why) console.log(out.why);
    else {
      ['today', 'tomorrow', 'the day after'].forEach((name, i) => console.log(`${name}: ${line(out.before[i])} -> ${line(out.after[i])}`));
      console.log(out.done ? 'Put back.' : 'Nothing written. Add --yes to write it.');
    }
  })().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
