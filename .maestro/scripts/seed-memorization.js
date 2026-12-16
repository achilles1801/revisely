// Maestro runScript (runs in Maestro, on this computer): what Memorization's chart draws from (28-memorization-chart.yaml),
// replacing what an earlier run of it wrote. Today is Saturday 28 November 2026 (the flow's CLOCK). Writes through the Auth
// and Firestore emulators as their admin ("Bearer owner"), as seed-young.js does.
//   env DATA:
//     earlier  nothing in the last 30 days (Day's chart has no bar), two months before
//     one      one page, today: one day, one month
//     few      three days of the last ten, one month, a day of part of a page
//     ten      ten months, the most whose labels all show
//     many     twelve months and thirty days, 404 pages today (the widest value, on the last bar)

var AUTH = typeof E2E_AUTH_URL !== 'undefined' && E2E_AUTH_URL ? E2E_AUTH_URL : 'http://127.0.0.1:9099';
var FIRESTORE = typeof E2E_FIRESTORE_URL !== 'undefined' && E2E_FIRESTORE_URL ? E2E_FIRESTORE_URL : 'http://127.0.0.1:8080';
var PROJECT = 'demo-revisely';
var ROOT = FIRESTORE + '/v1/projects/' + PROJECT + '/databases/(default)/documents';
var NAME = 'projects/' + PROJECT + '/databases/(default)/documents/';
var admin = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };

var lookup = http.post(AUTH + '/identitytoolkit.googleapis.com/v1/projects/' + PROJECT + '/accounts:lookup', {
  headers: admin,
  body: JSON.stringify({ email: [output.email] }),
});
var users = json(lookup.body).users || [];
if (users.length !== 1) throw new Error('no account for ' + output.email + ' in the Auth emulator');
var uid = users[0].localId;

// Firestore's typed JSON for a plain value.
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
/** Sets `data`'s fields on the document at `path`, leaving its other fields as they are. */
function merge(path, data) {
  var mask = [];
  for (var k in data) mask.push(k);
  writes.push({ update: { name: NAME + path, fields: fv(data).mapValue.fields }, updateMask: { fieldPaths: mask } });
}
function pad(n) {
  return n < 10 ? '0' + n : String(n);
}
function range(from, to) {
  var out = [];
  for (var p = from; p <= to; p++) out.push(p);
  return out;
}
/** The day `n` days before 28 November 2026. */
function ago(n) {
  return new Date(Date.UTC(2026, 10, 28 - n)).toISOString().slice(0, 10);
}

// Each item: its day, its pages from 604 back, or ayahs of one page.
var items = [];
var left = 604;
function on(day, pages) {
  var list = range(left - pages + 1, left).reverse();
  left -= pages;
  items.push({ day: day, pages: list });
}
if (DATA === 'earlier') {
  on('2026-09-10', 3);
  on('2026-10-12', 4);
} else if (DATA === 'one') {
  on(ago(0), 1);
} else if (DATA === 'few') {
  on(ago(8), 1);
  on(ago(4), 2);
  // Part of a page: Al-'Asr, at the top of page 601.
  items.push({ day: ago(1), pages: [601], verses: [103001, 103002, 103003] });
} else if (DATA === 'ten') {
  for (var m = 2; m <= 10; m++) on('2026-' + pad(m) + '-14', 5 + (m % 4) * 3);
  on(ago(20), 1);
  on(ago(12), 2);
  on(ago(0), 12);
} else if (DATA === 'many') {
  on('2025-12-14', 9);
  for (var mm = 1; mm <= 10; mm++) on('2026-' + pad(mm) + '-14', 8 + (mm % 5));
  for (var d = 29; d >= 1; d--) on(ago(d), 1 + (d % 3));
  on(ago(0), 404);
} else {
  throw new Error('DATA: earlier, one, few, ten or many, not ' + DATA);
}
if (left < 0) throw new Error('more pages than the mushaf has');

// What an earlier run wrote goes first.
var listed = json(http.get(ROOT + '/users/' + uid + '/memorizations?pageSize=300&mask.fieldPaths=day', { headers: admin }).body).documents || [];
var keep = {};
for (var i = 0; i < items.length; i++) keep[items[i].day] = true;
for (var l = 0; l < listed.length; l++) {
  var id = listed[l].name.split('/').pop();
  if (!keep[id]) writes.push({ delete: listed[l].name });
}
for (var t = 0; t < items.length; t++) {
  var it = items[t];
  var item = { id: it.day, uid: uid, day: it.day, occurredAt: Date.parse(it.day + 'T18:00:00.000Z'), pages: it.pages, source: 'manual', minutes: null, recordings: [] };
  if (it.verses) item.verses = it.verses;
  writes.push({ update: { name: NAME + 'users/' + uid + '/memorizations/' + it.day, fields: fv(item).mapValue.fields } });
}
var held = {};
for (var h = 0; h < items.length; h++) for (var q = 0; q < items[h].pages.length; q++) held[items[h].pages[q]] = items[h];
for (var p = 1; p <= 604; p++) {
  // A page it doesn't hold loses its date, and one memorized whole its ayahs (a field named in the mask and left out of the
  // fields). Part of a page is 'learning' with its ayahs, as the app keeps it (MEM-1).
  var page = { status: 'not_memorized' };
  if (held[p]) page = held[p].verses ? { status: 'learning', verses: held[p].verses } : { status: 'memorized', dateMemorized: held[p].day + 'T18:00:00.000Z' };
  writes.push({ update: { name: NAME + 'users/' + uid + '/pages/' + p, fields: fv(page).mapValue.fields }, updateMask: { fieldPaths: ['status', 'dateMemorized', 'verses'] } });
}
merge('users/' + uid, { previewTester: true, dailyPageCapacity: 5, recordingBackup: false });

function pause(ms) {
  var until = Date.now() + ms;
  while (Date.now() < until) {
    /* waiting */
  }
}
// The app may still be making the account (seed-young.js says why): until its 604 pages are there.
function pagesOnServer() {
  var count = 0;
  var token = '';
  do {
    var res = http.get(ROOT + '/users/' + uid + '/pages?pageSize=300&mask.fieldPaths=status' + (token ? '&pageToken=' + encodeURIComponent(token) : ''), { headers: admin });
    if (res.status >= 300) throw new Error('could not list the pages: HTTP ' + res.status + ' ' + res.body);
    var body = json(res.body);
    count += (body.documents || []).length;
    token = body.nextPageToken || '';
  } while (token);
  return count;
}
for (var waited = 0; pagesOnServer() < 604; waited += 2000) {
  if (waited >= 90000) throw new Error('the account has not its 604 pages on the server after 90 s');
  pause(2000);
}
for (var c = 0; c < writes.length; c += 400) {
  var body = JSON.stringify({ writes: writes.slice(c, c + 400) });
  for (var attempt = 1; ; attempt++) {
    var commit = http.post(ROOT + ':commit', { headers: admin, body: body });
    if (commit.status < 300) break;
    if (commit.status !== 409 || attempt >= 8) throw new Error('seed commit failed: HTTP ' + commit.status + ' ' + commit.body);
    pause(1500 * attempt);
  }
}
console.log('seeded memorization ' + DATA + ': ' + items.length + ' days for ' + output.email + ' (' + uid + ')');
