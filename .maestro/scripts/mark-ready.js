// Capture-only: tells the runner's shell that sign-up is over (Android's largest text is set then: the sign-up's fields are off
// the screen at it).
var FIRESTORE = typeof E2E_FIRESTORE_URL !== 'undefined' && E2E_FIRESTORE_URL ? E2E_FIRESTORE_URL : 'http://127.0.0.1:8080';
http.request(FIRESTORE + '/v1/projects/demo-revisely/databases/(default)/documents/e2e/ready', {
  method: 'PATCH',
  headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
  body: JSON.stringify({ fields: { ready: { booleanValue: true } } }),
});
