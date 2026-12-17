// Capture only (capture/site-media-105): asks capture-seeder.sh (on the runner) to seed output.email as the screenshots
// account, and sets output.seeded once it has (call it again until then).
var FS = 'http://127.0.0.1:8080/v1/projects/demo-revisely/databases/(default)/documents/capture/';
var admin = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
if (typeof ASK !== 'undefined' && ASK === '1') {
  http.request(FS + 'done', { method: 'DELETE', headers: admin });
  var r = http.request(FS + 'request', { method: 'PATCH', headers: admin, body: JSON.stringify({ fields: { email: { stringValue: output.email } } }) });
  if (r.status !== 200) throw new Error('request: ' + r.status + ' ' + r.body);
  output.seeded = false;
} else {
  var d = http.get(FS + 'done', { headers: admin });
  output.seeded = d.status === 200 && d.body.indexOf(output.email) >= 0;
}
