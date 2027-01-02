#!/usr/bin/env bash
# Capture only (capture/site-media-105, never merged): seeds a flow's account as the screenshots account
# (functions/scripts/seed-screenshots.js) when the flow asks. The flow writes capture/request {email} in the Firestore
# emulator (capture-seed.js); this seeds that account, then writes capture/done {email}. The seed's "now" is
# CAPTURE_NOW (capture-clock.js), so its today is the flow's clock day.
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
      SCREENSHOT_TZ=America/Chicago CAPTURE_NOW="${CAPTURE_NOW:-2026-12-17T15:41:00Z}" \
      node -r ../.maestro/scripts/capture-clock.js scripts/seed-screenshots.js 2>&1 | tail -5)
    curl -s -X PATCH -H 'Authorization: Bearer owner' -H 'Content-Type: application/json' \
      -d "{\"fields\":{\"email\":{\"stringValue\":\"$E\"}}}" "$FS/capture/done" > /dev/null
    echo "seeded $E"
  fi
  # Capture only (capture/ads-a): a flow asks for the status bar's look (capture-statusbar.js writes capture/statusbar
  # {look}): "nosignal" is no Wi-Fi and empty signal bars, for the film of a take with no connection; anything else is
  # the run's usual bar. Answered in capture/statusbar-done.
  B=$(curl -s -H 'Authorization: Bearer owner' "$FS/capture/statusbar" | python3 -c "import json,sys
try: print(json.load(sys.stdin)['fields']['look']['stringValue'])
except Exception: pass" 2>/dev/null)
  if [ -n "$B" ]; then
    curl -s -X DELETE -H 'Authorization: Bearer owner' "$FS/capture/statusbar" > /dev/null
    if [ -n "${UDID:-}" ] && [ "$(uname)" = Darwin ]; then
      if [ "$B" = nosignal ]; then
        xcrun simctl status_bar "$UDID" override --time 9:41 --dataNetwork hide --wifiMode failed --cellularMode active \
          --cellularBars 0 --batteryState discharging --batteryLevel 100 || true
      else
        xcrun simctl status_bar "$UDID" override --time 9:41 --dataNetwork wifi --wifiMode active --wifiBars 3 \
          --cellularMode active --cellularBars 4 --batteryState discharging --batteryLevel 100 || true
      fi
    fi
    echo "status bar: $B at $(date -u +%T)"
    curl -s -X PATCH -H 'Authorization: Bearer owner' -H 'Content-Type: application/json' \
      -d "{\"fields\":{\"look\":{\"stringValue\":\"$B\"}}}" "$FS/capture/statusbar-done" > /dev/null
  fi
  sleep 2
done
