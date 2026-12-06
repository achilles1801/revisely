// Maestro runScript (runs in Maestro, on this computer): more of Al-Isra marked while "Surah as hero" is on the screen (MEM-20's
// picker, 34-memorization-hero.yaml), after seed-memorization-weeks.js: 17:6 to 17:${UPTO} memorized on Saturday 5 December, as the
// memorizing page's Mark keeps it (MEM-1: a page all memorized is 'memorized', part of one 'learning' with its ayahs; the day's item
// with its pages and ayahs). Al-Isra's pages start at these ayahs (src/data/pageVerses.json, the Madani print); 293 holds Al-Kahf's
// first ayahs too, so it is never memorized whole here.
//   env UPTO: the last ayah marked (49: pages 282 to 286 whole, 287 next; 111: all of it)

var AUTH = typeof E2E_AUTH_URL !== 'undefined' && E2E_AUTH_URL ? E2E_AUTH_URL : 'http://127.0.0.1:9099';
var FIRESTORE = typeof E2E_FIRESTORE_URL !== 'undefined' && E2E_FIRESTORE_URL ? E2E_FIRESTORE_URL : 'http://127.0.0.1:8080';
var PROJECT = 'demo-revisely';
var ROOT = FIRESTORE + '/v1/projects/' + PROJECT + '/databases/(default)/documents';
var NAME = 'projects/' + PROJECT + '/databases/(default)/documents/';
var admin = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
var DAY = '2026-12-05';
var STARTS = { 282: 1, 283: 8, 284: 18, 285: 28, 286: 39, 287: 50, 288: 59, 289: 67, 290: 76, 291: 87, 292: 97, 293: 105 };
var LAST = 111;
var upto = Number(UPTO);
if (!(upto >= 6 && upto <= LAST)) throw new Error('UPTO must be an ayah of Al-Isra from 6 to 111, not ' + UPTO);

var users = json(
  http.post(AUTH + '/identitytoolkit.googleapis.com/v1/projects/' + PROJECT + '/accounts:lookup', { headers: admin, body: JSON.stringify({ email: [output.email] }) }).body,
).users || [];
if (users.length !== 1) throw new Error('no account for ' + output.email + ' in the Auth emulator');
var uid = users[0].localId;

function fv(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Math.floor(v) === v ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Object.prototype.toString.call(v) === '[object Array]') {
    var values = [];
    for (var i = 0; i < v.length; i++) values.push(fv(v[i]));
    return { arrayValue: { values: values } };
  }
  var fields = {};
  for (var k in v) fields[k] = fv(v[k]);
  return { mapValue: { fields: fields } };
}

var writes = [];
var touched = [];
var verses = [];
for (var a = 6; a <= upto; a++) verses.push(17000 + a);
for (var p = 282; p <= 293; p++) {
  var from = STARTS[p];
  var to = p < 293 ? STARTS[p + 1] - 1 : LAST;
  if (from > upto) continue;
  if (to >= 6) touched.push(p);
  var mine = [];
  for (var b = from; b <= Math.min(to, upto); b++) mine.push(17000 + b);
  var page = p < 293 && upto >= to ? { status: 'memorized', dateMemorized: DAY + 'T18:00:00.000Z' } : { status: 'learning', verses: mine };
  writes.push({ update: { name: NAME + 'users/' + uid + '/pages/' + p, fields: fv(page).mapValue.fields }, updateMask: { fieldPaths: ['status', 'dateMemorized', 'verses'] } });
}
var item = { id: DAY, uid: uid, day: DAY, occurredAt: Date.parse(DAY + 'T17:00:00.000Z'), pages: touched, verses: verses, source: 'manual', minutes: null, recordings: [] };
writes.push({ update: { name: NAME + 'users/' + uid + '/memorizations/' + DAY, fields: fv(item).mapValue.fields } });

function pause(ms) {
  var until = Date.now() + ms;
  while (Date.now() < until) {
    /* waiting */
  }
}
var body = JSON.stringify({ writes: writes });
for (var attempt = 1; ; attempt++) {
  var commit = http.post(ROOT + ':commit', { headers: admin, body: body });
  if (commit.status < 300) break;
  if (commit.status !== 409 || attempt >= 8) throw new Error('commit failed: HTTP ' + commit.status + ' ' + commit.body);
  pause(1500 * attempt);
}
console.log('marked Al-Isra 17:6 to 17:' + upto + ' on ' + DAY + ' for ' + output.email);
