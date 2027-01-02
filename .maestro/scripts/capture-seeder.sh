#!/usr/bin/env bash
# Capture only (capture/site-media-105, never merged): seeds a flow's account as the screenshots account
# (functions/scripts/seed-screenshots.js) when the flow asks. The flow writes capture/request {email} in the Firestore
# emulator (capture-seed.js); this seeds that account, then writes capture/done {email}. The seed's "now" is
# CAPTURE_NOW (capture-clock.js), so its today is the flow's clock day. On capture/ads-c that day is Thursday 24 September
# 2026 (9:41 in Chicago): a Thursday whose maghrib is 6:44 pm, for the ads' Al-Kahf film.
set -u
FS=http://127.0.0.1:8080/v1/projects/demo-revisely/databases/\(default\)/documents
ADC="$RUNNER_TEMP/capture-adc.json"
printf '{"type":"authorized_user","client_id":"capture-only","client_secret":"capture-only","refresh_token":"capture-only"}' > "$ADC"
for i in $(seq 1 4000); do
  E=$(curl -s -H 'Authorization: Bearer owner' "$FS/capture/request" | python3 -c "import json,sys
try: print(json.load(sys.stdin)['fields']['email']['stringValue'])
except Exception: pass" 2>/dev/null)
  if [ -n "$E" ]; then
    echo "seeding $E at $(date -u +%T)"
    curl -s -X DELETE -H 'Authorization: Bearer owner' "$FS/capture/request" > /dev/null
    (cd functions && GOOGLE_APPLICATION_CREDENTIALS="$ADC" GCLOUD_PROJECT=demo-revisely GOOGLE_CLOUD_PROJECT=demo-revisely \
      FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 SCREENSHOT_EMAIL="$E" \
      SCREENSHOT_TZ=America/Chicago CAPTURE_NOW="${CAPTURE_NOW:-2026-09-24T14:41:00Z}" \
      node -r ../.maestro/scripts/capture-clock.js scripts/seed-screenshots.js 2>&1 | tail -5)
    curl -s -X PATCH -H 'Authorization: Bearer owner' -H 'Content-Type: application/json' \
      -d "{\"fields\":{\"email\":{\"stringValue\":\"$E\"}}}" "$FS/capture/done" > /dev/null
    echo "seeded $E"
  fi
  sleep 2
done
