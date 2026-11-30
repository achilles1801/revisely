#!/bin/bash
# Capture-only: sets the simulator's text size to what the flow asks for (set-scale.js writes it to the Firestore emulator).
last=""
for i in $(seq 1 9000); do
  v=$(curl -s -H 'Authorization: Bearer owner' 'http://127.0.0.1:8080/v1/projects/demo-revisely/databases/(default)/documents/e2e/scale' | sed -n 's/.*"stringValue": *"\([a-z-]*\)".*/\1/p' | head -1)
  if [ -n "$v" ] && [ "$v" != "$last" ]; then xcrun simctl ui "$E2E_DEVICE" content_size "$v"; echo "$v"; last="$v"; fi
  sleep 1
done
