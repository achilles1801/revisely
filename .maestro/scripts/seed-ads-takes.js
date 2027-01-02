// Capture only (capture/ads-a, never merged): the takes behind two ads' screens ("The same word", "Twenty students"),
// written on the flow's account (the screenshots account, today Thursday 17 December 2026) through the emulators as
// their admin, as seed-recite-takes.js does. Only users/<uid>/reciteTakes: the account's pages and days stay as they are.
//
// What it writes, as the app keeps takes (lib/reciteMemory/record.ts toStored), with real word numbers:
//   An-Naba 1–16 six times: 24, 17, 10, 6 and 3 days ago with ayah 9's سُبَاتًا said as سَكَنًا each time (with it, ayah 10's
//     لِبَاسًا left out twice and ayah 14's مَآءً with a wrong haraka twice), then yesterday with nothing wrong: one right
//     day, so the flow's own take today is the second, and clears it (RMEM-2);
//   Al-Infitar 1–19 four times: 5 days ago (after ayah 13 the reciter went on as Al-Mutaffifin 23 does, and left out
//     ayah 7's فَعَدَلَكَ), then three takes in one evening 2 days ago: 2 mistakes, 1, none (RMEM-10's row);
//   Al-Falaq three times: 12 days ago (ayah 3 ended as ayah 5 ends), 11 and 4 days ago right (cleared).
//   env TODAY: the flow's day (default 2026-12-17).

var AUTH = typeof E2E_AUTH_URL !== 'undefined' && E2E_AUTH_URL ? E2E_AUTH_URL : 'http://127.0.0.1:9099';
var FIRESTORE = typeof E2E_FIRESTORE_URL !== 'undefined' && E2E_FIRESTORE_URL ? E2E_FIRESTORE_URL : 'http://127.0.0.1:8080';
var PROJECT = 'demo-revisely';
var ROOT = FIRESTORE + '/v1/projects/' + PROJECT + '/databases/(default)/documents';
var NAME = 'projects/' + PROJECT + '/databases/(default)/documents/';
var admin = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
var DAY0 = typeof TODAY !== 'undefined' && TODAY ? TODAY : '2026-12-17';

var lookup = http.post(AUTH + '/identitytoolkit.googleapis.com/v1/projects/' + PROJECT + '/accounts:lookup', {
  headers: admin,
  body: JSON.stringify({ email: [output.email] }),
});
var users = json(lookup.body).users || [];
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
  if (typeof v.ts === 'number' && Object.keys(v).length === 1) return { timestampValue: new Date(v.ts).toISOString() };
  var fields = {};
  for (var k in v) fields[k] = fv(v[k]);
  return { mapValue: { fields: fields } };
}
var writes = [];
function set(path, data) {
  writes.push({ update: { name: NAME + path, fields: fv(data).mapValue.fields } });
}
function before(n) {
  return new Date(Date.parse(DAY0 + 'T00:00:00Z') - n * 86400000).toISOString().slice(0, 10);
}
/** `hour`:`minute` in Chicago on `day` (CST from 1 November to 13 March, CDT otherwise). */
function local(day, hour, minute) {
  var parts = day.split('-');
  var md = day.slice(5);
  var offset = md >= '03-14' && md < '11-01' ? 5 : 6;
  return Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), hour + offset, minute || 0);
}

// Words (the app's word numbers) and their ayahs.
var NABA = [75121, 75169];
var INFITAR = [75710, 75789];
var FALAQ = [77386, 77408];
var SUBATA = { w: 75145, sura: 78, ayah: 9 };
var LIBASA = { w: 75148, sura: 78, ayah: 10 };
var MAAN = { w: 75162, sura: 78, ayah: 14 };
var FA_ADALAK = { w: 75736, sura: 82, ayah: 7 };
var WA_INNA = { w: 75759, sura: 82, ayah: 14 };
var WAQAB = { w: 77398, sura: 113, ayah: 3 };

function mark(at, kind, extra) {
  var m = { id: at.w + ':' + kind + ':', w: at.w, sura: at.sura, ayah: at.ayah, kind: kind, sure: 'clear' };
  for (var k in extra || {}) m[k] = extra[k];
  return m;
}
function sakana() {
  return mark(SUBATA, 'word', { detail: 'sound', heard: 'سَكَنًا', heardExact: true });
}
function maan() {
  // fathatan said as dammatan
  return mark(MAAN, 'harakat', { slipExpected: 'ً', slipHeard: 'ٌ' });
}
function intoMutaffifin() {
  return mark(WA_INNA, 'word', { heard: 'عَلَى', heardExact: true, detail: 'lookalike', intoW: 75891, intoSura: 83, intoAyah: 23 });
}
var n = 0;
function take(daysAgo, range, marks, hour, minute) {
  n += 1;
  var day = before(daysAgo);
  var createdAt = local(day, hour, minute);
  var words = range[1] - range[0] + 1;
  set('users/' + uid + '/reciteTakes/ads-take-' + n, {
    v: 1,
    kind: 'take',
    take: null,
    createdAt: createdAt,
    rev: createdAt,
    day: day,
    level: 'words',
    hidden: false,
    from: range[0],
    to: range[1],
    secs: 40 + words,
    mistakes: marks.length,
    tajweed: 0,
    unclear: 0,
    accuracy: Math.round((1 - marks.length / words) * 1000) / 1000,
    marks: marks,
    passed: [],
    recordingId: null,
    deleted: false,
    updatedAt: { ts: Date.now() },
  });
}

take(24, NABA, [sakana(), mark(LIBASA, 'skipped'), maan()], 19, 12);
take(17, NABA, [sakana(), mark(LIBASA, 'skipped')], 19, 40);
take(12, FALAQ, [mark(WAQAB, 'word', { heard: 'حَسَدَ', heardExact: true, intoW: 77408, intoSura: 113, intoAyah: 5, intoEnding: true })], 20, 5);
take(11, FALAQ, [], 19, 50);
take(10, NABA, [sakana(), maan()], 19, 25);
take(6, NABA, [sakana()], 20, 14);
take(5, INFITAR, [mark(FA_ADALAK, 'skipped'), intoMutaffifin()], 19, 31);
take(4, FALAQ, [], 19, 8);
take(3, NABA, [sakana()], 20, 2);
take(2, INFITAR, [mark(FA_ADALAK, 'skipped'), intoMutaffifin()], 20, 10);
take(2, INFITAR, [intoMutaffifin()], 20, 19);
take(2, INFITAR, [], 20, 31);
take(1, NABA, [], 19, 44);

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
  if (commit.status !== 409 || attempt >= 8) throw new Error('seed commit failed: HTTP ' + commit.status + ' ' + commit.body);
  pause(1500 * attempt);
}
console.log('seeded the ads\' takes (' + writes.length + ' documents) for ' + output.email + ' (' + uid + ')');
