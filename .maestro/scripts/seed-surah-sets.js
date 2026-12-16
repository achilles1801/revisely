// Maestro runScript (runs in Maestro, on this computer): what Your surahs draws from (33-surah-sets.yaml), replacing what an earlier
// run of it wrote. Today is Thursday 3 December 2026 (the flow's CLOCK). Writes through the Auth and Firestore emulators as their
// admin ("Bearer owner"), as seed-memorization.js does. Juz 30, 29 and 17 memorized (sealed and shown before), Juz 18 all but its last
// page (Al-Mu'minun and An-Nur done, Al-Furqan begun and the surah he is memorizing, SEAL-3), and his 20 picks (SEAL-1 to SEAL-9).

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
var items = [
  { day: '2026-10-01', pages: range(582, 604) },
  { day: '2026-10-12', pages: range(562, 581) },
  { day: '2026-11-01', pages: range(322, 341) },
  { day: '2026-11-15', pages: range(342, 349) },
  { day: '2026-11-25', pages: range(350, 358) },
  { day: '2026-12-02', pages: range(359, 360) },
];
var PICKS = [24, 56, 31, 15, 66, 53, 23, 43, 25, 13, 27, 40, 32, 44, 61, 38, 28, 17, 30, 47];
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
merge('users/' + uid, { previewTester: true, dailyPageCapacity: 5, recordingBackup: false, memorizingPicks: PICKS, activeSurah: 25, sealsSeen: [17, 29, 30] });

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
console.log('seeded Your surahs: ' + items.length + ' days, ' + PICKS.length + ' picks for ' + output.email + ' (' + uid + ')');
