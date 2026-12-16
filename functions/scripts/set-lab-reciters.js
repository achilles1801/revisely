/**
 * Let an account hear the lab reciters on the dev backend (lib/labReciters: Revisely Dev's Audio Options, files in
 * Storage lab-reciters/), or stop it. Revisely Dev is open to anyone with its TestFlight link, so signing in isn't
 * enough: storage.rules and the app read this custom claim (`labReciters`), which only the admin SDK can set. Other
 * claims on the account are kept.
 *
 * Dev only. Run from the functions/ directory:
 *   GOOGLE_APPLICATION_CREDENTIALS=~/secrets/revisely-dev-admin.json \
 *     node scripts/set-lab-reciters.js you@example.com          # on
 *   ... node scripts/set-lab-reciters.js you@example.com --off   # off
 *   ... node scripts/set-lab-reciters.js --list                  # who has it
 *
 * The app reads it afresh the first time the reciter list opens after a launch.
 */
const fs = require('fs');
const admin = require('firebase-admin');

const key = process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (!key) {
  console.error('ERROR: Set GOOGLE_APPLICATION_CREDENTIALS to the dev project service account JSON path.');
  process.exit(1);
}
const project = JSON.parse(fs.readFileSync(key, 'utf8')).project_id;
if (project !== 'revisely-dev') {
  console.error(`The lab reciters live on the dev backend only; this key is for ${project}.`);
  process.exit(1);
}
admin.initializeApp();

async function main() {
  const [arg, flag] = process.argv.slice(2);
  if (arg === '--list') {
    let token;
    let any = false;
    do {
      const page = await admin.auth().listUsers(1000, token);
      for (const u of page.users) {
        if (u.customClaims?.labReciters === true) {
          console.log(`${u.uid}  ${u.email ?? '(no email)'}`);
          any = true;
        }
      }
      token = page.pageToken;
    } while (token);
    if (!any) console.log('No account has the lab reciters.');
    return;
  }
  if (!arg || (flag && flag !== '--off')) {
    console.error('Usage: node scripts/set-lab-reciters.js <email> [--off] | --list');
    process.exit(1);
  }
  const user = await admin.auth().getUserByEmail(arg);
  const claims = { ...(user.customClaims ?? {}) };
  const on = flag !== '--off';
  if (on) claims.labReciters = true;
  else delete claims.labReciters;
  await admin.auth().setCustomUserClaims(user.uid, claims);
  console.log(`✓ ${arg} (${user.uid}) ${on ? 'can now hear the lab reciters' : 'can no longer hear the lab reciters'}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
