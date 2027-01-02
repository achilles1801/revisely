#!/usr/bin/env bash
# Capture only (capture/site-media-105, never merged): seeds a flow's account as the screenshots account
# (functions/scripts/seed-screenshots.js) when the flow asks. The flow writes capture/request {email} in the Firestore
# emulator (capture-seed.js); this seeds that account, then writes capture/done {email}. The seed's "now" is
# CAPTURE_NOW (capture-clock.js), so its today is the flow's clock day.
# capture/ads-b: a request with a kind (ads-seed.js) is seeded by functions/scripts/seed-ads-b.js instead, as of the request's
# own time.
set -u
FS=http://127.0.0.1:8080/v1/projects/demo-revisely/databases/\(default\)/documents
ADC="$RUNNER_TEMP/capture-adc.json"
printf '{"type":"authorized_user","client_id":"capture-only","client_secret":"capture-only","refresh_token":"capture-only"}' > "$ADC"
for i in $(seq 1 4000); do
  R=$(curl -s -H 'Authorization: Bearer owner' "$FS/capture/request" | python3 -c "import json,sys
try:
    f = json.load(sys.stdin)['fields']
    print(f['email']['stringValue'], f.get('kind', {}).get('stringValue', '-'), f.get('now', {}).get('stringValue', '-'))
except Exception: pass" 2>/dev/null)
  read -r E KIND NOW <<< "$R"
  if [ -n "$E" ]; then
    echo "seeding $E ($KIND, $NOW) at $(date -u +%T)"
    curl -s -X DELETE -H 'Authorization: Bearer owner' "$FS/capture/request" > /dev/null
    SEED=scripts/seed-screenshots.js; AT="${CAPTURE_NOW:-2026-12-17T15:41:00Z}"
    if [ "$KIND" != "-" ] && [ -n "$KIND" ]; then SEED=scripts/seed-ads-b.js; AT="$NOW"; fi
    (cd functions && GOOGLE_APPLICATION_CREDENTIALS="$ADC" GCLOUD_PROJECT=demo-revisely GOOGLE_CLOUD_PROJECT=demo-revisely \
      FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 SCREENSHOT_EMAIL="$E" ADS_KIND="$KIND" \
      SCREENSHOT_TZ=America/Chicago CAPTURE_NOW="$AT" \
      node -r ../.maestro/scripts/capture-clock.js "$SEED" 2>&1 | tail -5)
    curl -s -X PATCH -H 'Authorization: Bearer owner' -H 'Content-Type: application/json' \
      -d "{\"fields\":{\"email\":{\"stringValue\":\"$E\"}}}" "$FS/capture/done" > /dev/null
    echo "seeded $E"
  fi
  sleep 2
done
