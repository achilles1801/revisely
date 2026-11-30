#!/bin/bash
# Capture-only: sets Android's text size to what the flow asks for (set-scale.js writes it to the Firestore emulator).
last=""
for i in $(seq 1 7200); do
  v=$(curl -s -H 'Authorization: Bearer owner' 'http://127.0.0.1:8080/v1/projects/demo-revisely/databases/(default)/documents/e2e/scale' | sed -n 's/.*"stringValue": *"\([0-9.]*\)".*/\1/p' | head -1)
  if [ -n "$v" ] && [ "$v" != "$last" ]; then adb shell settings put system font_scale "$v"; echo "font_scale $v"; last="$v"; fi
  sleep 1
done
