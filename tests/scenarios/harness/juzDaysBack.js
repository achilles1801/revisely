// The staff's undo of an account's move to the mushaf's own ajzaʼ (functions/scripts/juz-days-back.js `putBack`), run against
// the Firestore emulator as the script runs it, in its own Node process with firebase-admin.
// Usage (harness/admin.ts): TZ=<zone> node juzDaysBack.js <uid> <day>
const path = require('path');

const functions = path.resolve(__dirname, '../../../functions');
const admin = require(path.join(functions, 'node_modules/firebase-admin'));
const { putBack } = require(path.join(functions, 'scripts/juz-days-back.js'));

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  console.error('Only against the emulator (FIRESTORE_EMULATOR_HOST).');
  process.exit(2);
}
admin.initializeApp({ projectId: 'demo-revisely' });

putBack(admin.firestore(), process.argv[2], process.argv[3], true)
  .then((out) => console.log(JSON.stringify(out)))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
